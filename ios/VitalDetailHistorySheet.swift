import SwiftUI

// =========================================================================
// 📈 APPLE HEALTH HISTORICAL RECORDS SHEET (100% TRANSPARENT LIVE DATA)
// Dynamically updates Average, Min, Max, Chart & Records across 24H / 7D / 30D
// directly from Apple HealthKit statistics & samples.
// =========================================================================

struct VitalDetailHistorySheet: View {
    let vitalKey: String
    let profile: VitalDetailProfile
    @ObservedObject var healthKit: HealthKitManager
    let onAddToCart: (CatalogItem) -> Void
    @Environment(\.presentationMode) var presentationMode

    @State private var selectedRange: VitalTimeRange = .week7d
    @State private var summary: VitalHistorySummary? = nil
    @State private var isLoading: Bool = true
    @State private var showLogModal: Bool = false

    private var isPeriodAggregatedMetric: Bool {
        vitalKey == "STEPS" || vitalKey == "SLEEP"
    }

    /// Top headline number:
    /// - For Steps: Total steps in the selected 24H / 7D / 30D window (transparently labeled!)
    /// - For Sleep: Average nightly sleep in 7D/30D, or last night's sleep in 24H
    /// - For Point Metrics (HR, SpO2, BP, Glucose, Temp): Latest Apple Health reading with exact source & timestamp
    var headlineLabel: String {
        switch vitalKey {
        case "STEPS":
            return selectedRange == .day24h ? "Total Steps (Last 24 Hours)" : "Total Steps (\(selectedRange.rawValue))"
        case "SLEEP":
            return selectedRange == .day24h ? "Sleep (Last 24 Hours)" : "Average Nightly Sleep (\(selectedRange.rawValue))"
        default:
            return "Latest Apple Health Reading"
        }
    }

    var headlineValue: String {
        if vitalKey == "STEPS" {
            if let s = summary, !s.logSamples.isEmpty {
                let total = Int(s.logSamples.reduce(0.0) { $0 + $1.value })
                return "\(total)"
            }
            return healthKit.stepCount.map { "\($0)" } ?? "--"
        }
        if vitalKey == "SLEEP" {
            if let avg = summary?.average {
                return String(format: "%.1f", avg)
            }
            return healthKit.sleepHours.map { String(format: "%.1f", $0) } ?? "--"
        }

        switch vitalKey {
        case "HEART_RATE": return healthKit.heartRate.map { "\(Int($0))" } ?? "--"
        case "RESTING_PULSE": return healthKit.restingHeartRate.map { "\(Int($0))" } ?? "--"
        case "SPO2": return healthKit.bloodOxygen.map { String(format: "%.1f", $0) } ?? "--"
        case "BP":
            if let sys = healthKit.systolicBP, let dia = healthKit.diastolicBP {
                return "\(Int(sys))/\(Int(dia))"
            }
            return "--"
        case "GLUCOSE": return healthKit.bloodGlucose.map { "\(Int($0))" } ?? "--"
        case "TEMP": return healthKit.bodyTemperature.map { String(format: "%.1f", $0) } ?? "--"
        case "RESPIRATORY": return healthKit.respiratoryRate.map { "\(Int($0))" } ?? "--"
        default: return "--"
        }
    }

    var averageValue: String {
        guard let avg = summary?.average else { return "--" }
        return vitalKey == "STEPS" ? "\(Int(round(avg)))" : String(format: "%.1f", avg)
    }

    var minValue: String {
        guard let minVal = summary?.minimum else { return "--" }
        return vitalKey == "STEPS" ? "\(Int(round(minVal)))" : String(format: "%.1f", minVal)
    }

    var maxValue: String {
        guard let maxVal = summary?.maximum else { return "--" }
        return vitalKey == "STEPS" ? "\(Int(round(maxVal)))" : String(format: "%.1f", maxVal)
    }

    private var avgLabel: String {
        if vitalKey == "STEPS" { return selectedRange == .day24h ? "HOURLY AVG" : "DAILY AVG" }
        if vitalKey == "SLEEP" { return "NIGHTLY AVG" }
        return "AVERAGE"
    }

    private var minLabel: String {
        if vitalKey == "STEPS" { return selectedRange == .day24h ? "MIN / HR" : "MIN / DAY" }
        if vitalKey == "SLEEP" { return "SHORTEST" }
        return "MINIMUM"
    }

    private var maxLabel: String {
        if vitalKey == "STEPS" { return selectedRange == .day24h ? "MAX / HR" : "MAX / DAY" }
        if vitalKey == "SLEEP" { return "LONGEST" }
        return "MAXIMUM"
    }

    private var chartSamples: [HistoricalVitalSample] {
        summary?.chartSamples ?? []
    }

    private var logSamples: [HistoricalVitalSample] {
        summary?.logSamples ?? []
    }

