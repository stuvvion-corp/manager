package org.stuvvion.manager.navigation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import org.stuvvion.manager.core.auth.SessionUser
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.applications.ApplicationsScreen
import org.stuvvion.manager.features.approvals.ApprovalsScreen
import org.stuvvion.manager.features.audit.AuditScreen
import org.stuvvion.manager.features.billing.BillingScreen
import org.stuvvion.manager.features.dashboard.DashboardScreen
import org.stuvvion.manager.features.impersonations.ImpersonationsScreen
import org.stuvvion.manager.features.incidents.IncidentsScreen
import org.stuvvion.manager.features.integrations.IntegrationsScreen
import org.stuvvion.manager.features.observability.ObservabilityScreen
import org.stuvvion.manager.features.organizations.OrganizationsScreen
import org.stuvvion.manager.features.organizations.OrganizationsViewModel
import org.stuvvion.manager.features.payments.PaymentsScreen
import org.stuvvion.manager.features.plans.PlansScreen
import org.stuvvion.manager.features.settings.SettingsScreen
import org.stuvvion.manager.features.subscriptions.SubscriptionsScreen
import org.stuvvion.manager.features.usage.UsageScreen
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.GlassRow
import org.stuvvion.manager.ui.GlassTabBar
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.TabItem

enum class Route(val title: String, val glyph: String) {
    Dashboard("Inicio", "▦"), Organizations("Clientes", "◍"), Incidents("Incidentes", "△"),
    Applications("Aplicaciones", "▣"), Plans("Planes", "≣"), Subscriptions("Suscripciones", "◈"), Usage("Consumo", "◔"),
    Billing("Facturación", "▤"), Payments("Pagos", "◉"), Observability("Observabilidad", "∿"), Approvals("Aprobaciones", "✓"), Integrations("Integraciones", "⌘"),
    Impersonations("Impersonación", "☺"), Audit("Auditoría", "☰"), Settings("Ajustes", "⚙"),
}

private val PRIMARY = listOf(Route.Dashboard, Route.Organizations, Route.Incidents)
private const val MORE = "more"

/** Navegación: barra flotante de cristal con 3 destinos + "Más" (resto de módulos y ajustes). */
@Composable
fun AppNavigation(user: SessionUser, container: AppContainer, currentPeriod: String, appearance: String, onAppearance: (String) -> Unit, onSignOut: () -> Unit) {
    val perms = remember(user) { Perms(user) }
    fun allowed(r: Route) = when (r) {
        Route.Dashboard, Route.Settings -> true
        Route.Billing -> perms.canBilling
        Route.Audit -> perms.canAudit
        Route.Observability -> perms.canOperate
        Route.Impersonations -> perms.canReadImpersonation
        else -> perms.canReadPlatform
    }
    val secondary = Route.entries.filter { it !in PRIMARY && allowed(it) }
    var route by remember { mutableStateOf<Route?>(Route.Dashboard) } // null = pantalla "Más"
    val selected = when { route == null -> MORE; route in PRIMARY -> route!!.name; else -> MORE }
    val tabs = PRIMARY.filter { allowed(it) }.map { TabItem(it.name, it.title, it.glyph) } + TabItem(MORE, "Más", "⋯")

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            val r = route
            if (r != null && r !in PRIMARY) {
                Row(Modifier.fillMaxWidth().clickable { route = null }.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("‹ Más", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                }
            }
            Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
                when (r) {
                    null -> MoreScreen(user, secondary, onPick = { route = it })
                    Route.Dashboard -> DashboardScreen(container, perms, currentPeriod)
                    Route.Organizations -> {
                        val vm = viewModel { OrganizationsViewModel(container.organizationsState) }
                        LaunchedEffect(Unit) { vm.refresh(null) }
                        OrganizationsScreen(vm, canWrite = perms.canWrite)
                    }
                    Route.Incidents -> IncidentsScreen(container, perms)
                    Route.Applications -> ApplicationsScreen(container)
                    Route.Plans -> PlansScreen(container, perms)
                    Route.Subscriptions -> SubscriptionsScreen(container, perms)
                    Route.Usage -> UsageScreen(container)
                    Route.Billing -> BillingScreen(container, perms)
                    Route.Payments -> PaymentsScreen(container, perms)
                    Route.Observability -> ObservabilityScreen(container, onPayments = { route = Route.Payments }, onIncidents = { route = Route.Incidents })
                    Route.Approvals -> ApprovalsScreen(container, perms, user.username)
                    Route.Integrations -> IntegrationsScreen(container, perms)
                    Route.Impersonations -> ImpersonationsScreen(container, perms)
                    Route.Audit -> AuditScreen(container)
                    Route.Settings -> SettingsScreen(user, container, appearance, onAppearance, onSignOut)
                }
            }
            Box(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
                GlassTabBar(tabs, selected, onSelect = { k -> route = if (k == MORE) null else Route.valueOf(k) }, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
private fun MoreScreen(user: SessionUser, routes: List<Route>, onPick: (Route) -> Unit) {
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Más", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
        Text(user.username, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        GlassCard(Modifier.fillMaxWidth()) {
            routes.forEach { r ->
                GlassRow(r.title, trailing = { Text(r.glyph, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary) }, onClick = { onPick(r) })
            }
        }
    }
}
