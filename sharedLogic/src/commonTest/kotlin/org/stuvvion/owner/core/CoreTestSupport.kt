package org.stuvvion.manager.core

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandler
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.serialization.kotlinx.json.json
import org.stuvvion.manager.core.config.AppEnvironment
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.http.ApiJson

val testConfig = EnvironmentConfig(AppEnvironment.DEV, "http://localhost:8080")

fun mockClient(handler: MockRequestHandler) = HttpClient(MockEngine(handler)) {
    install(ContentNegotiation) { json(ApiJson) }
}
