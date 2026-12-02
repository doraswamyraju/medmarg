import Foundation
import SwiftUI
import HealthKit

// =========================================================================
// 🫀 APPLE HEALTHKIT LIVE DATA MANAGER (100% REAL APPLE HEALTH DATA)
// Strictly reads & writes user-authorized Apple Health records.
// Uses HKStatisticsQuery / HKStatisticsCollectionQuery for accurate
// 24H / 7D / 30D aggregation matching Apple Health (no 100-sample cap).
// Zero hardcoded values, zero fallback mock data, zero clinical predictions.
// =========================================================================

public enum VitalTimeRange: String, CaseIterable, Identifiable {
    case day24h = "24 Hours"
    case week7d = "7 Days"
    case month30d = "30 Days"

    public var id: String { self.rawValue }

    public var days: Int {
        switch self {
        case .day24h: return 1
        case .week7d: return 7
        case .month30d: return 30
        }
    }
}

public struct HistoricalVitalSample: Identifiable, Equatable {
    public let id: String
    public let date: Date
    public let value: Double
    public let secondaryValue: Double?
    public let unit: String
    public let sourceName: String
    public let isDailyBucket: Bool

    public var formattedTime: String {
        let formatter = DateFormatter()
        formatter.dateFormat = isDailyBucket ? "dd MMM" : "HH:mm"
        return formatter.string(from: date)
    }

    public var formattedDate: String {
        let formatter = DateFormatter()
        formatter.dateFormat = "dd MMM, yyyy"
        return formatter.string(from: date)
    }

    public var chartAxisLabel: String {
        let formatter = DateFormatter()
        formatter.dateFormat = isDailyBucket ? "dd/MM" : "HH:mm"
        return formatter.string(from: date)
    }
}

public struct VitalHistorySummary {
    public let average: Double?
    public let minimum: Double?
    public let maximum: Double?
    public let totalCount: Int
    public let chartSamples: [HistoricalVitalSample]
    public let logSamples: [HistoricalVitalSample]
    public let latestSource: String?
    public let latestDate: Date?
}

public struct VitalDetailProfile: Identifiable {
    public let id: String
    public let title: String
    public let icon: String
    public let iconColor: Color
    public let unit: String
    public let description: String
}

@MainActor
class HealthKitManager: ObservableObject {
    static let shared = HealthKitManager()

    private lazy var healthStore: HKHealthStore? = {
        guard HKHealthStore.isHealthDataAvailable() else { return nil }
        return HKHealthStore()
    }()

    @Published var isHealthDataAvailable: Bool = false
    @Published var isAuthorized: Bool = false
    @Published var isSyncing: Bool = false
    @Published var lastSyncDate: Date? = nil
    @Published var authorizationError: String? = nil

    // 🫀 Actual Live Apple Health Values (nil until synced from Apple Health)
    @Published var heartRate: Double? = nil
    @Published var restingHeartRate: Double? = nil
    @Published var bloodOxygen: Double? = nil
    @Published var systolicBP: Double? = nil
    @Published var diastolicBP: Double? = nil
    @Published var bloodGlucose: Double? = nil
    @Published var stepCount: Int? = nil
    @Published var activeCalories: Double? = nil
    @Published var bodyTemperature: Double? = nil
    @Published var respiratoryRate: Double? = nil
    @Published var sleepHours: Double? = nil
    @Published var bodyWeight: Double? = nil

    var hasAnySyncedData: Bool {
        heartRate != nil ||
        restingHeartRate != nil ||
        bloodOxygen != nil ||
        (systolicBP != nil && diastolicBP != nil) ||
        bloodGlucose != nil ||
        stepCount != nil ||
        bodyTemperature != nil ||
        sleepHours != nil
    }

    init() {
        self.isHealthDataAvailable = HKHealthStore.isHealthDataAvailable()
    }

