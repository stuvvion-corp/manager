package org.stuvvion.manager.features.ops

import io.ktor.client.HttpClient
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.core.http.callApi
import org.stuvvion.manager.features.platform.Page

private fun str(v: String?): JsonElement = if (v.isNullOrBlank()) JsonNull else JsonPrimitive(v)

/** Aprobaciones, incidentes, impersonación, integraciones, pagos y dispositivos (docs/PLATFORM_OPERATIONS.md). */
class OpsApi(private val client: HttpClient) {
    private val json = ContentType.Application.Json
    private fun paged(cursor: String?, limit: Int): Map<String, Any> = buildMap { if (cursor != null) put("cursor", cursor); put("limit", limit) }

    // Aprobaciones (cuatro ojos)
    suspend fun approvals(status: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<Approval>> = client.callApi {
        get("api/v1/platform/approvals") { if (!status.isNullOrEmpty()) parameter("status", status); paged(cursor, limit).forEach { (k, v) -> parameter(k, v) } }
    }
    suspend fun requestApproval(action: String, targetType: String, targetId: String, organizationId: String?, reason: String, ttlMinutes: Long): ApiResult<Approval> = client.callApi {
        post("api/v1/platform/approvals") {
            contentType(json)
            setBody(buildJsonObject {
                put("action", action); put("targetType", targetType); put("targetId", targetId)
                put("organizationId", str(organizationId)); put("reason", reason); put("ttlMinutes", ttlMinutes)
            })
        }
    }
    suspend fun decideApproval(a: Approval, approve: Boolean, note: String?): ApiResult<Approval> = client.callApi {
        post("api/v1/platform/approvals/${a.id}/${if (approve) "approve" else "reject"}") {
            contentType(json); setBody(buildJsonObject { put("note", str(note)); put("expectedVersion", a.version) })
        }
    }
    suspend fun cancelApproval(a: Approval): ApiResult<Approval> = client.callApi {
        post("api/v1/platform/approvals/${a.id}/cancel") { contentType(json); setBody(JsonObject(emptyMap())) }
    }

    // Incidentes
    suspend fun incidents(status: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<Incident>> = client.callApi {
        get("api/v1/platform/incidents") { if (!status.isNullOrEmpty()) parameter("status", status); paged(cursor, limit).forEach { (k, v) -> parameter(k, v) } }
    }
    suspend fun incident(id: String): ApiResult<IncidentDetail> = client.callApi { get("api/v1/platform/incidents/$id") }
    suspend fun createIncident(title: String, description: String?, severity: String, appKey: String?): ApiResult<Incident> = client.callApi {
        post("api/v1/platform/incidents") {
            contentType(json)
            setBody(buildJsonObject { put("title", title); put("description", str(description)); put("severity", severity); put("appKey", str(appKey)) })
        }
    }
    suspend fun assignIncident(i: Incident, assignee: String): ApiResult<Incident> = client.callApi {
        post("api/v1/platform/incidents/${i.id}/assign") { contentType(json); setBody(buildJsonObject { put("assignee", assignee); put("expectedVersion", i.version) }) }
    }
    suspend fun transitionIncident(i: Incident, status: String, note: String?): ApiResult<Incident> = client.callApi {
        post("api/v1/platform/incidents/${i.id}/transition") {
            contentType(json); setBody(buildJsonObject { put("status", status); put("note", str(note)); put("expectedVersion", i.version) })
        }
    }
    suspend fun commentIncident(id: String, body: String): ApiResult<IncidentEvent> = client.callApi {
        post("api/v1/platform/incidents/$id/comments") { contentType(json); setBody(buildJsonObject { put("body", body) }) }
    }

    // Impersonación
    suspend fun impersonations(orgId: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<Impersonation>> = client.callApi {
        get("api/v1/platform/impersonations") { if (!orgId.isNullOrEmpty()) parameter("organizationId", orgId); paged(cursor, limit).forEach { (k, v) -> parameter(k, v) } }
    }
    suspend fun startImpersonation(targetUserId: String, orgId: String, appKey: String, reason: String, minutes: Long, approvalId: String?): ApiResult<StartedImpersonation> = client.callApi {
        post("api/v1/platform/impersonations") {
            contentType(json)
            setBody(buildJsonObject {
                put("targetUserId", targetUserId); put("organizationId", orgId); put("appKey", appKey)
                put("reason", reason); put("durationMinutes", minutes); put("approvalId", str(approvalId))
            })
        }
    }
    suspend fun endImpersonation(id: String): ApiResult<Unit> = client.callApi {
        post("api/v1/platform/impersonations/$id/end") { contentType(json); setBody(JsonObject(emptyMap())) }
    }

    // Integraciones
    suspend fun integrations(): ApiResult<List<Integration>> = client.callApi { get("api/v1/platform/integrations") }
    suspend fun retireIntegration(i: Integration): ApiResult<Integration> = client.callApi {
        post("api/v1/platform/integrations/${i.key}/retire") { contentType(json); setBody(buildJsonObject { put("expectedVersion", i.version) }) }
    }
    suspend fun installs(orgId: String? = null, status: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<IntegrationInstall>> = client.callApi {
        get("api/v1/platform/integration-installs") {
            if (!orgId.isNullOrEmpty()) parameter("organizationId", orgId); if (!status.isNullOrEmpty()) parameter("status", status)
            paged(cursor, limit).forEach { (k, v) -> parameter(k, v) }
        }
    }
    suspend fun installAction(i: IntegrationInstall, action: String, reference: String? = null): ApiResult<IntegrationInstall> = client.callApi {
        post("api/v1/platform/integration-installs/${i.id}/$action") {
            contentType(json)
            setBody(buildJsonObject { if (reference != null) put("reference", reference); put("expectedVersion", i.version) })
        }
    }

    // Pagos
    suspend fun payments(orgId: String? = null, status: String? = null, provider: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<Payment>> = client.callApi {
        get("api/v1/platform/payments") {
            if (!orgId.isNullOrEmpty()) parameter("organizationId", orgId); if (!status.isNullOrEmpty()) parameter("status", status)
            if (!provider.isNullOrEmpty()) parameter("provider", provider); paged(cursor, limit).forEach { (k, v) -> parameter(k, v) }
        }
    }
    suspend fun refunds(paymentId: String): ApiResult<List<Refund>> = client.callApi { get("api/v1/platform/payments/$paymentId/refunds") }
    suspend fun refund(paymentId: String, amountMinor: Long?, reason: String, requestKey: String, approvalId: String): ApiResult<Refund> = client.callApi {
        post("api/v1/platform/payments/$paymentId/refunds") {
            contentType(json)
            setBody(buildJsonObject {
                put("amountMinor", amountMinor?.let { JsonPrimitive(it) } ?: JsonNull); put("reason", reason)
                put("requestKey", requestKey); put("approvalId", approvalId)
            })
        }
    }
    suspend fun confirmManualRefund(refundId: String, reference: String): ApiResult<Refund> = client.callApi {
        post("api/v1/platform/payments/refunds/$refundId/confirm-manual") { contentType(json); setBody(buildJsonObject { put("reference", reference) }) }
    }
    suspend fun reconcilePayments(): ApiResult<ReconcileResult> = client.callApi {
        post("api/v1/platform/payments/reconcile") { contentType(json); setBody(JsonObject(emptyMap())) }
    }

    // Dispositivos push del usuario
    suspend fun devices(): ApiResult<List<Device>> = client.callApi { get("api/v1/me/devices") }
    suspend fun registerDevice(platform: String, token: String, label: String?, minSeverity: Int): ApiResult<Device> = client.callApi {
        post("api/v1/me/devices") {
            contentType(json)
            setBody(buildJsonObject { put("platform", platform); put("token", token); put("label", str(label)); put("minSeverity", minSeverity) })
        }
    }
    suspend fun deleteDevice(id: String): ApiResult<Unit> = client.callApi { delete("api/v1/me/devices/$id") }
}

