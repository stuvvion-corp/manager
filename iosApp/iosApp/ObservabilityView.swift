import SwiftUI

// Contratos de `/api/v1/platform/observability` (solo platform-admin). `route` es siempre el patrón, nunca la ruta real.
struct PlatformOverview: Decodable {
    let attention: Attention; let payments: PaymentTotals; let previousPayments: PaymentTotals
    let taxDocuments: TaxDocumentTotals; let api: ApiHealth
}
/// Pendientes de ahora mismo, sin importar el periodo.
struct Attention: Decodable {
    let taxDocumentsRejected: Int; let taxDocumentsDelayed: Int; let taxDocumentsToVoid: Int
    let paymentsNotApplied: Int; let receiptsNotSent: Int; let refundsManual: Int; let openIncidents: Int
}
struct PaymentTotals: Decodable { let succeeded: Int; let notCompleted: Int; let pending: Int }
struct TaxDocumentTotals: Decodable { let authorized: Int; let rejected: Int; let pending: Int; let authorizationP50Seconds: Int? }
struct ApiHealth: Decodable {
    let requests: Int; let errors4xx: Int; let errors5xx: Int; let p50Ms: Int; let p95Ms: Int
    let routes: [RouteStats]; let callers: [CallerStats]
}
struct RouteStats: Decodable, Identifiable {
    let method: String; let route: String; let requests: Int; let errors: Int; let p95Ms: Int
    var id: String { "\(method) \(route)" }
}
struct CallerStats: Decodable, Identifiable {
    let caller: String; let client: String?; let requests: Int; let errors: Int
    var id: String { "\(caller)|\(client ?? "")" }
}
struct RequestLog: Decodable, Identifiable {
    let id: Int; let requestId: String; let caller: String; let client: String?; let method: String; let route: String
    let status: Int; let durationMs: Int; let error: String?; let createdAt: String
}
struct RequestPage: Decodable { let items: [RequestLog]; let nextBefore: Int? }

private enum ObservabilityPeriod: String, CaseIterable, Identifiable {
    case day = "24h", week = "7d", month = "30d"
    var id: String { rawValue }
    var label: String { switch self { case .day: return "24 horas"; case .week: return "7 días"; case .month: return "30 días" } }
}
private enum ObservabilitySection: String, CaseIterable, Identifiable {
    case overview = "Resumen", requests = "Peticiones"
    var id: String { rawValue }
}
private enum StatusFilter: String, CaseIterable, Identifiable {
    case all = "", client = "4xx", server = "5xx"
    var id: String { rawValue }
    var label: String { switch self { case .all: return "Todas"; case .client: return "Rechazadas"; case .server: return "Error del servidor" } }
}

/// Cobros, facturas electrónicas y uso de la API. Misma información que la web y Android.
struct ObservabilityView: View {
    let perms: Perms
    @State private var section = ObservabilitySection.overview
    @State private var period = ObservabilityPeriod.week

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Picker("Sección", selection: $section) { ForEach(ObservabilitySection.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
                Picker("Periodo", selection: $period) { ForEach(ObservabilityPeriod.allCases) { Text($0.label).tag($0) } }.pickerStyle(.segmented)
                switch section {
                case .overview: ObservabilityOverview(perms: perms, period: period.rawValue)
                case .requests: ObservabilityRequests(period: period.rawValue)
                }
            }.padding()
        }
        .navigationTitle("Observabilidad")
    }
}

private struct ObservabilityOverview: View {
    let perms: Perms
    let period: String
    @StateObject private var overview = Loader<PlatformOverview>()

    var body: some View {
        StateBox(loading: overview.loading, error: overview.error, retry: { Task { await load() } }) {
            if let data = overview.data { content(data) }
        }
        .task(id: period) { await load() }
    }