    // ==========================================
    // 🔐 REQUEST HEALTHKIT READ & WRITE PERMISSION
    // ==========================================
    func requestAuthorization(completion: @escaping (Bool) -> Void = { _ in }) {
        guard HKHealthStore.isHealthDataAvailable() else {
            self.authorizationError = "Apple Health is not available on this device."
            completion(false)
            return
        }

        var typesToRead: Set<HKObjectType> = []
        let quantityIdentifiers: [HKQuantityTypeIdentifier] = [
            .heartRate,
            .restingHeartRate,
            .oxygenSaturation,
            .bloodPressureSystolic,
            .bloodPressureDiastolic,
            .bloodGlucose,
            .stepCount,
            .activeEnergyBurned,
            .bodyTemperature,
            .respiratoryRate,
            .bodyMass
        ]

        for id in quantityIdentifiers {
            if let type = HKQuantityType.quantityType(forIdentifier: id) {
                typesToRead.insert(type)
            }
        }

        if let sleepType = HKCategoryType.categoryType(forIdentifier: .sleepAnalysis) {
            typesToRead.insert(sleepType)
        }

        var typesToWrite: Set<HKSampleType> = []
        if let hrType = HKQuantityType.quantityType(forIdentifier: .heartRate) { typesToWrite.insert(hrType) }
        if let bpSys = HKQuantityType.quantityType(forIdentifier: .bloodPressureSystolic) { typesToWrite.insert(bpSys) }
        if let bpDia = HKQuantityType.quantityType(forIdentifier: .bloodPressureDiastolic) { typesToWrite.insert(bpDia) }
        if let glucose = HKQuantityType.quantityType(forIdentifier: .bloodGlucose) { typesToWrite.insert(glucose) }
        if let spo2 = HKQuantityType.quantityType(forIdentifier: .oxygenSaturation) { typesToWrite.insert(spo2) }
        if let temp = HKQuantityType.quantityType(forIdentifier: .bodyTemperature) { typesToWrite.insert(temp) }

        guard let store = healthStore else {
            self.authorizationError = "Apple Health is unavailable on this device."
            completion(false)
            return
        }

        store.requestAuthorization(toShare: typesToWrite, read: typesToRead) { success, error in
            DispatchQueue.main.async {
                self.isAuthorized = success
                if success {
                    self.authorizationError = nil
                    self.fetchAllVitalsFromAppleHealth()
                    self.startLiveObserverQueries()
                } else {
                    self.authorizationError = error?.localizedDescription ?? "Apple Health access was not granted."
                }
                completion(success)
            }
        }
    }

    // ==========================================
    // ⚡ LIVE REAL-TIME OBSERVER QUERIES
    // ==========================================
    private func startLiveObserverQueries() {
        guard let store = healthStore else { return }

        let liveQuantities: [HKQuantityTypeIdentifier] = [.heartRate, .oxygenSaturation, .stepCount, .bloodGlucose]
        for id in liveQuantities {
            guard let qType = HKQuantityType.quantityType(forIdentifier: id) else { continue }
            let observer = HKObserverQuery(sampleType: qType, predicate: nil) { [weak self] _, _, error in
                if error == nil {
                    DispatchQueue.main.async {
                        self?.fetchAllVitalsFromAppleHealth()
                    }
                }
            }
            store.execute(observer)
        }
    }

