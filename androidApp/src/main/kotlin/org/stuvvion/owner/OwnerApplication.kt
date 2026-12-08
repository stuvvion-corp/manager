package org.stuvvion.manager

import android.app.Application
import org.stuvvion.manager.core.config.AppEnvironment
import org.stuvvion.manager.core.config.EnvironmentConfig
import org.stuvvion.manager.core.storage.AndroidSecureStorage
import org.stuvvion.manager.di.AppContainer

class OwnerApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(
            config = EnvironmentConfig(
                environment = AppEnvironment.parse(BuildConfig.APP_ENV),
                apiBaseUrl = BuildConfig.API_BASE_URL,
            ),
            secureStorage = AndroidSecureStorage(this),
        )
    }
}
