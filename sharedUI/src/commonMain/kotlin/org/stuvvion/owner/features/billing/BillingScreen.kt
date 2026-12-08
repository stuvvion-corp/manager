package org.stuvvion.manager.features.billing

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
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.features.platform.Invoice
import org.stuvvion.manager.features.platform.RunResult
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.money
import org.stuvvion.manager.ui.num
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged
import org.stuvvion.manager.ui.statusLabel

private class InvAction(val invoice: Invoice?, val kind: String)

// Tarifas (PUT /platform/billing/rates) pendientes de UI.
@Composable
fun BillingScreen(container: AppContainer, perms: Perms) {
    var org by remember { mutableStateOf<Organization?>(null) }
    var action by remember { mutableStateOf<InvAction?>(null) }
    var run by remember { mutableStateOf<RunResult?>(null) }
    val list = rememberPaged(org?.id) { c -> org?.let { container.platform.invoices(it.id, c) } }
    val recon = rememberLoader("recon") { container.platform.invoiceReconciliation() }
    val api = container.platform

    Screen("Facturación", "Facturas por cliente y conciliación.") {
        OrgPicker(container, org, { org = it })
        if (perms.canBilling) Button(onClick = { action = InvAction(null, "run") }) { Text("Ejecutar facturación") }
        run?.let { Text("Período ${it.period}: ${it.created} creadas · ${it.skippedExisting} ya existentes · ${it.skippedEmpty} sin consumo.", style = MaterialTheme.typography.bodySmall) }

        if (org == null) Text("Selecciona un cliente para ver sus facturas.", style = MaterialTheme.typography.bodySmall)
        else StateBox(list.loading, list.error, list.items.isEmpty(), "El cliente no tiene facturas", { list.reload() }) {
            list.items.forEach { i ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("${i.period} · ${statusLabel(i.status)}", style = MaterialTheme.typography.titleMedium)
                        InfoRow("Total", money(i.totalMinor, i.currency))
                        i.lines.forEach { l -> Text("${l.description} · ${num(l.quantity)} × ${money(l.unitPriceMinor, i.currency)} = ${money(l.amountMinor, i.currency)}", style = MaterialTheme.typography.bodySmall) }
                        if (perms.canBilling) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (i.status == "DRAFT") OutlinedButton(onClick = { action = InvAction(i, "issue") }) { Text("Emitir") }
                            if (i.status == "ISSUED") OutlinedButton(onClick = { action = InvAction(i, "pay") }) { Text("Pagada") }
                            if (i.status == "DRAFT" || i.status == "ISSUED") OutlinedButton(onClick = { action = InvAction(i, "void") }) { Text("Anular") }
                        }
                    }
                }
            }
            LoadMoreButton(list)
        }

        Text("Conciliación de facturas", style = MaterialTheme.typography.titleMedium)
        StateBox(recon.loading, recon.error, recon.data?.items?.isEmpty() == true, "Sin discrepancias entre totales y líneas", { recon.reload() }) {
            recon.data?.items?.forEach { d -> Text("${d.invoiceId}: total ${d.totalMinor} vs líneas ${d.linesSumMinor}", style = MaterialTheme.typography.bodySmall) }
            if (recon.data?.hasMore == true) Text("Hay más discrepancias; se muestra la primera página.", style = MaterialTheme.typography.bodySmall)
        }
    }

    action?.let { a ->
        val dismiss = { action = null }
        val i = a.invoice
        val done: (String?) -> String? = { e -> if (e == null) { list.reload(); recon.reload() }; e }
        when (a.kind) {
            "run" -> RunForm(dismiss) { period ->
                when (val r = api.runBilling(period)) { is ApiResult.Success -> { run = r.value; done(null) }; is ApiResult.Failure -> r.errorOrNull() }
            }
            "issue" -> ConfirmDialog("Emitir factura", "Se emitirá la factura de ${i!!.period}; dejará de ser borrador.", "Emitir", dismiss) { done(api.issueInvoice(i).errorOrNull()) }
            "pay" -> ConfirmDialog("Marcar como pagada", "Se registrará el pago de la factura de ${i!!.period}.", "Marcar pagada", dismiss) { done(api.payInvoice(i).errorOrNull()) }
            "void" -> VoidForm(dismiss) { reason -> done(api.voidInvoice(i!!, reason.ifBlank { null }).errorOrNull()) }
        }
    }
}

@Composable
private fun RunForm(onDismiss: () -> Unit, submit: suspend (String) -> String?) {
    var period by remember { mutableStateOf("") }
    FormDialog("Ejecutar facturación", "Ejecutar", Regex("""\d{4}-\d{2}""").matches(period), onDismiss, { submit(period) }) {
        Text("Genera borradores para el período. Es idempotente: las facturas existentes se omiten.", style = MaterialTheme.typography.bodySmall)
        OutlinedTextField(period, { period = it.take(7) }, label = { Text("Período (AAAA-MM)") }, singleLine = true)
    }
}

@Composable
private fun VoidForm(onDismiss: () -> Unit, submit: suspend (String) -> String?) {
    var reason by remember { mutableStateOf("") }
    FormDialog("Anular factura", "Anular", true, onDismiss, { submit(reason.trim()) }) {
        Text("La anulación es definitiva y queda registrada en auditoría.", style = MaterialTheme.typography.bodySmall)
        OutlinedTextField(reason, { reason = it.take(500) }, label = { Text("Motivo (opcional)") })
    }
}
