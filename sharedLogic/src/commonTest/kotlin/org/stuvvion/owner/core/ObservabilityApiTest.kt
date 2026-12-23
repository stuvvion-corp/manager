package org.stuvvion.manager.core

import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.features.observability.ObservabilityApi
import org.stuvvion.manager.features.observability.PlatformOverview
import org.stuvvion.manager.features.observability.RequestPage

class ObservabilityApiTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")

    @Test
    fun readsTheOverviewOfThePeriod() = runTest {
        var url = ""
        val api = ObservabilityApi(mockClient { request ->
            url = request.url.toString()
            respond("""{"attention":{"taxDocumentsRejected":2,"openIncidents":1},"payments":{"succeeded":46,"notCompleted":7,"pending":2},"previousPayments":{"succeeded":40,"notCompleted":9,"pending":0},"taxDocuments":{"authorized":43,"rejected":2,"pending":1,"authorizationP50Seconds":null},"api":{"requests":10,"errors4xx":1,"errors5xx":0,"p50Ms":14,"p95Ms":120,"series":[],"routes":[{"method":"GET","route":"/api/v1/plans","requests":9,"errors":1,"p95Ms":20}],"callers":[{"caller":"SERVICE","client":"stuvgraph","requests":9,"errors":0}]}}""", HttpStatusCode.OK, json)
        })
        val overview = assertIs<ApiResult.Success<PlatformOverview>>(api.overview("7d")).value
        assertTrue(url.endsWith("api/v1/platform/observability/overview?period=7d"), url)
        assertEquals(2, overview.attention.taxDocumentsRejected)
        assertEquals(0, overview.attention.refundsManual)
        assertNull(overview.taxDocuments.authorizationP50Seconds)
    }

    @Test
    fun pagesBackwardsAndOnlySendsTheFiltersInUse() = runTest {
        val urls = mutableListOf<String>()
        val api = ObservabilityApi(mockClient { request ->
            urls += request.url.toString()
            respond("""{"items":[{"id":9,"requestId":"r9","caller":"ANONYMOUS","client":null,"method":"GET","route":"/x/{id}","status":500,"durationMs":12,"createdAt":"2026-12-22T15:00:00Z"}],"nextBefore":9}""", HttpStatusCode.OK, json)
        })
        val first = assertIs<ApiResult.Success<RequestPage>>(api.requests("24h", "5xx")).value
        assertEquals(9, first.nextBefore)
        assertEquals(500, first.items.single().status)
        api.requests("24h", "5xx", first.nextBefore)
        assertTrue("status=5xx" in urls[0], urls[0])
        assertFalse("before" in urls[0], urls[0])
        assertTrue("before=9" in urls[1], urls[1])
    }
}
