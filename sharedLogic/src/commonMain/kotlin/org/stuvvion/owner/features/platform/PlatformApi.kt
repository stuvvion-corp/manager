package org.stuvvion.manager.features.platform

import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.core.http.callApi

/** Entrada de edición de una versión de plan. `intValue`/`boolValue`: solo uno según el tipo del entitlement. */
class GrantInput(val key: String, val intValue: Long? = null, val boolValue: Boolean? = null)
class VersionInput(val currency: String, val amountMinor: Long, val chargeType: String, val period: String?, val grants: List<GrantInput>)

// Endpoints bajo /api/v1/platform y relacionados (ver docs/backend-api-inventory.md). El backend valida scopes.
class PlatformApi(private val client: HttpClient) {
    private val json = ContentType.Application.Json
    private fun body(vararg kv: Pair<String, JsonElement>) = JsonObject(mapOf(*kv))

    suspend fun applications(): ApiResult<List<Application>> = client.callApi { get("api/v1/applications") }
    suspend fun entitlementDefinitions(): ApiResult<List<EntitlementDefinition>> = client.callApi { get("api/v1/entitlement-definitions") }

    // Planes
    suspend fun plans(app: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<Plan>> = client.callApi {
        get("api/v1/platform/plans") { if (!app.isNullOrEmpty()) parameter("app", app); if (cursor != null) parameter("cursor", cursor); parameter("limit", limit) }
    }
    suspend fun plan(id: String): ApiResult<PlanDetail> = client.callApi { get("api/v1/platform/plans/$id") }
    suspend fun planVersion(planId: String, versionId: String): ApiResult<PlanVersion> = client.callApi { get("api/v1/platform/plans/$planId/versions/$versionId") }
    suspend fun createPlan(appKey: String, planKey: String, name: String, visibility: String, organizationId: String?): ApiResult<Plan> = client.callApi {
        post("api/v1/platform/plans") {
            contentType(json)
            setBody(buildJsonObject {
                put("appKey", appKey); put("planKey", planKey); put("name", name); put("visibility", visibility)
                put("organizationId", organizationId?.let { JsonPrimitive(it) } ?: JsonNull)
            })
        }
    }
    suspend fun createVersion(planId: String, v: VersionInput): ApiResult<PlanVersion> = client.callApi {
        post("api/v1/platform/plans/$planId/versions") { contentType(json); setBody(content(v)) }
    }
    suspend fun updateVersion(planId: String, versionId: String, v: VersionInput, expectedVersion: Long): ApiResult<PlanVersion> = client.callApi {
        patch("api/v1/platform/plans/$planId/versions/$versionId") {
            contentType(json)
            setBody(buildJsonObject { put("content", content(v)); put("expectedVersion", expectedVersion) })
        }
    }
    suspend fun publishVersion(planId: String, versionId: String, expectedVersion: Long): ApiResult<PlanVersion> = versionAction(planId, versionId, "publish", expectedVersion)
    suspend fun retireVersion(planId: String, versionId: String, expectedVersion: Long): ApiResult<PlanVersion> = versionAction(planId, versionId, "retire", expectedVersion)
    private suspend fun versionAction(planId: String, versionId: String, action: String, expectedVersion: Long): ApiResult<PlanVersion> = client.callApi {
        post("api/v1/platform/plans/$planId/versions/$versionId/$action") { contentType(json); setBody(buildJsonObject { put("expectedVersion", expectedVersion) }) }
    }
    private fun content(v: VersionInput): JsonObject = buildJsonObject {
        put("price", buildJsonObject {
            put("currency", v.currency); put("amountMinor", v.amountMinor); put("chargeType", v.chargeType)
            put("period", v.period?.let { JsonPrimitive(it) } ?: JsonNull)
        })
        put("grants", JsonArray(v.grants.map { g ->
            buildJsonObject {
                put("key", g.key)
                if (g.boolValue != null) put("boolValue", g.boolValue) else put("intValue", g.intValue?.let { JsonPrimitive(it) } ?: JsonNull)
            }
        }))
    }

    // Suscripciones (por organización)
    suspend fun subscriptions(orgId: String, cursor: String? = null, limit: Int = 50): ApiResult<Page<Subscription>> = client.callApi {
        get("api/v1/platform/organizations/$orgId/subscriptions") { if (cursor != null) parameter("cursor", cursor); parameter("limit", limit) }
    }
    suspend fun assignPlan(orgId: String, planVersionId: String, trialDays: Int): ApiResult<Subscription> = client.callApi {
        post("api/v1/platform/organizations/$orgId/subscriptions") { contentType(json); setBody(buildJsonObject { put("planVersionId", planVersionId); put("trialDays", trialDays) }) }
    }
    suspend fun changePlan(s: Subscription, planVersionId: String, timing: String): ApiResult<Subscription> = client.callApi {
        post("api/v1/platform/organizations/${s.organizationId}/subscriptions/${s.id}/change-plan") {
            contentType(json); setBody(buildJsonObject { put("planVersionId", planVersionId); put("timing", timing); put("expectedVersion", s.version) })
        }
    }
    suspend fun cancelSubscription(s: Subscription): ApiResult<Subscription> = subAction(s, "cancel", null)
    suspend fun reactivateSubscription(s: Subscription): ApiResult<Subscription> = subAction(s, "reactivate", null)
    suspend fun suspendSubscription(s: Subscription, reason: String): ApiResult<Subscription> = subAction(s, "suspend", reason)
    private suspend fun subAction(s: Subscription, action: String, reason: String?): ApiResult<Subscription> = client.callApi {
        post("api/v1/platform/organizations/${s.organizationId}/subscriptions/${s.id}/$action") {
            contentType(json)
            setBody(buildJsonObject { if (reason != null) put("reason", reason); put("expectedVersion", s.version) })
        }
    }

    // Consumo
    suspend fun usage(orgId: String, appKey: String, period: String): ApiResult<UsageSummary> = client.callApi {
        get("api/v1/organizations/$orgId/usage") { parameter("appKey", appKey); parameter("period", period) }
    }
    suspend fun usageReconciliation(period: String): ApiResult<List<UsageDiscrepancy>> = client.callApi {
        get("api/v1/platform/usage/reconciliation") { parameter("period", period) }
    }

    // Facturación
    suspend fun invoices(orgId: String, cursor: String? = null, limit: Int = 50): ApiResult<Page<Invoice>> = client.callApi {
        get("api/v1/organizations/$orgId/invoices") { if (cursor != null) parameter("cursor", cursor); parameter("limit", limit) }
    }
    suspend fun invoiceReconciliation(): ApiResult<InvoiceReconciliation> = client.callApi { get("api/v1/platform/billing/reconciliation") }
    suspend fun runBilling(period: String): ApiResult<RunResult> = client.callApi {
        post("api/v1/platform/billing/runs") { parameter("period", period); contentType(json); setBody(JsonObject(emptyMap())) }
    }
    suspend fun issueInvoice(i: Invoice): ApiResult<Invoice> = invoiceAction(i, "issue", null)
    suspend fun payInvoice(i: Invoice): ApiResult<Invoice> = invoiceAction(i, "pay", null)
    suspend fun voidInvoice(i: Invoice, reason: String?): ApiResult<Invoice> = invoiceAction(i, "void", reason)
    private suspend fun invoiceAction(i: Invoice, action: String, reason: String?): ApiResult<Invoice> = client.callApi {
        post("api/v1/platform/billing/invoices/${i.id}/$action") {
            contentType(json)
            setBody(buildJsonObject { put("expectedVersion", i.version); if (reason != null) put("reason", reason) })
        }
    }

    // Auditoría (el backend solo filtra por organizationId)
    suspend fun audit(orgId: String? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<AuditEvent>> = client.callApi {
        get("api/v1/audit-events") { if (!orgId.isNullOrEmpty()) parameter("organizationId", orgId); if (cursor != null) parameter("cursor", cursor); parameter("limit", limit) }
    }
}