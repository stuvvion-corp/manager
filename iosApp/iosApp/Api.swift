import Foundation
import SharedLogic

/// Error de API con el mensaje del backend (problem+json) o del cliente (status 0 = red/timeout).
struct ApiFailure: LocalizedError {
    let status: Int
    let message: String
    var errorDescription: String? { message }
}

/// Pasarela autenticada (Kotlin `IosApiGateway`): reutiliza Bearer, refresh, correlation id y errores.
enum Api {
    static var gateway: IosApiGateway?
    private static let decoder = JSONDecoder()

    static func send(_ method: String, _ path: String, query: [String: String?] = [:], body: [String: Any]? = nil) async throws -> Data {
        guard let gateway else { throw ApiFailure(status: 0, message: "Sesión no iniciada") }
        var components = URLComponents()
        components.path = path
        let items = query.compactMap { k, v in v.flatMap { $0.isEmpty ? nil : URLQueryItem(name: k, value: $0) } }
        if !items.isEmpty { components.queryItems = items.sorted { $0.name < $1.name } }
        let fullPath = components.string ?? path
        let bodyText: String? = try body.map { String(decoding: try JSONSerialization.data(withJSONObject: $0), as: UTF8.self) }

        return try await withCheckedThrowingContinuation { continuation in
            gateway.request(method: method, path: fullPath, body: bodyText) { response in
                if response.status >= 200 && response.status < 300 {
                    continuation.resume(returning: Data(response.body.utf8))
                } else {
                    continuation.resume(throwing: ApiFailure(status: Int(response.status), message: response.errorMessage ?? "Error HTTP \(response.status)"))
                }
                return KotlinUnit()
            }
        }
    }

    static func get<T: Decodable>(_ path: String, query: [String: String?] = [:]) async throws -> T {
        try decoder.decode(T.self, from: try await send("GET", path, query: query))
    }
    static func post<T: Decodable>(_ path: String, query: [String: String?] = [:], body: [String: Any] = [:]) async throws -> T {
        try decoder.decode(T.self, from: try await send("POST", path, query: query, body: body))
    }
    static func delete(_ path: String) async throws { _ = try await send("DELETE", path) }
    static func patch<T: Decodable>(_ path: String, body: [String: Any]) async throws -> T {
        try decoder.decode(T.self, from: try await send("PATCH", path, body: body))
    }
}

// MARK: - Contratos (DTOs reales del backend; UUID/Instant como String, importes en unidades menores)

struct Page<T: Decodable>: Decodable { let items: [T]; let nextCursor: String? }

struct Organization: Decodable, Identifiable, Hashable {
    let id: String; let slug: String; let name: String; let status: String; let version: Int
}
struct AppItem: Decodable, Identifiable, Hashable { let id: String; let key: String; let name: String; let kind: String; let status: String }
struct Price: Decodable { let currency: String; let amountMinor: Int; let chargeType: String; let period: String? }
struct Grant: Decodable { let key: String; let intValue: Int?; let boolValue: Bool? }
struct EntitlementDef: Decodable, Identifiable, Hashable { let key: String; let type: String?; var id: String { key } }
struct Plan: Decodable, Identifiable, Hashable { let id: String; let appKey: String; let planKey: String; let name: String; let visibility: String }
struct PlanVersionSummary: Decodable, Identifiable, Hashable {
    let id: String; let number: Int; let status: String; let price: Price; let publishedAt: String?; let retiredAt: String?; let version: Int
    static func == (l: Self, r: Self) -> Bool { l.id == r.id }
    func hash(into h: inout Hasher) { h.combine(id) }
}
struct PlanVersion: Decodable { let id: String; let number: Int; let price: Price; let grants: [Grant]; let version: Int }
struct PlanDetail: Decodable { let plan: Plan; let versions: [PlanVersionSummary] }
struct Subscription: Decodable, Identifiable {
    let id: String; let organizationId: String; let appKey: String; let planVersionId: String; let status: String
    let periodStart: String?; let periodEnd: String?; let trialEnd: String?; let cancelAtPeriodEnd: Bool?; let pendingPlanVersionId: String?; let version: Int
}
struct MetricUsage: Decodable, Identifiable { let metric: String; let unit: String?; let quantity: Double; let included: Int?; let overage: Double; var id: String { metric } }
struct UsageSummary: Decodable { let metrics: [MetricUsage] }
struct UsageDiscrepancy: Decodable, Identifiable {
    let organizationId: String; let appKey: String; let metric: String; let eventsSum: Double; let aggregate: Double
    var id: String { organizationId + appKey + metric }
}
struct InvoiceLine: Decodable { let description: String; let quantity: Double; let unitPriceMinor: Int; let amountMinor: Int }
struct Invoice: Decodable, Identifiable { let id: String; let period: String; let status: String; let currency: String; let totalMinor: Int; let version: Int; let lines: [InvoiceLine] }
struct InvoiceDiscrepancy: Decodable, Identifiable { let invoiceId: String; let totalMinor: Int; let linesSumMinor: Int; var id: String { invoiceId } }
struct InvoiceReconciliation: Decodable { let items: [InvoiceDiscrepancy]; let hasMore: Bool }
struct RunResult: Decodable { let period: String; let created: Int; let skippedExisting: Int; let skippedEmpty: Int }
struct AuditEvent: Decodable, Identifiable {
    let id: String; let occurredAt: String; let actorId: String; let actorType: String?; let action: String
    let targetType: String?; let targetId: String?; let outcome: String?
}

