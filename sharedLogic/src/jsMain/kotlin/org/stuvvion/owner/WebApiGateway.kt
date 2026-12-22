package org.stuvvion.manager

import kotlin.js.JsExport
import kotlin.js.Promise
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.promise
import org.stuvvion.manager.facade.ApiGatewayCore
import org.stuvvion.manager.facade.ApiResponse
import org.stuvvion.manager.facade.SessionFacade

/** Pasarela para la UI Web. Los contratos tipados de las vistas viven en `src/lib/types.ts`. */
@JsExport
class WebApiGateway internal constructor(session: SessionFacade) {
    private val core = ApiGatewayCore(session.container)
    private val scope = CoroutineScope(SupervisorJob())

    /** `path` relativo a la base URL, p. ej. "api/v1/organizations?limit=50". `body` es JSON o null. */
    fun request(method: String, path: String, body: String?): Promise<ApiResponse> =
        scope.promise { core.execute(method, path, body) }

    /** Descarga un archivo; `body` es su contenido en Base64. */
    fun download(path: String): Promise<ApiResponse> = scope.promise { core.download(path) }
}

@JsExport
fun createWebGateway(session: SessionFacade): WebApiGateway = WebApiGateway(session)