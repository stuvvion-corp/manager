package org.stuvvion.manager.features.applications

import org.stuvvion.manager.ui.GlassCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.statusLabel

@Composable
fun ApplicationsScreen(container: AppContainer) {
    val apps = rememberLoader("apps") { container.platform.applications() }
    Screen("Aplicaciones", "Catálogo de productos del ecosistema (el backend no expone estado operativo).") {
        StateBox(apps.loading, apps.error, apps.data?.isEmpty() == true, "No hay aplicaciones registradas", { apps.reload() }) {
            apps.data?.forEach { a ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(a.name, style = MaterialTheme.typography.titleMedium)
                        Text("${a.key} · ${a.kind}", style = MaterialTheme.typography.bodySmall)
                        Text(statusLabel(a.status), style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
        }
    }
}
