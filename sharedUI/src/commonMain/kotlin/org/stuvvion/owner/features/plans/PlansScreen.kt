package org.stuvvion.manager.features.plans

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import org.stuvvion.manager.ui.GlassCard
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.features.platform.Application
import org.stuvvion.manager.features.platform.EntitlementDefinition
import org.stuvvion.manager.features.platform.GrantInput
import org.stuvvion.manager.features.platform.PlanVersion
import org.stuvvion.manager.features.platform.PlanVersionSummary
import org.stuvvion.manager.features.platform.VersionInput
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.money
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged
import org.stuvvion.manager.ui.statusLabel

@Composable
fun PlansScreen(container: AppContainer, perms: Perms) {
    var selected by remember { mutableStateOf<String?>(null) }
    if (selected != null) PlanDetailScreen(container, perms, selected!!) { selected = null } else PlanListScreen(container, perms) { selected = it }
}

@Composable
private fun PlanListScreen(container: AppContainer, perms: Perms, onOpen: (String) -> Unit) {
    var app by remember { mutableStateOf<Application?>(null) }
    var creating by remember { mutableStateOf(false) }
    val apps = rememberLoader("apps") { container.platform.applications() }
    val list = rememberPaged(app?.key) { container.platform.plans(app = app?.key, cursor = it) }

    Screen("Planes", "Catálogo de planes y sus versiones.") {
        Picker("Todas las aplicaciones", apps.data ?: emptyList(), app, { it.name }, { app = it }, allowClear = "Todas las aplicaciones")
        if (perms.canWrite) Button(onClick = { creating = true }) { Text("Nuevo plan") }
        StateBox(list.loading, list.error, list.items.isEmpty(), "No hay planes", { list.reload() }) {
            list.items.forEach { p ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(p.name, style = MaterialTheme.typography.titleMedium)
                        Text("${p.appKey} · ${p.planKey} · ${statusLabel(p.visibility)}", style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(onClick = { onOpen(p.id) }) { Text("Versiones") }
                    }
                }
            }
            LoadMoreButton(list)
        }
    }
    if (creating) CreatePlanDialog(container, { creating = false }) { list.reload() }
}

@Composable
private fun CreatePlanDialog(container: AppContainer, onDismiss: () -> Unit, onDone: () -> Unit) {
    val apps = rememberLoader("apps") { container.platform.applications() }
    var app by remember { mutableStateOf<Application?>(null) }
    var planKey by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var priv by remember { mutableStateOf(false) }
    var org by remember { mutableStateOf<Organization?>(null) }
    FormDialog("Nuevo plan", "Crear plan", app != null && planKey.isNotBlank() && name.isNotBlank() && (!priv || org != null), onDismiss, {
        container.platform.createPlan(app!!.key, planKey.trim(), name.trim(), if (priv) "PRIVATE" else "PUBLIC", if (priv) org?.id else null).errorOrNull().also { if (it == null) onDone() }
    }) {
        Picker("Aplicación", apps.data ?: emptyList(), app, { it.name }, { app = it })
        OutlinedTextField(planKey, { planKey = it }, label = { Text("Clave del plan") }, singleLine = true)
        OutlinedTextField(name, { name = it }, label = { Text("Nombre") }, singleLine = true)
        Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(priv, { priv = it }); Text("Privada (un cliente)") }
        if (priv) OrgPicker(container, org, { org = it })
    }
}

private class VersionAction(val v: PlanVersionSummary, val kind: String)

@Composable
private fun PlanDetailScreen(container: AppContainer, perms: Perms, planId: String, onBack: () -> Unit) {
    val detail = rememberLoader(planId) { container.platform.plan(planId) }
    var editor by remember { mutableStateOf<Pair<Boolean, PlanVersion?>?>(null) }
    var action by remember { mutableStateOf<VersionAction?>(null) }
    val scope = rememberCoroutineScope()
    var loadError by remember { mutableStateOf<String?>(null) }

    Screen(detail.data?.plan?.name ?: "Plan", detail.data?.plan?.let { "${it.appKey} · ${it.planKey}" }) {
        OutlinedButton(onClick = onBack) { Text("‹ Planes") }
        if (perms.canWrite) Button(onClick = { editor = true to null }) { Text("Nueva versión") }
        Text("Publicar y retirar exigen que el aprobador sea distinto al autor (cuatro ojos del backend).", style = MaterialTheme.typography.bodySmall)
        loadError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        StateBox(detail.loading, detail.error, detail.data?.versions?.isEmpty() == true, "Este plan aún no tiene versiones", { detail.reload() }) {
            detail.data?.versions?.forEach { v ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("v${v.number} · ${statusLabel(v.status)}", style = MaterialTheme.typography.titleMedium)
                        InfoRow("Precio", "${money(v.price.amountMinor, v.price.currency)} ${v.price.chargeType}${v.price.period?.let { " · $it" } ?: ""}")
                        InfoRow("Publicada", dateTime(v.publishedAt)); InfoRow("Retirada", dateTime(v.retiredAt))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (perms.canWrite && v.status == "DRAFT") OutlinedButton(onClick = {
                                scope.launchLoad(container, planId, v.id, { editor = true to it }, { loadError = it })
                            }) { Text("Editar") }
                            if (perms.admin && v.status == "DRAFT") Button(onClick = { action = VersionAction(v, "publish") }) { Text("Publicar") }
                            if (perms.admin && v.status == "PUBLISHED") OutlinedButton(onClick = { action = VersionAction(v, "retire") }) { Text("Retirar") }
                        }
                    }
                }
            }
        }
    }

    editor?.let { (_, editing) -> VersionDialog(container, planId, editing, { editor = null }) { detail.reload() } }
    action?.let { a ->
        val publish = a.kind == "publish"
        ConfirmDialog(
            if (publish) "Publicar versión" else "Retirar versión",
            if (publish) "La versión v${a.v.number} quedará disponible y ya no podrá editarse." else "La versión v${a.v.number} dejará de estar disponible para nuevas suscripciones.",
            if (publish) "Publicar" else "Retirar", { action = null },
        ) {
            val r = if (publish) container.platform.publishVersion(planId, a.v.id, a.v.version) else container.platform.retireVersion(planId, a.v.id, a.v.version)
            r.errorOrNull().also { if (it == null) detail.reload() }
        }
    }
}

