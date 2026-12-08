import SwiftUI

private func bodyValue(_ s: String?) -> Any { (s?.isEmpty == false) ? s! : NSNull() }

// MARK: - Aprobaciones (cuatro ojos)

private struct Decision: Identifiable { let a: Approval; let approve: Bool; var id: String { a.id } }

struct ApprovalsView: View {
    let perms: Perms
    let me: String
    @State private var status = "PENDING"
    @StateObject private var list = PagedLoader<Approval>()
    @State private var decision: Decision?
    @State private var creating = false
    @State private var actionError: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    FilterMenu(title: "Estado", options: ["PENDING", "APPROVED", "REJECTED", "EXPIRED", "CANCELED", "CONSUMED"], selection: $status, allLabel: "Todas")
                    if perms.canRequestApproval { Button("Solicitar") { creating = true }.glassButton(prominent: true) }
                }
                if let actionError { Text(actionError).foregroundColor(.red).font(.footnote) }
                StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "No hay aprobaciones para este filtro", retry: { Task { await load() } }) {
                    ForEach(list.items) { a in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack { Text(a.action).font(.headline); Spacer(); StatusChip(value: a.status) }
                            Text("\(a.targetType):\(a.targetId)").font(.caption).foregroundColor(.secondary)
                            Text(a.reason).font(.subheadline)
                            Row(label: "Solicitante", value: a.requestedBy); Row(label: "Vence", value: dateTime(a.expiresAt))
                            if a.status == "PENDING" {
                                HStack {
                                    if perms.canDecide && a.requestedBy != me {
                                        Button("Aprobar") { decision = Decision(a: a, approve: true) }.glassButton(prominent: true)
                                        Button("Rechazar") { decision = Decision(a: a, approve: false) }.glassButton()
                                    }
                                    if a.requestedBy == me {
                                        Button("Cancelar") {
                                            Task {
                                                actionError = await attempt { let _: Approval = try await Api.post("api/v1/platform/approvals/\(a.id)/cancel") }
                                                await load()
                                            }
                                        }.glassButton()
                                    }
                                }
                            }
                        }.card()
                    }
                    LoadMoreButton(loader: list)
                }
            }.padding()
        }
        .navigationTitle("Aprobaciones")
        .task(id: status) { await load() }
        .sheet(item: $decision) { d in DecisionSheet(decision: d) { await load() } }
        .sheet(isPresented: $creating) { NewApprovalSheet { await load() } }
    }

    private func load() async { await list.reload("api/v1/platform/approvals", query: ["status": status]) }
}

private struct DecisionSheet: View {
    let decision: Decision
    let done: () async -> Void
    @State private var note = ""
    var body: some View {
        FormSheet(title: decision.approve ? "Aprobar solicitud" : "Rechazar solicitud", submitLabel: decision.approve ? "Aprobar" : "Rechazar", submit: {
            let err = await attempt {
                let _: Approval = try await Api.post("api/v1/platform/approvals/\(decision.a.id)/\(decision.approve ? "approve" : "reject")",
                                                    body: ["note": bodyValue(note), "expectedVersion": decision.a.version])
            }
            if err == nil { await done() }
            return err
        }) {
            Text("\(decision.a.action) · \(decision.a.targetType):\(decision.a.targetId)").font(.footnote)
            TextField("Nota (opcional)", text: $note, axis: .vertical)
        }
    }
}

private struct NewApprovalSheet: View {
    let done: () async -> Void
    @State private var action = ""; @State private var type = ""; @State private var target = ""
    @State private var reason = ""; @State private var ttl = "60"
    var body: some View {
        FormSheet(title: "Solicitar aprobación", submitLabel: "Enviar",
                  canSubmit: !action.isEmpty && !type.isEmpty && !target.isEmpty && reason.trimmingCharacters(in: .whitespaces).count >= 10, submit: {
            let err = await attempt {
                let _: Approval = try await Api.post("api/v1/platform/approvals", body: [
                    "action": action, "targetType": type, "targetId": target, "organizationId": NSNull(), "reason": reason, "ttlMinutes": Int(ttl) ?? 60])
            }
            if err == nil { await done() }
            return err
        }) {
            TextField("Acción (impersonation.start)", text: $action).autocapitalization(.none)
            TextField("Tipo de objetivo", text: $type).autocapitalization(.none)
            TextField("Id de objetivo", text: $target).autocapitalization(.none)
            TextField("Motivo (10–500)", text: $reason, axis: .vertical)
            TextField("Vigencia (minutos)", text: $ttl).keyboardType(.numberPad)
        }
    }
}

