package org.stuvvion.manager

import kotlin.js.JsExport
import org.stuvvion.manager.core.config.AppEnvironment
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.storage.InMemorySecureStorage
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.facade.SessionFacade

/** Entry point for React. Tokens live only in memory (no persistent secure storage on the web: reload = sign in again). */
@JsExport
fun createWebSession(apiBaseUrl: String, environment: String): SessionFacade = AppContainer(
    config = EnvironmentConfig(AppEnvironment.parse(environment), apiBaseUrl),
    secureStorage = InMemorySecureStorage(),
).facade
