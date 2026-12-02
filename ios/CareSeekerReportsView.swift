import SwiftUI

// =========================================================================
// 📁 CARE SEEKER LAB REPORTS VIEW
// Displays only actual completed partner laboratory reports for the user.
// Zero hardcoded mock reports, zero automated diagnostic analyzers,
// zero unverified government/ABDM/ICMR certification claims.
// =========================================================================

struct ReportBiomarker: Identifiable, Equatable {
    var id: String { name }
    let name: String
    let value: String
    let range: String
}

struct DiagnosticReportModel: Identifiable, Equatable {
    let id: String
    let title: String
    let date: String
    let lab: String
    let status: String
    let pdfUrl: String?
    let biomarkers: [ReportBiomarker]
}

struct CareSeekerReportsView: View {
    var user: UserProfile? = nil
    @State private var reports: [DiagnosticReportModel] = []
    @State private var isLoadingReports: Bool = false
    @State private var searchQuery: String = ""
    @State private var selectedReportForPreview: DiagnosticReportModel? = nil
    @State private var expandedReportIds: Set<String> = []
    @State private var copiedToast: String? = nil

    var filteredReports: [DiagnosticReportModel] {
        reports.filter { rep in
            if !searchQuery.isEmpty {
                let q = searchQuery.lowercased()
                let matchesId = rep.id.lowercased().contains(q)
                let matchesTitle = rep.title.lowercased().contains(q)
                let matchesLab = rep.lab.lowercased().contains(q)
                if !matchesId && !matchesTitle && !matchesLab {
                    return false
                }
            }
            return true
        }
    }

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 16) {

                // 1. Reports Header Banner
                reportsHeroBanner

                // 2. Search Bar
                searchBarView

                // 3. Reports List or Clean Empty State
                reportsListSection

                // 4. Disclaimer
                reportsDisclaimerCard

                Spacer().frame(height: 80)
            }
            .padding(.horizontal, 16)
            .padding(.top, 16)
        }
        .background(MedMargTheme.slate50)
        .refreshable {
            fetchLiveReports()
        }
        .overlay(alignment: .bottom) {
            if let toast = copiedToast {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill")
                        .foregroundColor(.white)
                    Text(toast)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.white)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(MedMargTheme.primaryTeal)
                .cornerRadius(20)
                .shadow(color: Color.black.opacity(0.15), radius: 8, x: 0, y: 4)
                .padding(.bottom, 80)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .sheet(item: $selectedReportForPreview) { rep in
            LabReportViewerSheet(report: rep, patientName: user?.name ?? "Customer")
        }
        .onAppear {
            fetchLiveReports()
        }
    }

    // ==========================================
    // 🏥 1. REPORTS HEADER BANNER
    // ==========================================
    private var reportsHeroBanner: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("PARTNER LAB REPORTS")
                        .font(.system(size: 9, weight: .heavy))
                        .foregroundColor(MedMargTheme.amberGold)
                        .tracking(0.8)

                    Text("My Lab Reports")
                        .font(.system(size: 20, weight: .bold, design: .rounded))
                        .foregroundColor(.white)

                    Text("Download and view reports uploaded by your selected partner laboratory.")
                        .font(.system(size: 11))
                        .foregroundColor(MedMargTheme.lightTeal)
                }

                Spacer()

                ZStack {
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color.white.opacity(0.12))
                        .frame(width: 44, height: 44)
                    Image(systemName: "doc.text.fill")
                        .font(.system(size: 22))
                        .foregroundColor(Color.white)
                }
            }
        }
        .padding(16)
        .background(
            LinearGradient(
                colors: [MedMargTheme.darkTeal, Color(red: 0.0, green: 0.35, blue: 0.32)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        )
        .cornerRadius(18)
        .shadow(color: MedMargTheme.primaryTeal.opacity(0.2), radius: 8, x: 0, y: 3)
    }

    // ==========================================
    // 🔍 2. SEARCH BAR
    // ==========================================
    private var searchBarView: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundColor(MedMargTheme.slate400)
                .font(.system(size: 14, weight: .bold))

            TextField("Search reports by order ID, test name, or lab...", text: $searchQuery)
                .font(.system(size: 13))
                .foregroundColor(MedMargTheme.slate900)

            if !searchQuery.isEmpty {
                Button(action: { searchQuery = "" }) {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundColor(MedMargTheme.slate400)
                        .font(.system(size: 14))
                }
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color.white)
        .cornerRadius(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // 📑 3. REPORTS LIST
    // ==========================================
    private var reportsListSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Available Reports (\(filteredReports.count))")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)
                Spacer()
                if isLoadingReports {
                    ProgressView().scaleEffect(0.8)
                }
            }

            if filteredReports.isEmpty && !isLoadingReports {
                emptyReportsView
            } else {
                ForEach(filteredReports) { rep in
                    reportCard(rep: rep)
                }
            }
        }
    }

    private func reportCard(rep: DiagnosticReportModel) -> some View {
        let isExpanded = expandedReportIds.contains(rep.id)

        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Text(rep.id)
                            .font(.system(size: 10, weight: .black, design: .monospaced))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(MedMargTheme.lightTeal)
                            .foregroundColor(MedMargTheme.primaryTeal)
                            .cornerRadius(4)

                        Text("• \(rep.date)")
                            .font(.system(size: 11))
                            .foregroundColor(MedMargTheme.slate500)
                    }

                    Text(rep.title)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(MedMargTheme.slate900)

                    Text(rep.lab)
                        .font(.system(size: 11))
                        .foregroundColor(MedMargTheme.slate500)
                }

                Spacer()

                Button(action: { selectedReportForPreview = rep }) {
                    HStack(spacing: 4) {
                        Image(systemName: "doc.text.fill")
                        Text("View")
                    }
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(MedMargTheme.primaryTeal)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(MedMargTheme.lightTeal)
                    .cornerRadius(8)
                }
            }

            if !rep.biomarkers.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    let displayed = isExpanded ? rep.biomarkers : Array(rep.biomarkers.prefix(3))
                    ForEach(displayed) { bio in
                        HStack {
                            Text(bio.name)
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundColor(MedMargTheme.slate800)
                            Spacer()
                            Text(bio.value)
                                .font(.system(size: 12, weight: .bold, design: .rounded))
                                .foregroundColor(MedMargTheme.slate900)
                        }
                    }

                    if rep.biomarkers.count > 3 {
                        Button(action: {
                            withAnimation {
                                if isExpanded {
                                    expandedReportIds.remove(rep.id)
                                } else {
                                    expandedReportIds.insert(rep.id)
                                }
                            }
                        }) {
                            Text(isExpanded ? "Show Less" : "Show All \(rep.biomarkers.count) Items")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(MedMargTheme.primaryTeal)
                        }
                    }
                }
            }

            Divider()

            HStack {
                if let urlStr = rep.pdfUrl, !urlStr.isEmpty {
                    Button(action: {
                        UIPasteboard.general.string = urlStr
                        showToast("Report link copied")
                    }) {
                        HStack(spacing: 5) {
                            Image(systemName: "square.and.arrow.up")
                            Text("Copy Link")
                        }
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(MedMargTheme.slate700)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(MedMargTheme.slate100)
                        .cornerRadius(8)
                    }
                }

                Spacer()

                Button(action: { selectedReportForPreview = rep }) {
                    HStack(spacing: 5) {
                        Image(systemName: "arrow.down.doc.fill")
                        Text("Open Report")
                    }
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(.white)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(MedMargTheme.primaryTeal)
                    .cornerRadius(8)
                }
            }
        }
        .padding(14)
        .background(Color.white)
        .cornerRadius(16)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(MedMargTheme.slate200, lineWidth: 1))
        .shadow(color: Color.black.opacity(0.02), radius: 6, x: 0, y: 2)
    }

    // ==========================================
    // 📭 EMPTY REPORTS VIEW
    // ==========================================
    private var emptyReportsView: some View {
        VStack(spacing: 14) {
            Image(systemName: "doc.text.magnifyingglass")
                .font(.system(size: 40))
                .foregroundColor(MedMargTheme.primaryTeal.opacity(0.8))
                .padding(.top, 10)

            VStack(spacing: 4) {
                Text(searchQuery.isEmpty ? "No Lab Reports Yet" : "No Reports Matching Search")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(MedMargTheme.slate900)

                Text("Once your booked sample is collected and processed by your selected partner laboratory, your report document will appear here.")
                    .font(.system(size: 11))
                    .foregroundColor(MedMargTheme.slate500)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 20)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(24)
        .background(Color.white)
        .cornerRadius(18)
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // ⚠️ DISCLAIMER CARD
    // ==========================================
    private var reportsDisclaimerCard: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "info.circle.fill")
                .foregroundColor(MedMargTheme.primaryTeal)
                .font(.system(size: 14))
                .padding(.top, 2)

            Text("MedMarg is a sample-collection scheduling platform. Laboratory testing and report generation are performed independently by licensed partner laboratories. Always consult a qualified doctor to interpret lab reports and before making any medical decisions.")
                .font(.system(size: 11))
                .foregroundColor(MedMargTheme.slate600)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white)
        .cornerRadius(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(MedMargTheme.slate200, lineWidth: 1))
    }

    // ==========================================
    // 🌐 FETCH ACTUAL USER REPORTS (NO MOCK FALLBACKS)
    // ==========================================
    private func fetchLiveReports() {
        isLoadingReports = true

        // Only load reports actually associated with completed orders for the logged-in user
        guard let email = user?.email, !email.isEmpty,
              let encoded = email.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://medmarg.com/api/v1/orders?patientEmail=\(encoded)") else {
            self.reports = []
            self.isLoadingReports = false
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 8.0

        URLSession.shared.dataTask(with: req) { data, _, _ in
            var realReports: [DiagnosticReportModel] = []
            if let d = data,
               let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
               let orders = json["orders"] as? [[String: Any]] {
                for ord in orders {
                    let status = (ord["status"] as? String ?? "").uppercased()
                    let reportUrl = ord["reportUrl"] as? String ?? ord["pdfUrl"] as? String ?? ""
                    guard status == "COMPLETED" || !reportUrl.isEmpty else { continue }
                    let ordEmail = (ord["patientEmail"] as? String ?? ord["email"] as? String ?? "").lowercased()
                    if !ordEmail.isEmpty && ordEmail != email.lowercased() { continue }

                    let rep = DiagnosticReportModel(
                        id: ord["id"] as? String ?? "ORD",
                        title: ord["tests"] as? String ?? ord["testName"] as? String ?? "Laboratory Report",
                        date: ord["date"] as? String ?? ord["slot"] as? String ?? "",
                        lab: ord["labName"] as? String ?? "Partner Laboratory",
                        status: status,
                        pdfUrl: reportUrl.isEmpty ? nil : reportUrl,
                        biomarkers: []
                    )
                    realReports.append(rep)
                }
            }

            DispatchQueue.main.async {
                self.reports = realReports
                self.isLoadingReports = false
            }
        }.resume()
    }

    private func showToast(_ message: String) {
        withAnimation(.spring(response: 0.3)) {
            copiedToast = message
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) {
            withAnimation(.spring(response: 0.3)) {
                copiedToast = nil
            }
        }
    }
}

