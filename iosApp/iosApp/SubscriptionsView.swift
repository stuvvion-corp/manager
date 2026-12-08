import SwiftUI

// El backend lista suscripciones solo por organización (sin listado global: PENDIENTE_BACKEND).
struct SubscriptionsView: View {
    let perms: Perms
    @State private var org: Organization?
    @StateObject private var list = PagedLoader<Subscription>()
    @State private var form: FormKind?
    @State private var confirm: ConfirmRequest?

    enum FormKind: Identifiable {
        case assign, change(Subscription), suspend(Subscription)
        var id: String { switch self { case .assign: return "assign"; case .change(let s): return "change\(s.id)"; case .suspend(let s): return "suspend\(s.id)" } }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                OrgPicker(selection: $org)
                if perms.canWrite, org != nil { Button("Asignar plan") { form = .assign }.buttonStyle(.borderedProminent) }
                if org == nil { Text("Selecciona un cliente.").font(.footnote) }
                else {
                    StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "El cliente no tiene suscripciones", retry: { Task { await reload() } }) {
                        ForEach(list.items) { s in card(s) }
                        LoadMoreButton(loader: list)
                    }
                }
            }.padding()
        }
        .navigationTitle("Suscripciones")
        .task(id: org?.id) { await reload() }
        .sheet(item: $form, onDismiss: { Task { await reload() } }) { kind in
            switch kind {
            case .assign: VersionPickerForm(title: "Asignar plan", label: "Asignar", appKey: nil, withTrial: true) { v, trial in
                await attempt { let _: Subscription = try await Api.post("api/v1/platform/organizations/\(org!.id)/subscriptions", body: ["planVersionId": v, "trialDays": trial]) } }
            case .change(let s): VersionPickerForm(title: "Cambiar plan", label: "Cambiar", appKey: s.appKey, withTrial: false) { v, _ in
                await attempt { let _: Subscription = try await Api.post(path(s, "change-plan"), body: ["planVersionId": v, "timing": "PERIOD_END", "expectedVersion": s.version]) } }
            case .suspend(let s): SuspendForm { reason in
                await attempt { let _: Subscription = try await Api.post(path(s, "suspend"), body: ["reason": reason, "expectedVersion": s.version]) } }
            }
        }
        .sheet(item: $confirm, onDismiss: { Task { await reload() } }) { ConfirmSheet(request: $0) }
    }

    private func path(_ s: Subscription, _ action: String) -> String { "api/v1/platform/organizations/\(s.organizationId)/subscriptions/\(s.id)/\(action)" }
    private func reload() async { await list.reload(org.map { "api/v1/platform/organizations/\($0.id)/subscriptions" }) }

    private func simple(_ s: Subscription, _ action: String, _ title: String, _ message: String, _ label: String, destructive: Bool) -> ConfirmRequest {
        ConfirmRequest(title: title, message: message, confirmLabel: label, destructive: destructive, action: {
            await attempt { let _: Subscription = try await Api.post(path(s, action), body: ["expectedVersion": s.version]) }
        })
    }

    @ViewBuilder private func card(_ s: Subscription) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(s.appKey) · \(statusLabel(s.status))").font(.headline)
            Row(label: "Período", value: "\(day(s.periodStart)) → \(day(s.periodEnd))")
            if s.trialEnd != nil { Row(label: "Prueba hasta", value: day(s.trialEnd)) }
            if s.cancelAtPeriodEnd == true { Text("Cancela al fin del período.").font(.caption) }
            if s.pendingPlanVersionId != nil { Text("Cambio de plan pendiente.").font(.caption) }
            if perms.canWrite {
                HStack {
                    if s.status != "CANCELED" && s.status != "SUSPENDED" { Button("Cambiar") { form = .change(s) }.buttonStyle(.bordered) }
                    if ["TRIAL", "ACTIVE", "PAST_DUE"].contains(s.status) { Button("Suspender") { form = .suspend(s) }.buttonStyle(.bordered) }
                    if s.status == "SUSPENDED" { Button("Reactivar") { confirm = simple(s, "reactivate", "Reactivar suscripción", "Se reactivará la suscripción de \(s.appKey).", "Reactivar", destructive: false) }.buttonStyle(.bordered) }
                    if s.status != "CANCELED" { Button("Cancelar") { confirm = simple(s, "cancel", "Cancelar suscripción", "Se cancelará la suscripción de \(s.appKey). Queda registrado en auditoría.", "Cancelar suscripción", destructive: true) }.buttonStyle(.bordered) }
                }
            }
        }.card()
    }
}

/// Elige plan → versión publicada (+ días de prueba al asignar).
private struct VersionPickerForm: View {
    let title: String; let label: String; let appKey: String?; let withTrial: Bool
    let submit: (String, Int) async -> String?
    @StateObject private var plans = PagedLoader<Plan>()
    @StateObject private var detail = Loader<PlanDetail>()
    @State private var plan: Plan?
    @State private var versionId = ""
    @State private var trial = "0"

    private var published: [PlanVersionSummary] { detail.data?.versions.filter { $0.status == "PUBLISHED" } ?? [] }
    private var trialOk: Bool { !withTrial || (Int(trial).map { (0...90).contains($0) } ?? false) }

    var body: some View {
        FormSheet(title: title, submitLabel: label, canSubmit: !versionId.isEmpty && trialOk, submit: { await submit(versionId, Int(trial) ?? 0) }) {
            Picker("Plan", selection: $plan) { Text("Selecciona un plan").tag(Plan?.none); ForEach(plans.items) { Text("\($0.name) · \($0.appKey)").tag(Plan?.some($0)) } }
            Picker("Versión publicada", selection: $versionId) {
                Text(plan != nil && !detail.loading && published.isEmpty ? "Sin versiones publicadas" : "Selecciona una versión").tag("")
                ForEach(published) { Text("v\($0.number) · \(money($0.price.amountMinor, $0.price.currency))").tag($0.id) }
            }
            if withTrial { TextField("Días de prueba (0–90)", text: $trial).keyboardType(.numberPad) }
        }
        .task { await plans.reload("api/v1/platform/plans", query: ["app": appKey], limit: 200) }
        .task(id: plan?.id) { versionId = ""; await detail.load(plan.map { "api/v1/platform/plans/\($0.id)" }) }
    }
}

private struct SuspendForm: View {
    let submit: (String) async -> String?
    @State private var reason = ""
    var body: some View {
        FormSheet(title: "Suspender suscripción", submitLabel: "Suspender", canSubmit: !reason.trimmingCharacters(in: .whitespaces).isEmpty, submit: { await submit(reason.trimmingCharacters(in: .whitespaces)) }) {
            Text("El motivo es obligatorio y queda registrado en auditoría.").font(.footnote)
            TextField("Motivo", text: $reason)
        }
    }
}
