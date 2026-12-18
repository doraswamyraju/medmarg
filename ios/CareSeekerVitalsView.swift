import SwiftUI
import HealthKit

// =========================================================================
// 🫀 PERSONAL APPLE HEALTH METRICS VIEW (LIVE DATA ONLY)
// Strictly displays user-authorized records from Apple Health.
// Zero mock defaults, zero predictions, zero diagnostic interpretations.
// =========================================================================

@MainActor
struct CareSeekerVitalsView: View {
    @ObservedObject var healthKit = HealthKitManager.shared
    @Binding var selectedTab: Int
    let onAddToCart: (CatalogItem) -> Void

    @State private var showManualLogSheet: Bool = false
    @State private var isPulseAnimating: Bool = false
    @State private var activeDetailProfile: VitalDetailProfile? = nil

    init(
        selectedTab: Binding<Int>,
        onAddToCart: @escaping (CatalogItem) -> Void = { _ in }
    ) {
        self._selectedTab = selectedTab
        self.onAddToCart = onAddToCart
    }

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 20) {

                // 1. Apple Health Connection Header Banner
                appleHealthHeaderBanner

                // 2. Apple Health Pre-Permission Info Card (when not yet enabled)
                if !healthKit.isAuthorized {
                    connectWatchHeroBanner
                } else {
                    if !healthKit.hasAnySyncedData && !healthKit.isSyncing {
                        noAppleHealthRecordsBanner
                    }

                    // 3. Primary Metrics 2x2 Grid (Shown ONLY after Apple Health consent)
                    primaryVitalsGrid

                    // 4. Activity, Sleep & Body Temperature
                    activityAndRecoverySection

                    // 5. Log Record to Apple Health
                    if healthKit.isHealthDataAvailable {
                        manualLogActionBar
                    }
                }

                // 6. Medical Disclaimer
                medicalDisclaimerBanner

                Spacer().frame(height: 30)
            }
            .padding(.horizontal, 16)
            .padding(.top, 16)
        }
        .background(MedMargTheme.slate50)
        .sheet(isPresented: $showManualLogSheet) {
            ManualVitalEntrySheet(healthKit: healthKit)
        }
        .sheet(item: $activeDetailProfile) { profile in
            VitalDetailHistorySheet(
                vitalKey: profile.id,
                profile: profile,
                healthKit: healthKit,
                onAddToCart: onAddToCart
            )
        }
        .onAppear {
            isPulseAnimating = true
            if healthKit.isAuthorized {
                healthKit.fetchAllVitalsFromAppleHealth()
            }
        }
    }

    // ==========================================
    // 🩺 1. APPLE HEALTH HEADER BANNER
    // ==========================================
    private var appleHealthHeaderBanner: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Image(systemName: "heart.fill")
                            .foregroundColor(.red)
                            .scaleEffect(isPulseAnimating ? 1.12 : 1.0)
                            .animation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true), value: isPulseAnimating)

                        Text("APPLE HEALTH")
                            .font(.system(size: 11, weight: .black))
                            .foregroundColor(MedMargTheme.emeraldLight)
                            .tracking(1.0)
                    }

                    Text("Personal Health Data")
                        .font(.system(size: 22, weight: .bold))
                        .foregroundColor(.white)

                    Text("Displays your recorded wellness metrics from Apple Health when permission is enabled.")
                        .font(.system(size: 12))
                        .foregroundColor(MedMargTheme.lightTeal)
                }

                Spacer()

                // Refresh button (shown only after Apple Health permission is enabled)
                if healthKit.isAuthorized {
                    Button(action: {
                        healthKit.fetchAllVitalsFromAppleHealth()
                    }) {
                        VStack(spacing: 4) {
                            ZStack {
                                Circle()
                                    .fill(Color.white.opacity(0.15))
                                    .frame(width: 44, height: 44)

                                if healthKit.isSyncing {
                                    ProgressView()
                                        .progressViewStyle(CircularProgressViewStyle(tint: .white))
                                } else {
                                    Image(systemName: "arrow.triangle.2.circlepath")
                                        .font(.system(size: 18, weight: .bold))
                                        .foregroundColor(MedMargTheme.amberGold)
                                }
                            }

                            Text(healthKit.isSyncing ? "Syncing..." : "Refresh")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(.white)
                        }
                    }
                }
            }

            Divider().background(Color.white.opacity(0.2))

            // Sync Status
            HStack {
                HStack(spacing: 6) {
                    Circle()
                        .fill(healthKit.isAuthorized ? Color.green : Color.orange)
                        .frame(width: 8, height: 8)
                    Text(healthKit.isAuthorized ? "Apple Health Enabled" : "Apple Health Not Enabled")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.white)
                }

                Spacer()

                if let lastSync = healthKit.lastSyncDate {
                    Text("Updated \(lastSync, style: .time)")
                        .font(.system(size: 10, weight: .medium))
                        .foregroundColor(MedMargTheme.lightTeal)
                }
            }
        }
        .padding(18)
        .background(
            LinearGradient(
                colors: [MedMargTheme.darkTeal, MedMargTheme.primaryTeal, Color(red: 0.0, green: 0.45, blue: 0.48)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        )
        .cornerRadius(20)
        .shadow(color: MedMargTheme.darkTeal.opacity(0.35), radius: 10, x: 0, y: 5)
    }

    // ==========================================
    // ⌚️ APPLE HEALTH PERMISSION INFORMATION CARD
    // Compliant with Apple Guideline 5.1.1(iv): neutral explanation + "Continue" CTA + Settings link
    // ==========================================
    private var connectWatchHeroBanner: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(MedMargTheme.primaryTeal.opacity(0.12))
                        .frame(width: 44, height: 44)

                    Image(systemName: "heart.text.square")
                        .font(.system(size: 22))
                        .foregroundColor(MedMargTheme.primaryTeal)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text("Apple Health Integration")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(MedMargTheme.slate900)

                    Text("MedMarg can read your recorded wellness measurements from Apple Health so you can review them in one place. Only data stored in Apple Health is displayed.")
                        .font(.system(size: 11))
                        .foregroundColor(MedMargTheme.slate600)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            HStack(spacing: 10) {
                Button(action: {
                    healthKit.requestAuthorization { success in
                        if success {
                            healthKit.fetchAllVitalsFromAppleHealth()
                        }
                    }
                }) {
                    Text("Continue")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(MedMargTheme.primaryTeal)
                        .cornerRadius(10)
                }

                Button(action: {
                    if let settingsURL = URL(string: UIApplication.openSettingsURLString) {
                        UIApplication.shared.open(settingsURL)
                    }
                }) {
                    Text("Open Settings")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(MedMargTheme.slate700)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(MedMargTheme.slate100)
                        .cornerRadius(10)
                }
            }
        }
        .padding(14)
        .background(Color.white)
        .cornerRadius(16)
        .overlay(
            RoundedRectangle(cornerRadius: 16)
                .stroke(MedMargTheme.slate200, lineWidth: 1)
        )
        .shadow(color: Color.black.opacity(0.04), radius: 6, x: 0, y: 3)
    }

    // ==========================================
    // 📭 EMPTY STATE WHEN CONNECTED BUT NO SAMPLES
    // ==========================================
    private var noAppleHealthRecordsBanner: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "info.circle.fill")
                .font(.system(size: 18))
                .foregroundColor(MedMargTheme.primaryTeal)
                .padding(.top, 2)

            VStack(alignment: .leading, spacing: 3) {
                Text("No Apple Health Data Recorded Yet")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)

                Text("Apple Health is connected, but no readings were found on this device. Readings recorded in the Apple Health app or synced from your paired Apple Watch will appear here automatically.")
                    .font(.system(size: 11))
                    .foregroundColor(MedMargTheme.slate600)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Spacer()
        }
        .padding(14)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // ⚠️ MEDICAL DISCLAIMER
    // ==========================================
    private var medicalDisclaimerBanner: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "cross.case.fill")
                .font(.system(size: 18))
                .foregroundColor(MedMargTheme.primaryTeal)
                .padding(.top, 2)

            VStack(alignment: .leading, spacing: 4) {
                Text("Disclaimer")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)

                Text("Metrics displayed here are read directly from Apple Health for personal wellness tracking only. MedMarg does not measure, predict, diagnose, or offer medical advice or treatment. Always consult a qualified physician or healthcare provider before making any medical decisions.")
                    .font(.system(size: 11))
                    .foregroundColor(MedMargTheme.slate600)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
        }
        .padding(14)
        .background(Color.white)
        .cornerRadius(14)
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(MedMargTheme.primaryTeal.opacity(0.3), lineWidth: 1)
        )
        .shadow(color: Color.black.opacity(0.03), radius: 6, x: 0, y: 2)
    }

    // ==========================================
    // 🫀 PRIMARY APPLE HEALTH METRICS GRID
    // ==========================================
    private var primaryVitalsGrid: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Apple Health Metrics")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)
                Spacer()
                Text("Tap card for History ➔")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(MedMargTheme.primaryTeal)
            }

            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {

                // Card 1: Heart Rate
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "HEART_RATE",
                        title: "Heart Rate",
                        icon: "heart.fill",
                        iconColor: .red,
                        unit: "BPM",
                        description: "Heart rate records synced directly from Apple Health."
                    )
                }) {
                    VitalMetricCard(
                        icon: "heart.fill",
                        iconColor: .red,
                        bgColor: Color.red.opacity(0.08),
                        title: "Heart Rate",
                        value: healthKit.heartRate.map { "\(Int($0))" } ?? "--",
                        unit: "BPM",
                        subtitle: healthKit.restingHeartRate.map { "Resting: \(Int($0)) BPM" } ?? "Apple Health",
                        statusText: healthKit.heartRate != nil ? "Synced" : (healthKit.isAuthorized ? "No Data" : "Not Linked"),
                        statusColor: healthKit.heartRate != nil ? MedMargTheme.primaryTeal : MedMargTheme.slate500
                    )
                }

                // Card 2: Blood Oxygen SpO2
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "SPO2",
                        title: "Blood Oxygen (SpO2)",
                        icon: "lungs.fill",
                        iconColor: .blue,
                        unit: "%",
                        description: "Blood oxygen saturation records synced directly from Apple Health."
                    )
                }) {
                    VitalMetricCard(
                        icon: "lungs.fill",
                        iconColor: .blue,
                        bgColor: Color.blue.opacity(0.08),
                        title: "Blood Oxygen (SpO2)",
                        value: healthKit.bloodOxygen.map { String(format: "%.1f", $0) } ?? "--",
                        unit: "%",
                        subtitle: "Apple Health",
                        statusText: healthKit.bloodOxygen != nil ? "Synced" : (healthKit.isAuthorized ? "No Data" : "Not Linked"),
                        statusColor: healthKit.bloodOxygen != nil ? MedMargTheme.primaryTeal : MedMargTheme.slate500
                    )
                }

                // Card 3: Blood Pressure
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "BP",
                        title: "Blood Pressure",
                        icon: "waveform.path.ecg",
                        iconColor: MedMargTheme.primaryTeal,
                        unit: "mmHg",
                        description: "Blood pressure readings synced directly from Apple Health."
                    )
                }) {
                    let bpValue: String = {
                        if let sys = healthKit.systolicBP, let dia = healthKit.diastolicBP {
                            return "\(Int(sys))/\(Int(dia))"
                        }
                        return "--"
                    }()
                    VitalMetricCard(
                        icon: "waveform.path.ecg",
                        iconColor: MedMargTheme.primaryTeal,
                        bgColor: MedMargTheme.lightTeal,
                        title: "Blood Pressure",
                        value: bpValue,
                        unit: "mmHg",
                        subtitle: "Apple Health",
                        statusText: bpValue != "--" ? "Synced" : (healthKit.isAuthorized ? "No Data" : "Not Linked"),
                        statusColor: bpValue != "--" ? MedMargTheme.primaryTeal : MedMargTheme.slate500
                    )
                }

                // Card 4: Blood Glucose
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "GLUCOSE",
                        title: "Blood Glucose",
                        icon: "drop.fill",
                        iconColor: .purple,
                        unit: "mg/dL",
                        description: "Blood glucose records synced directly from Apple Health."
                    )
                }) {
                    VitalMetricCard(
                        icon: "drop.fill",
                        iconColor: .purple,
                        bgColor: Color.purple.opacity(0.08),
                        title: "Blood Glucose",
                        value: healthKit.bloodGlucose.map { "\(Int($0))" } ?? "--",
                        unit: "mg/dL",
                        subtitle: "Apple Health",
                        statusText: healthKit.bloodGlucose != nil ? "Synced" : (healthKit.isAuthorized ? "No Data" : "Not Linked"),
                        statusColor: healthKit.bloodGlucose != nil ? MedMargTheme.primaryTeal : MedMargTheme.slate500
                    )
                }
            }
        }
    }

    // ==========================================
    // 🏃 ACTIVITY, SLEEP & TEMPERATURE SECTION
    // ==========================================
    private var activityAndRecoverySection: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Activity, Sleep & Temperature")
                .font(.system(size: 16, weight: .bold))
                .foregroundColor(MedMargTheme.slate900)

            HStack(spacing: 12) {
                // Steps
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "STEPS",
                        title: "Daily Steps",
                        icon: "figure.walk",
                        iconColor: .orange,
                        unit: "steps",
                        description: "Daily step count recorded in Apple Health."
                    )
                }) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Image(systemName: "figure.walk")
                                .foregroundColor(.orange)
                            Text("Steps")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(MedMargTheme.slate500)
                        }
                        Text(healthKit.stepCount.map { "\($0)" } ?? "--")
                            .font(.system(size: 20, weight: .black))
                            .foregroundColor(MedMargTheme.slate900)
                        Text(healthKit.activeCalories.map { "\(Int($0)) kcal" } ?? "Apple Health")
                            .font(.system(size: 10))
                            .foregroundColor(MedMargTheme.slate500)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.white)
                    .cornerRadius(14)
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1))
                }

                // Temperature
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "TEMP",
                        title: "Body Temperature",
                        icon: "thermometer.medium",
                        iconColor: .pink,
                        unit: "°F",
                        description: "Body temperature entries synced from Apple Health."
                    )
                }) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Image(systemName: "thermometer.medium")
                                .foregroundColor(.pink)
                            Text("Temp")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(MedMargTheme.slate500)
                        }
                        Text(healthKit.bodyTemperature.map { "\(String(format: "%.1f", $0))°F" } ?? "--")
                            .font(.system(size: 20, weight: .black))
                            .foregroundColor(MedMargTheme.slate900)
                        Text("Apple Health")
                            .font(.system(size: 10))
                            .foregroundColor(MedMargTheme.slate500)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.white)
                    .cornerRadius(14)
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1))
                }

                // Sleep
                Button(action: {
                    activeDetailProfile = VitalDetailProfile(
                        id: "SLEEP",
                        title: "Sleep",
                        icon: "bed.double.fill",
                        iconColor: .indigo,
                        unit: "hrs",
                        description: "Sleep duration recorded in Apple Health."
                    )
                }) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Image(systemName: "bed.double.fill")
                                .foregroundColor(.indigo)
                            Text("Sleep")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(MedMargTheme.slate500)
                        }
                        Text(healthKit.sleepHours.map { "\(String(format: "%.1f", $0))h" } ?? "--")
                            .font(.system(size: 20, weight: .black))
                            .foregroundColor(MedMargTheme.slate900)
                        Text("Apple Health")
                            .font(.system(size: 10))
                            .foregroundColor(MedMargTheme.slate500)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.white)
                    .cornerRadius(14)
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.slate200, lineWidth: 1))
                }
            }
        }
    }

    // ==========================================
    // ✍️ MANUAL APPLE HEALTH ENTRY BUTTON
    // ==========================================
    private var manualLogActionBar: some View {
        Button(action: { showManualLogSheet = true }) {
            HStack(spacing: 8) {
                Image(systemName: "plus.circle.fill")
                    .font(.system(size: 16, weight: .bold))
                Text("Add Record to Apple Health")
                    .font(.system(size: 13, weight: .bold))
            }
            .foregroundColor(MedMargTheme.primaryTeal)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(MedMargTheme.lightTeal)
            .cornerRadius(14)
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(MedMargTheme.primaryTeal.opacity(0.3), lineWidth: 1.5))
        }
    }
}

