package org.stuvvion.manager.di

import io.ktor.client.HttpClient
import org.stuvvion.manager.core.auth.AuthApi
import org.stuvvion.manager.core.auth.SessionManager
import org.stuvvion.manager.core.auth.TokenStore
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.http.createApiHttpClient
import org.stuvvion.manager.core.http.createAuthHttpClient
import org.stuvvion.manager.core.storage.SecureStorage
import org.stuvvion.manager.facade.SessionFacade
import org.stuvvion.manager.features.organizations.OrganizationsRepository
import org.stuvvion.manager.features.account.AccountApi
import org.stuvvion.manager.features.customer.CustomerApi
import org.stuvvion.manager.features.observability.ObservabilityApi
import org.stuvvion.manager.features.ops.OpsApi
import org.stuvvion.manager.features.platform.PlatformApi
import org.stuvvion.manager.features.organizations.OrganizationsStateHolder

/**
 * Manual composition (no DI framework): exportable to Swift/JS with no extra dependencies.
 * Each platform provides only a [SecureStorage].
 */
class AppContainer(
    val config: EnvironmentConfig,
    secureStorage: SecureStorage,
) {
    private val authHttp: HttpClient = createAuthHttpClient(config)

    val auth = AuthApi(config, authHttp)

    val session: SessionManager = SessionManager(
        auth = auth,
        tokenStore = TokenStore(secureStorage),
    )

    /** Authenticated HTTP client for the module repositories. */
    val apiClient: HttpClient by lazy { createApiHttpClient(config, session) }

    val organizations: OrganizationsRepository by lazy { OrganizationsRepository(apiClient) }

    val platform: PlatformApi by lazy { PlatformApi(apiClient) }

    val ops: OpsApi by lazy { OpsApi(apiClient) }

    val observability: ObservabilityApi by lazy { ObservabilityApi(apiClient) }

    /** Self-service for administrators: password, TOTP, sessions. */
    val account: AccountApi by lazy { AccountApi(apiClient) }

    /** Customer portal API (customer realm tokens only). */
    val customer: CustomerApi by lazy { CustomerApi(apiClient) }

    /** Customers state shared by the UIs; cleared on sign-out. */
    val organizationsState: OrganizationsStateHolder by lazy { OrganizationsStateHolder(organizations) }

    /** Full sign-out: revokes the server session, deletes credentials and clears in-memory state. */
    suspend fun signOut() {
        session.signOut()
        organizationsState.reset()
    }

    /** Facade without advanced Kotlin types for SwiftUI and React. */
    val facade: SessionFacade by lazy { SessionFacade(this) }
}