    @ViewBuilder private func content(_ d: PlatformOverview) -> some View {
        AttentionCard(attention: d.attention, perms: perms)
        Text("Cobros").font(.headline)
        VStack(spacing: 6) {
            Row(label: "Aprobados", value: "\(d.payments.succeeded)")
            Row(label: "Periodo anterior", value: "\(d.previousPayments.succeeded)")
            Row(label: "Vencidos o cancelados", value: "\(d.payments.notCompleted)")
            Row(label: "En curso", value: "\(d.payments.pending)")
        }.card()
        Text("Facturas electrónicas").font(.headline)
        VStack(spacing: 6) {
            Row(label: "Autorizadas por el SRI", value: "\(d.taxDocuments.authorized)")
            Row(label: "Rechazadas", value: "\(d.taxDocuments.rejected)")
            Row(label: "En curso", value: "\(d.taxDocuments.pending)")
            Row(label: "Tiempo hasta la autorización", value: duration(d.taxDocuments.authorizationP50Seconds))
        }.card()
        Text("Uso de la API").font(.headline)
        VStack(spacing: 6) {
            Row(label: "Peticiones", value: "\(d.api.requests)")
            Row(label: "Rechazadas", value: "\(d.api.errors4xx)")
            Row(label: "Error del servidor", value: "\(d.api.errors5xx)")
            Row(label: "La mitad responde en", value: "\(d.api.p50Ms) ms")
            Row(label: "El 95 % responde en", value: "\(d.api.p95Ms) ms")
        }.card()
        if !d.api.callers.isEmpty {
            Text("Quién usa la API").font(.headline)
            VStack(spacing: 12) {
                ForEach(d.api.callers) { c in CountRow(title: callerName(c.caller, c.client), detail: errorCount(c.errors), count: c.requests) }
            }.card()
        }
        if !d.api.routes.isEmpty {
            Text("Rutas más usadas").font(.headline)
            VStack(spacing: 12) {
                ForEach(d.api.routes) { r in CountRow(title: r.id, detail: "95 % en \(r.p95Ms) ms. \(errorCount(r.errors))", count: r.requests) }
            }.card()
        }
    }

    private func load() async { await overview.load("api/v1/platform/observability/overview", query: ["period": period]) }
}

/// Los pendientes de facturas electrónicas se resuelven en la web (Facturación): aquí solo se avisa.
private struct AttentionCard: View {
    let attention: Attention
    let perms: Perms

    private enum Destination { case payments, incidents }
    private struct Pending: Identifiable {
        let title: String; let detail: String; let count: Int; var destination: Destination? = nil
        var id: String { title }
    }
    private var pending: [Pending] {
        let all = [
            Pending(title: "Cobros terminados sin aplicar", detail: "El resultado del pago no llegó al plan o la factura del cliente", count: attention.paymentsNotApplied, destination: .payments),
            Pending(title: "Facturas electrónicas rechazadas", detail: "Corrige los datos y vuelve a emitirlas desde la web", count: attention.taxDocumentsRejected),
            Pending(title: "Facturas electrónicas atrasadas", detail: "Más de una hora sin autorización, o sin datos fiscales", count: attention.taxDocumentsDelayed),
            Pending(title: "Facturas electrónicas por anular", detail: "El cobro se devolvió; la anulación en el SRI es manual", count: attention.taxDocumentsToVoid),
            Pending(title: "Reembolsos por confirmar", detail: "La pasarela no los devuelve sola", count: attention.refundsManual, destination: .payments),
            Pending(title: "Comprobantes de pago sin enviar", detail: "El correo no ha salido después de una hora", count: attention.receiptsNotSent, destination: .payments),
            Pending(title: "Incidentes abiertos", detail: "Sin resolver ni cerrar", count: attention.openIncidents, destination: .incidents),
        ]
        return all.filter { $0.count > 0 }
    }

