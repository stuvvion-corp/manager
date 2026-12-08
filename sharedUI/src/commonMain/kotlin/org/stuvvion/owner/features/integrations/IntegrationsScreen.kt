package org.stuvvion.manager.features.integrations

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.ops.Integration
import org.stuvvion.manager.features.ops.IntegrationInstall
import org.stuvvion.manager.features.ops.Terms
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.StatusChip
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.money
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged

internal fun price(t: Terms): String = when (t.pricingModel) {
    "FREE" -> "Gratis"
    "ONE_TIME" -> money(t.activationFeeMinor, t.currency)
    "RECURRING" -> money(t.recurringFeeMinor, t.currency) + "/mes"
    else -> money(t.usagePriceMinor, t.currency) + "/" + (t.usageUnit ?: "unidad")
}

@Composable
fun IntegrationsScreen(container: AppContainer, perms: Perms) {
    var tab by remember { mutableStateOf("catalog") }
    Screen("Integraciones", "Catálogo e instalaciones por cliente.") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (tab == "catalog") Button(onClick = {}) { Text("Catálogo") } else OutlinedButton(onClick = { tab = "catalog" }) { Text("Catálogo") }
            if (tab == "installs") Button(onClick = {}) { Text("Instalaciones") } else OutlinedButton(onClick = { tab = "installs" }) { Text("Instalaciones") }
        }
        if (tab == "catalog") Catalog(container, perms) else Installs(container, perms)
    }
}

@Composable
private fun Catalog(container: AppContainer, perms: Perms) {
    val list = rememberLoader("catalog") { container.ops.integrations() }
    var retire by remember { mutableStateOf<Integration?>(null) }
    StateBox(list.loading, list.error, list.data?.isEmpty() == true, "Sin integraciones en el catálogo", { list.reload() }) {
        list.data?.forEach { i ->
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(i.name, style = MaterialTheme.typography.titleSmall); StatusChip(i.status) }
                    i.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                    InfoRow("Clave", i.key); InfoRow("Apps", i.appKeys.joinToString(", ")); InfoRow("Precio", price(i.terms))
                    if (perms.canWrite && i.status == "ACTIVE") OutlinedButton(onClick = { retire = i }) { Text("Retirar") }
                }
            }
        }
    }
    retire?.let { i ->
        ConfirmDialog("Retirar integración", "«${i.name}» dejará de estar disponible para nuevas instalaciones.", "Retirar", { retire = null },
            { container.ops.retireIntegration(i).errorOrNull().also { if (it == null) list.reload() } })
    }
}

private val INSTALL_STATUSES = listOf("REQUESTED", "PENDING_PAYMENT", "ACTIVE", "DISABLED", "REJECTED")

@Composable
private fun Installs(container: AppContainer, perms: Perms) {
    var org by remember { mutableStateOf<Organization?>(null) }
    var status by remember { mutableStateOf<String?>(null) }
    val list = rememberPaged(org?.id to status) { container.ops.installs(org?.id, status, it) }
    var act by remember { mutableStateOf<Pair<IntegrationInstall, String>?>(null) }
    var ref by remember { mutableStateOf("") }
    val uri = LocalUriHandler.current

    OrgPicker(container, org, { org = it }, allowClear = "Todos los clientes")
    Picker("Estado", INSTALL_STATUSES, status, { it }, { status = it }, allowClear = "Todos")
    StateBox(list.loading, list.error, list.items.isEmpty(), "Sin instalaciones", { list.reload() }) {
        list.items.forEach { i ->
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(i.appKey, style = MaterialTheme.typography.titleSmall); StatusChip(i.status) }
                    InfoRow("Precio", price(i.terms)); InfoRow("Solicitada", dateTime(i.createdAt)); InfoRow("Por", i.requestedBy)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        i.checkoutUrl?.let { u -> OutlinedButton(onClick = { uri.openUri(u) }) { Text("Pago") } }
                        if (perms.canBilling && i.status == "PENDING_PAYMENT") Button(onClick = { ref = ""; act = i to "confirm-payment" }) { Text("Confirmar pago") }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (perms.canWrite && (i.status == "REQUESTED" || i.status == "PENDING_PAYMENT")) OutlinedButton(onClick = { act = i to "reject" }) { Text("Rechazar") }
                        if (perms.canWrite && i.status == "ACTIVE") OutlinedButton(onClick = { act = i to "disable" }) { Text("Deshabilitar") }
                    }
                }
            }
        }
        LoadMoreButton(list)
    }
    act?.let { (i, kind) ->
        if (kind == "confirm-payment") FormDialog("Confirmar pago manual", "Confirmar", ref.trim().length >= 3, { act = null },
            { container.ops.installAction(i, kind, ref).errorOrNull().also { if (it == null) list.reload() } }) {
            OutlinedTextField(ref, { ref = it }, label = { Text("Referencia del pago") }, singleLine = true)
        } else ConfirmDialog(if (kind == "reject") "Rechazar instalación" else "Deshabilitar instalación", "La operación queda registrada en auditoría.",
            if (kind == "reject") "Rechazar" else "Deshabilitar", { act = null }, { container.ops.installAction(i, kind).errorOrNull().also { if (it == null) list.reload() } })
    }
}
