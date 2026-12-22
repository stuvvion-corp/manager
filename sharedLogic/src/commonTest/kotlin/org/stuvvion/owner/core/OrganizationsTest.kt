package org.stuvvion.manager.core

import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.fullPath
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import org.stuvvion.manager.features.organizations.OrganizationStatus
import org.stuvvion.manager.features.organizations.OrganizationsRepository
import org.stuvvion.manager.features.organizations.OrganizationsStateHolder

class OrganizationsTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private fun org(id: String, status: String, v: Int) =
        """{"id":"$id","slug":"s-$id","name":"N $id","status":"$status","createdAt":"2026-01-01T00:00:00Z","updatedAt":"2026-01-01T00:00:00Z","version":$v}"""

    @Test
    fun listsWithFilterAndPaginates() = runTest {
        val seen = mutableListOf<String>()
        val c = mockClient { req ->
            seen += req.url.fullPath
            val cursor = req.url.parameters["cursor"]
            if (cursor == null) respond("""{"items":[${org("1", "ACTIVE", 0)}],"nextCursor":"c1"}""", HttpStatusCode.OK, json)
            else respond("""{"items":[${org("2", "ACTIVE", 0)}],"nextCursor":null}""", HttpStatusCode.OK, json)
        }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        h.refresh(OrganizationStatus.ACTIVE)
        assertEquals(1, h.state.value.items.size)
        h.loadMore()
        assertEquals(listOf("1", "2"), h.state.value.items.map { it.id })
        assertNull(h.state.value.nextCursor)
        assertEquals(true, seen[0].contains("status=ACTIVE"))
    }

    @Test
    fun unknownStatusDoesNotBreakDecoding() = runTest {
        val c = mockClient { respond("""{"items":[${org("1", "ARCHIVED", 0)}],"nextCursor":null}""", HttpStatusCode.OK, json) }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        h.refresh()
        assertEquals(OrganizationStatus.UNKNOWN, h.state.value.items.single().status)
    }

    @Test
    fun changeStatusSendsExpectedVersionAndUpdatesItem() = runTest {
        var body = ""
        val c = mockClient { req ->
            if (req.method == HttpMethod.Patch) {
                body = (req.body as io.ktor.http.content.TextContent).text
                respond(org("1", "SUSPENDED", 1), HttpStatusCode.OK, json)
            } else respond("""{"items":[${org("1", "ACTIVE", 0)}],"nextCursor":null}""", HttpStatusCode.OK, json)
        }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        h.refresh()
        h.changeStatus(h.state.value.items.single(), OrganizationStatus.SUSPENDED)
        assertEquals(true, body.contains("\"expectedVersion\":0"))
        assertEquals(OrganizationStatus.SUSPENDED, h.state.value.items.single().status)
        assertNull(h.state.value.error)
    }

    @Test
    fun conflictReloadsAndReportsError() = runTest {
        var listCalls = 0
        val c = mockClient { req ->
            if (req.method == HttpMethod.Patch) respond("""{"title":"Conflict","status":409}""", HttpStatusCode.Conflict, headersOf(HttpHeaders.ContentType, "application/problem+json"))
            else { listCalls++; respond("""{"items":[${org("1", "ACTIVE", 3)}],"nextCursor":null}""", HttpStatusCode.OK, json) }
        }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        h.refresh()
        h.changeStatus(h.state.value.items.single(), OrganizationStatus.SUSPENDED)
        assertEquals(2, listCalls)
        assertEquals(3L, h.state.value.items.single().version)
    }

    @Test
    fun forbiddenSurfacesMessage() = runTest {
        val c = mockClient { respond("", HttpStatusCode.Forbidden) }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        h.refresh()
        assertNotNull(h.state.value.error)
        assertEquals(true, h.state.value.isEmpty.not())
    }

    @Test
    fun createRejectsBlankWithoutCallingBackend() = runTest {
        var calls = 0
        val c = mockClient { calls++; respond("", HttpStatusCode.Created) }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        assertEquals(false, h.create(" ", "Acme"))
        assertEquals(0, calls)
        assertNotNull(h.state.value.error)
    }

    @Test
    fun createSuccessRefreshesList() = runTest {
        var posts = 0
        val c = mockClient { req ->
            if (req.method == HttpMethod.Post) { posts++; respond(org("9", "ACTIVE", 0), HttpStatusCode.Created, json) }
            else respond("""{"items":[${org("9", "ACTIVE", 0)}],"nextCursor":null}""", HttpStatusCode.OK, json)
        }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        assertEquals(true, h.create("acme", "Acme"))
        assertEquals(1, posts)
        assertEquals("9", h.state.value.items.single().id)
    }

    @Test
    fun duplicateSlugShowsBackendDetail() = runTest {
        val c = mockClient { respond("""{"title":"Conflict","status":409,"detail":"slug ya existe"}""", HttpStatusCode.Conflict, headersOf(HttpHeaders.ContentType, "application/problem+json")) }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        assertEquals(false, h.create("acme", "Acme"))
        assertEquals("slug ya existe", h.state.value.error)
    }

    @Test
    fun resetClearsState() = runTest {
        val c = mockClient { respond("""{"items":[${org("1", "ACTIVE", 0)}],"nextCursor":null}""", HttpStatusCode.OK, json) }
        val h = OrganizationsStateHolder(OrganizationsRepository(c))
        h.refresh()
        h.reset()
        assertEquals(0, h.state.value.items.size)
    }
}
