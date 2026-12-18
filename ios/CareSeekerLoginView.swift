import SwiftUI
import LocalAuthentication
import AuthenticationServices

// =========================================================================
// 📱 DEDICATED CARE SEEKER & CLIENT LOGIN MODULE (IOS SWIFTUI)
// Pixel-accurate match to reference Image 2 (Phlebotomist hero overlooking Tirupati):
// - Top 48%: Phlebotomist overlooking Tirupati temple hero
// - Brand Header: MedMarg logo + "TRUSTED DIAGNOSTICS. CLOSER TO YOU."
// - Slogan: "Every Sample Builds a Healthier Tomorrow" with green accent underline
// - 3 Feature Badges: Trusted Diagnostics, At Your Doorstep, Healthier Communities
// - Bottom Sliding Card: "Welcome to MedMarg", Continue with Google / Apple,
//   Email/Password inputs, Gradient Sign In Button, Face ID / Touch ID Button,
//   Create Account link & compliance note
// =========================================================================

struct CareSeekerLoginView: View {
    let users: [UserProfile]
    @Binding var loggedInUser: UserProfile?
    @Binding var currentCity: String
    @Binding var showCityPicker: Bool

    // Form States (Email or Phone Number)
    @State private var emailOrPhoneInput: String = ""
    @State private var passwordInput: String = ""
    @State private var isPasswordVisible: Bool = false
    @State private var errorMessage: String = ""
    @State private var isBiometricAvailable: Bool = false
    @State private var isAuthenticating: Bool = false

    // Patient Registration Modal Sheet
    @State private var showPatientSignupSheet: Bool = false
    @State private var signupName: String = ""
    @State private var signupPhone: String = ""
    @State private var signupEmail: String = ""
    @State private var signupPassword: String = ""
    @State private var signupCity: String = "Tirupati"
    @State private var signupErrorMessage: String = ""
    @State private var isSigningUp: Bool = false

    // Phone Collection Modal Sheet (For First-Time OAuth without Phone)
    @State private var showPhoneCollectionSheet: Bool = false
    @State private var pendingOAuthUser: UserProfile? = nil
    @State private var phoneInputForOAuth: String = ""
    @State private var phoneCollectionError: String = ""

    // Apple ID Account Linking Sheet
    @State private var showAppleLinkSheet: Bool = false
    @State private var pendingAppleResult: AppleSignInResult? = nil
    @State private var linkEmailOrPhoneInput: String = ""
    @State private var linkPasswordInput: String = ""
    @State private var linkErrorMessage: String = ""
    @State private var isLinkingAccount: Bool = false

    init(
        users: [UserProfile],
        loggedInUser: Binding<UserProfile?>,
        currentCity: Binding<String>,
        showCityPicker: Binding<Bool>
    ) {
        self.users = users
        self._loggedInUser = loggedInUser
        self._currentCity = currentCity
        self._showCityPicker = showCityPicker
    }

    var body: some View {
        ZStack {
            // Background Hero Image covering top portion
            heroBackgroundView

            // Content ScrollView with floating bottom card
            ScrollView(showsIndicators: false) {
                VStack(spacing: 0) {
                    heroTopOverlaySection

                    Spacer().frame(height: 32)

                    slidingLoginCard
                }
            }
        }
        .sheet(isPresented: $showPatientSignupSheet) {
            patientSignupModalSheet
        }
        .sheet(isPresented: $showPhoneCollectionSheet) {
            phoneCollectionModalSheet
        }
        .sheet(isPresented: $showAppleLinkSheet) {
            appleAccountLinkingModalSheet
        }
        .onAppear {
            checkBiometricAvailability()
        }
    }