// =========================================================================
// 🎛️ REUSABLE VITAL METRIC CARD
// =========================================================================
struct VitalMetricCard: View {
    let icon: String
    let iconColor: Color
    let bgColor: Color
    let title: String
    let value: String
    let unit: String
    let subtitle: String
    let statusText: String
    let statusColor: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                ZStack {
                    Circle()
                        .fill(bgColor)
                        .frame(width: 36, height: 36)
                    Image(systemName: icon)
                        .font(.system(size: 16))
                        .foregroundColor(iconColor)
                }

                Spacer()

                Text(statusText)
                    .font(.system(size: 9, weight: .bold))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(statusColor.opacity(0.12))
                    .foregroundColor(statusColor)
                    .cornerRadius(6)
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundColor(MedMargTheme.slate500)

                HStack(alignment: .lastTextBaseline, spacing: 4) {
                    Text(value)
                        .font(.system(size: 24, weight: .black, design: .rounded))
                        .foregroundColor(MedMargTheme.slate900)

                    Text(unit)
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(MedMargTheme.slate500)
                }

                Text(subtitle)
                    .font(.system(size: 10))
                    .foregroundColor(MedMargTheme.slate500)
            }
        }
        .padding(14)
        .background(Color.white)
        .cornerRadius(18)
        .shadow(color: Color.black.opacity(0.03), radius: 6, x: 0, y: 3)
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(MedMargTheme.slate200, lineWidth: 1))
    }
}

