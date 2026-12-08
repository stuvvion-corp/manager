package org.stuvvion.manager.features.dashboard

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import org.stuvvion.manager.ui.GlassCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged

@Composable
private fun Stat(title: String, value: String, hint: String) {
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text(title, style = MaterialTheme.typography.labelMedium)
            Text(value, style = MaterialTheme.typography.headlineMedium)
            Text(hint, style = MaterialTheme.typography.bodySmall)
        }
    }
}

/** Dashboard: clientes, catálogo, conciliaciones, incidentes y aprobaciones pendientes. */
@Composable
fun DashboardScreen(container: AppContainer, perms: Perms, period: String) {
    val orgs = rememberPaged(perms.canReadPlatform) { if (perms.canReadPlatform) container.organizations.list(cursor = it, limit = 200) else null }
    val apps = rememberLoader(perms.canReadPlatform) { if (perms.canReadPlatform) container.platform.applications() else null }
    val usage = rememberLoader(period) { if (perms.canReadPlatform) container.platform.usageReconciliation(period) else null }
    val incidents = rememberLoader(perms.canReadPlatform) { if (perms.canReadPlatform) container.ops.incidents(null, null, 50) else null }
    val approvals = rememberLoader(perms.canReadPlatform) { if (perms.canReadPlatform) container.ops.approvals("PENDING", null, 50) else null }
    val billing = rememberLoader(perms.canBilling) { if (perms.canBilling) container.platform.invoiceReconciliation() else null }

    Screen("Dashboard", "Resumen con los datos que el backend expone hoy.") {
        if (!perms.canReadPlatform) Text("Tu usuario no tiene roles de plataforma asignados.")
        else {
            val more = if (orgs.cursor != null) "+" else ""
            val active = orgs.items.count { it.status.name == "ACTIVE" }
            val suspended = orgs.items.count { it.status.name == "SUSPENDED" }
            Stat("Clientes", if (orgs.loading) "…" else "${orgs.items.size}$more", orgs.error ?: "$active$more activos · $suspended$more suspendidos")
            val openInc = incidents.data?.items?.filter { it.status != "RESOLVED" && it.status != "CLOSED" } ?: emptyList()
            Stat("Incidentes abiertos", if (incidents.loading) "…" else openInc.size.toString(), incidents.error ?: "${openInc.count { it.severity == "SEV1" || it.severity == "SEV2" }} críticos (SEV1/SEV2)")
            Stat("Aprobaciones pendientes", if (approvals.loading) "…" else approvals.data?.items?.size?.toString() ?: "—", approvals.error ?: "Esperan una segunda persona")
            Stat("Aplicaciones", if (apps.loading) "…" else apps.data?.size?.toString() ?: "—", apps.error ?: "Catálogo registrado")
            Stat("Discrepancias de consumo", if (usage.loading) "…" else usage.data?.size?.toString() ?: "—", usage.error ?: "Período $period")
            if (perms.canBilling) Stat("Discrepancias de facturación", if (billing.loading) "…" else billing.data?.items?.size?.toString() ?: "—", billing.error ?: if (billing.data?.hasMore == true) "Hay más páginas" else "Conciliación de facturas")
        }
    }
}
