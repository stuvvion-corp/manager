package org.stuvvion.manager.features.observability

import kotlinx.serialization.Serializable

/** Contratos de `/api/v1/platform/observability`. `route` es siempre el patrón, nunca la ruta real. */
@Serializable
class PlatformOverview(
    val attention: Attention, val payments: PaymentTotals, val previousPayments: PaymentTotals, val taxDocuments: TaxDocumentTotals, val api: ApiHealth,
)

/** Pendientes de ahora mismo, sin importar el periodo. */
@Serializable
class Attention(
    val taxDocumentsRejected: Long = 0, val taxDocumentsDelayed: Long = 0, val taxDocumentsToVoid: Long = 0,
    val paymentsNotApplied: Long = 0, val receiptsNotSent: Long = 0, val refundsManual: Long = 0, val openIncidents: Long = 0,
)

@Serializable class PaymentTotals(val succeeded: Long, val notCompleted: Long, val pending: Long)
@Serializable class TaxDocumentTotals(val authorized: Long, val rejected: Long, val pending: Long, val authorizationP50Seconds: Long? = null)

@Serializable
class ApiHealth(
    val requests: Long, val errors4xx: Long, val errors5xx: Long, val p50Ms: Long, val p95Ms: Long,
    val routes: List<RouteStats> = emptyList(), val callers: List<CallerStats> = emptyList(),
)
@Serializable class RouteStats(val method: String, val route: String, val requests: Long, val errors: Long, val p95Ms: Long)
/** [caller]: ADMIN, CUSTOMER, SERVICE o ANONYMOUS; [client] identifica la aplicación cuando es SERVICE. */
@Serializable class CallerStats(val caller: String, val client: String? = null, val requests: Long, val errors: Long)

@Serializable
class RequestLog(
    val id: Long, val requestId: String, val caller: String, val client: String? = null, val method: String, val route: String,
    val status: Int, val durationMs: Long, val error: String? = null, val createdAt: String,
)

@Serializable class RequestPage(val items: List<RequestLog> = emptyList(), val nextBefore: Long? = null)