    var body: some View {
        NavigationView {
            ScrollView(showsIndicators: false) {
                VStack(spacing: 20) {

                    // 1. Metric Header (Transparently shows Apple Health source & timestamp)
                    vitalHeaderCard

                    // 2. Time Range Switcher (24H, 7D, 30D)
                    timeRangeSelector

                    // 3. True Full-Period KPI Summary Cards (Recalculated for full 24H / 7D / 30D window)
                    kpiSummaryGrid

                    // 4. Apple Health History Graph
                    trendGraphSection

                    // 5. Medical Disclaimer
                    detailDisclaimerCard

                    // 6. Chronological Apple Health Records
                    historicalSampleLogSection

                    Spacer().frame(height: 30)
                }
                .padding(16)
            }
            .background(MedMargTheme.slate50)
            .navigationTitle(profile.title)
            .navigationBarItems(
                leading: Button("Close") {
                    presentationMode.wrappedValue.dismiss()
                },
                trailing: Button(action: { showLogModal = true }) {
                    HStack(spacing: 4) {
                        Image(systemName: "plus")
                        Text("Add")
                    }
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(MedMargTheme.primaryTeal)
                }
            )
            .sheet(isPresented: $showLogModal, onDismiss: {
                loadHistory()
            }) {
                ManualVitalEntrySheet(healthKit: healthKit)
            }
            .onAppear {
                loadHistory()
            }
            .onChange(of: selectedRange) { _ in
                loadHistory()
            }
        }
    }