    // ==========================================
    // 📊 FETCH ALL ACTUAL LIVE APPLE HEALTH DATA
    // ==========================================
    func fetchAllVitalsFromAppleHealth() {
        guard HKHealthStore.isHealthDataAvailable(), isAuthorized else { return }
        self.isSyncing = true
        let group = DispatchGroup()

        group.enter()
        fetchLatestQuantity(for: .heartRate, unit: HKUnit.count().unitDivided(by: .minute())) { [weak self] value in
            self?.heartRate = value.map { round($0) }
            group.leave()
        }

        group.enter()
        fetchLatestQuantity(for: .restingHeartRate, unit: HKUnit.count().unitDivided(by: .minute())) { [weak self] value in
            self?.restingHeartRate = value.map { round($0) }
            group.leave()
        }

        group.enter()
        fetchLatestQuantity(for: .oxygenSaturation, unit: HKUnit.percent()) { [weak self] value in
            self?.bloodOxygen = value.map { round($0 * 1000.0) / 10.0 }
            group.leave()
        }

        group.enter()
        fetchLatestQuantity(for: .bloodPressureSystolic, unit: HKUnit.millimeterOfMercury()) { [weak self] valSys in
            self?.systolicBP = valSys.map { round($0) }
            self?.fetchLatestQuantity(for: .bloodPressureDiastolic, unit: HKUnit.millimeterOfMercury()) { valDia in
                self?.diastolicBP = valDia.map { round($0) }
                group.leave()
            }
        }

        group.enter()
        let mgPerDl = HKUnit(from: "mg/dL")
        fetchLatestQuantity(for: .bloodGlucose, unit: mgPerDl) { [weak self] value in
            self?.bloodGlucose = value.map { round($0) }
            group.leave()
        }

        group.enter()
        fetchTodayCumulativeSum(for: .stepCount, unit: HKUnit.count()) { [weak self] sum in
            self?.stepCount = sum.map { Int($0) }
            group.leave()
        }

        group.enter()
        fetchTodayCumulativeSum(for: .activeEnergyBurned, unit: HKUnit.kilocalorie()) { [weak self] kcal in
            self?.activeCalories = kcal.map { round($0) }
            group.leave()
        }

        group.enter()
        fetchLatestQuantity(for: .bodyTemperature, unit: HKUnit.degreeFahrenheit()) { [weak self] temp in
            self?.bodyTemperature = temp.map { round($0 * 10.0) / 10.0 }
            group.leave()
        }

        group.enter()
        fetchLatestQuantity(for: .respiratoryRate, unit: HKUnit.count().unitDivided(by: .minute())) { [weak self] resp in
            self?.respiratoryRate = resp.map { round($0) }
            group.leave()
        }

        group.enter()
        fetchRecentSleepHours { [weak self] hours in
            self?.sleepHours = hours
            group.leave()
        }

        group.notify(queue: .main) {
            self.isSyncing = false
            self.lastSyncDate = Date()
        }
    }

    // ==========================================
    // 📈 FETCH TRUE 24H / 7D / 30D SUMMARY + CHART + LOGS FROM APPLE HEALTH
    // Accurately recalculates Average, Min, Max, and Chart for the full selected range.
    // ==========================================
    func fetchHistoricalSummary(
        vitalKey: String,
        timeRange: VitalTimeRange,
        completion: @escaping (VitalHistorySummary) -> Void
    ) {
        let empty = VitalHistorySummary(
            average: nil,
            minimum: nil,
            maximum: nil,
            totalCount: 0,
            chartSamples: [],
            logSamples: [],
            latestSource: nil,
            latestDate: nil
        )

        guard isAuthorized, let store = healthStore else {
            completion(empty)
            return
        }

        if vitalKey == "STEPS" {
            fetchStepsSummary(store: store, timeRange: timeRange, completion: completion)
            return
        }

        if vitalKey == "SLEEP" {
            fetchSleepSummary(store: store, timeRange: timeRange, completion: completion)
            return
        }

        fetchDiscreteQuantitySummary(store: store, vitalKey: vitalKey, timeRange: timeRange, completion: completion)
    }

    // ==========================================
    // 🚶 STEPS: TRUE HOURLY (24H) / DAILY (7D, 30D) TOTALS VIA HKStatisticsCollectionQuery
    // Deduplicates iPhone + Apple Watch exactly like the Apple Health app.
    // ==========================================
    private func fetchStepsSummary(
        store: HKHealthStore,
        timeRange: VitalTimeRange,
        completion: @escaping (VitalHistorySummary) -> Void
    ) {
        guard let stepType = HKQuantityType.quantityType(forIdentifier: .stepCount) else {
            completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
            return
        }

        let calendar = Calendar.current
        let now = Date()
        let isDaily = timeRange != .day24h
        let startDate: Date
        let interval: DateComponents
        let anchorDate: Date

        if isDaily {
            let todayStart = calendar.startOfDay(for: now)
            startDate = calendar.date(byAdding: .day, value: -(timeRange.days - 1), to: todayStart) ?? todayStart
            interval = DateComponents(day: 1)
            anchorDate = todayStart
        } else {
            startDate = calendar.date(byAdding: .hour, value: -23, to: now) ?? now
            interval = DateComponents(hour: 1)
            anchorDate = calendar.startOfDay(for: now)
        }

        let predicate = HKQuery.predicateForSamples(withStart: startDate, end: now, options: .strictStartDate)
        let query = HKStatisticsCollectionQuery(
            quantityType: stepType,
            quantitySamplePredicate: predicate,
            options: .cumulativeSum,
            anchorDate: anchorDate,
            intervalComponents: interval
        )

        query.initialResultsHandler = { _, results, error in
            guard let collection = results, error == nil else {
                DispatchQueue.main.async {
                    completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
                }
                return
            }

            var buckets: [HistoricalVitalSample] = []
            collection.enumerateStatistics(from: startDate, to: now) { stats, _ in
                if let sum = stats.sumQuantity()?.doubleValue(for: HKUnit.count()), sum > 0 {
                    buckets.append(HistoricalVitalSample(
                        id: "steps_\(stats.startDate.timeIntervalSince1970)",
                        date: stats.startDate,
                        value: round(sum),
                        secondaryValue: nil,
                        unit: "steps",
                        sourceName: "Apple Health (Combined)",
                        isDailyBucket: isDaily
                    ))
                }
            }

            let values = buckets.map(\.value)
            let avg = values.isEmpty ? nil : round((values.reduce(0, +) / Double(values.count)) * 10.0) / 10.0
            let minVal = values.min()
            let maxVal = values.max()
            let newestFirst = Array(buckets.reversed())

            let summary = VitalHistorySummary(
                average: avg,
                minimum: minVal,
                maximum: maxVal,
                totalCount: buckets.count,
                chartSamples: newestFirst,
                logSamples: newestFirst,
                latestSource: "Apple Health (Combined)",
                latestDate: newestFirst.first?.date
            )

            DispatchQueue.main.async {
                completion(summary)
            }
        }

        store.execute(query)
    }

