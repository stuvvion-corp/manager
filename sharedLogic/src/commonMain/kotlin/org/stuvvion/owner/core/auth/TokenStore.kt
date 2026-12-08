package org.stuvvion.manager.core.auth

import org.stuvvion.manager.core.http.ApiJson
import org.stuvvion.manager.core.storage.SecureStorage

class TokenStore(private val storage: SecureStorage) {
    fun load(): AuthTokens? =
        storage.get(KEY)?.let { runCatching { ApiJson.decodeFromString<AuthTokens>(it) }.getOrNull() }

    fun save(tokens: AuthTokens) = storage.put(KEY, ApiJson.encodeToString(AuthTokens.serializer(), tokens))

    fun clear() = storage.remove(KEY)

    private companion object { const val KEY = "auth.tokens" }
}