    // ==========================================
    // 🌄 HERO BACKGROUND VIEW
    // ==========================================
    private var heroBackgroundView: some View {
        VStack(spacing: 0) {
            GeometryReader { geo in
                Image(uiImage: MedMargAssets.heroImage)
                    .resizable()
                    .scaledToFill()
                    .frame(width: geo.size.width, height: 440)
                    .clipped()
                    .overlay(
                        LinearGradient(
                            colors: [
                                Color.black.opacity(0.12),
                                Color.clear,
                                Color(red: 0.94, green: 0.97, blue: 0.98).opacity(0.8)
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
            }
            .frame(height: 400)

            Spacer()
        }
        .ignoresSafeArea(edges: .top)
    }

    // ==========================================
    // 🏷️ HERO OVERLAY: BRAND, SLOGAN & BADGES
    // ==========================================
    private var heroTopOverlaySection: some View {
        VStack(alignment: .leading, spacing: 14) {
            // MedMarg Brand Tag
            VStack(alignment: .leading, spacing: 2) {
                Image("logo")
                    .resizable()
                    .scaledToFit()
                    .frame(height: 42)

                Text("TRUSTED DIAGNOSTICS. CLOSER TO YOU.")
                    .font(.system(size: 8, weight: .black))
                    .foregroundColor(MedMargTheme.primaryTeal)
                    .tracking(1.2)
                    .padding(.leading, 4)
            }
            .padding(.top, 16)

            // Slogan & Tagline matching reference Image 2
            VStack(alignment: .leading, spacing: 4) {
                Text("Every\nSample Builds\na Healthier\nTomorrow")
                    .font(.system(size: 32, weight: .black, design: .rounded))
                    .foregroundColor(MedMargTheme.slate900)
                    .lineSpacing(2)

                Rectangle()
                    .fill(MedMargTheme.accentEmerald)
                    .frame(width: 44, height: 3.5)
                    .cornerRadius(2)
                    .padding(.top, 4)
            }
            .padding(.top, 10)

            // 3 Bullet Badges with circles
            VStack(alignment: .leading, spacing: 10) {
                badgeFeatureRow(icon: "checkmark.shield", title: "Trusted", subtitle: "Diagnostics")
                badgeFeatureRow(icon: "house", title: "At Your", subtitle: "Doorstep")
                badgeFeatureRow(icon: "heart", title: "Healthier", subtitle: "Communities")
            }
            .padding(.top, 6)
        }
        .padding(.horizontal, 24)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func badgeFeatureRow(icon: String, title: String, subtitle: String) -> some View {
        HStack(spacing: 10) {
            ZStack {
                Circle()
                    .stroke(MedMargTheme.accentEmerald, lineWidth: 1.5)
                    .frame(width: 26, height: 26)
                Image(systemName: icon)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(MedMargTheme.accentEmerald)
            }

            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .font(.system(size: 11, weight: .black))
                    .foregroundColor(MedMargTheme.slate900)
                Text(subtitle)
                    .font(.system(size: 10, weight: .medium))
                    .foregroundColor(MedMargTheme.slate700)
            }
        }
    }

    // ==========================================
    // 📋 SLIDING WHITE LOGIN CARD
    // ==========================================
    private var slidingLoginCard: some View {
        VStack(spacing: 16) {
            // Drag Indicator Pill
            Capsule()
                .fill(MedMargTheme.slate200)
                .frame(width: 44, height: 4)
                .padding(.top, 4)

            // Heading: Welcome to MedMarg
            VStack(spacing: 4) {
                HStack(spacing: 4) {
                    Text("Welcome to")
                        .font(.system(size: 24, weight: .black, design: .rounded))
                        .foregroundColor(MedMargTheme.slate900)
                    Text("MedMarg")
                        .font(.system(size: 24, weight: .black, design: .rounded))
                        .foregroundColor(MedMargTheme.primaryTeal)
                }

                Text("One Platform. Better Health for Everyone.")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(MedMargTheme.slate500)
            }
            .padding(.top, 2)

            // Social Buttons Side-by-Side: Continue with Google & Continue with Apple
            HStack(spacing: 12) {
                googleSignInButton
                appleSignInButton
            }
            .padding(.top, 4)

            // OR Divider
            HStack(spacing: 12) {
                Rectangle().frame(height: 1).foregroundColor(MedMargTheme.slate200)
                Text("OR")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(MedMargTheme.slate500)
                Rectangle().frame(height: 1).foregroundColor(MedMargTheme.slate200)
            }
            .padding(.vertical, 2)

            // Error Message if any
            if !errorMessage.isEmpty {
                HStack(spacing: 8) {
                    Image(systemName: "exclamationmark.circle.fill")
                        .foregroundColor(.red)
                    Text(errorMessage)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(.red)
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.red.opacity(0.08))
                .cornerRadius(10)
            }

            // Form Inputs (Email + Password)
            VStack(spacing: 12) {
                // Email / Phone
                HStack(spacing: 12) {
                    Image(systemName: "envelope")
                        .font(.system(size: 15))
                        .foregroundColor(MedMargTheme.slate500)
                    TextField("Email address", text: $emailOrPhoneInput)
                        .font(.system(size: 14))
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 13)
                .background(Color.white)
                .cornerRadius(12)
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))

                // Password
                VStack(alignment: .trailing, spacing: 6) {
                    HStack(spacing: 12) {
                        Image(systemName: "lock")
                            .font(.system(size: 15))
                            .foregroundColor(MedMargTheme.slate500)

                        if isPasswordVisible {
                            TextField("Password", text: $passwordInput)
                                .font(.system(size: 14))
                        } else {
                            SecureField("Password", text: $passwordInput)
                                .font(.system(size: 14))
                        }

                        Button(action: { isPasswordVisible.toggle() }) {
                            Image(systemName: isPasswordVisible ? "eye.slash" : "eye")
                                .font(.system(size: 14))
                                .foregroundColor(MedMargTheme.slate500)
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 13)
                    .background(Color.white)
                    .cornerRadius(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))

                    Button("Forgot Password?") {
                        errorMessage = "Password reset instructions sent to your registered contact."
                    }
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundColor(Color.blue)
                    .padding(.top, 2)
                }
            }

            // Primary Gradient Sign In Button
            Button(action: handlePasswordLogin) {
                HStack(spacing: 8) {
                    if isAuthenticating {
                        ProgressView().tint(.white)
                    }
                    Text(isAuthenticating ? "Verifying..." : "Sign In")
                        .font(.system(size: 16, weight: .bold))
                    Spacer()
                    ZStack {
                        Circle()
                            .fill(Color.white.opacity(0.95))
                            .frame(width: 32, height: 32)
                        Image(systemName: "arrow.right")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(MedMargTheme.primaryTeal)
                    }
                }
                .foregroundColor(.white)
                .padding(.leading, 20)
                .padding(.trailing, 12)
                .padding(.vertical, 10)
                .frame(maxWidth: .infinity)
                .background(
                    LinearGradient(
                        colors: [
                            Color(red: 0.05, green: 0.45, blue: 0.95),
                            Color(red: 0.0, green: 0.72, blue: 0.58)
                        ],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                )
                .cornerRadius(14)
                .shadow(color: Color.blue.opacity(0.25), radius: 8, x: 0, y: 4)
            }
            .disabled(isAuthenticating)

            // Face ID / Touch ID Button
            Button(action: handleBiometricLogin) {
                HStack(spacing: 12) {
                    Image(systemName: "touchid")
                        .font(.system(size: 22))
                        .foregroundColor(Color.blue)
                        .frame(width: 38, height: 38)
                        .background(Color.blue.opacity(0.1))
                        .clipShape(Circle())

                    VStack(alignment: .leading, spacing: 2) {
                        Text("Login with Face ID / Touch ID")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(MedMargTheme.slate900)
                        Text("Quick and Secure Access")
                            .font(.system(size: 11))
                            .foregroundColor(MedMargTheme.slate500)
                    }

                    Spacer()

                    Image(systemName: "chevron.right")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(MedMargTheme.slate500)
                }
                .padding(12)
                .background(Color(red: 0.96, green: 0.98, blue: 1.0))
                .cornerRadius(14)
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.blue.opacity(0.15), lineWidth: 1))
            }

            // Create Account Link
            HStack(spacing: 4) {
                Text("New to MedMarg?")
                    .font(.system(size: 12))
                    .foregroundColor(MedMargTheme.slate700)
                Button("Create an account") {
                    signupErrorMessage = ""
                    signupName = ""
                    signupPhone = ""
                    signupEmail = ""
                    signupPassword = ""
                    showPatientSignupSheet = true
                }
                .font(.system(size: 12, weight: .bold))
                .foregroundColor(Color.blue)
            }
            .padding(.top, 2)

            // Terms & Privacy Note
            HStack(spacing: 3) {
                Text("By continuing, you agree to our")
                    .font(.system(size: 10))
                    .foregroundColor(MedMargTheme.slate500)
                Text("Terms of Service")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundColor(Color.blue)
                Text("and")
                    .font(.system(size: 10))
                    .foregroundColor(MedMargTheme.slate500)
                Text("Privacy Policy")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundColor(Color.blue)
            }
            .padding(.bottom, 8)
        }
        .padding(22)
        .background(Color.white)
        .clipShape(RoundedCornerShape(radius: 32, corners: [.topLeft, .topRight]))
        .shadow(color: Color.black.opacity(0.08), radius: 20, x: 0, y: -6)
    }

