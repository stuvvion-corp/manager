import SwiftUI

struct PlansView: View {
    let perms: Perms
    @State private var app: AppItem?
    @State private var creating = false
    @StateObject private var apps = Loader<[AppItem]>()
    @StateObject private var list = PagedLoader<Plan>()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Menu {
                    Button("Todas las aplicaciones") { app = nil }
                    ForEach(apps.data ?? []) { a in Button(a.name) { app = a } }
                } label: { Label(app?.name ?? "Todas las aplicaciones", systemImage: "shippingbox") }
                if perms.canWrite { Button("Nuevo plan") { creating = true }.buttonStyle(.borderedProminent) }
                StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "No hay planes", retry: { Task { await reload() } }) {
                    ForEach(list.items) { p in
                        NavigationLink { PlanDetailView(perms: perms, plan: p) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.name).font(.headline)
                                Text("\(p.appKey) · \(p.planKey) · \(statusLabel(p.visibility))").font(.caption)
                            }.card()
                        }.buttonStyle(.plain)
                    }
                    LoadMoreButton(loader: list)
                }
            }.padding()
        }
        .navigationTitle("Planes")
        .task { await apps.load("api/v1/applications") }
        .task(id: app?.key) { await reload() }
        .sheet(isPresented: $creating, onDismiss: { Task { await reload() } }) { CreatePlanForm(apps: apps.data ?? []) }
    }
    private func reload() async { await list.reload("api/v1/platform/plans", query: ["app": app?.key]) }
}

private struct CreatePlanForm: View {
    let apps: [AppItem]
    @State private var app: AppItem?
    @State private var planKey = ""
    @State private var name = ""
    @State private var priv = false
    @State private var org: Organization?
    var body: some View {
        FormSheet(title: "Nuevo plan", submitLabel: "Crear", canSubmit: app != nil && !planKey.isEmpty && !name.isEmpty && (!priv || org != nil), submit: {
            await attempt {
                let _: Plan = try await Api.post("api/v1/platform/plans", body: [
                    "appKey": app!.key, "planKey": planKey.trimmingCharacters(in: .whitespaces), "name": name.trimmingCharacters(in: .whitespaces),
                    "visibility": priv ? "PRIVATE" : "PUBLIC", "organizationId": (priv && org != nil) ? (org!.id as Any) : (NSNull() as Any),
                ])
            }
        }) {
            Picker("Aplicación", selection: $app) { Text("Selecciona…").tag(AppItem?.none); ForEach(apps) { Text($0.name).tag(AppItem?.some($0)) } }
            TextField("Clave del plan", text: $planKey).autocapitalization(.none)
            TextField("Nombre", text: $name)
            Toggle("Privada (un cliente)", isOn: $priv)
            if priv { OrgPicker(selection: $org) }
        }
    }
}

struct PlanDetailView: View {
    let perms: Perms
    let plan: Plan
    @StateObject private var detail = Loader<PlanDetail>()
    @State private var editor: EditorRequest?
    @State private var confirm: ConfirmRequest?
    @State private var loadError: String?

