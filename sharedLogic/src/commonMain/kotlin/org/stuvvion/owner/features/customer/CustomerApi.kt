package org.stuvvion.manager.features.customer

import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.core.http.callApi

/**
 * Customer portal: everything a customer organization does in Management (subscribe, open apps,
 * pay invoices, manage the team). One HTTP client, the customer's own Bearer token.
 * Payments are NEVER taken here: `payInvoice` returns the hosted checkout URL of the payment provider.
 */
class CustomerApi(private val client: HttpClient) {
    private val json = ContentType.Application.Json

    suspend fun me(): ApiResult<TenantProfile> = client.callApi { get("api/v1/tenant/me") }

    suspend fun apps(): ApiResult<List<TenantApp>> = client.callApi { get("api/v1/tenant/apps") }

    suspend fun plans(appKey: String, cursor: String? = null): ApiResult<PublishedPlanPage> = client.callApi {
        get("api/v1/plans") { parameter("app", appKey); parameter("limit", 50); if (cursor != null) parameter("cursor", cursor) }
    }

    suspend fun subscribe(appKey: String, planVersionId: String): ApiResult<TenantApp> = client.callApi {
        post("api/v1/tenant/apps/$appKey/subscribe") { contentType(json); setBody(buildJsonObject { put("planVersionId", planVersionId) }) }
    }

    /** Short-lived single-use link that opens the app already signed in (SSO issued by Management). */
    suspend fun launch(appKey: String, state: String? = null): ApiResult<LaunchResult> = client.callApi {
        post("api/v1/tenant/apps/$appKey/launch") {
            contentType(json)
            setBody(buildJsonObject { if (state != null) put("state", state) })
        }
    }

    suspend fun members(): ApiResult<List<TenantMember>> = client.callApi { get("api/v1/tenant/members") }

    suspend fun invite(email: String, displayName: String): ApiResult<Unit> = client.callApi {
        post("api/v1/tenant/members") { contentType(json); setBody(buildJsonObject { put("email", email.trim()); put("displayName", displayName.trim()) }) }
    }

    suspend fun changePassword(current: String, new: String): ApiResult<Unit> = client.callApi {
        put("api/v1/tenant/me/password") { contentType(json); setBody(buildJsonObject { put("currentPassword", current); put("newPassword", new) }) }
    }

    suspend fun invoices(organizationId: String, cursor: String? = null): ApiResult<InvoicePage> = client.callApi {
        get("api/v1/organizations/$organizationId/invoices") { parameter("limit", 50); if (cursor != null) parameter("cursor", cursor) }
    }

    /** Creates the hosted checkout (Nuvei or Stripe, chosen by Management) and returns its URL. */
    suspend fun payInvoice(organizationId: String, invoiceId: String): ApiResult<InvoiceCheckout> = client.callApi {
        post("api/v1/organizations/$organizationId/invoices/$invoiceId/checkout") { contentType(json); setBody("{}") }
    }

    /** Who the electronic invoice is issued to. `required`: Management does not take payments without it. */
    suspend fun billingProfile(organizationId: String): ApiResult<BillingProfileState> = client.callApi {
        get("api/v1/organizations/$organizationId/billing-profile")
    }

    suspend fun saveBillingProfile(organizationId: String, profile: BillingProfile): ApiResult<BillingProfileState> = client.callApi {
        put("api/v1/organizations/$organizationId/billing-profile") { contentType(json); setBody(profile) }
    }

    /** Electronic invoices (SRI), one per paid invoice. */
    suspend fun taxDocuments(organizationId: String): ApiResult<List<TaxDocument>> = client.callApi {
        get("api/v1/organizations/$organizationId/tax-documents")
    }

    suspend fun usage(organizationId: String, appKey: String, period: String): ApiResult<UsageSummary> = client.callApi {
        get("api/v1/organizations/$organizationId/usage") { parameter("appKey", appKey); parameter("period", period) }
    }
}
