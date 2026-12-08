import SwiftUI

struct UsageView: View {
    @State private var org: Organization?
    @State private var app: AppItem?
    @State private var period = currentPeriod()
    @StateObject private var apps = Loader<[AppItem]>()
    @StateObject private var usage = Loader<UsageSummary>()
    @StateObject private var recon = Loader<[UsageDiscrepancy]>()

    private var validPeriod: Bool { period.range(of: #"^\d{4}-\d{2}$"#, options: .regularExpression) != nil }
    private var key: String { "\(org?.id ?? "")|\(app?.key ?? "")|\(period)" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                OrgPicker(selection: $org)
                Menu {
                    ForEach(apps.data ?? []) { a in Button(a.name) { app = a } }
                } label: { Label(app?.name ?? "Selecciona una aplicación", systemImage: "shippingbox") }
                TextField("Período (AAAA-MM)", text: $period).textFieldStyle(.roundedBorder).autocapitalization(.none)

                Text("Uso del período").font(.headline)
                if org == nil || app == nil || !validPeriod { Text("Selecciona cliente, aplicación e indica el período.").font(.footnote) }
                else {
                    StateBox(loading: usage.loading, error: usage.error, empty: usage.data?.metrics.isEmpty == true, emptyText: "Sin consumo en el período", retry: { Task { await load() } }) {
                        ForEach(usage.data?.metrics ?? []) { m in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(m.metric).font(.subheadline.bold())
                                Row(label: "Consumo", value: "\(num(m.quantity)) \(m.unit ?? "")")
                                Row(label: "Incluido", value: m.included.map(String.init) ?? "Sin límite")
                                Row(label: "Exceso", value: num(m.overage))
                            }.card()
                        }
                    }
                }

                Text("Conciliación").font(.headline)
                if !validPeriod { Text("Indica un período válido.").font(.footnote) }
                else {
                    StateBox(loading: recon.loading, error: recon.error, empty: recon.data?.isEmpty == true, emptyText: "Sin discrepancias entre eventos y agregados", retry: { Task { await load() } }) {
                        ForEach(recon.data ?? []) { d in
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(d.appKey) · \(d.metric)").font(.subheadline.bold())
                                Row(label: "Eventos", value: num(d.eventsSum)); Row(label: "Agregado", value: num(d.aggregate))
                            }.card()
                        }
                    }
                }
            }.padding()
        }
        .navigationTitle("Consumo")
        .task { await apps.load("api/v1/applications") }
        .task(id: key) { await load() }
    }

    private func load() async {
        if let org, let app, validPeriod { await usage.load("api/v1/organizations/\(org.id)/usage", query: ["appKey": app.key, "period": period]) }
        else { await usage.load(nil) }
        await recon.load(validPeriod ? "api/v1/platform/usage/reconciliation" : nil, query: ["period": period])
    }
}
