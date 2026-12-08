package org.stuvvion.manager.core.config

enum class AppEnvironment {
    DEV, TEST, PROD;

    companion object {
        /** "QA" is an alias of TEST (Android flavor `qa`, web `.env.qa`, iOS `Qa.xcconfig`). */
        fun parse(value: String): AppEnvironment {
            val v = value.trim().uppercase().let { if (it == "QA") "TEST" else it }
            return entries.firstOrNull { it.name == v } ?: error("Unknown environment '$value' (expected DEV | QA/TEST | PROD)")
        }
    }
}

/**
 * Immutable per-environment configuration. Each platform builds it from its native mechanism
 * (Android: BuildConfig per flavor, iOS: xcconfig -> Info.plist, Web: Vite .env.<mode>).
 * URLs and secrets are never hardcoded in commonMain. There is no identity-provider URL: people sign in
 * directly against the Management API (`/api/v1/auth/` or `/api/v1/tenant/auth/`).
 */
class EnvironmentConfig(
val environment: AppEnvironment,
apiBaseUrl: String,
) {
val apiBaseUrl: String = apiBaseUrl.trim().trimEnd('/')
val isProd: Boolean get() = environment == AppEnvironment.PROD

init {
require(this.apiBaseUrl.isNotEmpty()) { "apiBaseUrl is not configured for $environment" }
require(!isProd || this.apiBaseUrl.startsWith("https://")) { "PROD requires HTTPS in apiBaseUrl" }
}
}
