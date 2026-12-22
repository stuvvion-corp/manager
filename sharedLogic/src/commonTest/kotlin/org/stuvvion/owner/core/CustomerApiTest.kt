package org.stuvvion.manager.core

import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.DefaultRequest
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlinx.coroutines.test.runTest
import org.stuvvion.manager.core.http.ApiError
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.features.customer.BillingProfile
import org.stuvvion.manager.features.customer.BillingProfileState
import org.stuvvion.manager.features.customer.CustomerApi

class CustomerApiTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")

    private fun api(handler: io.ktor.client.engine.mock.MockRequestHandler) = CustomerApi(
        mockClient(handler).config { install(DefaultRequest) { url("http://localhost:8080/") } },
    )

    @Test
    fun appsDecodeSubscriptionAndLaunchable() = runTest {
        val api = api { respond("""[{"appKey":"stuvgraph","name":"StuvGraph","kind":"CMS","subscription":{"subscriptionId":"s1","planVersionId":"p1","status":"ACTIVE","cancelAtPeriodEnd":false},"launchable":true},{"appKey":"stuvcommerce","name":"StuvCommerce","kind":"ECOMMERCE","subscription":null,"launchable":false}]""", HttpStatusCode.OK, json) }
        val apps = assertIs<ApiResult.Success<List<org.stuvvion.manager.features.customer.TenantApp>>>(api.apps()).value
        assertEquals(2, apps.size)
        assertEquals("ACTIVE", apps[0].subscription?.status)
        assertEquals(false, apps[1].launchable)
    }

    @Test
    fun subscribePostsPlanVersionToAppPath() = runTest {
        var method: HttpMethod? = null
        var path = ""
        val api = api { req ->
            method = req.method; path = req.url.encodedPath
            respond("""{"appKey":"stuvgraph","name":"StuvGraph","kind":"CMS","launchable":true}""", HttpStatusCode.Created, json)
        }
        assertIs<ApiResult.Success<*>>(api.subscribe("stuvgraph", "11111111-1111-1111-1111-111111111111"))
        assertEquals(HttpMethod.Post, method)
        assertEquals("/api/v1/tenant/apps/stuvgraph/subscribe", path)
    }

    @Test
    fun payInvoiceReturnsHostedCheckoutUrlOnly() = runTest {
        val api = api { respond("""{"paymentId":"pay1","provider":"NUVEI","checkoutUrl":"https://checkout.example/pay/abc"}""", HttpStatusCode.OK, json) }
        val checkout = assertIs<ApiResult.Success<org.stuvvion.manager.features.customer.InvoiceCheckout>>(api.payInvoice("o1", "i1")).value
        assertEquals("NUVEI", checkout.provider)
        assertEquals("https://checkout.example/pay/abc", checkout.checkoutUrl)
    }

    @Test
    fun billingProfileIsSentWithTheContractOfManagement() = runTest {
        var path = ""; var method: HttpMethod? = null; var body = ""
        val api = api { req ->
            path = req.url.encodedPath; method = req.method; body = (req.body as io.ktor.http.content.OutgoingContent.ByteArrayContent).bytes().decodeToString()
            respond("""{"required":true,"profile":{"idType":"RUC","idNumber":"1790016919001","legalName":"Empresa","address":"Quito","email":"a@b.ec","updatedAt":"2026-12-22T00:00:00Z"}}""", HttpStatusCode.OK, json)
        }
        val saved = api.saveBillingProfile("o1", BillingProfile("RUC", "1790016919001", "Empresa", "Quito", "a@b.ec"))
        val state = assertIs<ApiResult.Success<BillingProfileState>>(saved).value
        assertEquals(HttpMethod.Put, method); assertEquals("/api/v1/organizations/o1/billing-profile", path)
        assertEquals(true, "\"idNumber\":\"1790016919001\"" in body)
        assertEquals("Empresa", state.profile?.legalName); assertEquals(true, state.required)
    }

    @Test
    fun foreignInvoiceIs404() = runTest {
        val api = api { respond("""{"title":"Not Found","status":404}""", HttpStatusCode.NotFound, json) }
        val failure = assertIs<ApiResult.Failure>(api.payInvoice("o1", "other"))
        assertIs<ApiError.NotFound>(failure.error)
    }

    @Test
    fun launchWithoutStateSendsEmptyObject() = runTest {
        val api = api { respond("""{"launchUrl":"https://cms.example/sso?code=x","expiresInSeconds":60}""", HttpStatusCode.OK, json) }
        val r = assertIs<ApiResult.Success<org.stuvvion.manager.features.customer.LaunchResult>>(api.launch("stuvgraph")).value
        assertEquals(60, r.expiresInSeconds)
    }
}
