package org.stuvvion.manager.features.subscriptions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import org.stuvvion.manager.ui.GlassCard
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
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.features.platform.Plan
import org.stuvvion.manager.features.platform.PlanVersionSummary
import org.stuvvion.manager.features.platform.Subscription
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.day
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.money
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged
import org.stuvvion.manager.ui.statusLabel

private class SubAction(val sub: Subscription?, val kind: String)

// El backend lista suscripciones solo por organización (sin listado global: PENDIENTE_BACKEND).
@Composable
fun SubscriptionsScreen(container: AppContainer, perms: Perms) {
    var org by remember { mutableStateOf<Organization?>(null) }
    var action by remember { mutableStateOf<SubAction?>(null) }
    val list = rememberPaged(org?.id) { c -> org?.let { container.platform.subscriptions(it.id, c) } }
    val api = container.platform

    Screen("Suscripciones", "Planes contratados por cliente.") {
        OrgPicker(container, org, { org = it })
        if (perms.canWrite && org != null) Button(onClick = { action = SubAction(null, "assign") }) { Text("Asignar plan") }
        if (org == null) Text("Selecciona un cliente.", style = MaterialTheme.typography.bodySmall)
        else StateBox(list.loading, list.error, list.items.isEmpty(), "El cliente no tiene suscripciones", { list.reload() }) {
            list.items.forEach { s ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("${s.appKey} · ${statusLabel(s.status)}", style = MaterialTheme.typography.titleMedium)
                        InfoRow("Período", "${day(s.periodStart)} → ${day(s.periodEnd)}")
                        if (s.trialEnd != null) InfoRow("Prueba hasta", day(s.trialEnd))
                        if (s.cancelAtPeriodEnd) Text("Cancela al fin del período.", style = MaterialTheme.typography.bodySmall)
                        if (s.pendingPlanVersionId != null) Text("Cambio de plan pendiente.", style = MaterialTheme.typography.bodySmall)
                        if (perms.canWrite) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (s.status != "CANCELED" && s.status != "SUSPENDED") OutlinedButton(onClick = { action = SubAction(s, "change") }) { Text("Cambiar") }
                            if (s.status in listOf("TRIAL", "ACTIVE", "PAST_DUE")) OutlinedButton(onClick = { action = SubAction(s, "suspend") }) { Text("Suspender") }
                            if (s.status == "SUSPENDED") OutlinedButton(onClick = { action = SubAction(s, "reactivate") }) { Text("Reactivar") }
                            if (s.status != "CANCELED") OutlinedButton(onClick = { action = SubAction(s, "cancel") }) { Text("Cancelar") }
                        }
                    }
                }
            }
            LoadMoreButton(list)
        }
    }

    action?.let { a ->
        val dismiss = { action = null }
        val s = a.sub
        when (a.kind) {
            "assign" -> VersionForm(container, "Asignar plan", "Asignar", null, true, dismiss) { v, trial ->
                api.assignPlan(org!!.id, v, trial).errorOrNull().also { if (it == null) list.reload() }
            }
            "change" -> VersionForm(container, "Cambiar plan", "Cambiar", s!!.appKey, false, dismiss) { v, _ ->
                api.changePlan(s, v, "PERIOD_END").errorOrNull().also { if (it == null) list.reload() }
            }
            "suspend" -> SuspendForm(dismiss) { reason -> api.suspendSubscription(s!!, reason).errorOrNull().also { if (it == null) list.reload() } }
            "cancel" -> ConfirmDialog("Cancelar suscripción", "Se cancelará la suscripción de ${s!!.appKey}. Queda registrado en auditoría.", "Cancelar suscripción", dismiss) {
                api.cancelSubscription(s).errorOrNull().also { if (it == null) list.reload() }
            }
            "reactivate" -> ConfirmDialog("Reactivar suscripción", "Se reactivará la suscripción de ${s!!.appKey}.", "Reactivar", dismiss) {
                api.reactivateSubscription(s).errorOrNull().also { if (it == null) list.reload() }
            }
        }
    }
}

/** Elige plan → versión publicada (+ días de prueba al asignar). El cambio de plan aplica al final del período. */
@Composable
private fun VersionForm(container: AppContainer, title: String, label: String, appKey: String?, withTrial: Boolean, onDismiss: () -> Unit, submit: suspend (String, Int) -> String?) {
    var plan by remember { mutableStateOf<Plan?>(null) }
    var version by remember { mutableStateOf<PlanVersionSummary?>(null) }
    var trial by remember { mutableStateOf("0") }
    val plans = rememberPaged(appKey) { container.platform.plans(app = appKey, cursor = it, limit = 200) }
    val detail = rememberLoader(plan?.id) { plan?.let { container.platform.plan(it.id) } }
    val published = detail.data?.versions?.filter { it.status == "PUBLISHED" } ?: emptyList()
    val trialOk = !withTrial || (trial.toIntOrNull()?.let { it in 0..90 } == true)

    FormDialog(title, label, version != null && trialOk, onDismiss, { submit(version!!.id, trial.toIntOrNull() ?: 0) }) {
        Picker(if (plans.loading) "Cargando planes…" else "Selecciona un plan", plans.items, plan, { "${it.name} · ${it.appKey}" }, { plan = it; version = null })
        Picker(if (plan != null && !detail.loading && published.isEmpty()) "Sin versiones publicadas" else "Selecciona una versión", published, version, { "v${it.number} · ${money(it.price.amountMinor, it.price.currency)}" }, { version = it })
        if (withTrial) OutlinedTextField(trial, { trial = it }, label = { Text("Días de prueba (0–90)") }, singleLine = true, isError = !trialOk)
    }
}

@Composable
private fun SuspendForm(onDismiss: () -> Unit, submit: suspend (String) -> String?) {
    var reason by remember { mutableStateOf("") }
    FormDialog("Suspender suscripción", "Suspender", reason.isNotBlank(), onDismiss, { submit(reason.trim()) }) {
        Text("El motivo es obligatorio y queda registrado en auditoría.", style = MaterialTheme.typography.bodySmall)
        OutlinedTextField(reason, { reason = it.take(500) }, label = { Text("Motivo") })
    }
}
