package org.stuvvion.manager.core.auth

import kotlin.io.encoding.Base64
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.stuvvion.manager.core.http.ApiJson

/**
 * Reads claims from the access token ONLY for presentation (identity, which menus to show).
 * The signature is not validated here: the backend is the authority on permissions.
 *
 * Administrator tokens carry `realm_access.roles`; customer tokens carry `role` + `org_id`.
 */
internal fun parseSessionUser(jwt: String, portal: Portal = Portal.ADMIN): SessionUser? {
    return try {
        val payload = jwt.split('.').getOrNull(1) ?: return null
        val bytes = Base64.UrlSafe.withPadding(Base64.PaddingOption.PRESENT_OPTIONAL).decode(payload)
        val obj = ApiJson.parseToJsonElement(bytes.decodeToString()).jsonObject
        val username = obj["preferred_username"]?.jsonPrimitive?.contentOrNull
            ?: obj["sub"]?.jsonPrimitive?.contentOrNull
            ?: "unknown"
        val scopes = obj["scope"]?.jsonPrimitive?.contentOrNull
            ?.split(' ')?.filter { it.isNotBlank() } ?: emptyList()
        val adminRoles = obj["realm_access"]?.jsonObject?.get("roles")?.jsonArray
            ?.mapNotNull { it.jsonPrimitive.contentOrNull } ?: emptyList()
        val orgId = obj["org_id"]?.jsonPrimitive?.contentOrNull
        val orgRole = obj["role"]?.jsonPrimitive?.contentOrNull
        val actor = obj["actor_type"]?.jsonPrimitive?.contentOrNull
        val effective = if (portal == Portal.CUSTOMER || actor == "TENANT_USER") Portal.CUSTOMER else Portal.ADMIN
        SessionUser(username, adminRoles, scopes, effective, orgId, orgRole)
    } catch (e: Exception) {
        null
    }
}
