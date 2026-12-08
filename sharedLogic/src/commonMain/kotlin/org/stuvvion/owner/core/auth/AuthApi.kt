package org.stuvvion.manager.core.auth

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.content.TextContent
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.http.toApiError
import org.stuvvion.manager.core.time.nowMillis

@Serializable private class CredentialsBody(val email: String, val password: String)
@Serializable private class RefreshBody(val refreshToken: String)
@Serializable private class EmailBody(val email: String)
@Serializable private class TokenBody(val token: String)
@Serializable private class ResetBody(val token: String, val newPassword: String)
@Serializable private class ChallengeBody(val challengeToken: String, val code: String? = null, val recoveryCode: String? = null)
@Serializable private class RegisterBody(
    val organizationName: String,
    val displayName: String,
    val email: String,
    val password: String,
    val acceptTerms: Boolean,
)

/** Administrator login answer: `status` is AUTHENTICATED or MFA_REQUIRED. */
@Serializable
private class AdminLoginResponse(
    val status: String,
    val accessToken: String? = null,
    val refreshToken: String? = null,
    val expiresIn: Long? = null,
    val challengeToken: String? = null,
)

/** Token answer: administrators send `expiresIn`, customers `expiresInSeconds`. */
@Serializable
private class TokenAnswer(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Long? = null,
    val expiresInSeconds: Long? = null,
)

/**
 * Native client for Management's own authentication endpoints (the only identity service).
 * Administrators: `/api/v1/auth/...`. Customers: `/api/v1/tenant/auth/...`.
 * Every failure is thrown as [AuthException]; the backend deliberately answers generically (no user enumeration).
 */
class AuthApi(
    private val config: EnvironmentConfig,
    private val http: HttpClient,
    private val now: () -> Long = ::nowMillis,
) {
    private fun url(portal: Portal, suffix: String) = "${config.apiBaseUrl}/${portal.authPath}/$suffix"

    suspend fun login(portal: Portal, email: String, password: String): LoginOutcome {
        val response = send(url(portal, "login"), CredentialsBody(email.trim(), password))
        return if (portal == Portal.ADMIN) {
            val r = response.body<AdminLoginResponse>()
            when {
                r.status == "MFA_REQUIRED" && r.challengeToken != null -> LoginOutcome.MfaRequired(r.challengeToken)
                r.status == "AUTHENTICATED" && r.accessToken != null && r.refreshToken != null ->
                    LoginOutcome.Authenticated(tokens(portal, r.accessToken, r.refreshToken, r.expiresIn))
                else -> throw AuthException(500, "Unexpected login response")
            }
        } else {
            val r = response.body<TokenAnswer>()
            LoginOutcome.Authenticated(tokens(portal, r.accessToken, r.refreshToken, r.expiresInSeconds ?: r.expiresIn))
        }
    }

    /** Second step for administrators with TOTP: exactly one of [code] / [recoveryCode]. */
    suspend fun twoFactor(challengeToken: String, code: String?, recoveryCode: String?): AuthTokens {
        require((code == null) != (recoveryCode == null)) { "send either code or recoveryCode" }
        val r = send(url(Portal.ADMIN, "two-factor-challenge"), ChallengeBody(challengeToken, code?.trim(), recoveryCode?.trim()))
            .body<TokenAnswer>()
        return tokens(Portal.ADMIN, r.accessToken, r.refreshToken, r.expiresIn)
    }

    suspend fun refresh(portal: Portal, refreshToken: String): AuthTokens {
        val r = send(url(portal, "refresh"), RefreshBody(refreshToken)).body<TokenAnswer>()
        return tokens(portal, r.accessToken, r.refreshToken, r.expiresInSeconds ?: r.expiresIn)
    }

    /** Revokes the server-side session. Best effort: callers clear local credentials regardless. */
    suspend fun logout(portal: Portal, accessToken: String) {
        send(url(portal, "logout"), null, accessToken)
    }

    suspend fun forgotPassword(portal: Portal, email: String) {
        send(url(portal, "forgot-password"), EmailBody(email.trim()))
    }

    suspend fun resetPassword(portal: Portal, token: String, newPassword: String) {
        send(url(portal, "reset-password"), ResetBody(token.trim(), newPassword))
    }

    // ---- customer portal only -------------------------------------------------------------------

    suspend fun register(organizationName: String, displayName: String, email: String, password: String, acceptTerms: Boolean) {
        send(
            url(Portal.CUSTOMER, "register"),
            RegisterBody(organizationName.trim(), displayName.trim(), email.trim(), password, acceptTerms),
        )
    }

    suspend fun verifyEmail(token: String) {
        send(url(Portal.CUSTOMER, "verify-email"), TokenBody(token.trim()))
    }

    suspend fun resendVerification(email: String) {
        send(url(Portal.CUSTOMER, "resend-verification"), EmailBody(email.trim()))
    }

    // ---------------------------------------------------------------------------------------------

    private fun tokens(portal: Portal, access: String, refresh: String, expiresInSeconds: Long?): AuthTokens =
        AuthTokens(access, refresh, now() + (expiresInSeconds ?: 300) * 1000, portal.name)

    private suspend fun send(url: String, payload: Any?, bearer: String? = null): HttpResponse {
        val response = try {
            http.post(url) {
                contentType(ContentType.Application.Json)
                if (bearer != null) bearerAuth(bearer)
                when (payload) {
                    null -> setBody(TextContent("{}", ContentType.Application.Json))
                    is CredentialsBody -> setBody(payload)
                    is RefreshBody -> setBody(payload)
                    is EmailBody -> setBody(payload)
                    is TokenBody -> setBody(payload)
                    is ResetBody -> setBody(payload)
                    is ChallengeBody -> setBody(payload)
                    is RegisterBody -> setBody(payload)
                    else -> error("unsupported payload")
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            throw AuthException(0, e.toApiError().message)
        }
        if (!response.status.isSuccess()) throw AuthException(response.status.value, response.toApiError().message)
        return response
    }
}
