package org.stuvvion.manager.core.auth

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.stuvvion.manager.core.time.nowMillis

/**
 * Single source of truth for the session on Android, iOS and Web.
 * People sign in with email + password directly against Management (administrators: optional TOTP second step).
 * The backend remains the authority on permissions; this class only manages identity and tokens.
 */
class SessionManager(
    private val auth: AuthApi,
    private val tokenStore: TokenStore,
    private val now: () -> Long = ::nowMillis,
) {
    private val _state = MutableStateFlow<SessionState>(SessionState.Unknown)
    val state: StateFlow<SessionState> = _state.asStateFlow()

    private val mutex = Mutex()
    private var cached: AuthTokens? = null

    /** Pending second step: the realm the challenge belongs to and the opaque token. Kept only in memory. */
    private var challenge: String? = null

    /** Startup: restores the stored session if there is one. */
    suspend fun start() = restore()

    suspend fun restore() {
        mutex.withLock {
            val tokens = tokenStore.load()
            if (tokens == null) { _state.value = SessionState.SignedOut(); return }
            if (!tokens.isExpired(now())) { cached = tokens; _state.value = signedIn(tokens); return }
            try {
                val refreshed = refreshLocked(tokens)
                _state.value = if (refreshed != null) signedIn(refreshed) else SessionState.SignedOut("Session expired")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Transient failure (network): tokens are kept so a retry can succeed.
                _state.value = SessionState.SignedOut("Could not restore the session")
            }
        }
    }

    /** First step. Administrators with TOTP end in [SessionState.MfaRequired]; everyone else is signed in. */
    suspend fun signIn(portal: Portal, email: String, password: String) {
        if (email.isBlank() || password.isEmpty()) { _state.value = SessionState.SignedOut("Enter your email and password"); return }
        _state.value = SessionState.SigningIn
        try {
            when (val outcome = auth.login(portal, email, password)) {
                is LoginOutcome.Authenticated -> store(outcome.tokens)
                is LoginOutcome.MfaRequired -> {
                    challenge = outcome.challengeToken
                    _state.value = SessionState.MfaRequired()
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: AuthException) {
            _state.value = SessionState.SignedOut(messageFor(e))
        } catch (e: Exception) {
            _state.value = SessionState.SignedOut("Could not sign in. Try again.")
        }
    }

    /** Second step for administrators: a 6-digit TOTP code or a recovery code. */
    suspend fun submitTwoFactor(code: String, isRecoveryCode: Boolean) {
        val token = challenge
        if (token == null) { _state.value = SessionState.SignedOut("Your sign-in expired. Start again."); return }
        if (code.isBlank()) { _state.value = SessionState.MfaRequired("Enter the code"); return }
        _state.value = SessionState.SigningIn
        try {
            val tokens = if (isRecoveryCode) auth.twoFactor(token, null, code) else auth.twoFactor(token, code, null)
            challenge = null
            store(tokens)
        } catch (e: CancellationException) {
            throw e
        } catch (e: AuthException) {
            if (e.isRateLimited || e.status == 0) _state.value = SessionState.MfaRequired(messageFor(e))
            else if (e.isRejected) {
                // The challenge token is single-use / short-lived; a wrong code may still allow a retry,
                // an expired challenge does not. The backend answers 401 for both: keep the form open once.
                _state.value = SessionState.MfaRequired("That code is not valid")
            } else _state.value = SessionState.SignedOut(messageFor(e))
        } catch (e: Exception) {
            _state.value = SessionState.MfaRequired("Could not verify the code. Try again.")
        }
    }

    /** Leaves the second step and goes back to the login form. */
    fun cancelTwoFactor() {
        challenge = null
        _state.value = SessionState.SignedOut()
    }

    /** Access token valid for Ktor; renews proactively when about to expire. */
    suspend fun currentTokens(): AuthTokens? {
        val tokens = cached ?: tokenStore.load()?.also { cached = it } ?: return null
        return if (tokens.isExpired(now())) refreshAfterUnauthorized(tokens.accessToken) else tokens
    }

    /** On 401: renews once even with concurrent requests. */
    suspend fun refreshAfterUnauthorized(staleAccessToken: String?): AuthTokens? = mutex.withLock {
        val current = cached ?: tokenStore.load() ?: return@withLock null
        if (staleAccessToken != null && current.accessToken != staleAccessToken) return@withLock current
        try {
            val refreshed = refreshLocked(current)
            if (refreshed == null) _state.value = SessionState.SignedOut("Session expired")
            refreshed
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            null // transient failure: the session is kept
        }
    }

    suspend fun signOut() {
        val (access, portal) = mutex.withLock {
            val t = cached ?: tokenStore.load()
            cached = null
            challenge = null
            tokenStore.clear()
            _state.value = SessionState.SignedOut()
            t?.accessToken to Portal.parse(t?.portal)
        }
        if (access != null) {
            // Best effort: the local session is already gone; the server session also expires by itself.
            try { auth.logout(portal, access) } catch (e: CancellationException) { throw e } catch (_: Exception) { }
        }
    }

    /** Must be called with the mutex held. Returns null when the refresh token is no longer valid. */
    private suspend fun refreshLocked(current: AuthTokens): AuthTokens? {
        val rt = current.refreshToken ?: run { clearLocked(); return null }
        return try {
            val tokens = auth.refresh(Portal.parse(current.portal), rt)
            tokenStore.save(tokens)
            cached = tokens
            tokens
        } catch (e: AuthException) {
            if (e.isRejected) { clearLocked(); null } else throw e
        }
    }

    private suspend fun store(tokens: AuthTokens) {
        mutex.withLock {
            tokenStore.save(tokens)
            cached = tokens
        }
        _state.value = signedIn(tokens)
    }

    private fun clearLocked() { cached = null; tokenStore.clear() }

    private fun signedIn(tokens: AuthTokens): SessionState {
        val portal = Portal.parse(tokens.portal)
        return SessionState.SignedIn(parseSessionUser(tokens.accessToken, portal) ?: SessionUser("unknown", emptyList(), emptyList(), portal))
    }

    private fun messageFor(e: AuthException): String = when {
        e.status == 0 -> "Cannot reach the server. Check your connection."
        e.isRateLimited -> "Too many attempts. Wait a moment and try again."
        e.status == 401 -> "Incorrect email or password"
        e.status == 403 -> "This account cannot sign in. Contact your administrator."
        e.status in 500..599 -> "The service is unavailable. Try again later."
        else -> e.message ?: "Could not sign in"
    }
}