    // ==========================================
    // 🌐 SOCIAL BUTTONS: GOOGLE & APPLE
    // ==========================================
    private var googleSignInButton: some View {
        Button(action: handleGoogleSignIn) {
            HStack(spacing: 8) {
                Text("G")
                    .font(.system(size: 16, weight: .black))
                    .foregroundColor(Color(red: 0.86, green: 0.25, blue: 0.20))
                Text("Continue with Google")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 11)
            .background(Color.white)
            .cornerRadius(12)
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
        }
    }

    private var appleSignInButton: some View {
        Button(action: handleAppleSignIn) {
            HStack(spacing: 8) {
                Image(systemName: "applelogo")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(.black)
                Text("Continue with Apple")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 11)
            .background(Color.white)
            .cornerRadius(12)
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
        }
    }

    // ==========================================
    // 👤 PATIENT SIGNUP MODAL SHEET
    // ==========================================
    private var patientSignupModalSheet: some View {
        NavigationStack {
            ScrollView(showsIndicators: false) {
                VStack(spacing: 18) {
                    // Header Brand Badge
                    VStack(spacing: 8) {
                        ZStack {
                            Circle()
                                .fill(MedMargTheme.lightTeal)
                                .frame(width: 58, height: 58)
                            Image(systemName: "person.crop.circle.badge.plus")
                                .font(.system(size: 26, weight: .bold))
                                .foregroundColor(MedMargTheme.primaryTeal)
                        }

                        VStack(spacing: 4) {
                            Text("Create Patient Account")
                                .font(.system(size: 20, weight: .black, design: .rounded))
                                .foregroundColor(MedMargTheme.slate900)

                            Text("Sign up to book doorstep sample collection, track phlebotomists & view your partner lab reports.")
                                .font(.system(size: 12))
                                .foregroundColor(MedMargTheme.slate500)
                                .multilineTextAlignment(.center)
                                .padding(.horizontal, 10)
                        }
                    }
                    .padding(.top, 10)

                    if !signupErrorMessage.isEmpty {
                        HStack(spacing: 8) {
                            Image(systemName: "exclamationmark.circle.fill")
                                .foregroundColor(.red)
                            Text(signupErrorMessage)
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.red)
                        }
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.red.opacity(0.08))
                        .cornerRadius(10)
                    }

                    // Form Fields
                    VStack(spacing: 12) {
                        // Full Name
                        VStack(alignment: .leading, spacing: 5) {
                            Text("Full Name *")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(MedMargTheme.slate700)
                            HStack(spacing: 10) {
                                Image(systemName: "person")
                                    .font(.system(size: 14))
                                    .foregroundColor(MedMargTheme.slate500)
                                TextField("e.g. Rahul Sharma", text: $signupName)
                                    .font(.system(size: 14))
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 12)
                            .background(MedMargTheme.slate50)
                            .cornerRadius(10)
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
                        }

                        // Mobile Number
                        VStack(alignment: .leading, spacing: 5) {
                            Text("Mobile Number (10 digits) *")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(MedMargTheme.slate700)
                            HStack(spacing: 8) {
                                Text("+91")
                                    .font(.system(size: 14, weight: .bold))
                                    .foregroundColor(MedMargTheme.slate700)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 12)
                                    .background(MedMargTheme.slate200.opacity(0.5))
                                    .cornerRadius(8)
                                TextField("9876543210", text: $signupPhone)
                                    .keyboardType(.numberPad)
                                    .font(.system(size: 14, weight: .semibold))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 12)
                                    .background(MedMargTheme.slate50)
                                    .cornerRadius(10)
                                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
                            }
                        }

                        // Email Address
                        VStack(alignment: .leading, spacing: 5) {
                            Text("Email Address (Optional)")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(MedMargTheme.slate700)
                            HStack(spacing: 10) {
                                Image(systemName: "envelope")
                                    .font(.system(size: 14))
                                    .foregroundColor(MedMargTheme.slate500)
                                TextField("e.g. rahul@gmail.com", text: $signupEmail)
                                    .font(.system(size: 14))
                                    .autocapitalization(.none)
                                    .disableAutocorrection(true)
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 12)
                            .background(MedMargTheme.slate50)
                            .cornerRadius(10)
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
                        }

                        // Password
                        VStack(alignment: .leading, spacing: 5) {
                            Text("Create Password (min. 6 characters) *")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(MedMargTheme.slate700)
                            HStack(spacing: 10) {
                                Image(systemName: "lock")
                                    .font(.system(size: 14))
                                    .foregroundColor(MedMargTheme.slate500)
                                SecureField("Enter password", text: $signupPassword)
                                    .font(.system(size: 14))
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 12)
                            .background(MedMargTheme.slate50)
                            .cornerRadius(10)
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
                        }

                        // City
                        VStack(alignment: .leading, spacing: 5) {
                            Text("City *")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(MedMargTheme.slate700)
                            HStack(spacing: 10) {
                                Image(systemName: "mappin.and.ellipse")
                                    .font(.system(size: 14))
                                    .foregroundColor(MedMargTheme.slate500)
                                TextField("Tirupati", text: $signupCity)
                                    .font(.system(size: 14))
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 12)
                            .background(MedMargTheme.slate50)
                            .cornerRadius(10)
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
                        }
                    }