// MARK: - Incidentes

private let incidentStatuses = ["OPEN", "ACK", "INVESTIGATING", "MITIGATED", "RESOLVED", "CLOSED"]

struct IncidentsView: View {
    let perms: Perms
    @State private var status = ""
    @StateObject private var list = PagedLoader<Incident>()
    @State private var creating = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("SEV1/SEV2 envían notificación push.").font(.footnote).foregroundColor(.secondary)
                HStack {
                    FilterMenu(title: "Estado", options: incidentStatuses, selection: $status)
                    if perms.canWrite { Button("Nuevo") { creating = true }.glassButton(prominent: true) }
                }
                StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "Sin incidentes para este filtro", retry: { Task { await load() } }) {
                    ForEach(list.items) { i in
                        NavigationLink { IncidentDetailView(id: i.id, perms: perms) } label: {
                            VStack(alignment: .leading, spacing: 6) {
                                HStack(spacing: 8) { StatusChip(value: i.severity); StatusChip(value: i.status) }
                                Text(i.title).font(.headline).foregroundColor(.primary).multilineTextAlignment(.leading)
                                Text("\(i.source ?? "")\(i.appKey.map { " · " + $0 } ?? "") · \(dateTime(i.createdAt))").font(.caption).foregroundColor(.secondary)
                            }.card()
                        }.buttonStyle(.plain)
                    }
                    LoadMoreButton(loader: list)
                }
            }.padding()
        }
        .navigationTitle("Incidentes")
        .task(id: status) { await load() }
        .sheet(isPresented: $creating) { NewIncidentSheet { await load() } }
    }

    private func load() async { await list.reload("api/v1/platform/incidents", query: ["status": status]) }
}

private struct NewIncidentSheet: View {
    let done: () async -> Void
    @State private var title = ""; @State private var desc = ""; @State private var sev = "SEV3"; @State private var app = ""
    var body: some View {
        FormSheet(title: "Nuevo incidente", submitLabel: "Crear", canSubmit: title.trimmingCharacters(in: .whitespaces).count > 2, submit: {
            let err = await attempt {
                let _: Incident = try await Api.post("api/v1/platform/incidents", body: ["title": title, "description": bodyValue(desc), "severity": sev, "appKey": bodyValue(app)])
            }
            if err == nil { await done() }
            return err
        }) {
            TextField("Título", text: $title)
            TextField("Descripción", text: $desc, axis: .vertical)
            Picker("Severidad", selection: $sev) { ForEach(["SEV1", "SEV2", "SEV3", "SEV4"], id: \.self) { Text($0).tag($0) } }
            TextField("Aplicación (opcional)", text: $app).autocapitalization(.none)
        }
    }
}

private enum IncidentAction: String, Identifiable { case assign, transition, comment; var id: String { rawValue } }

struct IncidentDetailView: View {
    let id: String
    let perms: Perms
    @StateObject private var detail = Loader<IncidentDetail>()
    @State private var action: IncidentAction?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                StateBox(loading: detail.loading, error: detail.error, empty: detail.data == nil, emptyText: "No encontrado", retry: { Task { await load() } }) {
                    if let inc = detail.data?.incident {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 8) { StatusChip(value: inc.severity); StatusChip(value: inc.status) }
                            Text(inc.title).font(.title3.bold())
                            if let d = inc.description { Text(d).font(.subheadline) }
                            Row(label: "Asignado", value: inc.assignedTo ?? "—"); Row(label: "Origen", value: (inc.source ?? "") + (inc.appKey.map { " · " + $0 } ?? ""))
                            Row(label: "Creado", value: dateTime(inc.createdAt)); Row(label: "Reconocido", value: dateTime(inc.acknowledgedAt)); Row(label: "Resuelto", value: dateTime(inc.resolvedAt))
                        }.card()
                        if perms.canWrite {
                            HStack {
                                Button("Asignar") { action = .assign }.glassButton()
                                Button("Estado") { action = .transition }.glassButton()
                                Button("Comentar") { action = .comment }.glassButton(prominent: true)
                            }
                        }
                        Text("Línea de tiempo").font(.headline)
                        ForEach(detail.data?.events ?? []) { e in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(e.type + ((e.fromStatus != nil && e.toStatus != nil) ? " · \(e.fromStatus!) → \(e.toStatus!)" : "")).font(.subheadline.bold())
                                if let b = e.body { Text(b).font(.subheadline) }
                                Text("\(e.author) · \(dateTime(e.createdAt))").font(.caption).foregroundColor(.secondary)
                            }.card()
                        }
                    }
                }
            }.padding()
        }
        .navigationTitle("Incidente")
        .task { await load() }
        .sheet(item: $action) { a in
            if let inc = detail.data?.incident { IncidentActionSheet(action: a, incident: inc) { await load() } }
        }
    }

    private func load() async { await detail.load("api/v1/platform/incidents/\(id)") }
}