// MARK: - Operaciones de plataforma (V10–V17)

struct Approval: Decodable, Identifiable {
    let id: String; let action: String; let targetType: String; let targetId: String; let organizationId: String?
    let requestedBy: String; let reason: String; let status: String; let decisionNote: String?; let expiresAt: String; let version: Int
}
struct Incident: Decodable, Identifiable {
    let id: String; let title: String; let description: String?; let severity: String; let status: String; let appKey: String?
    let source: String?; let assignedTo: String?; let createdBy: String?; let createdAt: String
    let acknowledgedAt: String?; let resolvedAt: String?; let version: Int
}
struct IncidentEvent: Decodable, Identifiable {
    let id: String; let type: String; let author: String; let body: String?; let fromStatus: String?; let toStatus: String?; let createdAt: String
}
struct IncidentDetail: Decodable { let incident: Incident; let events: [IncidentEvent] }
struct Impersonation: Decodable, Identifiable {
    let id: String; let actorId: String; let targetUserId: String; let organizationId: String; let appKey: String
    let reason: String; let status: String; let expiresAt: String
}
struct StartedImpersonation: Decodable { let session: Impersonation; let grantToken: String }
struct Terms: Decodable {
    let pricingModel: String; let currency: String; let activationFeeMinor: Int; let recurringFeeMinor: Int
    let usageUnit: String?; let usagePriceMinor: Int; let includedUnits: Int; let requiresPayment: Bool
    var priceText: String {
        switch pricingModel {
        case "FREE": return "Gratis"
        case "ONE_TIME": return money(activationFeeMinor, currency)
        case "RECURRING": return money(recurringFeeMinor, currency) + "/mes"
        default: return money(usagePriceMinor, currency) + "/" + (usageUnit ?? "unidad")
        }
    }
}
struct Integration: Decodable, Identifiable {
    let id: String; let key: String; let name: String; let description: String?; let appKeys: [String]; let terms: Terms; let status: String; let version: Int
}
struct IntegrationInstall: Decodable, Identifiable {
    let id: String; let organizationId: String; let appKey: String; let status: String; let terms: Terms
    let checkoutUrl: String?; let requestedBy: String?; let createdAt: String; let version: Int
}
struct Payment: Decodable, Identifiable, Hashable {
    let id: String; let provider: String; let purpose: String; let organizationId: String; let amountMinor: Int
    let currency: String; let status: String; let providerReference: String?; let createdAt: String; let settledAt: String?
}
struct Refund: Decodable, Identifiable {
    let id: String; let amountMinor: Int; let currency: String; let reason: String; let status: String
    let failureReason: String?; let requestedBy: String?; let createdAt: String
}
struct ReconcileResult: Decodable { let checked: Int; let settled: Int; let expired: Int; let refundsUpdated: Int; let unsupported: Int }
struct Device: Decodable, Identifiable {
    let id: String; let platform: String; let label: String?; let minSeverity: Int; let enabled: Bool; let tokenSuffix: String; let lastSeenAt: String?
}
