import SwiftUI

// Tarifas (PUT /platform/billing/rates) pendientes de UI.
struct BillingView: View {
    let perms: Perms
    @State private var org: Organization?
    @StateObject private var list = PagedLoader<Invoice>()
    @StateObject private var recon = Loader<InvoiceReconciliation>()
    @State private var confirm: ConfirmRequest?
    @State private var showRun = false
    @State private var voidInvoice: Invoice?
    @State private var run: RunResult?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                OrgPicker(selection: $org)
                if perms.billing { Button("Ejecutar facturación") { showRun = true }.buttonStyle(.borderedProminent) }
                if let run { Text("Período \(run.period): \(run.created) creadas · \(run.skippedExisting) ya existentes · \(run.skippedEmpty) sin consumo.").font(.footnote) }

                if org == nil { Text("Selecciona un cliente para ver sus facturas.").font(.footnote) }
                else {
                    StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "El cliente no tiene facturas", retry: { Task { await reload() } }) {
                        ForEach(list.items) { card($0) }
                        LoadMoreButton(loader: list)
                    }
                }

                Text("Conciliación de facturas").font(.headline)
                StateBox(loading: recon.loading, error: recon.error, empty: recon.data?.items.isEmpty == true, emptyText: "Sin discrepancias entre totales y líneas", retry: { Task { await recon.load("api/v1/platform/billing/reconciliation") } }) {
                    ForEach(recon.data?.items ?? []) { d in Text("\(d.invoiceId): total \(d.totalMinor) vs líneas \(d.linesSumMinor)").font(.caption) }
                    if recon.data?.hasMore == true { Text("Hay más discrepancias; se muestra la primera página.").font(.caption) }
                }
            }.padding()
        }
        .navigationTitle("Facturación")
        .task { await recon.load("api/v1/platform/billing/reconciliation") }
        .task(id: org?.id) { await reload() }
        .sheet(isPresented: $showRun, onDismiss: { Task { await reload(); await recon.load("api/v1/platform/billing/reconciliation") } }) { RunForm { run = $0 } }
        .sheet(item: $voidInvoice, onDismiss: { Task { await reload() } }) { inv in VoidForm(invoice: inv) }
        .sheet(item: $confirm, onDismiss: { Task { await reload() } }) { ConfirmSheet(request: $0) }
    }

    private func reload() async { await list.reload(org.map { "api/v1/organizations/\($0.id)/invoices" }) }

    private func transition(_ i: Invoice, _ action: String, _ title: String, _ message: String, _ label: String) -> ConfirmRequest {
        ConfirmRequest(title: title, message: message, confirmLabel: label, action: {
            await attempt { let _: Invoice = try await Api.post("api/v1/platform/billing/invoices/\(i.id)/\(action)", body: ["expectedVersion": i.version]) }
        })
    }

    @ViewBuilder private func card(_ i: Invoice) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(i.period) · \(statusLabel(i.status))").font(.headline)
            Row(label: "Total", value: money(i.totalMinor, i.currency))
            ForEach(Array(i.lines.enumerated()), id: \.offset) { _, l in
                Text("\(l.description) · \(num(l.quantity)) × \(money(l.unitPriceMinor, i.currency)) = \(money(l.amountMinor, i.currency))").font(.caption)
            }
            if perms.billing {
                HStack {
                    if i.status == "DRAFT" { Button("Emitir") { confirm = transition(i, "issue", "Emitir factura", "Se emitirá la factura de \(i.period); dejará de ser borrador.", "Emitir") }.buttonStyle(.bordered) }
                    if i.status == "ISSUED" { Button("Pagada") { confirm = transition(i, "pay", "Marcar como pagada", "Se registrará el pago de la factura de \(i.period).", "Marcar pagada") }.buttonStyle(.bordered) }
                    if i.status == "DRAFT" || i.status == "ISSUED" { Button("Anular") { voidInvoice = i }.buttonStyle(.bordered) }
                }
            }
        }.card()
    }
}

private struct RunForm: View {
    let onResult: (RunResult) -> Void
    @State private var period = currentPeriod()
    var body: some View {
        FormSheet(title: "Ejecutar facturación", submitLabel: "Ejecutar", canSubmit: period.range(of: #"^\d{4}-\d{2}$"#, options: .regularExpression) != nil, submit: {
            await attempt { let r: RunResult = try await Api.post("api/v1/platform/billing/runs", query: ["period": period]); onResult(r) }
        }) {
            Text("Genera borradores para el período. Es idempotente: las facturas existentes se omiten.").font(.footnote)
            TextField("Período (AAAA-MM)", text: $period).autocapitalization(.none)
        }
    }
}

private struct VoidForm: View {
    let invoice: Invoice
    @State private var reason = ""
    var body: some View {
        FormSheet(title: "Anular factura", submitLabel: "Anular", submit: {
            await attempt {
                var body: [String: Any] = ["expectedVersion": invoice.version]
                if !reason.trimmingCharacters(in: .whitespaces).isEmpty { body["reason"] = reason.trimmingCharacters(in: .whitespaces) }
                let _: Invoice = try await Api.post("api/v1/platform/billing/invoices/\(invoice.id)/void", body: body)
            }
        }) {
            Text("La anulación es definitiva y queda registrada en auditoría.").font(.footnote)
            TextField("Motivo (opcional)", text: $reason)
        }
    }
}