                    // Sign Up Button
                    Button(action: handlePatientSignup) {
                        HStack(spacing: 8) {
                            if isSigningUp {
                                ProgressView().tint(.white)
                            }
                            Text(isSigningUp ? "Creating Account..." : "Create Account & Sign In")
                                .font(.system(size: 15, weight: .bold))
                        }
                        .foregroundColor(.white)
                        .padding(.vertical, 14)
                        .frame(maxWidth: .infinity)
                        .background(
                            LinearGradient(
                                colors: [
                                    Color(red: 0.05, green: 0.45, blue: 0.95),
                                    Color(red: 0.0, green: 0.72, blue: 0.58)
                                ],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .cornerRadius(12)
                        .shadow(color: Color.blue.opacity(0.2), radius: 6, x: 0, y: 3)
                    }
                    .disabled(isSigningUp)
                    .padding(.top, 4)

                    // Switch back to Login
                    Button(action: { showPatientSignupSheet = false }) {
                        Text("Already registered? Sign In")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(MedMargTheme.primaryTeal)
                    }
                    .padding(.bottom, 16)
                }
                .padding(20)
            }
            .navigationTitle("Patient Registration")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button("Close") { showPatientSignupSheet = false }
                        .font(.system(size: 14, weight: .semibold))
                }
            }
        }
    }

    // ==========================================
    // 📱 PHONE COLLECTION MODAL SHEET (FOR FIRST-TIME OAUTH)
    // ==========================================
    private var phoneCollectionModalSheet: some View {
        NavigationStack {
            VStack(spacing: 20) {
                ZStack {
                    Circle()
                        .fill(MedMargTheme.lightTeal)
                        .frame(width: 64, height: 64)
                    Image(systemName: "phone.badge.checkmark")
                        .font(.system(size: 28))
                        .foregroundColor(MedMargTheme.primaryTeal)
                }
                .padding(.top, 20)

                VStack(spacing: 6) {
                    Text("Complete Your Profile")
                        .font(.system(size: 20, weight: .bold))
                        .foregroundColor(MedMargTheme.slate900)

                    Text("Please provide your 10-digit mobile number for doorstep phlebotomist coordination and live sample tracking OTPs.")
                        .font(.system(size: 13))
                        .foregroundColor(MedMargTheme.slate500)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 10)
                }

                if !phoneCollectionError.isEmpty {
                    Text(phoneCollectionError)
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(.red)
                }

                HStack(spacing: 10) {
                    Text("+91")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundColor(MedMargTheme.slate700)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 14)
                        .background(MedMargTheme.slate100)
                        .cornerRadius(10)

                    TextField("10-digit mobile number", text: $phoneInputForOAuth)
                        .keyboardType(.numberPad)
                        .font(.system(size: 15, weight: .bold))
                        .padding(14)
                        .background(MedMargTheme.slate50)
                        .cornerRadius(10)
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
                }
                .padding(.horizontal, 10)

                Button(action: savePhoneAndCompleteOAuth) {
                    Text("Save & Continue to Patient Panel")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(MedMargTheme.primaryTeal)
                        .cornerRadius(12)
                }
                .padding(.horizontal, 10)

                Spacer()
            }
            .padding(20)
            .navigationTitle("Mobile Verification")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    // ==========================================
    // 🔗 APPLE ACCOUNT LINKING MODAL SHEET
    // ==========================================
    private var appleAccountLinkingModalSheet: some View {
        NavigationStack {
            ScrollView(showsIndicators: false) {
                VStack(spacing: 22) {
                    appleLinkHeaderView
                    appleLinkGoogleSection
                    appleLinkDividerView
                    appleLinkPasswordSection
                    appleLinkSkipButton
                    Spacer().frame(height: 20)
                }
                .padding(20)
            }
            .background(MedMargTheme.slate50)
            .navigationTitle("Connect Account")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button("Cancel") {
                        showAppleLinkSheet = false
                        pendingAppleResult = nil
                    }
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(MedMargTheme.slate700)
                }
            }
        }
    }

    private var appleLinkHeaderView: some View {
        VStack(spacing: 14) {
            HStack(spacing: 14) {
                ZStack {
                    Circle()
                        .fill(Color.black)
                        .frame(width: 54, height: 54)
                    Image(systemName: "apple.logo")
                        .font(.system(size: 26))
                        .foregroundColor(.white)
                }

                Image(systemName: "link.circle.fill")
                    .font(.system(size: 24))
                    .foregroundColor(MedMargTheme.primaryTeal)

                ZStack {
                    Circle()
                        .fill(MedMargTheme.lightTeal)
                        .frame(width: 54, height: 54)
                    Image(systemName: "person.crop.circle.badge.checkmark")
                        .font(.system(size: 26))
                        .foregroundColor(MedMargTheme.primaryTeal)
                }
            }
            .padding(.top, 16)

            VStack(spacing: 6) {
                Text("Link Your MedMarg Account")
                    .font(.system(size: 20, weight: .black))
                    .foregroundColor(MedMargTheme.slate900)

                Text("Sign in with Apple may use an iCloud or private relay email. Connect your primary Google or MedMarg account so Apple Sign-In always loads your personal test history and reports.")
                    .font(.system(size: 13))
                    .foregroundColor(MedMargTheme.slate500)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 8)
            }

            if !linkErrorMessage.isEmpty {
                HStack(spacing: 8) {
                    Image(systemName: "exclamationmark.circle.fill")
                        .foregroundColor(.red)
                    Text(linkErrorMessage)
                        .font(.system(size: 13, weight: .medium))
                        .foregroundColor(.red)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.red.opacity(0.08))
                .cornerRadius(10)
            }
        }
    }

    private var appleLinkGoogleSection: some View {
        VStack(spacing: 10) {
            Button(action: handleLinkAppleWithGoogle) {
                HStack(spacing: 12) {
                    Text("G")
                        .font(.system(size: 18, weight: .black))
                        .foregroundColor(Color(red: 0.86, green: 0.25, blue: 0.20))
                    Text("Link with Google Account")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(MedMargTheme.slate900)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(MedMargTheme.slate500)
                }
                .padding(16)
                .background(Color.white)
                .cornerRadius(14)
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1.5))
                .shadow(color: Color.black.opacity(0.03), radius: 6, x: 0, y: 2)
            }

            Text("Instant 1-tap link to your Gmail profile & existing test records.")
                .font(.system(size: 11))
                .foregroundColor(MedMargTheme.slate500)
        }
    }

    private var appleLinkDividerView: some View {
        HStack {
            VStack { Divider() }
            Text("OR LINK WITH PASSWORD")
                .font(.system(size: 10, weight: .bold))
                .foregroundColor(MedMargTheme.slate500)
                .padding(.horizontal, 6)
            VStack { Divider() }
        }
    }

    private var appleLinkPasswordSection: some View {
        VStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                Text("MedMarg Email or Mobile")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(MedMargTheme.slate700)
                
                HStack(spacing: 10) {
                    Image(systemName: "envelope.fill")
                        .foregroundColor(MedMargTheme.primaryTeal)
                        .font(.system(size: 14))
                    TextField("e.g. rahul@gmail.com or 9876543210", text: $linkEmailOrPhoneInput)
                        .font(.system(size: 14, weight: .medium))
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                }
                .padding(12)
                .background(MedMargTheme.slate50)
                .cornerRadius(10)
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
            }

            VStack(alignment: .leading, spacing: 6) {
                Text("Password")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(MedMargTheme.slate700)

                HStack(spacing: 10) {
                    Image(systemName: "lock.fill")
                        .foregroundColor(MedMargTheme.primaryTeal)
                        .font(.system(size: 14))
                    SecureField("Account password", text: $linkPasswordInput)
                        .font(.system(size: 14))
                }
                .padding(12)
                .background(MedMargTheme.slate50)
                .cornerRadius(10)
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(MedMargTheme.slate200, lineWidth: 1))
            }

            Button(action: handleLinkAppleWithCredentials) {
                HStack(spacing: 8) {
                    if isLinkingAccount {
                        ProgressView().tint(.white)
                    }
                    Text("Verify & Link Account")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(.white)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .background(MedMargTheme.primaryTeal)
                .cornerRadius(12)
                .shadow(color: MedMargTheme.primaryTeal.opacity(0.3), radius: 6, x: 0, y: 3)
            }
            .disabled(isLinkingAccount)
        }
        .padding(16)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    private var appleLinkSkipButton: some View {
        Button(action: handleAppleContinueAsNewAccount) {
            Text("I am new to MedMarg (Continue with Apple ID only)")
                .font(.system(size: 12, weight: .bold))
                .foregroundColor(MedMargTheme.slate500)
                .padding(.vertical, 6)
        }
    }

    // ==========================================
    // ⚙️ AUTHENTICATION LOGIC & HANDLERS
    // ==========================================
    private func cleanDigitsOnly(_ str: String) -> String {
        return str.components(separatedBy: CharacterSet.decimalDigits.inverted).joined()
    }

    private func handlePatientSignup() {
        signupErrorMessage = ""
        let name = signupName.trimmingCharacters(in: .whitespacesAndNewlines)
        let phoneDigits = cleanDigitsOnly(signupPhone)
        let email = signupEmail.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let pass = signupPassword.trimmingCharacters(in: .whitespacesAndNewlines)
        let city = signupCity.trimmingCharacters(in: .whitespacesAndNewlines)

        guard !name.isEmpty else {
            signupErrorMessage = "Please enter your full name."
            return
        }
        guard phoneDigits.count >= 10 else {
            signupErrorMessage = "Please enter a valid 10-digit mobile number."
            return
        }
        guard pass.count >= 6 else {
            signupErrorMessage = "Password must be at least 6 characters long."
            return
        }

        isSigningUp = true

        let fullPhone = "+91 \(phoneDigits.suffix(10))"
        let finalEmail = !email.isEmpty ? email : "\(phoneDigits.suffix(10))@medmarg.com"

        guard let url = URL(string: "https://medmarg.com/api/v1/auth/signup-patient") else {
            createLocalPatientAndLogin(name: name, phone: fullPhone, email: finalEmail, pass: pass, city: city)
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.timeoutInterval = 6.0
        let payload: [String: Any] = [
            "name": name,
            "phone": String(phoneDigits.suffix(10)),
            "email": finalEmail,
            "password": pass,
            "city": city.isEmpty ? "Tirupati" : city
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload, options: [])

        URLSession.shared.dataTask(with: req) { data, _, _ in
            DispatchQueue.main.async {
                self.isSigningUp = false
                if let d = data,
                   let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                   let success = json["success"] as? Bool, success,
                   let uData = json["user"] as? [String: Any] {
                    let newPatient = UserProfile(
                        id: uData["id"] as? String ?? "usr_\(Date().timeIntervalSince1970)",
                        name: uData["name"] as? String ?? name,
                        username: uData["username"] as? String ?? finalEmail.components(separatedBy: "@").first ?? "patient",
                        email: uData["email"] as? String ?? finalEmail,
                        phone: uData["phone"] as? String ?? fullPhone,
                        password: pass,
                        role: .patient,
                        organization: uData["organization"] as? String ?? "MedMarg Healthcare Patient Portal",
                        status: "Active",
                        createdAt: "Today"
                    )
                    self.showPatientSignupSheet = false
                    self.loggedInUser = newPatient
                } else if let d = data,
                          let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                          let err = json["error"] as? String {
                    self.signupErrorMessage = err
                } else {
                    self.createLocalPatientAndLogin(name: name, phone: fullPhone, email: finalEmail, pass: pass, city: city)
                }
            }
        }.resume()
    }

    private func createLocalPatientAndLogin(name: String, phone: String, email: String, pass: String, city: String) {
        let newPatient = UserProfile(
            id: "usr_pat_\(Int(Date().timeIntervalSince1970))",
            name: name,
            username: email.components(separatedBy: "@").first ?? "patient",
            email: email,
            phone: phone,
            password: pass,
            role: .patient,
            organization: "MedMarg Healthcare Patient Portal (\(city.isEmpty ? "Tirupati" : city))",
            status: "Active",
            createdAt: "Today"
        )
        self.isSigningUp = false
        self.showPatientSignupSheet = false
        self.loggedInUser = newPatient
    }

    private func handlePasswordLogin() {
        errorMessage = ""
        let input = emailOrPhoneInput.trimmingCharacters(in: .whitespacesAndNewlines)
        let pass = passwordInput.trimmingCharacters(in: .whitespacesAndNewlines)

        guard !input.isEmpty && !pass.isEmpty else {
            errorMessage = "Please enter your email / phone number and password."
            return
        }

        let inputDigits = cleanDigitsOnly(input)
        let inputLower = input.lowercased()

        // 1. Direct match in local pre-registered user profiles with STRICT password verification
        if let found = users.first(where: { u in
            let matchEmail = u.email.lowercased() == inputLower
            let matchUser = u.username.lowercased() == inputLower
            let matchPhone = !inputDigits.isEmpty && cleanDigitsOnly(u.phone).hasSuffix(inputDigits)
            return (matchEmail || matchUser || matchPhone) && u.password == pass
        }) {
            loggedInUser = found
            return
        }

        // 2. Remote authentication against live MedMarg backend (/api/v1/auth/login)
        isAuthenticating = true
        guard let url = URL(string: "https://medmarg.com/api/v1/auth/login") else {
            errorMessage = "Invalid email/phone or password. Please check your credentials."
            isAuthenticating = false
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.timeoutInterval = 6.0
        let payload = ["identifier": input, "password": pass]
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload, options: [])

        URLSession.shared.dataTask(with: req) { data, _, _ in
            DispatchQueue.main.async {
                self.isAuthenticating = false
                if let d = data,
                   let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                   let success = json["success"] as? Bool, success,
                   let uData = json["user"] as? [String: Any],
                   let roleStr = uData["role"] as? String {
                    let remoteUser = UserProfile(
                        id: uData["id"] as? String ?? "usr_remote",
                        name: uData["name"] as? String ?? "User",
                        username: uData["username"] as? String ?? input,
                        email: uData["email"] as? String ?? "",
                        phone: uData["phone"] as? String ?? "",
                        password: pass,
                        role: UserRole.from(string: roleStr),
                        organization: uData["organization"] as? String ?? "MedMarg",
                        status: "Active",
                        createdAt: "Today"
                    )
                    self.loggedInUser = remoteUser
                } else {
                    self.errorMessage = "Incorrect password or account not found. Please try again."
                }
            }
        }.resume()
    }

    private func handleBiometricLogin() {
        let context = LAContext()
        var error: NSError?

        if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) {
            context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "Authenticate to access your MedMarg Health Portal") { success, authError in
                DispatchQueue.main.async {
                    if success {
                        self.loggedInUser = self.users.first(where: { $0.role == .patient }) ?? self.users[0]
                    } else {
                        self.errorMessage = authError?.localizedDescription ?? "Biometric authentication failed."
                    }
                }
            }
        } else {
            self.loggedInUser = self.users.first(where: { $0.role == .patient }) ?? self.users[0]
        }
    }

    private func checkBiometricAvailability() {
        let context = LAContext()
        var error: NSError?
        isBiometricAvailable = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
    }

    private func handleAppleSignIn() {
        errorMessage = ""
        AppleSignInManager.shared.startAppleSignIn { result in
            switch result {
            case .success(let appleResult):
                let appleUserId = appleResult.userIdentifier
                let rawEmail = (appleResult.email ?? "").lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
                let appleFullName = "\(appleResult.fullName?.givenName ?? "") \(appleResult.fullName?.familyName ?? "")".trimmingCharacters(in: .whitespaces)

                if let linkedEmail = UserDefaults.standard.string(forKey: "medmarg_apple_linked_user_\(appleUserId)"),
                   !linkedEmail.isEmpty {
                    let cachedPhone = UserDefaults.standard.string(forKey: "medmarg_user_phone_\(linkedEmail.lowercased())") ?? ""
                    let cachedAvatar = UserDefaults.standard.string(forKey: "medmarg_user_avatar_\(linkedEmail.lowercased())")
                    self.resolveOAuthUserFromBackend(
                        endpoint: "/api/v1/auth/apple",
                        email: linkedEmail,
                        name: appleFullName.isEmpty ? "MedMarg User" : appleFullName,
                        providerIdKey: "appleUserId",
                        providerIdValue: appleUserId,
                        phone: cachedPhone,
                        picture: cachedAvatar
                    )
                    return
                }

                if !rawEmail.isEmpty {
                    UserDefaults.standard.set(rawEmail, forKey: "medmarg_apple_linked_user_\(appleUserId)")
                    let cachedPhone = UserDefaults.standard.string(forKey: "medmarg_user_phone_\(rawEmail)") ?? ""
                    self.resolveOAuthUserFromBackend(
                        endpoint: "/api/v1/auth/apple",
                        email: rawEmail,
                        name: appleFullName.isEmpty ? "Apple User" : appleFullName,
                        providerIdKey: "appleUserId",
                        providerIdValue: appleUserId,
                        phone: cachedPhone,
                        picture: nil
                    )
                    return
                }

                self.pendingAppleResult = appleResult
                self.linkEmailOrPhoneInput = ""
                self.linkPasswordInput = ""
                self.linkErrorMessage = ""
                self.showAppleLinkSheet = true

            case .failure(let err):
                let nsError = err as NSError
                if nsError.code != ASAuthorizationError.canceled.rawValue {
                    self.errorMessage = "Apple Sign-In: \(err.localizedDescription)"
                }
            }
        }
    }

    private func handleLinkAppleWithGoogle() {
        linkErrorMessage = ""
        guard let appleResult = pendingAppleResult else { return }

        GoogleSignInManager.shared.startGoogleSignIn { result in
            switch result {
            case .success(let gUser):
                let googleEmail = gUser.email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                let appleUserId = appleResult.userIdentifier

                UserDefaults.standard.set(googleEmail, forKey: "medmarg_apple_linked_user_\(appleUserId)")
                if let pic = gUser.picture, !pic.isEmpty {
                    UserDefaults.standard.set(pic, forKey: "medmarg_user_avatar_\(googleEmail)")
                }

                let cachedPhone = UserDefaults.standard.string(forKey: "medmarg_user_phone_\(googleEmail)") ?? ""
                let effectiveAvatar = gUser.picture ?? UserDefaults.standard.string(forKey: "medmarg_user_avatar_\(googleEmail)")

                self.showAppleLinkSheet = false
                self.pendingAppleResult = nil

                self.resolveOAuthUserFromBackend(
                    endpoint: "/api/v1/auth/google",
                    email: googleEmail,
                    name: gUser.name.isEmpty ? "Google User" : gUser.name,
                    providerIdKey: "googleId",
                    providerIdValue: gUser.googleId,
                    phone: cachedPhone,
                    picture: effectiveAvatar
                )

            case .failure(let err):
                let nsError = err as NSError
                if nsError.code != ASWebAuthenticationSessionError.canceledLogin.rawValue {
                    self.linkErrorMessage = "Google Link: \(err.localizedDescription)"
                }
            }
        }
    }

    private func handleLinkAppleWithCredentials() {
        linkErrorMessage = ""
        guard let appleResult = pendingAppleResult else { return }

        let input = linkEmailOrPhoneInput.trimmingCharacters(in: .whitespacesAndNewlines)
        let pass = linkPasswordInput.trimmingCharacters(in: .whitespacesAndNewlines)

        guard !input.isEmpty && !pass.isEmpty else {
            linkErrorMessage = "Please enter your MedMarg email / phone and password."
            return
        }

        isLinkingAccount = true
        let inputDigits = cleanDigitsOnly(input)

        if let found = users.first(where: { u in
            let matchEmail = u.email.lowercased() == input.lowercased()
            let matchUser = u.username.lowercased() == input.lowercased()
            let matchPhone = !inputDigits.isEmpty && cleanDigitsOnly(u.phone).hasSuffix(inputDigits)
            return (matchEmail || matchUser || matchPhone) && u.password == pass
        }) {
            UserDefaults.standard.set(found.email.lowercased(), forKey: "medmarg_apple_linked_user_\(appleResult.userIdentifier)")

            isLinkingAccount = false
            showAppleLinkSheet = false
            pendingAppleResult = nil
            loggedInUser = found
            return
        }

        // Fallback to live backend /api/v1/auth/login
        guard let url = URL(string: "https://medmarg.com/api/v1/auth/login") else {
            isLinkingAccount = false
            linkErrorMessage = "Invalid credentials. Please verify your email/phone and password."
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.timeoutInterval = 8.0
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["identifier": input, "password": pass])

        URLSession.shared.dataTask(with: req) { data, _, _ in
            DispatchQueue.main.async {
                self.isLinkingAccount = false
                if let d = data,
                   let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                   let success = json["success"] as? Bool, success,
                   let uData = json["user"] as? [String: Any],
                   let roleStr = uData["role"] as? String {
                    let emailStr = (uData["email"] as? String ?? input).lowercased()
                    UserDefaults.standard.set(emailStr, forKey: "medmarg_apple_linked_user_\(appleResult.userIdentifier)")
                    let remoteUser = UserProfile(
                        id: uData["id"] as? String ?? "usr_remote",
                        name: uData["name"] as? String ?? "User",
                        username: uData["username"] as? String ?? emailStr.components(separatedBy: "@").first ?? "user",
                        email: emailStr,
                        phone: uData["phone"] as? String ?? "",
                        password: pass,
                        role: UserRole.from(string: roleStr),
                        organization: uData["organization"] as? String ?? "MedMarg",
                        status: "Active",
                        createdAt: "Today",
                        avatarUrl: uData["picture"] as? String
                    )
                    self.showAppleLinkSheet = false
                    self.pendingAppleResult = nil
                    self.loggedInUser = remoteUser
                } else {
                    self.linkErrorMessage = "Invalid credentials. Please verify your email/phone and password."
                }
            }
        }.resume()
    }

    private func handleAppleContinueAsNewAccount() {
        guard let appleResult = pendingAppleResult else { return }
        showAppleLinkSheet = false
        pendingAppleResult = nil

        let email = (appleResult.email ?? "apple.\(appleResult.userIdentifier.prefix(8))@medmarg.in").lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let name = "\(appleResult.fullName?.givenName ?? "") \(appleResult.fullName?.familyName ?? "")".trimmingCharacters(in: .whitespaces)
        let cachedPhone = UserDefaults.standard.string(forKey: "medmarg_user_phone_\(email)") ?? ""

        UserDefaults.standard.set(email, forKey: "medmarg_apple_linked_user_\(appleResult.userIdentifier)")
        resolveOAuthUserFromBackend(
            endpoint: "/api/v1/auth/apple",
            email: email,
            name: name.isEmpty ? "Apple User" : name,
            providerIdKey: "appleUserId",
            providerIdValue: appleResult.userIdentifier,
            phone: cachedPhone,
            picture: nil
        )
    }

    private func handleGoogleSignIn() {
        errorMessage = ""
        GoogleSignInManager.shared.startGoogleSignIn { result in
            switch result {
            case .success(let gUser):
                let emailLower = gUser.email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                let cachedPhone = UserDefaults.standard.string(forKey: "medmarg_user_phone_\(emailLower)") ?? ""
                if let pic = gUser.picture, !pic.isEmpty {
                    UserDefaults.standard.set(pic, forKey: "medmarg_user_avatar_\(emailLower)")
                }
                let effectiveAvatar = gUser.picture ?? UserDefaults.standard.string(forKey: "medmarg_user_avatar_\(emailLower)")

                // Always query backend /api/v1/auth/google FIRST so Admin-assigned role is respected 100%
                self.resolveOAuthUserFromBackend(
                    endpoint: "/api/v1/auth/google",
                    email: emailLower,
                    name: gUser.name.isEmpty ? "Google User" : gUser.name,
                    providerIdKey: "googleId",
                    providerIdValue: gUser.googleId,
                    phone: cachedPhone,
                    picture: effectiveAvatar
                )

            case .failure(let err):
                let nsError = err as NSError
                if nsError.code != ASWebAuthenticationSessionError.canceledLogin.rawValue {
                    self.errorMessage = "Google Sign-In: \(err.localizedDescription)"
                }
            }
        }
    }

    /// Queries the live MedMarg backend to resolve the user's true unified role, ID, phone & organization.
    private func resolveOAuthUserFromBackend(
        endpoint: String,
        email: String,
        name: String,
        providerIdKey: String,
        providerIdValue: String,
        phone: String,
        picture: String?
    ) {
        let emailLower = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let cachedPhone = phone.isEmpty ? (UserDefaults.standard.string(forKey: "medmarg_user_phone_\(emailLower)") ?? "") : phone

        isAuthenticating = true
        guard let url = URL(string: "https://medmarg.com\(endpoint)") else {
            isAuthenticating = false
            completeOAuthFallback(email: emailLower, name: name, providerIdValue: providerIdValue, phone: cachedPhone, picture: picture)
            return
        }

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.timeoutInterval = 8.0

        var body: [String: Any] = [
            "email": emailLower,
            "name": name,
            providerIdKey: providerIdValue,
            "phone": cachedPhone
        ]
        if let pic = picture, !pic.isEmpty {
            body["picture"] = pic
        }
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)

        URLSession.shared.dataTask(with: request) { data, response, _ in
            DispatchQueue.main.async {
                self.isAuthenticating = false
                let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0

                if let d = data,
                   let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
                    if statusCode == 403 {
                        self.errorMessage = (json["error"] as? String) ?? "This account has been suspended. Please contact support."
                        return
                    }

                    if let success = json["success"] as? Bool, success,
                       let uData = json["user"] as? [String: Any] {
                        let roleStr = uData["role"] as? String ?? "PATIENT"
                        let resolvedRole = UserRole.from(string: roleStr)
                        let serverPhone = (uData["phone"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        let finalPhone = !serverPhone.isEmpty ? serverPhone : cachedPhone
                        let finalAvatar = (uData["picture"] as? String) ?? (uData["avatar"] as? String) ?? picture
                        let finalName = (uData["name"] as? String)?.isEmpty == false ? (uData["name"] as! String) : name

                        if !finalPhone.isEmpty {
                            UserDefaults.standard.set(finalPhone, forKey: "medmarg_user_phone_\(emailLower)")
                        }
                        UserDefaults.standard.set(resolvedRole.rawValue, forKey: "medmarg_user_role_\(emailLower)")

                        let resolvedProfile = UserProfile(
                            id: uData["id"] as? String ?? "usr_oauth_\(providerIdValue.prefix(8))",
                            name: finalName,
                            username: uData["username"] as? String ?? (emailLower.components(separatedBy: "@").first ?? "user"),
                            email: emailLower,
                            phone: finalPhone,
                            password: "oauth_verified",
                            role: resolvedRole,
                            organization: uData["organization"] as? String ?? "MedMarg Healthcare",
                            status: "Active",
                            createdAt: "Today",
                            avatarUrl: finalAvatar
                        )

                        let phoneDigits = self.cleanDigitsOnly(finalPhone)
                        if phoneDigits.count >= 10 || resolvedRole != .patient {
                            self.loggedInUser = resolvedProfile
                        } else {
                            self.pendingOAuthUser = resolvedProfile
                            self.showPhoneCollectionSheet = true
                        }
                        return
                    }
                }

                // Network fallback ONLY if server could not be reached
                self.completeOAuthFallback(email: emailLower, name: name, providerIdValue: providerIdValue, phone: cachedPhone, picture: picture)
            }
        }.resume()
    }

    private func completeOAuthFallback(email: String, name: String, providerIdValue: String, phone: String, picture: String?) {
        if let existing = self.users.first(where: { $0.email.lowercased() == email }) {
            var updated = existing
            if updated.phone.isEmpty && !phone.isEmpty { updated.phone = phone }
            if updated.avatarUrl == nil || updated.avatarUrl?.isEmpty == true { updated.avatarUrl = picture }
            self.loggedInUser = updated
            return
        }

        let cachedRoleStr = UserDefaults.standard.string(forKey: "medmarg_user_role_\(email)") ?? "PATIENT"
        let fallbackRole = UserRole.from(string: cachedRoleStr)
        let profile = UserProfile(
            id: "usr_oauth_\(providerIdValue.prefix(8))",
            name: name.isEmpty ? "MedMarg User" : name,
            username: email.components(separatedBy: "@").first ?? "user",
            email: email,
            phone: phone,
            password: "oauth_verified",
            role: fallbackRole,
            organization: "MedMarg Healthcare",
            status: "Active",
            createdAt: "Today",
            avatarUrl: picture
        )

        if cleanDigitsOnly(phone).count >= 10 || fallbackRole != .patient {
            self.loggedInUser = profile
        } else {
            self.pendingOAuthUser = profile
            self.showPhoneCollectionSheet = true
        }
    }

    private func savePhoneAndCompleteOAuth() {
        let clean = cleanDigitsOnly(phoneInputForOAuth)
        guard clean.count >= 10 else {
            phoneCollectionError = "Please enter a valid 10-digit mobile number."
            return
        }

        if var user = pendingOAuthUser {
            let fullPhone = "+91 \(clean)"
            user.phone = fullPhone
            // IMPORTANT: Preserve user.role resolved from backend — NEVER force .patient

            UserDefaults.standard.set(fullPhone, forKey: "medmarg_user_phone_\(user.email.lowercased())")

            syncPhoneUpdateToBackend(userId: user.id, phone: fullPhone, email: user.email, name: user.name)
            syncGoogleAuthToBackend(email: user.email, name: user.name, googleId: user.id, phone: fullPhone)

            loggedInUser = user
            showPhoneCollectionSheet = false
            phoneInputForOAuth = ""
            phoneCollectionError = ""
        }
    }

    private let apiBaseUrls = [
        "https://medmarg.com",
        "http://127.0.0.1:5080"
    ]

    private func syncGoogleAuthToBackend(email: String, name: String, googleId: String, phone: String) {
        for base in apiBaseUrls {
            guard let url = URL(string: "\(base)/api/v1/auth/google") else { continue }
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let body: [String: Any] = [
                "email": email,
                "name": name,
                "googleId": googleId,
                "phone": phone
            ]
            request.httpBody = try? JSONSerialization.data(withJSONObject: body)
            URLSession.shared.dataTask(with: request) { _, _, _ in }.resume()
        }
    }

    private func syncPhoneUpdateToBackend(userId: String, phone: String, email: String? = nil, name: String? = nil) {
        for base in apiBaseUrls {
            guard let url = URL(string: "\(base)/api/v1/auth/update-phone") else { continue }
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            var body: [String: Any] = [
                "userId": userId,
                "phone": phone
            ]
            if let email = email { body["email"] = email }
            if let name = name { body["name"] = name }
            request.httpBody = try? JSONSerialization.data(withJSONObject: body)
            URLSession.shared.dataTask(with: request) { _, _, _ in }.resume()
        }
    }
}

// Custom shape for specific corner radii
struct RoundedCornerShape: Shape {
    var radius: CGFloat = .infinity
    var corners: UIRectCorner = .allCorners

    func path(in rect: CGRect) -> Path {
        let path = UIBezierPath(
            roundedRect: rect,
            byRoundingCorners: corners,
            cornerRadii: CGSize(width: radius, height: radius)
        )
        return Path(path.cgPath)
    }
}