    var body: some View {
        Text("Necesita atención").font(.headline)
        VStack(alignment: .leading, spacing: 12) {
            if pending.isEmpty { Text("No hay nada pendiente.").font(.subheadline) }
            ForEach(pending) { p in
                let row = CountRow(title: p.title, detail: p.detail, count: p.count)
                switch p.destination {
                case .payments: NavigationLink { PaymentsView(perms: perms) } label: { row }.buttonStyle(.plain)
                case .incidents: NavigationLink { IncidentsView(perms: perms) } label: { row }.buttonStyle(.plain)
                case nil: row
                }
            }
        }.card()
    }
}

/// Paginada hacia atrás por id. Cambiar de periodo o de filtro empieza de nuevo.
private struct ObservabilityRequests: View {
    let period: String
    @State private var filter = StatusFilter.all
    @State private var items: [RequestLog] = []
    @State private var next: Int?
    @State private var loading = false
    @State private var error: String?

    var body: some View {
        Picker("Resultado", selection: $filter) { ForEach(StatusFilter.allCases) { Text($0.label).tag($0) } }.pickerStyle(.segmented)
            .task(id: "\(period)|\(filter.rawValue)") { items = []; next = nil; await load() }
        if !items.isEmpty {
            LazyVStack(spacing: 12) {
                ForEach(items) { r in
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(r.method) \(r.route)").font(.subheadline.bold())
                            Text(detail(r)).font(.caption).foregroundStyle(.secondary)
                            Text("ID \(r.requestId)").font(.caption2).foregroundStyle(.secondary).textSelection(.enabled)
                        }
                        Spacer()
                        Text(String(r.status)).monospacedDigit().foregroundStyle(r.status >= 400 ? Color.red : Color.secondary)
                    }
                }
            }.card()
        }
        if loading { ProgressView() }
        else if let error {
            Text(error).font(.footnote).foregroundStyle(.red)
            Button("Reintentar") { Task { await load() } }.buttonStyle(.bordered)
        }
        else if items.isEmpty { Text("Sin peticiones con este filtro.").font(.subheadline).foregroundStyle(.secondary) }
        else if next != nil { Button("Ver más") { Task { await load() } }.glassButton() }
    }

    private func detail(_ r: RequestLog) -> String {
        [callerName(r.caller, r.client), dateTime(r.createdAt), "\(r.durationMs) ms", r.error].compactMap { $0 }.joined(separator: " · ")
    }

    private func load() async {
        let requested = (period, filter)
        loading = true; error = nil
        do {
            let page: RequestPage = try await Api.get("api/v1/platform/observability/requests",
                query: ["period": period, "status": filter.rawValue, "before": next.map(String.init)])
            // Si el filtro cambió mientras se esperaba, esta respuesta ya no corresponde a la lista.
            guard !Task.isCancelled, requested == (period, filter) else { return }
            items += page.items; next = page.nextBefore
        } catch {
            guard !Task.isCancelled, requested == (period, filter) else { return }
            self.error = error.localizedDescription
        }
        loading = false
    }
}

private struct CountRow: View {
    let title: String; let detail: String; let count: Int
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.bold())
                Text(detail).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Text("\(count)").font(.subheadline).monospacedDigit()
        }.contentShape(Rectangle())
    }
}

private func callerName(_ caller: String, _ client: String?) -> String {
    switch caller {
    case "ADMIN": return "Equipo STUVVION"
    case "CUSTOMER": return "Clientes"
    case "SERVICE": return client ?? "Aplicación"
    case "ANONYMOUS": return "Sin sesión"
    default: return caller
    }
}

private func errorCount(_ count: Int) -> String { count == 0 ? "Sin errores" : "Con error: \(count)" }

private func duration(_ seconds: Int?) -> String {
    guard let seconds else { return "—" }
    if seconds < 60 { return "\(seconds) s" }
    if seconds < 3600 { return "\(seconds / 60) min" }
    return "\(seconds / 3600) h \(seconds % 3600 / 60) min"
}
