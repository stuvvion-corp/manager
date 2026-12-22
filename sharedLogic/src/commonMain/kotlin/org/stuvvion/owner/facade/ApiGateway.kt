package org.stuvvion.manager.facade

import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsBytes
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpMethod
import io.ktor.http.content.TextContent
import io.ktor.http.isSuccess
import kotlin.io.encoding.Base64
import kotlin.js.JsExport
import kotlinx.coroutines.CancellationException
import org.stuvvion.manager.core.http.toApiError
import org.stuvvion.manager.di.AppContainer

/** status 0 = fallo de red/timeout. `errorMessage` viene del problem+json del backend o del cliente. */
@JsExport
class ApiResponse(val status: Int, val body: String, val errorMessage: String?)

/** Núcleo de la pasarela HTTP autenticada (Bearer + refresh + correlation id). Lo envuelven Web (Promise) e iOS (callback). */
internal class ApiGatewayCore(private val container: AppContainer) {
    suspend fun execute(method: String, path: String, body: String?): ApiResponse = call(method, path, body) { it.bodyAsText() }

    /** Archivo (p. ej. PDF): `body` llega en Base64. */
    suspend fun download(path: String): ApiResponse = call("GET", path, null) { Base64.Default.encode(it.bodyAsBytes()) }

    private suspend fun call(method: String, path: String, body: String?, read: suspend (HttpResponse) -> String): ApiResponse = try {
        val response = container.apiClient.request(path.trimStart('/')) {
            this.method = HttpMethod.parse(method.uppercase())
            if (body != null) setBody(TextContent(body, ContentType.Application.Json))
        }
        if (response.status.isSuccess()) ApiResponse(response.status.value, read(response), null)
        else ApiResponse(response.status.value, "", response.toApiError().message)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Throwable) {
        ApiResponse(0, "", e.toApiError().message)
    }
}