private struct IncidentActionSheet: View {
    let action: IncidentAction
    let incident: Incident
    let done: () async -> Void
    @State private var text = ""
    @State private var next = ""
    var body: some View {
        FormSheet(title: action == .assign ? "Asignar incidente" : (action == .transition ? "Cambiar estado" : "Comentar"),
                  submitLabel: action == .comment ? "Publicar" : "Aplicar",
                  canSubmit: action == .transition ? (!next.isEmpty && next != incident.status) : !text.trimmingCharacters(in: .whitespaces).isEmpty, submit: {
            let base = "api/v1/platform/incidents/\(incident.id)"
            let err = await attempt {
                switch action {
                case .assign: let _: Incident = try await Api.post("\(base)/assign", body: ["assignee": text, "expectedVersion": incident.version])
                case .transition: let _: Incident = try await Api.post("\(base)/transition", body: ["status": next, "note": bodyValue(text), "expectedVersion": incident.version])
                case .comment: let _: IncidentEvent = try await Api.post("\(base)/comments", body: ["body": text])
                }
            }
            if err == nil { await done() }
            return err
        }) {
            switch action {
            case .assign: TextField("Usuario (subject)", text: $text).autocapitalization(.none)
            case .transition:
                Picker("Nuevo estado", selection: $next) { ForEach(incidentStatuses, id: \.self) { Text($0).tag($0) } }
                TextField("Nota (opcional)", text: $text, axis: .vertical)
            case .comment: TextField("Comentario", text: $text, axis: .vertical)
            }
        }
        .onAppear { next = incident.status }
    }
}

// MARK: - Impersonación

struct ImpersonationsView: View {
    let perms: Perms
    @State private var org: Organization?
    @StateObject private var list = PagedLoader<Impersonation>()
    @State private var creating = false
    @State private var grant: StartedImpersonation?
    @State private var confirm: ConfirmRequest?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Acceso temporal y auditado: máx. 30 min, una sesión activa por administrador.").font(.footnote).foregroundColor(.secondary)
                OrgPicker(selection: $org, allLabel: "Todos los clientes")
                if perms.canImpersonate { Button("Iniciar sesión suplantada") { creating = true }.glassButton(prominent: true) }
                StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "Sin sesiones de impersonación", retry: { Task { await load() } }) {
                    ForEach(list.items) { s in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack { Text(s.targetUserId).font(.headline); Spacer(); StatusChip(value: s.status) }
                            Text(s.reason).font(.subheadline)
                            Row(label: "Aplicación", value: s.appKey); Row(label: "Actor", value: s.actorId); Row(label: "Vence", value: dateTime(s.expiresAt))
                            if s.status == "ACTIVE" && perms.canImpersonate {
                                Button("Terminar") {
                                    confirm = ConfirmRequest(title: "Terminar sesión", message: "Se cerrará la sesión suplantada de \(s.targetUserId).", confirmLabel: "Terminar", destructive: true) {
                                        let err = await attempt { _ = try await Api.send("POST", "api/v1/platform/impersonations/\(s.id)/end", body: [:]) }
                                        if err == nil { await load() }
                                        return err
                                    }
                                }.glassButton()
                            }
                        }.card()
                    }
                    LoadMoreButton(loader: list)
                }
            }.padding()
        }
        .navigationTitle("Impersonación")
        .task(id: org?.id) { await load() }
        .sheet(isPresented: $creating) { StartImpersonationSheet { grant = $0; await load() } }
        .sheet(item: $confirm) { ConfirmSheet(request: $0) }
        .sheet(isPresented: Binding(get: { grant != nil }, set: { if !$0 { grant = nil } })) {
            NavigationStack {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Se muestra una sola vez. Entrégalo a la aplicación destino; caduca \(dateTime(grant?.session.expiresAt)).").font(.footnote)
                    Text(grant?.grantToken ?? "").font(.system(.footnote, design: .monospaced)).textSelection(.enabled).card()
                    Button("Copiar") { UIPasteboard.general.string = grant?.grantToken }.glassButton()
                    Spacer()
                }.padding().navigationTitle("Token de acceso").background(AmbientBackground())
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Listo") { grant = nil } } }
            }
        }
    }

    private func load() async { await list.reload("api/v1/platform/impersonations", query: ["organizationId": org?.id]) }
}