// =========================================================================
// ✍️ MANUAL ENTRY SHEET (WRITES DIRECTLY TO APPLE HEALTH)
// =========================================================================
struct ManualVitalEntrySheet: View {
    @ObservedObject var healthKit: HealthKitManager
    @Environment(\.presentationMode) var presentationMode

    @State private var systolicInput: String = ""
    @State private var diastolicInput: String = ""
    @State private var pulseInput: String = ""
    @State private var glucoseInput: String = ""
    @State private var spo2Input: String = ""
    @State private var tempInput: String = ""
    @State private var isSaving: Bool = false
    @State private var statusMessage: String? = nil

    var body: some View {
        NavigationView {
            Form {
                Section(header: Text("Blood Pressure (mmHg)")) {
                    HStack {
                        Text("Systolic")
                        Spacer()
                        TextField("Enter value", text: $systolicInput)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                    }
                    HStack {
                        Text("Diastolic")
                        Spacer()
                        TextField("Enter value", text: $diastolicInput)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                    }
                }

                Section(header: Text("Pulse & Oxygen")) {
                    HStack {
                        Text("Heart Rate (BPM)")
                        Spacer()
                        TextField("Enter value", text: $pulseInput)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                    }
                    HStack {
                        Text("SpO2 (%)")
                        Spacer()
                        TextField("Enter value", text: $spo2Input)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                    }
                }

                Section(header: Text("Blood Glucose & Temperature")) {
                    HStack {
                        Text("Blood Glucose (mg/dL)")
                        Spacer()
                        TextField("Enter value", text: $glucoseInput)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                    }
                    HStack {
                        Text("Body Temperature (°F)")
                        Spacer()
                        TextField("Enter value", text: $tempInput)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                    }
                }

                if let msg = statusMessage {
                    Section {
                        Text(msg)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(MedMargTheme.primaryTeal)
                    }
                }

                Section {
                    Button(action: saveReadings) {
                        HStack {
                            Spacer()
                            if isSaving {
                                ProgressView()
                            } else {
                                Text("Save to Apple Health")
                                    .font(.system(size: 15, weight: .bold))
                                    .foregroundColor(MedMargTheme.primaryTeal)
                            }
                            Spacer()
                        }
                    }
                    .disabled(isSaving)
                }
            }
            .navigationTitle("Add Apple Health Record")
            .navigationBarItems(trailing: Button("Close") {
                presentationMode.wrappedValue.dismiss()
            })
        }
    }

