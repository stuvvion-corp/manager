import SwiftUI

/// Dashboard: clientes, catálogo, conciliaciones, incidentes y aprobaciones pendientes.
struct DashboardView: View {
    let perms: Perms
    @StateObject private var orgs = PagedLoader<Organization>()
    @StateObject private var apps = Loader<[AppItem]>()
    @StateObject private var usage = Loader<[UsageDiscrepancy]>()
    @StateObject private var billing = Loader<InvoiceReconciliation>()
    @StateObject private var incidents = PagedLoader<Incident>()
    @StateObject private var approvals = PagedLoader<Approval>()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if !perms.canReadPlatform { Text("Tu usuario no tiene roles de plataforma asignados.") }
                else {
                    let more = orgs.cursor != nil ? "+" : ""
                    let active = orgs.items.filter { $0.status == "ACTIVE" }.count
                    let suspended = orgs.items.filter { $0.status == "SUSPENDED" }.count
                    stat("Clientes", orgs.loading ? "…" : "\(orgs.items.count)\(more)", orgs.error ?? "\(active)\(more) activos · \(suspended)\(more) suspendidos")
                    let openInc = incidents.items.filter { $0.status != "RESOLVED" && $0.status != "CLOSED" }
                    stat("Incidentes abiertos", incidents.loading ? "…" : "\(openInc.count)", incidents.error ?? "\(openInc.filter { $0.severity == "SEV1" || $0.severity == "SEV2" }.count) críticos (SEV1/SEV2)")
                    stat("Aprobaciones pendientes", approvals.loading ? "…" : "\(approvals.items.count)", approvals.error ?? "Esperan una segunda persona")
                    stat("Aplicaciones", apps.loading ? "…" : (apps.data.map { String($0.count) } ?? "—"), apps.error ?? "Catálogo registrado")
                    stat("Discrepancias de consumo", usage.loading ? "…" : (usage.data.map { String($0.count) } ?? "—"), usage.error ?? "Período \(currentPeriod())")
                    if perms.billing {
                        stat("Discrepancias de facturación", billing.loading ? "…" : (billing.data.map { String($0.items.count) } ?? "—"),
                             billing.error ?? (billing.data?.hasMore == true ? "Hay más páginas" : "Conciliación de facturas"))
                    }
                }
            }.padding()
        }
        .navigationTitle("Dashboard")
        .task {
            guard perms.canReadPlatform else { return }
            await orgs.reload("api/v1/organizations", limit: 200)
            await apps.load("api/v1/applications")
            await incidents.reload("api/v1/platform/incidents")
            await approvals.reload("api/v1/platform/approvals", query: ["status": "PENDING"])
            await usage.load("api/v1/platform/usage/reconciliation", query: ["period": currentPeriod()])
            if perms.billing { await billing.load("api/v1/platform/billing/reconciliation") }
        }
    }

    private func stat(_ title: String, _ value: String, _ hint: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundColor(.secondary)
            Text(value).font(.largeTitle.bold())
            Text(hint).font(.caption)
        }.card()
    }
}
