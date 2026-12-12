package org.stuvvion.manager

import kotlin.js.JsExport
import org.stuvvion.manager.core.config.AppEnvironment
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.storage.WebSessionStorage
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.facade.SessionFacade

/** Entry point for React. Tokens live in the tab's sessionStorage: a reload keeps the session, 30 min without activity ends it. */
@JsExport
fun createWebSession(apiBaseUrl: String, environment: String): SessionFacade = AppContainer(
    config = EnvironmentConfig(AppEnvironment.parse(environment), apiBaseUrl),
    secureStorage = WebSessionStorage(),
).facade
