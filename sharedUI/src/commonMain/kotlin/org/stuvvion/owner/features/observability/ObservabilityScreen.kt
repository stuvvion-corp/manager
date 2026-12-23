package org.stuvvion.manager.features.observability

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.GlassPill
import org.stuvvion.manager.ui.GlassRow
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.SectionTitle
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.rememberLoader

private enum class Period(val key: String, val label: String) { Day("24h", "24 horas"), Week("7d", "7 días"), Month("30d", "30 días") }
private enum class Section(val label: String) { Overview("Resumen"), Requests("Peticiones") }
private enum class Filter(val label: String, val status: String?) {
    All("Todas", null), Client("Rechazadas", "4xx"), Server("Error del servidor", "5xx")
}

@Composable
fun ObservabilityScreen(container: AppContainer, onPayments: () -> Unit, onIncidents: () -> Unit) {
    val api = container.observability
    var period by remember { mutableStateOf(Period.Week) }
    var section by remember { mutableStateOf(Section.Overview) }
    Screen("Observabilidad", "Cobros, facturas electrónicas y uso de la API") {
        Choice(Section.entries, section, { it.label }) { section = it }
        Choice(Period.entries, period, { it.label }) { period = it }
        when (section) {
            Section.Overview -> Overview(api, period.key, onPayments, onIncidents)
            Section.Requests -> Requests(api, period.key)
        }
    }
}

@Composable
private fun Overview(api: ObservabilityApi, period: String, onPayments: () -> Unit, onIncidents: () -> Unit) {
    val overview = rememberLoader(period) { api.overview(period) }
    StateBox(overview.loading, overview.error, onRetry = { overview.reload() }) {
        val d = overview.data ?: return@StateBox
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionTitle("Necesita atención")
            AttentionCard(d.attention, onPayments, onIncidents)
            SectionTitle("Cobros")
            Facts(
                "Aprobados" to "${d.payments.succeeded}", "Periodo anterior" to "${d.previousPayments.succeeded}",
                "Vencidos o cancelados" to "${d.payments.notCompleted}", "En curso" to "${d.payments.pending}",
            )
            SectionTitle("Facturas electrónicas")
            Facts(
                "Autorizadas por el SRI" to "${d.taxDocuments.authorized}", "Rechazadas" to "${d.taxDocuments.rejected}", "En curso" to "${d.taxDocuments.pending}",
                "Tiempo hasta la autorización" to duration(d.taxDocuments.authorizationP50Seconds),
            )
            SectionTitle("Uso de la API")
            Facts(
                "Peticiones" to "${d.api.requests}", "Rechazadas" to "${d.api.errors4xx}", "Error del servidor" to "${d.api.errors5xx}",
                "La mitad responde en" to "${d.api.p50Ms} ms", "El 95 % responde en" to "${d.api.p95Ms} ms",
            )
            if (d.api.callers.isNotEmpty()) {
                SectionTitle("Quién usa la API")
                GlassCard(Modifier.fillMaxWidth()) { d.api.callers.forEach { c -> GlassRow(callerName(c.caller, c.client), errors(c.errors), trailing = { Text("${c.requests}") }) } }
            }
            if (d.api.routes.isNotEmpty()) {
                SectionTitle("Rutas más usadas")
                GlassCard(Modifier.fillMaxWidth()) {
                    d.api.routes.forEach { r -> GlassRow("${r.method} ${r.route}", "95 % en ${r.p95Ms} ms. ${errors(r.errors)}", trailing = { Text("${r.requests}") }) }
                }
            }
        }
    }
}