    // ==========================================
    // 🩺 1. METRIC HEADER CARD
    // ==========================================
    private var vitalHeaderCard: some View {
        HStack(spacing: 16) {
            ZStack {
                Circle()
                    .fill(profile.iconColor.opacity(0.12))
                    .frame(width: 54, height: 54)
                Image(systemName: profile.icon)
                    .font(.system(size: 24))
                    .foregroundColor(profile.iconColor)
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(headlineLabel.uppercased())
                    .font(.system(size: 9, weight: .black))
                    .foregroundColor(MedMargTheme.primaryTeal)

                HStack(alignment: .lastTextBaseline, spacing: 6) {
                    Text(headlineValue)
                        .font(.system(size: 32, weight: .black, design: .rounded))
                        .foregroundColor(MedMargTheme.slate900)
                    Text(profile.unit)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(MedMargTheme.slate500)
                }

                if let src = summary?.latestSource, let dt = summary?.latestDate {
                    HStack(spacing: 4) {
                        Image(systemName: "heart.text.square.fill")
                            .font(.system(size: 10))
                            .foregroundColor(.red)
                        Text("Source: \(src) • \(dt, style: .date) \(dt, style: .time)")
                            .font(.system(size: 10, weight: .medium))
                            .foregroundColor(MedMargTheme.slate500)
                            .lineLimit(2)
                    }
                } else {
                    Text("Synced directly from Apple Health")
                        .font(.system(size: 11))
                        .foregroundColor(MedMargTheme.slate500)
                }
            }

            Spacer()
        }
        .padding(16)
        .background(Color.white)
        .cornerRadius(18)
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // 📅 2. TIME RANGE SELECTOR
    // ==========================================
    private var timeRangeSelector: some View {
        HStack(spacing: 0) {
            ForEach(VitalTimeRange.allCases) { range in
                Button(action: {
                    selectedRange = range
                }) {
                    Text(range.rawValue)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(selectedRange == range ? MedMargTheme.primaryTeal : MedMargTheme.slate500)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(selectedRange == range ? Color.white : Color.clear)
                        .cornerRadius(8)
                        .shadow(color: selectedRange == range ? Color.black.opacity(0.06) : Color.clear, radius: 4, x: 0, y: 2)
                }
            }
        }
        .padding(4)
        .background(MedMargTheme.slate200.opacity(0.6))
        .cornerRadius(10)
    }

    // ==========================================
    // 📊 3. TRUE FULL-PERIOD SUMMARY GRID
    // ==========================================
    private var kpiSummaryGrid: some View {
        HStack(spacing: 10) {
            kpiCard(title: avgLabel, value: averageValue, color: MedMargTheme.primaryTeal)
            kpiCard(title: minLabel, value: minValue, color: Color.blue)
            kpiCard(title: maxLabel, value: maxValue, color: Color.orange)
        }
    }

    private func kpiCard(title: String, value: String, color: Color) -> some View {
        VStack(spacing: 4) {
            Text(title)
                .font(.system(size: 9, weight: .heavy))
                .foregroundColor(MedMargTheme.slate500)
            HStack(alignment: .lastTextBaseline, spacing: 2) {
                Text(value)
                    .font(.system(size: 18, weight: .black, design: .rounded))
                    .foregroundColor(color)
                Text(profile.unit)
                    .font(.system(size: 9, weight: .bold))
                    .foregroundColor(MedMargTheme.slate500)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(Color.white)
        .cornerRadius(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // 📈 4. HISTORY GRAPH
    // ==========================================
    private var trendGraphSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Apple Health History (\(selectedRange.rawValue))")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)
                Spacer()
                Text("\(summary?.totalCount ?? 0) \(isPeriodAggregatedMetric ? (selectedRange == .day24h && vitalKey == "STEPS" ? "Hours" : "Days") : "Readings")")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(MedMargTheme.slate500)
            }

            if isLoading {
                HStack {
                    Spacer()
                    ProgressView("Reading Apple Health...")
                    Spacer()
                }
                .frame(height: 140)
            } else if chartSamples.isEmpty {
                VStack(spacing: 6) {
                    Image(systemName: "heart.text.square")
                        .font(.system(size: 28))
                        .foregroundColor(MedMargTheme.slate400)
                    Text(healthKit.isAuthorized ? "No Apple Health records found in this time range." : "Apple Health access is not enabled. You can manage permissions in Settings.")
                        .font(.system(size: 12))
                        .foregroundColor(MedMargTheme.slate500)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 140)
            } else {
                let displayedBars = Array(chartSamples.prefix(15).reversed())
                let maxSampleVal = max(1.0, displayedBars.map(\.value).max() ?? 100.0)

                HStack(alignment: .bottom, spacing: 5) {
                    ForEach(displayedBars) { sample in
                        VStack(spacing: 4) {
                            RoundedRectangle(cornerRadius: 4)
                                .fill(
                                    LinearGradient(
                                        colors: [profile.iconColor.opacity(0.9), profile.iconColor.opacity(0.4)],
                                        startPoint: .top,
                                        endPoint: .bottom
                                    )
                                )
                                .frame(height: max(14, CGFloat(sample.value / maxSampleVal) * 105))

                            Text(sample.chartAxisLabel)
                                .font(.system(size: 8, weight: .bold))
                                .foregroundColor(MedMargTheme.slate500)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
                .frame(height: 140)
                .padding(.top, 8)
            }
        }
        .padding(16)
        .background(Color.white)
        .cornerRadius(18)
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // ⚠️ 5. MEDICAL DISCLAIMER
    // ==========================================
    private var detailDisclaimerCard: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "cross.case.fill")
                .foregroundColor(MedMargTheme.primaryTeal)
                .font(.system(size: 14))
                .padding(.top, 2)

            Text("Disclaimer: Records shown here are read directly from Apple Health for personal wellness tracking only. MedMarg does not provide medical diagnoses, predictions, or advice. Always consult a qualified doctor before making any medical decisions.")
                .font(.system(size: 11))
                .foregroundColor(MedMargTheme.slate600)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white)
        .cornerRadius(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.primaryTeal.opacity(0.3), lineWidth: 1))
    }

    // ==========================================
    // 📋 6. CHRONOLOGICAL APPLE HEALTH LOG
    // ==========================================
    private var historicalSampleLogSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(isPeriodAggregatedMetric
                 ? "Apple Health \(selectedRange == .day24h && vitalKey == "STEPS" ? "Hourly" : "Daily") Totals (\(logSamples.count))"
                 : "Recent Apple Health Records (Showing \(logSamples.count) of \(summary?.totalCount ?? logSamples.count))")
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(MedMargTheme.slate900)

            if logSamples.isEmpty && !isLoading {
                Text("No records available for the selected period.")
                    .font(.system(size: 12))
                    .foregroundColor(MedMargTheme.slate500)
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.white)
                    .cornerRadius(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
            } else {
                ForEach(logSamples) { sample in
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 6) {
                                Text(sample.isDailyBucket ? sample.formattedDate : sample.formattedTime)
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(MedMargTheme.slate900)
                                if !sample.isDailyBucket {
                                    Text("• \(sample.formattedDate)")
                                        .font(.system(size: 11))
                                        .foregroundColor(MedMargTheme.slate500)
                                }
                            }

                            HStack(spacing: 4) {
                                Image(systemName: "heart.text.square")
                                    .font(.system(size: 10))
                                Text(sample.sourceName)
                                    .font(.system(size: 10, weight: .medium))
                            }
                            .foregroundColor(MedMargTheme.slate500)
                        }

                        Spacer()

                        HStack(alignment: .lastTextBaseline, spacing: 3) {
                            Text(vitalKey == "STEPS" ? "\(Int(round(sample.value)))" : String(format: "%.1f", sample.value))
                                .font(.system(size: 16, weight: .black, design: .rounded))
                                .foregroundColor(MedMargTheme.slate900)
                            Text(sample.unit)
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(MedMargTheme.slate500)
                        }
                    }
                    .padding(12)
                    .background(Color.white)
                    .cornerRadius(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
                }
            }
        }
    }

    private func loadHistory() {
        isLoading = true
        healthKit.fetchHistoricalSummary(vitalKey: vitalKey, timeRange: selectedRange) { loaded in
            self.summary = loaded
            self.isLoading = false
        }
    }
}
