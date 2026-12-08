package org.stuvvion.manager.features.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.core.auth.SessionUser
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.ops.Device
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.GlassRow
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.SectionTitle
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.StatusChip
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.rememberLoader

/**
 * Settings: profile, security (password, TOTP, sessions via AdminSecuritySection), appearance and push devices.
 * `appearance`: "system" | "light" | "dark".
 */
@Composable
fun SettingsScreen(user: SessionUser, container: AppContainer, appearance: String, onAppearance: (String) -> Unit, onSignOut: () -> Unit) {
    val devices = rememberLoader("devices") { container.ops.devices() }
    var removing by remember { mutableStateOf<Device?>(null) }

    Screen("Ajustes", "Cuenta, seguridad y preferencias.") {
        SectionTitle("Perfil")
        GlassCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                InfoRow("Usuario", user.username)
                InfoRow("Roles", user.roles.joinToString(", ") { it.removePrefix("platform-") }.ifEmpty { "Sin roles" })
                InfoRow("Entorno", container.config.environment.name)
                InfoRow("API", container.config.apiBaseUrl)
            }
        }

        AdminSecuritySection(container)

        SectionTitle("Apariencia")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("system" to "Sistema", "light" to "Claro", "dark" to "Oscuro").forEach { (v, label) ->
                if (appearance == v) Button(onClick = { onAppearance(v) }) { Text(label) } else OutlinedButton(onClick = { onAppearance(v) }) { Text(label) }
            }
        }

        SectionTitle("Dispositivos con notificaciones")
        StateBox(devices.loading, devices.error, devices.data?.isEmpty() == true, "Sin dispositivos registrados.", { devices.reload() }) {
            devices.data?.forEach { d ->
                GlassCard(Modifier.fillMaxWidth()) {
                    GlassRow(d.label ?: d.platform, "…${d.tokenSuffix} · SEV${d.minSeverity} · ${dateTime(d.lastSeenAt)}",
                        { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { StatusChip(if (d.enabled) "ACTIVE" else "DISABLED", if (d.enabled) "Activo" else "Inactivo"); OutlinedButton(onClick = { removing = d }) { Text("Quitar") } } })
                }
            }
        }

        SectionTitle("Sesión")
        OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) { Text("Cerrar sesión", color = MaterialTheme.colorScheme.error) }
    }

    removing?.let { d ->
        ConfirmDialog("Quitar dispositivo", "Dejará de recibir alertas push.", "Quitar", { removing = null },
            { container.ops.deleteDevice(d.id).errorOrNull().also { if (it == null) devices.reload() } })
    }
}