// =========================================================================
// 🖨️ PARTNER LAB REPORT VIEWER SHEET
// =========================================================================

struct LabReportViewerSheet: View {
    let report: DiagnosticReportModel
    let patientName: String
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    VStack(spacing: 6) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("PARTNER LABORATORY REPORT")
                                    .font(.system(size: 11, weight: .black))
                                    .foregroundColor(MedMargTheme.primaryTeal)

                                Text(report.lab)
                                    .font(.system(size: 14, weight: .bold))
                                    .foregroundColor(MedMargTheme.slate900)
                            }
                            Spacer()
                        }

                        Divider()

                        VStack(spacing: 6) {
                            HStack {
                                Text("Customer: \(patientName)")
                                    .font(.system(size: 11, weight: .bold))
                                Spacer()
                                Text("Order ID: \(report.id)")
                                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                            }
                            HStack {
                                Text("Date: \(report.date)")
                                    .font(.system(size: 10))
                                    .foregroundColor(MedMargTheme.slate500)
                                Spacer()
                                Text("Status: \(report.status)")
                                    .font(.system(size: 10, weight: .bold))
                                    .foregroundColor(MedMargTheme.primaryTeal)
                            }
                        }
                    }
                    .padding(14)
                    .background(MedMargTheme.slate50)
                    .cornerRadius(12)

                    Text(report.title)
                        .font(.system(size: 16, weight: .bold))
                        .foregroundColor(MedMargTheme.slate900)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    if let urlStr = report.pdfUrl, let url = URL(string: urlStr) {
                        Link(destination: url) {
                            HStack {
                                Image(systemName: "arrow.up.right.square.fill")
                                Text("Open Laboratory PDF Document")
                            }
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.white)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(MedMargTheme.primaryTeal)
                            .cornerRadius(12)
                        }
                    }

                    Text("Disclaimer: This report is provided directly by the processing partner laboratory. Please consult a qualified physician for medical interpretation and advice.")
                        .font(.system(size: 11))
                        .foregroundColor(MedMargTheme.slate500)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(MedMargTheme.slate50)
                        .cornerRadius(10)
                }
                .padding(16)
            }
            .navigationTitle("Lab Report")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}
