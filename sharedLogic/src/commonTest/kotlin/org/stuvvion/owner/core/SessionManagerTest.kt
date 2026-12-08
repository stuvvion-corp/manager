package org.stuvvion.manager.core

import io.ktor.client.engine.mock.MockRequestHandler
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import org.stuvvion.manager.core.auth.AuthApi
import org.stuvvion.manager.core.auth.AuthTokens
import org.stuvvion.manager.core.auth.Portal
import org.stuvvion.manager.core.auth.SessionManager
import org.stuvvion.manager.core.auth.SessionState
import org.stuvvion.manager.core.auth.TokenStore
import org.stuvvion.manager.core.auth.b64url
import org.stuvvion.manager.core.storage.InMemorySecureStorage

class SessionManagerTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private val adminJwt = "h.${b64url("""{"sub":"u1","actor_type":"PLATFORM_USER","realm_access":{"roles":["platform-admin"]}}""".encodeToByteArray())}.s"
    private val customerJwt = "h.${b64url("""{"sub":"c1","actor_type":"TENANT_USER","org_id":"o1","role":"OWNER"}""".encodeToByteArray())}.s"

    private val adminLoginOk = """{"status":"AUTHENTICATED","accessToken":"$adminJwt","refreshToken":"r2","tokenType":"Bearer","expiresIn":300}"""
    private val adminTokens = """{"accessToken":"$adminJwt","refreshToken":"r2","tokenType":"Bearer","expiresIn":300}"""
    private val customerTokens = """{"accessToken":"$customerJwt","refreshToken":"cr2","tokenType":"Bearer","expiresInSeconds":900}"""

    private fun manager(store: TokenStore, now: () -> Long = { 1_000L }, handler: MockRequestHandler): SessionManager =
        SessionManager(AuthApi(testConfig, mockClient(handler), now), store, now)

    @Test
    fun restoreWithoutTokensIsSignedOut() = runTest {
        val m = manager(TokenStore(InMemorySecureStorage())) { error("no network expected") }
        m.restore()
        assertIs<SessionState.SignedOut>(m.state.value)
    }

    @Test
    fun restoreRefreshesExpiredAdminToken() = runTest {
        val store = TokenStore(InMemorySecureStorage()).apply { save(AuthTokens("old", "r1", expiresAtMs = 500L, portal = "ADMIN")) }
        var path = ""
        val m = manager(store) { req -> path = req.url.encodedPath; respond(adminTokens, HttpStatusCode.OK, json) }
        m.restore()
        val state = assertIs<SessionState.SignedIn>(m.state.value)
        assertEquals("u1", state.user.username)
        assertEquals("/api/v1/auth/refresh", path)
        assertEquals("r2", store.load()?.refreshToken)
    }

    @Test
    fun restoreUsesCustomerRealmForCustomerTokens() = runTest {
        val store = TokenStore(InMemorySecureStorage()).apply { save(AuthTokens("old", "cr1", expiresAtMs = 500L, portal = "CUSTOMER")) }
        var path = ""
        val m = manager(store) { req -> path = req.url.encodedPath; respond(customerTokens, HttpStatusCode.OK, json) }
        m.restore()
        val state = assertIs<SessionState.SignedIn>(m.state.value)
        assertEquals(Portal.CUSTOMER, state.user.portal)
        assertEquals("o1", state.user.organizationId)
        assertEquals("/api/v1/tenant/auth/refresh", path)
    }

    @Test
    fun rejectedRefreshClearsSession() = runTest {
        val store = TokenStore(InMemorySecureStorage()).apply { save(AuthTokens("old", "r1", expiresAtMs = 500L)) }
        val m = manager(store) { respond("""{"title":"Unauthorized","status":401}""", HttpStatusCode.Unauthorized, json) }
        m.restore()
        assertIs<SessionState.SignedOut>(m.state.value)
        assertNull(store.load())
    }

    @Test
    fun transientRefreshFailureKeepsTokens() = runTest {
        val store = TokenStore(InMemorySecureStorage()).apply { save(AuthTokens("old", "r1", expiresAtMs = 500L)) }
        val m = manager(store) { respond("""{"status":503}""", HttpStatusCode.ServiceUnavailable, json) }
        m.restore()
        assertIs<SessionState.SignedOut>(m.state.value)
        assertNotNull(store.load())
    }

    @Test
    fun adminSignInStoresTokens() = runTest {
        val store = TokenStore(InMemorySecureStorage())
        val m = manager(store) { respond(adminLoginOk, HttpStatusCode.OK, json) }
        m.signIn(Portal.ADMIN, "admin@example.com", "correct horse battery")
        val state = assertIs<SessionState.SignedIn>(m.state.value)
        assertEquals(Portal.ADMIN, state.user.portal)
        assertNotNull(store.load())
    }

    @Test
    fun customerSignInUsesTenantEndpoint() = runTest {
        val store = TokenStore(InMemorySecureStorage())
        var path = ""
        val m = manager(store) { req -> path = req.url.encodedPath; respond(customerTokens, HttpStatusCode.OK, json) }
        m.signIn(Portal.CUSTOMER, "owner@example.com", "correct horse battery")
        assertEquals("/api/v1/tenant/auth/login", path)
        assertEquals(Portal.CUSTOMER, assertIs<SessionState.SignedIn>(m.state.value).user.portal)
        assertEquals("CUSTOMER", store.load()?.portal)
    }

    @Test
    fun wrongPasswordShowsGenericMessageAndStoresNothing() = runTest {
        val store = TokenStore(InMemorySecureStorage())
        val m = manager(store) { respond("""{"title":"Unauthorized","status":401}""", HttpStatusCode.Unauthorized, json) }
        m.signIn(Portal.ADMIN, "admin@example.com", "wrong")
        val state = assertIs<SessionState.SignedOut>(m.state.value)
        assertEquals("Incorrect email or password", state.message)
        assertNull(store.load())
    }

    @Test
    fun blankCredentialsAreRejectedWithoutNetwork() = runTest {
        val m = manager(TokenStore(InMemorySecureStorage())) { error("no network expected") }
        m.signIn(Portal.ADMIN, " ", "")
        assertIs<SessionState.SignedOut>(m.state.value)
    }

    @Test
    fun mfaFlowCompletesWithTotpCode() = runTest {
        val store = TokenStore(InMemorySecureStorage())
        val bodies = mutableListOf<String>()
        val m = manager(store) { req ->
            bodies += req.url.encodedPath
            if (req.url.encodedPath.endsWith("/login")) respond("""{"status":"MFA_REQUIRED","challengeToken":"ch1"}""", HttpStatusCode.OK, json)
            else respond(adminTokens, HttpStatusCode.OK, json)
        }
        m.signIn(Portal.ADMIN, "admin@example.com", "correct horse battery")
        assertIs<SessionState.MfaRequired>(m.state.value)
        assertNull(store.load())
        m.submitTwoFactor("123456", isRecoveryCode = false)
        assertIs<SessionState.SignedIn>(m.state.value)
        assertEquals(listOf("/api/v1/auth/login", "/api/v1/auth/two-factor-challenge"), bodies)
        assertNotNull(store.load())
    }

    @Test
    fun wrongTotpCodeKeepsSecondStepOpen() = runTest {
        val m = manager(TokenStore(InMemorySecureStorage())) { req ->
            if (req.url.encodedPath.endsWith("/login")) respond("""{"status":"MFA_REQUIRED","challengeToken":"ch1"}""", HttpStatusCode.OK, json)
            else respond("""{"status":401}""", HttpStatusCode.Unauthorized, json)
        }
        m.signIn(Portal.ADMIN, "admin@example.com", "correct horse battery")
        m.submitTwoFactor("000000", isRecoveryCode = false)
        assertIs<SessionState.MfaRequired>(m.state.value)
    }

    @Test
    fun twoFactorWithoutChallengeFails() = runTest {
        val m = manager(TokenStore(InMemorySecureStorage())) { error("no network expected") }
        m.submitTwoFactor("123456", false)
        assertIs<SessionState.SignedOut>(m.state.value)
    }

    @Test
    fun cancelTwoFactorReturnsToLogin() = runTest {
        val m = manager(TokenStore(InMemorySecureStorage())) {
            respond("""{"status":"MFA_REQUIRED","challengeToken":"ch1"}""", HttpStatusCode.OK, json)
        }
        m.signIn(Portal.ADMIN, "admin@example.com", "correct horse battery")
        m.cancelTwoFactor()
        assertIs<SessionState.SignedOut>(m.state.value)
        m.submitTwoFactor("123456", false) // challenge is gone
        assertIs<SessionState.SignedOut>(m.state.value)
    }

    @Test
    fun signOutClearsTokensAndRevokesServerSession() = runTest {
        val store = TokenStore(InMemorySecureStorage())
        var logoutCalled = false
        var bearer: String? = null
        val m = manager(store) { req ->
            if (req.url.encodedPath.endsWith("/logout")) { logoutCalled = true; bearer = req.headers[HttpHeaders.Authorization]; respond("", HttpStatusCode.NoContent) }
            else respond(adminLoginOk, HttpStatusCode.OK, json)
        }
        m.signIn(Portal.ADMIN, "admin@example.com", "correct horse battery")
        m.signOut()
        assertIs<SessionState.SignedOut>(m.state.value)
        assertNull(store.load())
        assertTrue(logoutCalled)
        assertEquals("Bearer $adminJwt", bearer)
    }

    @Test
    fun signOutSucceedsEvenIfServerIsUnreachable() = runTest {
        val store = TokenStore(InMemorySecureStorage())
        val m = manager(store) { req ->
            if (req.url.encodedPath.endsWith("/logout")) respond("""{"status":500}""", HttpStatusCode.InternalServerError, json)
            else respond(adminLoginOk, HttpStatusCode.OK, json)
        }
        m.signIn(Portal.ADMIN, "admin@example.com", "correct horse battery")
        m.signOut()
        assertNull(store.load())
        assertIs<SessionState.SignedOut>(m.state.value)
    }
}