/** Los pendientes de facturas electrónicas se resuelven en la web (Facturación): aquí solo se avisa. */
@Composable
private fun AttentionCard(a: Attention, onPayments: () -> Unit, onIncidents: () -> Unit) {
    val pending = listOf(
        Pending("Cobros terminados sin aplicar", "El resultado del pago no llegó al plan o la factura del cliente", a.paymentsNotApplied, onPayments),
        Pending("Facturas electrónicas rechazadas", "Corrige los datos y vuelve a emitirlas desde la web", a.taxDocumentsRejected),
        Pending("Facturas electrónicas atrasadas", "Más de una hora sin autorización, o sin datos fiscales", a.taxDocumentsDelayed),
        Pending("Facturas electrónicas por anular", "El cobro se devolvió; la anulación en el SRI es manual", a.taxDocumentsToVoid),
        Pending("Reembolsos por confirmar", "La pasarela no los devuelve sola", a.refundsManual, onPayments),
        Pending("Comprobantes de pago sin enviar", "El correo no ha salido después de una hora", a.receiptsNotSent, onPayments),
        Pending("Incidentes abiertos", "Sin resolver ni cerrar", a.openIncidents, onIncidents),
    ).filter { it.count > 0 }
    GlassCard(Modifier.fillMaxWidth()) {
        if (pending.isEmpty()) Text("No hay nada pendiente.", Modifier.padding(16.dp), style = MaterialTheme.typography.bodyMedium)
        pending.forEach { p -> GlassRow(p.title, p.detail, trailing = { Text("${p.count}", style = MaterialTheme.typography.titleMedium) }, onClick = p.onOpen) }
    }
}

private class Pending(val title: String, val detail: String, val count: Long, val onOpen: (() -> Unit)? = null)

private fun callerName(caller: String, client: String?): String = when (caller) {
    "ADMIN" -> "Equipo STUVVION"; "CUSTOMER" -> "Clientes"; "SERVICE" -> client ?: "Aplicación"; "ANONYMOUS" -> "Sin sesión"
    else -> caller
}

/** Paginada hacia atrás por id. Cambiar de periodo o de filtro empieza de nuevo. */
@Composable
private fun Requests(api: ObservabilityApi, period: String) {
    var filter by remember { mutableStateOf(Filter.All) }
    var before by remember(period, filter) { mutableStateOf<Long?>(null) }
    var items by remember(period, filter) { mutableStateOf(emptyList<RequestLog>()) }
    val page = rememberLoader(Triple(period, filter, before)) { api.requests(period, filter.status, before) }
    LaunchedEffect(page.data) { page.data?.let { items = items + it.items } }

    Choice(Filter.entries, filter, { it.label }) { filter = it }
    if (items.isNotEmpty()) GlassCard(Modifier.fillMaxWidth()) {
        items.forEach { r ->
            GlassRow(
                "${r.method} ${r.route}", "${callerName(r.caller, r.client)} · ${dateTime(r.createdAt)} · ${r.durationMs} ms${r.error?.let { " · $it" }.orEmpty()}\nID ${r.requestId}",
                trailing = { Text("${r.status}", color = if (r.status >= 400) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant) },
            )
        }
    }
    val next = page.data?.nextBefore
    val error = page.error
    when {
        page.loading -> CircularProgressIndicator()
        error != null -> StateBox(loading = false, error = error, onRetry = { page.reload() }) {}
        page.data?.items?.isEmpty() == true && items.isEmpty() -> Text("Sin peticiones con este filtro.", style = MaterialTheme.typography.bodyMedium)
        next != null -> OutlinedButton(onClick = { before = next }) { Text("Ver más") }
    }
}

@Composable
private fun <T> Choice(options: List<T>, selected: T, label: (T) -> String, onSelect: (T) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { o ->
            GlassPill(selected = o == selected, onClick = { onSelect(o) }) { Text(label(o), Modifier.padding(horizontal = 12.dp, vertical = 8.dp), style = MaterialTheme.typography.labelLarge) }
        }
    }
}

@Composable
private fun Facts(vararg rows: Pair<String, String>) {
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { rows.forEach { (label, value) -> InfoRow(label, value) } }
    }
}

private fun errors(count: Long): String = if (count == 0L) "Sin errores" else "Con error: $count"

private fun duration(seconds: Long?): String = when {
    seconds == null -> "—"
    seconds < 60 -> "$seconds s"
    seconds < 3600 -> "${seconds / 60} min"
    else -> "${seconds / 3600} h ${seconds % 3600 / 60} min"
}