private fun CoroutineScope.launchLoad(container: AppContainer, planId: String, versionId: String, onOk: (PlanVersion) -> Unit, onErr: (String?) -> Unit) {
    launch {
        when (val r = container.platform.planVersion(planId, versionId)) {
            is ApiResult.Success -> { onErr(null); onOk(r.value) }
            is ApiResult.Failure -> onErr(r.errorOrNull())
        }
    }
}

private class GrantRow(key: String = "", value: String = "", flag: Boolean = false) {
    var key by mutableStateOf(key); var value by mutableStateOf(value); var flag by mutableStateOf(flag)
}

@Composable
private fun VersionDialog(container: AppContainer, planId: String, editing: PlanVersion?, onDismiss: () -> Unit, onDone: () -> Unit) {
    val defs = rememberLoader("defs") { container.platform.entitlementDefinitions() }
    var currency by remember { mutableStateOf(editing?.price?.currency ?: "USD") }
    var amount by remember { mutableStateOf((editing?.price?.amountMinor ?: 0L).toString()) }
    var chargeType by remember { mutableStateOf(editing?.price?.chargeType ?: "RECURRING") }
    var period by remember { mutableStateOf(editing?.price?.period ?: "MONTH") }
    val rows = remember { mutableStateListOf<GrantRow>().also { l -> editing?.grants?.forEach { l.add(GrantRow(it.key, it.intValue?.toString() ?: "", it.boolValue ?: false)) } } }
    fun isBool(key: String) = defs.data?.firstOrNull { it.key == key }?.type.orEmpty().uppercase().contains("BOOL")
    val ok = amount.toLongOrNull() != null && currency.trim().length == 3 && chargeType.isNotBlank() && rows.all { it.key.isNotBlank() }

    FormDialog(if (editing != null) "Editar versión ${editing.number}" else "Nueva versión (borrador)", if (editing != null) "Guardar" else "Crear borrador", ok, onDismiss, {
        val input = VersionInput(currency.trim().uppercase(), amount.toLong(), chargeType.trim(), period.trim().ifEmpty { null },
            rows.map { r -> if (isBool(r.key)) GrantInput(r.key, boolValue = r.flag) else GrantInput(r.key, intValue = r.value.toLongOrNull()) })
        val r = if (editing != null) container.platform.updateVersion(planId, editing.id, input, editing.version) else container.platform.createVersion(planId, input)
        r.errorOrNull().also { if (it == null) onDone() }
    }) {
        OutlinedTextField(currency, { currency = it.take(3) }, label = { Text("Moneda (ISO)") }, singleLine = true)
        OutlinedTextField(amount, { amount = it }, label = { Text("Importe (unidades menores)") }, singleLine = true, isError = amount.toLongOrNull() == null)
        // Valores = enums del backend (ChargeType, BillingPeriod): nunca texto libre.
        Picker("Tipo de cargo", CHARGE_TYPES, CHARGE_TYPES.firstOrNull { it.first == chargeType }, { it.second }, { chargeType = it?.first ?: "RECURRING" })
        Picker("Período", BILLING_PERIODS, BILLING_PERIODS.firstOrNull { it.first == period }, { it.second }, { period = it?.first.orEmpty() }, allowClear = "Sin período")
        Text("Límites y capacidades", style = MaterialTheme.typography.titleSmall)
        rows.forEachIndexed { i, r ->
            Picker("Capacidad…", defs.data ?: emptyList<EntitlementDefinition>(), defs.data?.firstOrNull { it.key == r.key }, { it.key }, { r.key = it?.key ?: "" })
            if (isBool(r.key)) Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(r.flag, { r.flag = it }); Text("Habilitada") }
            else OutlinedTextField(r.value, { r.value = it }, label = { Text("Límite") }, singleLine = true)
            TextButton(onClick = { rows.removeAt(i) }) { Text("Quitar") }
        }
        OutlinedButton(onClick = { rows.add(GrantRow()) }) { Text("Añadir capacidad") }
    }
}


private val CHARGE_TYPES = listOf("RECURRING" to "Recurrente", "ONE_TIME" to "Pago único", "USAGE" to "Por uso")
private val BILLING_PERIODS = listOf("MONTH" to "Mensual", "YEAR" to "Anual")
