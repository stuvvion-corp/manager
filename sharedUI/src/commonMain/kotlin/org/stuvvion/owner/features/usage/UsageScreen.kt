package org.stuvvion.manager.features.usage

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import org.stuvvion.manager.ui.GlassCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.features.platform.Application
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.num
import org.stuvvion.manager.ui.rememberLoader

private val PERIOD = Regex("""\d{4}-\d{2}""")

@Composable
fun UsageScreen(container: AppContainer) {
    var org by remember { mutableStateOf<Organization?>(null) }
    var app by remember { mutableStateOf<Application?>(null) }
    var period by remember { mutableStateOf("") }
    val apps = rememberLoader("apps") { container.platform.applications() }
    val validPeriod = PERIOD.matches(period)
    val usage = rememberLoader(Triple(org?.id, app?.key, period)) {
        if (org != null && app != null && validPeriod) container.platform.usage(org!!.id, app!!.key, period) else null
    }
    val recon = rememberLoader(period) { if (validPeriod) container.platform.usageReconciliation(period) else null }

    Screen("Consumo", "Uso por cliente, aplicación y período (AAAA-MM).") {
        OrgPicker(container, org, { org = it })
        Picker("Selecciona una aplicación", apps.data ?: emptyList(), app, { it.name }, { app = it })
        OutlinedTextField(period, { period = it.take(7) }, label = { Text("Período (AAAA-MM)") }, singleLine = true, isError = period.isNotEmpty() && !validPeriod)

        Text("Uso del período", style = MaterialTheme.typography.titleMedium)
        if (org == null || app == null || !validPeriod) Text("Selecciona cliente, aplicación e indica el período.", style = MaterialTheme.typography.bodySmall)
        else StateBox(usage.loading, usage.error, usage.data?.metrics?.isEmpty() == true, "Sin consumo en el período", { usage.reload() }) {
            usage.data?.metrics?.forEach { m ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(m.metric, style = MaterialTheme.typography.titleSmall)
                        InfoRow("Consumo", "${num(m.quantity)} ${m.unit}")
                        InfoRow("Incluido", m.included?.toString() ?: "Sin límite")
                        InfoRow("Exceso", num(m.overage))
                    }
                }
            }
        }

        Text("Conciliación", style = MaterialTheme.typography.titleMedium)
        if (!validPeriod) Text("Indica un período válido.", style = MaterialTheme.typography.bodySmall)
        else StateBox(recon.loading, recon.error, recon.data?.isEmpty() == true, "Sin discrepancias entre eventos y agregados", { recon.reload() }) {
            recon.data?.forEach { d ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text("${d.appKey} · ${d.metric}", style = MaterialTheme.typography.titleSmall)
                        InfoRow("Eventos", num(d.eventsSum)); InfoRow("Agregado", num(d.aggregate))
                    }
                }
            }
        }
    }
}
