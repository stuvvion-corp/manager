package org.stuvvion.manager.features.account

import io.ktor.client.HttpClient
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.core.http.callApi

@Serializable
class AccountOverview(
    val id: String, val email: String, val displayName: String, val roles: List<String> = emptyList(),
    val twoFactorEnabled: Boolean = false, val recoveryCodesRemaining: Int = 0,
)

@Serializable class TwoFactorSetup(val secret: String, val otpauthUri: String)
@Serializable class RecoveryCodes(val recoveryCodes: List<String>)

@Serializable
class AuthSession(
    val id: String, val ip: String? = null, val userAgent: String? = null,
    val createdAt: String = "", val lastUsedAt: String = "", val current: Boolean = false,
)

/** Self-service for platform administrators (`/api/v1/me/account*`): password, TOTP, recovery codes and sessions. */
class AccountApi(private val client: HttpClient) {
    private val json = ContentType.Application.Json

    suspend fun overview(): ApiResult<AccountOverview> = client.callApi { get("api/v1/me/account") }

    suspend fun changePassword(current: String, new: String): ApiResult<Unit> = client.callApi {
        post("api/v1/me/account/password") { contentType(json); setBody(buildJsonObject { put("currentPassword", current); put("newPassword", new) }) }
    }

    /** Starts TOTP enrolment: returns the secret and the `otpauth://` URI to show as QR / copy into an authenticator. */
    suspend fun beginTwoFactor(password: String): ApiResult<TwoFactorSetup> = client.callApi {
        post("api/v1/me/account/two-factor") { contentType(json); setBody(buildJsonObject { put("password", password) }) }
    }

    /** Confirms enrolment with the first code; returns the one-time recovery codes (shown once). */
    suspend fun confirmTwoFactor(code: String): ApiResult<RecoveryCodes> = client.callApi {
        post("api/v1/me/account/two-factor/confirm") { contentType(json); setBody(buildJsonObject { put("code", code.trim()) }) }
    }

    suspend fun disableTwoFactor(password: String): ApiResult<Unit> = client.callApi {
        post("api/v1/me/account/two-factor/disable") { contentType(json); setBody(buildJsonObject { put("password", password) }) }
    }

    suspend fun regenerateRecoveryCodes(password: String): ApiResult<RecoveryCodes> = client.callApi {
        post("api/v1/me/account/two-factor/recovery-codes") { contentType(json); setBody(buildJsonObject { put("password", password) }) }
    }

    suspend fun sessions(): ApiResult<List<AuthSession>> = client.callApi { get("api/v1/me/account/sessions") }

    suspend fun revokeSession(id: String): ApiResult<Unit> = client.callApi { delete("api/v1/me/account/sessions/$id") }

    suspend fun logoutOthers(): ApiResult<Unit> = client.callApi { post("api/v1/me/account/logout-others") }
}
