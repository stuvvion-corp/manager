package org.stuvvion.manager

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.stuvvion.manager.facade.ApiGatewayCore
import org.stuvvion.manager.facade.ApiResponse
import org.stuvvion.manager.facade.SessionFacade

/** Pasarela para SwiftUI: callback en el hilo principal; Swift decodifica con Codable. */
class IosApiGateway internal constructor(session: SessionFacade) {
    private val core = ApiGatewayCore(session.container)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    fun request(method: String, path: String, body: String?, completion: (ApiResponse) -> Unit) {
        scope.launch { completion(core.execute(method, path, body)) }
    }
}

fun createIosGateway(session: SessionFacade): IosApiGateway = IosApiGateway(session)