    // ==========================================
    // 😴 SLEEP: TRUE NIGHTLY TOTALS (ONLY ACTUAL ASLEEP STAGES, NO DOUBLE-COUNTING)
    // ==========================================
    private func isAsleepCategoryValue(_ rawValue: Int) -> Bool {
        if #available(iOS 16.0, *) {
            return rawValue == HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue ||
                   rawValue == HKCategoryValueSleepAnalysis.asleepCore.rawValue ||
                   rawValue == HKCategoryValueSleepAnalysis.asleepDeep.rawValue ||
                   rawValue == HKCategoryValueSleepAnalysis.asleepREM.rawValue
        } else {
            return rawValue == HKCategoryValueSleepAnalysis.asleep.rawValue
        }
    }

    private func fetchSleepSummary(
        store: HKHealthStore,
        timeRange: VitalTimeRange,
        completion: @escaping (VitalHistorySummary) -> Void
    ) {
        guard let sleepType = HKCategoryType.categoryType(forIdentifier: .sleepAnalysis) else {
            completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
            return
        }

        let calendar = Calendar.current
        let now = Date()
        let startDate = calendar.date(byAdding: .day, value: -timeRange.days, to: now) ?? now
        let predicate = HKQuery.predicateForSamples(withStart: startDate, end: now, options: .strictStartDate)
        let sortDescriptor = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)

        let query = HKSampleQuery(
            sampleType: sleepType,
            predicate: predicate,
            limit: HKObjectQueryNoLimit,
            sortDescriptors: [sortDescriptor]
        ) { [weak self] _, results, error in
            guard let self = self,
                  let rawSamples = results as? [HKCategorySample], !rawSamples.isEmpty, error == nil else {
                DispatchQueue.main.async {
                    completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
                }
                return
            }

            let asleepSamples = rawSamples.filter { self.isAsleepCategoryValue($0.value) }
            guard !asleepSamples.isEmpty else {
                DispatchQueue.main.async {
                    completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
                }
                return
            }

            // Group asleep intervals by morning wake day (shifting timestamps back 6 hours if after 6 PM so overnight sleep belongs to the wake day)
            var byNight: [Date: (intervals: [(Date, Date)], source: String)] = [:]
            for sample in asleepSamples {
                // Assign sleep session to the calendar day of its endDate (morning wake date)
                let wakeDay = calendar.startOfDay(for: sample.endDate)
                let src = sample.sourceRevision.source.name.isEmpty ? "Apple Health" : sample.sourceRevision.source.name
                var entry = byNight[wakeDay] ?? (intervals: [], source: src)
                entry.intervals.append((sample.startDate, sample.endDate))
                byNight[wakeDay] = entry
            }

            // Merge overlapping asleep intervals per night so we never double-count across sources
            var nightlyBuckets: [HistoricalVitalSample] = []
            for (day, entry) in byNight {
                let totalSeconds = self.mergedIntervalSeconds(entry.intervals)
                let hrs = round((totalSeconds / 3600.0) * 10.0) / 10.0
                if hrs > 0 {
                    nightlyBuckets.append(HistoricalVitalSample(
                        id: "sleep_\(day.timeIntervalSince1970)",
                        date: day,
                        value: hrs,
                        secondaryValue: nil,
                        unit: "hrs",
                        sourceName: entry.source,
                        isDailyBucket: true
                    ))
                }
            }

            nightlyBuckets.sort { $0.date > $1.date }
            let values = nightlyBuckets.map(\.value)
            let avg = values.isEmpty ? nil : round((values.reduce(0, +) / Double(values.count)) * 10.0) / 10.0
            let minVal = values.min()
            let maxVal = values.max()

            let latestSample = asleepSamples.first
            let latestSource = latestSample?.sourceRevision.source.name.isEmpty == false ? latestSample?.sourceRevision.source.name : "Apple Health"

            let summary = VitalHistorySummary(
                average: avg,
                minimum: minVal,
                maximum: maxVal,
                totalCount: nightlyBuckets.count,
                chartSamples: nightlyBuckets,
                logSamples: nightlyBuckets,
                latestSource: latestSource,
                latestDate: latestSample?.endDate
            )

            DispatchQueue.main.async {
                completion(summary)
            }
        }

        store.execute(query)
    }

    private func mergedIntervalSeconds(_ intervals: [(Date, Date)]) -> TimeInterval {
        let sorted = intervals.filter { $0.1 > $0.0 }.sorted { $0.0 < $1.0 }
        guard !sorted.isEmpty else { return 0 }
        var merged: [(Date, Date)] = [sorted[0]]
        for current in sorted.dropFirst() {
            if let last = merged.last, current.0 <= last.1 {
                merged[merged.count - 1] = (last.0, max(last.1, current.1))
            } else {
                merged.append(current)
            }
        }
        return merged.reduce(0) { $0 + $1.1.timeIntervalSince($1.0) }
    }

    // ==========================================
    // ❤️ DISCRETE METRICS (HR, SpO2, BP, GLUCOSE, TEMP, RESPIRATORY)
    // True full-period Avg/Min/Max via HKStatisticsQuery + bucketed chart + real logs!
    // ==========================================
    private func fetchDiscreteQuantitySummary(
        store: HKHealthStore,
        vitalKey: String,
        timeRange: VitalTimeRange,
        completion: @escaping (VitalHistorySummary) -> Void
    ) {
        var quantityId: HKQuantityTypeIdentifier?
        var unit: HKUnit = HKUnit.count()
        var scaleMultiplier: Double = 1.0

        switch vitalKey {
        case "HEART_RATE":
            quantityId = .heartRate
            unit = HKUnit.count().unitDivided(by: .minute())
        case "RESTING_PULSE":
            quantityId = .restingHeartRate
            unit = HKUnit.count().unitDivided(by: .minute())
        case "SPO2":
            quantityId = .oxygenSaturation
            unit = HKUnit.percent()
            scaleMultiplier = 100.0
        case "BP":
            quantityId = .bloodPressureSystolic
            unit = HKUnit.millimeterOfMercury()
        case "GLUCOSE":
            quantityId = .bloodGlucose
            unit = HKUnit(from: "mg/dL")
        case "TEMP":
            quantityId = .bodyTemperature
            unit = HKUnit.degreeFahrenheit()
        case "RESPIRATORY":
            quantityId = .respiratoryRate
            unit = HKUnit.count().unitDivided(by: .minute())
        default:
            completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
            return
        }

        guard let qId = quantityId, let quantityType = HKQuantityType.quantityType(forIdentifier: qId) else {
            completion(VitalHistorySummary(average: nil, minimum: nil, maximum: nil, totalCount: 0, chartSamples: [], logSamples: [], latestSource: nil, latestDate: nil))
            return
        }

        let calendar = Calendar.current
        let now = Date()
        let startDate = calendar.date(byAdding: .day, value: -timeRange.days, to: now) ?? now
        let predicate = HKQuery.predicateForSamples(withStart: startDate, end: now, options: .strictStartDate)
        let isDaily = timeRange != .day24h
        let unitLabel = unitStringFor(vitalKey: vitalKey)

        let group = DispatchGroup()
        var periodAvg: Double? = nil
        var periodMin: Double? = nil
        var periodMax: Double? = nil
        var chartBuckets: [HistoricalVitalSample] = []
        var recentLogs: [HistoricalVitalSample] = []
        var totalSamplesInRange: Int = 0

        // 1. Full-period exact Avg / Min / Max (NO 100-sample cap!)
        group.enter()
        let statsQuery = HKStatisticsQuery(
            quantityType: quantityType,
            quantitySamplePredicate: predicate,
            options: [.discreteAverage, .discreteMin, .discreteMax]
        ) { _, stats, _ in
            if let avg = stats?.averageQuantity()?.doubleValue(for: unit) {
                periodAvg = round(avg * scaleMultiplier * 10.0) / 10.0
            }
            if let minV = stats?.minimumQuantity()?.doubleValue(for: unit) {
                periodMin = round(minV * scaleMultiplier * 10.0) / 10.0
            }
            if let maxV = stats?.maximumQuantity()?.doubleValue(for: unit) {
                periodMax = round(maxV * scaleMultiplier * 10.0) / 10.0
            }
            group.leave()
        }
        store.execute(statsQuery)

        // 2. Bucketed Chart Points (Hourly for 24H, Daily for 7D & 30D)
        group.enter()
        let interval = isDaily ? DateComponents(day: 1) : DateComponents(hour: 1)
        let anchorDate = calendar.startOfDay(for: now)
        let collectionQuery = HKStatisticsCollectionQuery(
            quantityType: quantityType,
            quantitySamplePredicate: predicate,
            options: .discreteAverage,
            anchorDate: anchorDate,
            intervalComponents: interval
        )
        collectionQuery.initialResultsHandler = { _, results, _ in
            results?.enumerateStatistics(from: startDate, to: now) { stats, _ in
                if let avg = stats.averageQuantity()?.doubleValue(for: unit) {
                    chartBuckets.append(HistoricalVitalSample(
                        id: "bucket_\(vitalKey)_\(stats.startDate.timeIntervalSince1970)",
                        date: stats.startDate,
                        value: round(avg * scaleMultiplier * 10.0) / 10.0,
                        secondaryValue: nil,
                        unit: unitLabel,
                        sourceName: "Apple Health",
                        isDailyBucket: isDaily
                    ))
                }
            }
            group.leave()
        }
        store.execute(collectionQuery)

        // 3. Individual Recent Apple Health Records in this window (with exact device source names)
        group.enter()
        let sortDesc = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
        let sampleQuery = HKSampleQuery(
            sampleType: quantityType,
            predicate: predicate,
            limit: HKObjectQueryNoLimit,
            sortDescriptors: [sortDesc]
        ) { _, results, _ in
            if let samples = results as? [HKQuantitySample] {
                totalSamplesInRange = samples.count
                recentLogs = samples.prefix(100).map { sample in
                    let rawVal = sample.quantity.doubleValue(for: unit) * scaleMultiplier
                    let src = sample.sourceRevision.source.name
                    return HistoricalVitalSample(
                        id: sample.uuid.uuidString,
                        date: sample.endDate,
                        value: round(rawVal * 10.0) / 10.0,
                        secondaryValue: nil,
                        unit: unitLabel,
                        sourceName: src.isEmpty ? "Apple Health" : src,
                        isDailyBucket: false
                    )
                }
            }
            group.leave()
        }
        store.execute(sampleQuery)

        group.notify(queue: .main) {
            let summary = VitalHistorySummary(
                average: periodAvg,
                minimum: periodMin,
                maximum: periodMax,
                totalCount: totalSamplesInRange,
                chartSamples: Array(chartBuckets.reversed()),
                logSamples: recentLogs,
                latestSource: recentLogs.first?.sourceName,
                latestDate: recentLogs.first?.date
            )
            completion(summary)
        }
    }

    private func fetchRecentSleepHours(completion: @escaping (Double?) -> Void) {
        guard let store = healthStore,
              let sleepType = HKCategoryType.categoryType(forIdentifier: .sleepAnalysis) else {
            completion(nil)
            return
        }

        let now = Date()
        let startDate = Calendar.current.date(byAdding: .hour, value: -24, to: now) ?? now
        let predicate = HKQuery.predicateForSamples(withStart: startDate, end: now, options: .strictStartDate)

        let query = HKSampleQuery(
            sampleType: sleepType,
            predicate: predicate,
            limit: HKObjectQueryNoLimit,
            sortDescriptors: nil
        ) { [weak self] _, results, _ in
            guard let self = self,
                  let samples = results as? [HKCategorySample], !samples.isEmpty else {
                DispatchQueue.main.async { completion(nil) }
                return
            }
            let asleepIntervals = samples
                .filter { self.isAsleepCategoryValue($0.value) }
                .map { ($0.startDate, $0.endDate) }
            let totalSeconds = self.mergedIntervalSeconds(asleepIntervals)
            let hours = round((totalSeconds / 3600.0) * 10.0) / 10.0
            DispatchQueue.main.async {
                completion(hours > 0 ? hours : nil)
            }
        }

        store.execute(query)
    }

    private func unitStringFor(vitalKey: String) -> String {
        switch vitalKey {
        case "HEART_RATE", "RESTING_PULSE": return "BPM"
        case "SPO2": return "%"
        case "BP": return "mmHg"
        case "GLUCOSE": return "mg/dL"
        case "STEPS": return "steps"
        case "TEMP": return "°F"
        case "RESPIRATORY": return "breaths/min"
        case "SLEEP": return "hrs"
        default: return ""
        }
    }

    // ==========================================
    // 🩺 HELPER: FETCH LATEST QUANTITY
    // ==========================================
    private func fetchLatestQuantity(
        for identifier: HKQuantityTypeIdentifier,
        unit: HKUnit,
        completion: @escaping (Double?) -> Void
    ) {
        guard let quantityType = HKQuantityType.quantityType(forIdentifier: identifier) else {
            completion(nil)
            return
        }

        let sortDescriptor = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
        let query = HKSampleQuery(
            sampleType: quantityType,
            predicate: nil,
            limit: 1,
            sortDescriptors: [sortDescriptor]
        ) { _, results, _ in
            guard let sample = results?.first as? HKQuantitySample else {
                DispatchQueue.main.async { completion(nil) }
                return
            }
            let value = sample.quantity.doubleValue(for: unit)
            DispatchQueue.main.async {
                completion(value)
            }
        }

        guard let store = healthStore else {
            completion(nil)
            return
        }
        store.execute(query)
    }

    // ==========================================
    // 🏃 HELPER: FETCH TODAY'S CUMULATIVE SUM
    // ==========================================
    private func fetchTodayCumulativeSum(
        for identifier: HKQuantityTypeIdentifier,
        unit: HKUnit,
        completion: @escaping (Double?) -> Void
    ) {
        guard let quantityType = HKQuantityType.quantityType(forIdentifier: identifier) else {
            completion(nil)
            return
        }

        let calendar = Calendar.current
        let now = Date()
        let startOfDay = calendar.startOfDay(for: now)
        let predicate = HKQuery.predicateForSamples(withStart: startOfDay, end: now, options: .strictStartDate)

        let query = HKStatisticsQuery(
            quantityType: quantityType,
            quantitySamplePredicate: predicate,
            options: .cumulativeSum
        ) { _, statistics, _ in
            guard let sum = statistics?.sumQuantity() else {
                DispatchQueue.main.async { completion(nil) }
                return
            }
            let value = sum.doubleValue(for: unit)
            DispatchQueue.main.async {
                completion(value)
            }
        }

        guard let store = healthStore else {
            completion(nil)
            return
        }
        store.execute(query)
    }

    // ==========================================
    // ✍️ SAVE MANUAL RECORD DIRECTLY TO APPLE HEALTH
    // ==========================================
    func logManualReading(
        type: HKQuantityTypeIdentifier,
        value: Double,
        unit: HKUnit,
        date: Date = Date(),
        completion: @escaping (Bool) -> Void
    ) {
        guard let quantityType = HKQuantityType.quantityType(forIdentifier: type),
              let store = healthStore else {
            completion(false)
            return
        }

        let quantity = HKQuantity(unit: unit, doubleValue: value)
        let sample = HKQuantitySample(
            type: quantityType,
            quantity: quantity,
            start: date,
            end: date
        )

        store.save(sample) { [weak self] success, _ in
            DispatchQueue.main.async {
                if success {
                    self?.fetchAllVitalsFromAppleHealth()
                }
                completion(success)
            }
        }
    }
}
