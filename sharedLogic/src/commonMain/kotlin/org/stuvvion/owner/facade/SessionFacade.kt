package org.stuvvion.manager.facade

import kotlin.js.JsExport
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.stuvvion.manager.core.auth.AuthException
import org.stuvvion.manager.core.auth.Portal
import org.stuvvion.manager.core.auth.SessionState
import org.stuvvion.manager.di.AppContainer

/**
 * status: UNKNOWN | SIGNING_IN | SIGNED_OUT | MFA_REQUIRED | SIGNED_IN. roles separated by comma.
 * portal: ADMIN | CUSTOMER (only meaningful when SIGNED_IN). organizationRole: customer portal only.
 */
@JsExport
class SessionSnapshot(
    val status: String,
    val username: String?,
    val roles: String,
    val message: String?,
    val portal: String = "ADMIN",
    val organizationRole: String? = null,
)

/** Session API consumable from Swift and JS (callbacks instead of Flow/suspend). */
@JsExport
class SessionFacade internal constructor(internal val container: AppContainer) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    /** Notifies the current state and every change. Returns the function that cancels the subscription. */
    fun observe(listener: (SessionSnapshot) -> Unit): () -> Unit {
        val job = scope.launch {
            container.session.state.collect { listener(it.toSnapshot()) }
        }
        return { job.cancel() }
    }

    fun start() { scope.launch { container.session.start() } }

    /** `portal`: "ADMIN" or "CUSTOMER". */
    fun signIn(portal: String, email: String, password: String) {
        scope.launch { container.session.signIn(Portal.parse(portal), email, password) }
    }

    fun submitTwoFactor(code: String, isRecoveryCode: Boolean) {
        scope.launch { container.session.submitTwoFactor(code, isRecoveryCode) }
    }

    fun cancelTwoFactor() { container.session.cancelTwoFactor() }

    fun signOut() { scope.launch { container.signOut() } }

    // ---- public account flows. `done` receives null on success or a user-facing message ----------

    fun forgotPassword(portal: String, email: String, done: (String?) -> Unit) =
        run(done) { container.auth.forgotPassword(Portal.parse(portal), email) }

    fun resetPassword(portal: String, token: String, newPassword: String, done: (String?) -> Unit) =
        run(done) { container.auth.resetPassword(Portal.parse(portal), token, newPassword) }

    fun register(organizationName: String, displayName: String, email: String, password: String, acceptTerms: Boolean, done: (String?) -> Unit) =
        run(done) { container.auth.register(organizationName, displayName, email, password, acceptTerms) }

    fun verifyEmail(token: String, done: (String?) -> Unit) = run(done) { container.auth.verifyEmail(token) }

    fun resendVerification(email: String, done: (String?) -> Unit) = run(done) { container.auth.resendVerification(email) }

    private fun run(done: (String?) -> Unit, block: suspend () -> Unit) {
        scope.launch {
            val error = try {
                block(); null
            } catch (e: CancellationException) {
                throw e
            } catch (e: AuthException) {
                publicMessage(e)
            } catch (e: Exception) {
                "Something went wrong. Try again."
            }
            done(error)
        }
    }

    val organizations: OrganizationsFacade by lazy { OrganizationsFacade(container.organizationsState) }
}

private fun publicMessage(e: AuthException): String = when {
    e.status == 0 -> "Cannot reach the server. Check your connection."
    e.isRateLimited -> "Too many attempts. Wait a moment and try again."
    e.status in 500..599 -> "The service is unavailable. Try again later."
    else -> e.message ?: "The request could not be completed"
}

private fun SessionState.toSnapshot(): SessionSnapshot = when (this) {
    SessionState.Unknown -> SessionSnapshot("UNKNOWN", null, "", null)
    SessionState.SigningIn -> SessionSnapshot("SIGNING_IN", null, "", null)
    is SessionState.SignedOut -> SessionSnapshot("SIGNED_OUT", null, "", message)
    is SessionState.MfaRequired -> SessionSnapshot("MFA_REQUIRED", null, "", message)
    is SessionState.SignedIn -> SessionSnapshot(
        "SIGNED_IN", user.username, user.roles.joinToString(","), null, user.portal.name, user.organizationRole,
    )
}