    struct EditorRequest: Identifiable { let id = UUID(); let version: PlanVersion? }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("\(plan.appKey) · \(plan.planKey)").font(.footnote)
                if perms.canWrite { Button("Nueva versión") { editor = EditorRequest(version: nil) }.buttonStyle(.borderedProminent) }
                Text("Publicar y retirar exigen que el aprobador sea distinto al autor (cuatro ojos del backend).").font(.footnote).foregroundColor(.secondary)
                if let loadError { Text(loadError).foregroundColor(.red).font(.footnote) }
                StateBox(loading: detail.loading, error: detail.error, empty: detail.data?.versions.isEmpty == true, emptyText: "Este plan aún no tiene versiones", retry: { Task { await reload() } }) {
                    ForEach(detail.data?.versions ?? []) { v in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("v\(v.number) · \(statusLabel(v.status))").font(.headline)
                            Row(label: "Precio", value: "\(money(v.price.amountMinor, v.price.currency)) \(v.price.chargeType)\(v.price.period.map { " · \($0)" } ?? "")")
                            Row(label: "Publicada", value: dateTime(v.publishedAt)); Row(label: "Retirada", value: dateTime(v.retiredAt))
                            HStack {
                                if perms.canWrite && v.status == "DRAFT" { Button("Editar") { Task { await openEdit(v) } }.buttonStyle(.bordered) }
                                if perms.admin && v.status == "DRAFT" { Button("Publicar") { confirm = action(v, "publish") }.buttonStyle(.borderedProminent) }
                                if perms.admin && v.status == "PUBLISHED" { Button("Retirar") { confirm = action(v, "retire") }.buttonStyle(.bordered) }
                            }
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle(plan.name)
        .task { await reload() }
        .sheet(item: $editor, onDismiss: { Task { await reload() } }) { VersionForm(planId: plan.id, editing: $0.version) }
        .sheet(item: $confirm, onDismiss: { Task { await reload() } }) { ConfirmSheet(request: $0) }
    }

    private func reload() async { await detail.load("api/v1/platform/plans/\(plan.id)") }

    private func openEdit(_ v: PlanVersionSummary) async {
        do { let full: PlanVersion = try await Api.get("api/v1/platform/plans/\(plan.id)/versions/\(v.id)"); loadError = nil; editor = EditorRequest(version: full) }
        catch { loadError = error.localizedDescription }
    }

    private func action(_ v: PlanVersionSummary, _ kind: String) -> ConfirmRequest {
        let publish = kind == "publish"
        return ConfirmRequest(
            title: publish ? "Publicar versión" : "Retirar versión",
            message: publish ? "La versión v\(v.number) quedará disponible y ya no podrá editarse." : "La versión v\(v.number) dejará de estar disponible para nuevas suscripciones.",
            confirmLabel: publish ? "Publicar" : "Retirar", destructive: !publish,
            action: { await attempt { let _: PlanVersion = try await Api.post("api/v1/platform/plans/\(plan.id)/versions/\(v.id)/\(kind)", body: ["expectedVersion": v.version]) } }
        )
    }
}

private struct GrantRow: Identifiable { let id = UUID(); var key = ""; var value = ""; var flag = false }

struct VersionForm: View {
    let planId: String
    let editing: PlanVersion?
    @StateObject private var defs = Loader<[EntitlementDef]>()
    @State private var currency = "USD"
    @State private var amount = "0"
    @State private var chargeType = "RECURRING"
    @State private var period = "MONTHLY"
    @State private var rows: [GrantRow] = []
    @State private var loaded = false

    private func isBool(_ key: String) -> Bool { (defs.data?.first { $0.key == key }?.type ?? "").uppercased().contains("BOOL") }
    private var ok: Bool { Int(amount) != nil && currency.count == 3 && !chargeType.isEmpty && rows.allSatisfy { !$0.key.isEmpty } }

    var body: some View {
        FormSheet(title: editing.map { "Editar versión \($0.number)" } ?? "Nueva versión (borrador)", submitLabel: editing == nil ? "Crear borrador" : "Guardar", canSubmit: ok, submit: {
            await attempt {
                let grants: [[String: Any]] = rows.map { r in
                    isBool(r.key) ? ["key": r.key, "boolValue": r.flag] : ["key": r.key, "intValue": (Int(r.value).map { $0 as Any } ?? (NSNull() as Any))]
                }
                let content: [String: Any] = [
                    "price": ["currency": currency.uppercased(), "amountMinor": Int(amount) ?? 0, "chargeType": chargeType, "period": period.isEmpty ? NSNull() : period] as [String: Any],
                    "grants": grants,
                ]
                if let editing {
                    let _: PlanVersion = try await Api.patch("api/v1/platform/plans/\(planId)/versions/\(editing.id)", body: ["content": content, "expectedVersion": editing.version])
                } else {
                    let _: PlanVersion = try await Api.post("api/v1/platform/plans/\(planId)/versions", body: content)
                }
            }
        }) {
            TextField("Moneda (ISO)", text: $currency).autocapitalization(.allCharacters)
            TextField("Importe (unidades menores)", text: $amount).keyboardType(.numberPad)
            TextField("Tipo de cargo (p. ej. RECURRING)", text: $chargeType).autocapitalization(.allCharacters)
            TextField("Período (p. ej. MONTHLY)", text: $period).autocapitalization(.allCharacters)
            Text("Valores válidos de cargo/período: ver OpenAPI del backend.").font(.footnote).foregroundColor(.secondary)
            Section("Límites y capacidades") {
                ForEach($rows) { $r in
                    VStack(alignment: .leading) {
                        Picker("Capacidad", selection: $r.key) { Text("Selecciona…").tag(""); ForEach(defs.data ?? []) { Text($0.key).tag($0.key) } }
                        if isBool(r.key) { Toggle("Habilitada", isOn: $r.flag) } else { TextField("Límite", text: $r.value).keyboardType(.numberPad) }
                    }
                }
                .onDelete { rows.remove(atOffsets: $0) }
                Button("Añadir capacidad") { rows.append(GrantRow()) }
            }
        }
        .task {
            await defs.load("api/v1/entitlement-definitions")
            guard !loaded, let editing else { loaded = true; return }
            loaded = true
            currency = editing.price.currency; amount = String(editing.price.amountMinor)
            chargeType = editing.price.chargeType; period = editing.price.period ?? ""
            rows = editing.grants.map { GrantRow(key: $0.key, value: $0.intValue.map(String.init) ?? "", flag: $0.boolValue ?? false) }
        }
    }
}
