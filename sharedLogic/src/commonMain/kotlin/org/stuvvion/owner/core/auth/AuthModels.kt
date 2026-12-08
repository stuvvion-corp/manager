package org.stuvvion.manager.core.auth

import kotlinx.serialization.Serializable

/** Which identity realm the person signs in to. Both are served by Management (no third-party IdP). */
enum class Portal(val authPath: String) {
    /** Platform staff (platform-admin / platform-billing / platform-support). */
    ADMIN("api/v1/auth"),

    /** Customer organizations (tenants) and their members. */
    CUSTOMER("api/v1/tenant/auth");

    companion object {
        fun parse(value: String?): Portal = entries.firstOrNull { it.name == value } ?: ADMIN
    }
}

/** Tokens held in memory / secure storage. toString hides values to avoid log leaks. */
@Serializable
class AuthTokens(
    val accessToken: String,
    val refreshToken: String?,
    val expiresAtMs: Long,
    val portal: String = Portal.ADMIN.name,
) {
    fun isExpired(nowMs: Long, skewMs: Long = 30_000): Boolean = nowMs + skewMs >= expiresAtMs
    override fun toString(): String = "AuthTokens(<redacted>)"
}

/** Failure of an authentication call. `status` 0 = network failure. */
class AuthException(val status: Int, message: String) : Exception(message) {
    val isRejected: Boolean get() = status == 400 || status == 401 || status == 403
    val isRateLimited: Boolean get() = status == 429
}

/** Result of the first login step. */
sealed class LoginOutcome {
    class Authenticated(val tokens: AuthTokens) : LoginOutcome()

    /** Administrator with TOTP enabled: a second step is required using this opaque challenge token. */
    class MfaRequired(val challengeToken: String) : LoginOutcome()
}

class SessionUser(
    val username: String,
    val roles: List<String>,
    val scopes: List<String>,
    val portal: Portal = Portal.ADMIN,
    /** Customer organization id (customer portal only). */
    val organizationId: String? = null,
    /** Role inside the customer organization (OWNER, ADMIN, MEMBER…), customer portal only. */
    val organizationRole: String? = null,
)

sealed class SessionState {
    data object Unknown : SessionState()
    data object SigningIn : SessionState()
    class SignedOut(val message: String? = null) : SessionState()

    /** Password accepted; waiting for the TOTP / recovery code. */
    class MfaRequired(val message: String? = null) : SessionState()
    class SignedIn(val user: SessionUser) : SessionState()
}