private struct StartImpersonationSheet: View {
    let done: (StartedImpersonation) async -> Void
    @State private var org: Organization?
    @State private var app: AppItem?
    @State private var target = ""; @State private var reason = ""; @State private var minutes = "15"; @State private var approval = ""
    @StateObject private var apps = Loader<[AppItem]>()
    var body: some View {
        FormSheet(title: "Iniciar impersonación", submitLabel: "Iniciar",
                  canSubmit: org != nil && app != nil && !target.isEmpty && reason.trimmingCharacters(in: .whitespaces).count >= 10, submit: {
            var started: StartedImpersonation?
            let err = await attempt {
                started = try await Api.post("api/v1/platform/impersonations", body: [
                    "targetUserId": target, "organizationId": org!.id, "appKey": app!.key, "reason": reason,
                    "durationMinutes": Int(minutes) ?? 15, "approvalId": bodyValue(approval)])
            }
            if err == nil, let started { await done(started) }
            return err
        }) {
            OrgPicker(selection: $org)
            Menu { ForEach(apps.data ?? []) { a in Button(a.name) { app = a } } } label: { Label(app?.name ?? "Selecciona una aplicación", systemImage: "shippingbox") }
            TextField("Usuario objetivo (subject)", text: $target).autocapitalization(.none)
            TextField("Motivo (10–500)", text: $reason, axis: .vertical)
            TextField("Duración (1–30 min)", text: $minutes).keyboardType(.numberPad)
            TextField("Id de aprobación (si se exige)", text: $approval).autocapitalization(.none)
        }
        .task { await apps.load("api/v1/applications") }
    }
}

// MARK: - Integraciones

