package org.stuvvion.manager.features.payments

import androidx.compose.foundation.clickable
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.ops.Payment
import org.stuvvion.manager.features.ops.Refund
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.SectionTitle
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.StatusChip
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.money
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged

private val PAY_STATUSES = listOf("PENDING", "SUCCEEDED", "EXPIRED", "CANCELLED")
private val PROVIDERS = listOf("STRIPE", "NUVEI")

@Composable
fun PaymentsScreen(container: AppContainer, perms: Perms) {
    var org by remember { mutableStateOf<Organization?>(null) }
    var status by remember { mutableStateOf<String?>(null) }
    var provider by remember { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf<Payment?>(null) }
    var recon by remember { mutableStateOf<String?>(null) }
    val list = rememberPaged(Triple(org?.id, status, provider)) { container.ops.payments(org?.id, status, provider, it) }
    val scope = rememberCoroutineScope()

    val p = open
    if (p != null) { PaymentDetail(container, perms, p) { open = null }; return }

    Screen("Pagos", "Cobros, reembolsos y conciliación con la pasarela.") {
        OrgPicker(container, org, { org = it }, allowClear = "Todos los clientes")
        Picker("Estado", PAY_STATUSES, status, { it }, { status = it }, allowClear = "Todos")
        Picker("Pasarela", PROVIDERS, provider, { it }, { provider = it }, allowClear = "Todas")
        if (perms.canWrite) OutlinedButton(onClick = {
            scope.launch {
                recon = when (val r = container.ops.reconcilePayments()) {
                    is ApiResult.Success -> "Revisados ${r.value.checked} · liquidados ${r.value.settled} · vencidos ${r.value.expired} · reembolsos ${r.value.refundsUpdated}"
                    is ApiResult.Failure -> r.error.message
                }
                list.reload()
            }
        }) { Text("Conciliar con la pasarela") }
        recon?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        StateBox(list.loading, list.error, list.items.isEmpty(), "Sin pagos para este filtro", { list.reload() }) {
            list.items.forEach { x ->
                GlassCard(Modifier.fillMaxWidth().clickable { open = x }) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(money(x.amountMinor, x.currency), style = MaterialTheme.typography.titleMedium); StatusChip(x.status) }
                        Text("${x.purpose} · ${x.provider}", style = MaterialTheme.typography.bodySmall)
                        Text(dateTime(x.createdAt), style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            LoadMoreButton(list)
        }
    }
}

@Composable
private fun PaymentDetail(container: AppContainer, perms: Perms, p: Payment, onBack: () -> Unit) {
    val refunds = rememberLoader(p.id) { container.ops.refunds(p.id) }
    var refunding by remember { mutableStateOf(false) }
    var manual by remember { mutableStateOf<Refund?>(null) }
    var amount by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }
    var approval by remember { mutableStateOf("") }
    var ref by remember { mutableStateOf("") }

    Screen(money(p.amountMinor, p.currency), "${p.purpose} · ${p.provider}") {
        OutlinedButton(onClick = onBack) { Text("‹ Volver") }
        GlassCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                StatusChip(p.status)
                InfoRow("Referencia", p.providerReference ?: "—"); InfoRow("Creado", dateTime(p.createdAt)); InfoRow("Liquidado", dateTime(p.settledAt))
            }
        }
        SectionTitle("Reembolsos")
        if (perms.canRefund && p.status == "SUCCEEDED") Button(onClick = { amount = ""; reason = ""; approval = ""; refunding = true }) { Text("Reembolsar") }
        StateBox(refunds.loading, refunds.error, refunds.data?.isEmpty() == true, "Sin reembolsos", { refunds.reload() }) {
            refunds.data?.forEach { r ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(money(r.amountMinor, r.currency), style = MaterialTheme.typography.titleSmall); StatusChip(r.status) }
                        Text(r.reason, style = MaterialTheme.typography.bodyMedium)
                        r.failureReason?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                        Text("${r.requestedBy} · ${dateTime(r.createdAt)}", style = MaterialTheme.typography.bodySmall)
                        if (perms.canRefund && r.status == "MANUAL_REQUIRED") OutlinedButton(onClick = { ref = ""; manual = r }) { Text("Confirmar manualmente") }
                    }
                }
            }
        }
    }

    if (refunding) FormDialog("Reembolsar pago", "Reembolsar", reason.trim().length >= 3 && approval.isNotBlank(), { refunding = false }, {
        val minor = amount.toDoubleOrNull()?.let { (it * 100).toLong() }
        container.ops.refund(p.id, minor, reason, "rf-" + kotlin.time.Clock.System.now().toEpochMilliseconds() + "-" + (0..99999).random(), approval)
            .errorOrNull().also { if (it == null) refunds.reload() }
    }) {
        Text("Requiere una aprobación «payment.refund» previa de otro administrador.", style = MaterialTheme.typography.bodySmall)
        OutlinedTextField(amount, { amount = it.filter { c -> c.isDigit() || c == '.' } }, label = { Text("Monto (vacío = total)") }, singleLine = true)
        OutlinedTextField(reason, { reason = it }, label = { Text("Motivo") })
        OutlinedTextField(approval, { approval = it }, label = { Text("Id de aprobación") }, singleLine = true)
    }
    manual?.let { r ->
        FormDialog("Confirmar reembolso manual", "Confirmar", ref.trim().length >= 3, { manual = null },
            { container.ops.confirmManualRefund(r.id, ref).errorOrNull().also { if (it == null) refunds.reload() } }) {
            OutlinedTextField(ref, { ref = it }, label = { Text("Referencia (3–200)") }, singleLine = true)
        }
    }
}
