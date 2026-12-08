package org.stuvvion.manager

import org.stuvvion.manager.core.config.AppEnvironment
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.storage.KeychainSecureStorage
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.facade.SessionFacade

/** Entry point for SwiftUI: `IosSessionKt.createIosSession(...)`. Tokens are stored in the Keychain. */
fun createIosSession(apiBaseUrl: String, environment: String): SessionFacade = AppContainer(
    config = EnvironmentConfig(AppEnvironment.parse(environment), apiBaseUrl),
    secureStorage = KeychainSecureStorage(),
).facade
