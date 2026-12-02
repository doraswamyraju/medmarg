import SwiftUI
import PhotosUI

// =========================================================================
// 📄 CARE SEEKER TEST SLIP / PRESCRIPTION UPLOAD MODAL
// Strictly booking assistance: helps customers find matching lab tests
// from their doctor's lab test order slip. Zero pharmacist/medical advice.
// =========================================================================

struct CareSeekerPrescriptionModal: View {
    @Binding var isOpen: Bool

    @State private var careSeekerName: String = ""
    @State private var phone: String = ""
    @State private var address: String = ""
    @State private var notes: String = ""
    @State private var isUploaded: Bool = false
    @State private var isSubmitting: Bool = false
    @State private var selectedImage: UIImage? = nil
    @State private var showCameraPicker: Bool = false
    @State private var selectedPhotoItem: PhotosPickerItem? = nil

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {

                    if isUploaded {
                        uploadSuccessCard
                    } else {
                        // 1. Booking Assistance Banner
                        uploadBanner

                        // 2. Test Slip File Picker Box
                        prescriptionPickerBox

                        // 3. Contact & Address Form
                        contactDetailsForm

                        // 4. Submit CTA Button
                        submitCTAButton
                    }

                    Spacer().frame(height: 30)
                }
                .padding(16)
            }
            .background(MedMargTheme.slate50)
            .navigationTitle("Upload Lab Test Slip")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { isOpen = false }
                }
            }
            .sheet(isPresented: $showCameraPicker) {
                ImagePickerView(selectedImage: $selectedImage) { img in
                    selectedImage = img
                }
            }
            .onChange(of: selectedPhotoItem) { newItem in
                guard let newItem = newItem else { return }
                Task {
                    if let data = try? await newItem.loadTransferable(type: Data.self),
                       let img = UIImage(data: data) {
                        await MainActor.run {
                            selectedImage = img
                        }
                    }
                }
            }
        }
    }

    // ==========================================
    // 📢 1. BOOKING ASSISTANCE BANNER
    // ==========================================
    private var uploadBanner: some View {
        HStack(spacing: 12) {
            Image(systemName: "clock.badge.checkmark.fill")
                .font(.system(size: 24))
                .foregroundColor(MedMargTheme.amberGold)

            VStack(alignment: .leading, spacing: 2) {
                Text("Booking Support Callback")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)
                Text("Upload your doctor's lab test slip and our booking coordinator will help you find the matching lab tests in our catalog.")
                    .font(.system(size: 11))
                    .foregroundColor(MedMargTheme.slate500)
            }
            Spacer()
        }
        .padding(14)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // 📸 2. TEST SLIP PICKER BOX
    // ==========================================
    private var prescriptionPickerBox: some View {
        VStack(spacing: 12) {
            if let img = selectedImage {
                Image(uiImage: img)
                    .resizable()
                    .scaledToFit()
                    .frame(maxHeight: 160)
                    .cornerRadius(10)
            } else {
                ZStack {
                    Circle()
                        .fill(MedMargTheme.lightTeal)
                        .frame(width: 56, height: 56)
                    Image(systemName: "camera.fill")
                        .font(.system(size: 24))
                        .foregroundColor(MedMargTheme.primaryTeal)
                }
            }

            Text(selectedImage == nil ? "Take Photo or Upload Test Slip" : "Image Attached")
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(MedMargTheme.slate900)

            Text("Supports JPG or PNG from Camera or Photo Library")
                .font(.system(size: 11))
                .foregroundColor(MedMargTheme.slate500)

            HStack(spacing: 10) {
                Button(action: { showCameraPicker = true }) {
                    HStack(spacing: 4) {
                        Image(systemName: "camera")
                        Text("Capture Photo")
                    }
                    .font(.system(size: 12, weight: .bold))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(MedMargTheme.primaryTeal)
                    .foregroundColor(.white)
                    .cornerRadius(8)
                }

                PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                    HStack(spacing: 4) {
                        Image(systemName: "photo.on.rectangle")
                        Text("Gallery")
                    }
                    .font(.system(size: 12, weight: .bold))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(MedMargTheme.lightTeal)
                    .foregroundColor(MedMargTheme.primaryTeal)
                    .cornerRadius(8)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .padding(20)
        .background(Color.white)
        .cornerRadius(16)
        .overlay(
            RoundedRectangle(cornerRadius: 16)
                .stroke(style: StrokeStyle(lineWidth: 1.5, dash: [6, 4]))
                .foregroundColor(MedMargTheme.primaryTeal)
        )
    }

    // ==========================================
    // ✍️ 3. CONTACT FORM
    // ==========================================
    private var contactDetailsForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Contact Details")
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(MedMargTheme.slate900)

            VStack(spacing: 10) {
                TextField("Full Name", text: $careSeekerName)
                    .padding(10)
                    .background(MedMargTheme.slate50)
                    .cornerRadius(8)

                TextField("Contact Phone Number", text: $phone)
                    .keyboardType(.phonePad)
                    .padding(10)
                    .background(MedMargTheme.slate50)
                    .cornerRadius(8)

                TextField("Home Sample Collection Address", text: $address)
                    .padding(10)
                    .background(MedMargTheme.slate50)
                    .cornerRadius(8)

                TextField("Optional test names or preferred slot", text: $notes)
                    .padding(10)
                    .background(MedMargTheme.slate50)
                    .cornerRadius(8)
            }
        }
        .padding(16)
        .background(Color.white)
        .cornerRadius(16)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // 🚀 4. SUBMIT CTA
    // ==========================================
    private var submitCTAButton: some View {
        Button(action: {
            isSubmitting = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                isSubmitting = false
                isUploaded = true
            }
        }) {
            HStack(spacing: 6) {
                if isSubmitting {
                    ProgressView().tint(.white)
                }
                Text(isSubmitting ? "Submitting..." : "Submit Booking Request")
                    .font(.system(size: 14, weight: .bold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(MedMargTheme.primaryTeal)
            .foregroundColor(.white)
            .cornerRadius(14)
        }
    }

    private var uploadSuccessCard: some View {
        VStack(spacing: 16) {
            ZStack {
                Circle()
                    .fill(Color.green.opacity(0.12))
                    .frame(width: 72, height: 72)
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 40))
                    .foregroundColor(Color.green)
            }
            .padding(.top, 20)

            Text("Request Submitted Successfully!")
                .font(.system(size: 18, weight: .bold))
                .foregroundColor(MedMargTheme.slate900)

            Text("Our booking support team has received your lab test slip and will contact you to help confirm your catalog selection and home sample collection slot.")
                .font(.system(size: 12))
                .foregroundColor(MedMargTheme.slate500)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 20)

            Button(action: { isOpen = false }) {
                Text("Done")
                    .font(.system(size: 14, weight: .bold))
                    .padding(.horizontal, 32)
                    .padding(.vertical, 12)
                    .background(MedMargTheme.primaryTeal)
                    .foregroundColor(.white)
                    .cornerRadius(12)
            }
        }
        .padding(20)
        .background(Color.white)
        .cornerRadius(20)
    }
}
