import SwiftUI

// MARK: - Permisos (pista de UI según roles; el backend autoriza)

struct Perms {
    let admin: Bool, billing: Bool, audit: Bool
    init(roles: String) {
        let r = roles.split(separator: ",").map(String.init)
        rolesList = r
        admin = r.contains("platform-admin")
        billing = admin || r.contains("platform-billing")
        audit = admin || r.contains("platform-support")
    }
    let rolesList: [String]
    var canWrite: Bool { admin }
    var canReadPlatform: Bool { admin || billing || audit }
    var canDecide: Bool { admin }
    /// platform:operate (observabilidad).
    var canOperate: Bool { admin }
    var canRequestApproval: Bool { admin || rolesList.contains("platform-billing") }
    var canImpersonate: Bool { admin }
    var canReadImpersonation: Bool { admin || rolesList.contains("platform-support") }
    var canRefund: Bool { admin }
}

// MARK: - Formato

func money(_ minor: Int, _ currency: String) -> String {
    let a = abs(minor)
    return "\(minor < 0 ? "-" : "")\(a / 100).\(String(format: "%02d", a % 100)) \(currency)"
}
func day(_ iso: String?) -> String { iso.map { String($0.prefix(10)) } ?? "—" }
/// Fecha y hora de Ecuador continental (UTC−5, sin horario de verano). Un texto sin zona horaria se muestra tal cual.
func dateTime(_ iso: String?) -> String {
    guard let iso else { return "—" }
    let parser = ISO8601DateFormatter()
    guard let date = parser.date(from: iso.replacingOccurrences(of: #"\.\d+"#, with: "", options: .regularExpression)) else {
        return String(iso.replacingOccurrences(of: "T", with: " ").prefix(16))
    }
    let output = DateFormatter()
    output.locale = Locale(identifier: "en_US_POSIX"); output.timeZone = TimeZone(secondsFromGMT: -5 * 3600); output.dateFormat = "yyyy-MM-dd HH:mm"
    return output.string(from: date)
}
func num(_ v: Double) -> String { v == v.rounded() ? String(Int(v)) : String(v) }
func currentPeriod() -> String {
    let c = Calendar.current.dateComponents([.year, .month], from: Date())
    return String(format: "%04d-%02d", c.year ?? 0, c.month ?? 0)
}
func statusLabel(_ s: String?) -> String {
    switch s {
    case "ACTIVE": return "Activa"; case "SUSPENDED": return "Suspendida"; case "TRIAL": return "Prueba"
    case "PAST_DUE": return "En mora"; case "CANCELED": return "Cancelada"; case "DRAFT": return "Borrador"
    case "PUBLISHED": return "Publicada"; case "RETIRED": return "Retirada"; case "ISSUED": return "Emitida"
    case "PAID": return "Pagada"; case "VOID": return "Anulada"; case "PUBLIC": return "Pública"
    case "PRIVATE": return "Privada"; case "SUCCESS": return "Éxito"; case "FAILURE": return "Fallo"
    case "PENDING": return "Pendiente"; case "APPROVED": return "Aprobada"; case "REJECTED": return "Rechazada"; case "EXPIRED": return "Vencida"
    case "CONSUMED": return "Consumida"; case "ENDED": return "Finalizada"; case "REVOKED": return "Revocada"
    case "OPEN": return "Abierto"; case "ACK": return "Reconocido"; case "INVESTIGATING": return "Investigando"; case "MITIGATED": return "Mitigado"
    case "RESOLVED": return "Resuelto"; case "CLOSED": return "Cerrado"
    case "REQUESTED": return "Solicitada"; case "PENDING_PAYMENT": return "Pago pendiente"; case "DISABLED": return "Deshabilitada"
    case "SUCCEEDED": return "Exitoso"; case "FAILED": return "Fallido"; case "CANCELLED": return "Cancelado"; case "MANUAL_REQUIRED": return "Manual"
    default: return s ?? ""
    }
}

// MARK: - Carga de datos

@MainActor
final class Loader<T: Decodable>: ObservableObject {
    @Published var data: T?
    @Published var loading = false
    @Published var error: String?

    func load(_ path: String?, query: [String: String?] = [:]) async {
        guard let path else { data = nil; error = nil; return }
        loading = true; error = nil
        do { data = try await Api.get(path, query: query) }
        catch { data = nil; self.error = error.localizedDescription }
        loading = false
    }
}

@MainActor
final class PagedLoader<T: Decodable>: ObservableObject {
    @Published var items: [T] = []
    @Published var cursor: String?
    @Published var loading = false
    @Published var loadingMore = false
    @Published var error: String?
    private var path: String?
    private var query: [String: String?] = [:]

    func reload(_ path: String?, query: [String: String?] = [:], limit: Int = 50) async {
        self.path = path; self.query = query.merging(["limit": String(limit)]) { $1 }
        guard let path else { items = []; cursor = nil; error = nil; return }
        loading = true; error = nil
        do {
            let page: Page<T> = try await Api.get(path, query: self.query)
            items = page.items; cursor = page.nextCursor
        } catch { items = []; cursor = nil; self.error = error.localizedDescription }
        loading = false
    }

    func loadMore() async {
        guard let path, let cursor, !loadingMore else { return }
        loadingMore = true
        do {
            let page: Page<T> = try await Api.get(path, query: query.merging(["cursor": cursor]) { $1 })
            items += page.items; self.cursor = page.nextCursor
        } catch { self.error = error.localizedDescription }
        loadingMore = false
    }
}

/// Ejecuta una operación y devuelve el mensaje de error (nil = éxito).
func attempt(_ block: () async throws -> Void) async -> String? {
    do { try await block(); return nil } catch { return error.localizedDescription }
}

// MARK: - Vistas comunes

struct StateBox<Content: View>: View {
    let loading: Bool; let error: String?; var empty = false; var emptyText = "Sin resultados"
    let retry: () -> Void
    @ViewBuilder let content: () -> Content
    var body: some View {
        if loading { ProgressView() }
        else if let error {
            VStack(alignment: .leading, spacing: 8) {
                Text(error).foregroundColor(.red).font(.footnote)
                Button("Reintentar", action: retry).buttonStyle(.bordered)
            }
        } else if empty { Text(emptyText).font(.subheadline).foregroundColor(.secondary) }
        else { content() }
    }
}

struct LoadMoreButton<T: Decodable>: View {
    @ObservedObject var loader: PagedLoader<T>
    var body: some View {
        if loader.cursor != nil {
            if loader.loadingMore { ProgressView() }
            else { Button("Cargar más") { Task { await loader.loadMore() } } }
        }
    }
}

/// Selector de cliente (hasta 200).
struct OrgPicker: View {
    @Binding var selection: Organization?
    var allLabel: String? = nil
    @StateObject private var orgs = PagedLoader<Organization>()
    var body: some View {
        Menu {
            if let allLabel { Button(allLabel) { selection = nil } }
            ForEach(orgs.items) { o in Button(o.name) { selection = o } }
        } label: {
            Label(selection?.name ?? (orgs.loading ? "Cargando clientes…" : (allLabel ?? "Selecciona un cliente")), systemImage: "building.2")
        }
        .task { await orgs.reload("api/v1/organizations", limit: 200) }
    }
}

/// Formulario modal con envío único y error visible. `submit` devuelve el mensaje de error o nil.
struct FormSheet<Content: View>: View {
    let title: String; let submitLabel: String; var canSubmit = true
    let submit: () async -> String?
    @Environment(\.dismiss) private var dismiss
    @State private var busy = false
    @State private var error: String?
    @ViewBuilder let content: () -> Content
    var body: some View {
        NavigationStack {
            Form {
                content()
                if let error { Text(error).foregroundColor(.red).font(.footnote) }
            }
            .scrollContentBackground(.hidden)
            .background(AmbientBackground())
            .navigationTitle(title)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() }.disabled(busy) }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "Guardando…" : submitLabel) {
                        guard !busy else { return }
                        busy = true
                        Task { error = await submit(); busy = false; if error == nil { dismiss() } }
                    }.disabled(!canSubmit || busy)
                }
            }
        }
    }
}

/// Confirmación explícita para operaciones sensibles con visualización de error.
struct ConfirmRequest: Identifiable {
    let id = UUID()
    let title: String; let message: String; let confirmLabel: String
    var destructive = false
    let action: () async -> String?
}

struct ConfirmSheet: View {
    let request: ConfirmRequest
    @Environment(\.dismiss) private var dismiss
    @State private var busy = false
    @State private var error: String?
    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text(request.message)
                if let error { Text(error).foregroundColor(.red).font(.footnote) }
                Button(busy ? "Procesando…" : request.confirmLabel, role: request.destructive ? .destructive : nil) {
                    guard !busy else { return }
                    busy = true
                    Task { error = await request.action(); busy = false; if error == nil { dismiss() } }
                }
                .glassButton(prominent: true).disabled(busy)
                Spacer()
            }
            .padding()
            .background(AmbientBackground())
            .navigationTitle(request.title)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() }.disabled(busy) } }
        }
        .presentationDetents([.medium])
    }
}

struct Row: View {
    let label: String; let value: String
    var body: some View { HStack { Text(label).font(.caption).foregroundColor(.secondary); Spacer(); Text(value).font(.subheadline) } }
}