struct IntegrationsView: View {
    let perms: Perms
    @State private var tab = "catalog"
    @StateObject private var catalog = Loader<[Integration]>()
    @StateObject private var installs = PagedLoader<IntegrationInstall>()
    @State private var org: Organization?
    @State private var status = ""
    @State private var confirm: ConfirmRequest?
    @State private var manual: IntegrationInstall?
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Picker("Vista", selection: $tab) { Text("Catálogo").tag("catalog"); Text("Instalaciones").tag("installs") }.pickerStyle(.segmented)
                if tab == "catalog" { catalogView } else { installsView }
            }.padding()
        }
        .navigationTitle("Integraciones")
        .task { await catalog.load("api/v1/platform/integrations") }
        .task(id: "\(org?.id ?? "")|\(status)") { await loadInstalls() }
        .sheet(item: $confirm) { ConfirmSheet(request: $0) }
        .sheet(item: $manual) { i in ManualPaymentSheet(install: i) { await loadInstalls() } }
    }

    @ViewBuilder private var catalogView: some View {
        StateBox(loading: catalog.loading, error: catalog.error, empty: catalog.data?.isEmpty == true, emptyText: "Sin integraciones en el catálogo", retry: { Task { await catalog.load("api/v1/platform/integrations") } }) {
            ForEach(catalog.data ?? []) { i in
                VStack(alignment: .leading, spacing: 6) {
                    HStack { Text(i.name).font(.headline); Spacer(); StatusChip(value: i.status) }
                    if let d = i.description { Text(d).font(.subheadline) }
                    Row(label: "Clave", value: i.key); Row(label: "Apps", value: i.appKeys.joined(separator: ", ")); Row(label: "Precio", value: i.terms.priceText)
                    if perms.canWrite && i.status == "ACTIVE" {
                        Button("Retirar") {
                            confirm = ConfirmRequest(title: "Retirar integración", message: "«\(i.name)» dejará de estar disponible para nuevas instalaciones.", confirmLabel: "Retirar", destructive: true) {
                                let err = await attempt { let _: Integration = try await Api.post("api/v1/platform/integrations/\(i.key)/retire", body: ["expectedVersion": i.version]) }
                                if err == nil { await catalog.load("api/v1/platform/integrations") }
                                return err
                            }
                        }.glassButton()
                    }
                }.card()
            }
        }
    }

    @ViewBuilder private var installsView: some View {
        OrgPicker(selection: $org, allLabel: "Todos los clientes")
        FilterMenu(title: "Estado", options: ["REQUESTED", "PENDING_PAYMENT", "ACTIVE", "DISABLED", "REJECTED"], selection: $status)
        StateBox(loading: installs.loading, error: installs.error, empty: installs.items.isEmpty, emptyText: "Sin instalaciones", retry: { Task { await loadInstalls() } }) {
            ForEach(installs.items) { i in
                VStack(alignment: .leading, spacing: 6) {
                    HStack { Text(i.appKey).font(.headline); Spacer(); StatusChip(value: i.status) }
                    Row(label: "Precio", value: i.terms.priceText); Row(label: "Solicitada", value: dateTime(i.createdAt)); Row(label: "Por", value: i.requestedBy ?? "—")
                    HStack {
                        if let u = i.checkoutUrl, let url = URL(string: u) { Button("Pago") { openURL(url) }.glassButton() }
                        if perms.billing && i.status == "PENDING_PAYMENT" { Button("Confirmar pago") { manual = i }.glassButton(prominent: true) }
                    }
                    HStack {
                        if perms.canWrite && (i.status == "REQUESTED" || i.status == "PENDING_PAYMENT") { installAction(i, "reject", "Rechazar instalación", "Rechazar") }
                        if perms.canWrite && i.status == "ACTIVE" { installAction(i, "disable", "Deshabilitar instalación", "Deshabilitar") }
                    }
                }.card()
            }
            LoadMoreButton(loader: installs)
        }
    }

    private func installAction(_ i: IntegrationInstall, _ path: String, _ title: String, _ label: String) -> some View {
        Button(label) {
            confirm = ConfirmRequest(title: title, message: "La operación queda registrada en auditoría.", confirmLabel: label, destructive: true) {
                let err = await attempt { let _: IntegrationInstall = try await Api.post("api/v1/platform/integration-installs/\(i.id)/\(path)", body: ["expectedVersion": i.version]) }
                if err == nil { await loadInstalls() }
                return err
            }
        }.glassButton()
    }

    private func loadInstalls() async { await installs.reload("api/v1/platform/integration-installs", query: ["organizationId": org?.id, "status": status]) }
}

extension IntegrationInstall: Hashable {
    static func == (l: IntegrationInstall, r: IntegrationInstall) -> Bool { l.id == r.id }
    func hash(into h: inout Hasher) { h.combine(id) }
}

private struct ManualPaymentSheet: View {
    let install: IntegrationInstall
    let done: () async -> Void
    @State private var ref = ""
    var body: some View {
        FormSheet(title: "Confirmar pago manual", submitLabel: "Confirmar", canSubmit: ref.trimmingCharacters(in: .whitespaces).count >= 3, submit: {
            let err = await attempt { let _: IntegrationInstall = try await Api.post("api/v1/platform/integration-installs/\(install.id)/confirm-payment", body: ["reference": ref, "expectedVersion": install.version]) }
            if err == nil { await done() }
            return err
        }) { TextField("Referencia del pago", text: $ref) }
    }
}

// MARK: - Pagos

struct PaymentsView: View {
    let perms: Perms
    @State private var org: Organization?
    @State private var status = ""
    @State private var provider = ""
    @StateObject private var list = PagedLoader<Payment>()
    @State private var recon: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                OrgPicker(selection: $org, allLabel: "Todos los clientes")
                HStack {
                    FilterMenu(title: "Estado", options: ["PENDING", "SUCCEEDED", "EXPIRED", "CANCELLED"], selection: $status)
                    FilterMenu(title: "Pasarela", options: ["STRIPE", "NUVEI"], selection: $provider, allLabel: "Todas")
                }
                if perms.canWrite {
                    Button("Conciliar con la pasarela") {
                        Task {
                            do {
                                let r: ReconcileResult = try await Api.post("api/v1/platform/payments/reconcile")
                                recon = "Revisados \(r.checked) · liquidados \(r.settled) · vencidos \(r.expired) · reembolsos \(r.refundsUpdated)"
                            } catch { recon = error.localizedDescription }
                            await load()
                        }
                    }.glassButton()
                }
                if let recon { Text(recon).font(.footnote) }
                StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "Sin pagos para este filtro", retry: { Task { await load() } }) {
                    ForEach(list.items) { p in
                        NavigationLink { PaymentDetailView(payment: p, perms: perms) } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                HStack { Text(money(p.amountMinor, p.currency)).font(.title3.bold()).foregroundColor(.primary); Spacer(); StatusChip(value: p.status) }
                                Text("\(p.purpose) · \(p.provider)").font(.caption).foregroundColor(.secondary)
                                Text(dateTime(p.createdAt)).font(.caption).foregroundColor(.secondary)
                            }.card()
                        }.buttonStyle(.plain)
                    }
                    LoadMoreButton(loader: list)
                }
            }.padding()
        }
        .navigationTitle("Pagos")
        .task(id: "\(org?.id ?? "")|\(status)|\(provider)") { await load() }
    }

    private func load() async { await list.reload("api/v1/platform/payments", query: ["organizationId": org?.id, "status": status, "provider": provider]) }
}