    private func saveReadings() {
        let group = DispatchGroup()
        var enteredAny = false

        let performSave = {
            if let sys = Double(systolicInput), sys > 0 {
                enteredAny = true
                group.enter()
                healthKit.logManualReading(type: .bloodPressureSystolic, value: sys, unit: .millimeterOfMercury()) { _ in group.leave() }
            }
            if let dia = Double(diastolicInput), dia > 0 {
                enteredAny = true
                group.enter()
                healthKit.logManualReading(type: .bloodPressureDiastolic, value: dia, unit: .millimeterOfMercury()) { _ in group.leave() }
            }
            if let pulse = Double(pulseInput), pulse > 0 {
                enteredAny = true
                group.enter()
                healthKit.logManualReading(type: .heartRate, value: pulse, unit: HKUnit.count().unitDivided(by: .minute())) { _ in group.leave() }
            }
            if let gluc = Double(glucoseInput), gluc > 0 {
                enteredAny = true
                group.enter()
                healthKit.logManualReading(type: .bloodGlucose, value: gluc, unit: HKUnit(from: "mg/dL")) { _ in group.leave() }
            }
            if let sp = Double(spo2Input), sp > 0 {
                enteredAny = true
                group.enter()
                healthKit.logManualReading(type: .oxygenSaturation, value: sp / 100.0, unit: .percent()) { _ in group.leave() }
            }
            if let t = Double(tempInput), t > 0 {
                enteredAny = true
                group.enter()
                healthKit.logManualReading(type: .bodyTemperature, value: t, unit: .degreeFahrenheit()) { _ in group.leave() }
            }

            if !enteredAny {
                statusMessage = "Please enter at least one reading."
                return
            }

            isSaving = true
            group.notify(queue: .main) {
                isSaving = false
                statusMessage = "Saved to Apple Health."
                healthKit.fetchAllVitalsFromAppleHealth()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                    presentationMode.wrappedValue.dismiss()
                }
            }
        }

        if !healthKit.isAuthorized {
            healthKit.requestAuthorization { success in
                if success {
                    performSave()
                } else {
                    statusMessage = "Please authorize Apple Health access to save records."
                }
            }
        } else {
            performSave()
        }
    }
}