struct PaymentDetailView: View {
    let payment: Payment
    let perms: Perms
    @StateObject private var refunds = Loader<[Refund]>()
    @State private var refunding = false
    @State private var manual: Refund?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    StatusChip(value: payment.status)
                    Row(label: "Referencia", value: payment.providerReference ?? "—"); Row(label: "Creado", value: dateTime(payment.createdAt)); Row(label: "Liquidado", value: dateTime(payment.settledAt))
                }.card()
                HStack { Text("Reembolsos").font(.headline); Spacer()
                    if perms.canRefund && payment.status == "SUCCEEDED" { Button("Reembolsar") { refunding = true }.glassButton(prominent: true) } }
                StateBox(loading: refunds.loading, error: refunds.error, empty: refunds.data?.isEmpty == true, emptyText: "Sin reembolsos", retry: { Task { await load() } }) {
                    ForEach(refunds.data ?? []) { r in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack { Text(money(r.amountMinor, r.currency)).font(.subheadline.bold()); Spacer(); StatusChip(value: r.status) }
                            Text(r.reason).font(.subheadline)
                            if let f = r.failureReason { Text(f).font(.caption).foregroundColor(.red) }
                            Text("\(r.requestedBy ?? "") · \(dateTime(r.createdAt))").font(.caption).foregroundColor(.secondary)
                            if perms.canRefund && r.status == "MANUAL_REQUIRED" { Button("Confirmar manualmente") { manual = r }.glassButton() }
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle(money(payment.amountMinor, payment.currency))
        .task { await load() }
        .sheet(isPresented: $refunding) { RefundSheet(payment: payment) { await load() } }
        .sheet(item: $manual) { r in ManualRefundSheet(refund: r) { await load() } }
    }

    private func load() async { await refunds.load("api/v1/platform/payments/\(payment.id)/refunds") }
}

private struct RefundSheet: View {
    let payment: Payment
    let done: () async -> Void
    @State private var amount = ""; @State private var reason = ""; @State private var approval = ""
    var body: some View {
        FormSheet(title: "Reembolsar pago", submitLabel: "Reembolsar", canSubmit: reason.trimmingCharacters(in: .whitespaces).count >= 3 && !approval.isEmpty, submit: {
            let minor: Any = Double(amount).map { Int(($0 * 100).rounded()) } ?? NSNull()
            let err = await attempt {
                let _: Refund = try await Api.post("api/v1/platform/payments/\(payment.id)/refunds",
                                                  body: ["amountMinor": minor, "reason": reason, "requestKey": UUID().uuidString, "approvalId": approval])
            }
            if err == nil { await done() }
            return err
        }) {
            Text("Requiere una aprobación «payment.refund» previa de otro administrador.").font(.footnote)
            TextField("Monto (vacío = total)", text: $amount).keyboardType(.decimalPad)
            TextField("Motivo", text: $reason, axis: .vertical)
            TextField("Id de aprobación", text: $approval).autocapitalization(.none)
        }
    }
}

private struct ManualRefundSheet: View {
    let refund: Refund
    let done: () async -> Void
    @State private var ref = ""
    var body: some View {
        FormSheet(title: "Confirmar reembolso manual", submitLabel: "Confirmar", canSubmit: ref.trimmingCharacters(in: .whitespaces).count >= 3, submit: {
            let err = await attempt { let _: Refund = try await Api.post("api/v1/platform/payments/refunds/\(refund.id)/confirm-manual", body: ["reference": ref]) }
            if err == nil { await done() }
            return err
        }) { TextField("Referencia (3–200)", text: $ref) }
    }
}
