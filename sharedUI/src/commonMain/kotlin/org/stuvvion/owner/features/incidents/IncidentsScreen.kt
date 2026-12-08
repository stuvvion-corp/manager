package org.stuvvion.manager.features.incidents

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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.ops.Incident
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.SectionTitle
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.StatusChip
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged

val INCIDENT_STATUSES = listOf("OPEN", "ACK", "INVESTIGATING", "MITIGATED", "RESOLVED", "CLOSED")
private val SEVERITIES = listOf("SEV1", "SEV2", "SEV3", "SEV4")

@Composable
fun IncidentsScreen(container: AppContainer, perms: Perms) {
    var status by remember { mutableStateOf<String?>(null) }
    var openId by remember { mutableStateOf<String?>(null) }
    var creating by remember { mutableStateOf(false) }
    val list = rememberPaged(status) { container.ops.incidents(status, it) }

    val id = openId
    if (id != null) { IncidentDetailScreen(container, perms, id, onBack = { openId = null; list.reload() }); return }

    Screen("Incidentes", "Alertas y eventos operativos. SEV1/SEV2 envían notificación push.") {
        Picker("Estado", INCIDENT_STATUSES, status, { it }, { status = it }, allowClear = "Todos")
        if (perms.canWrite) OutlinedButton(onClick = { creating = true }) { Text("Nuevo incidente") }
        StateBox(list.loading, list.error, list.items.isEmpty(), "Sin incidentes para este filtro", { list.reload() }) {
            list.items.forEach { i ->
                GlassCard(Modifier.fillMaxWidth().clickable { openId = i.id }) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { StatusChip(i.severity); StatusChip(i.status) }
                        Text(i.title, style = MaterialTheme.typography.titleSmall)
                        Text("${i.source}${i.appKey?.let { " · $it" } ?: ""} · ${dateTime(i.createdAt)}", style = MaterialTheme.typography.bodySmall)
                        i.assignedTo?.let { Text("Asignado: $it", style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
            LoadMoreButton(list)
        }
    }
    if (creating) CreateDialog(container, { creating = false }) { list.reload() }
}

@Composable
private fun CreateDialog(container: AppContainer, onDismiss: () -> Unit, onDone: () -> Unit) {
    var title by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var sev by remember { mutableStateOf<String?>("SEV3") }
    var app by remember { mutableStateOf("") }
    FormDialog("Nuevo incidente", "Crear", title.trim().length > 2 && sev != null, onDismiss,
        { container.ops.createIncident(title, desc, sev!!, app).errorOrNull().also { if (it == null) onDone() } }) {
        OutlinedTextField(title, { title = it.take(200) }, label = { Text("Título") }, singleLine = true)
        OutlinedTextField(desc, { desc = it }, label = { Text("Descripción") })
        Picker("Severidad", SEVERITIES, sev, { it }, { sev = it })
        OutlinedTextField(app, { app = it }, label = { Text("Aplicación (opcional)") }, singleLine = true)
    }
}

private enum class Dlg { Assign, Transition, Comment }

@Composable
private fun IncidentDetailScreen(container: AppContainer, perms: Perms, id: String, onBack: () -> Unit) {
    val d = rememberLoader(id) { container.ops.incident(id) }
    var dlg by remember { mutableStateOf<Dlg?>(null) }
    var text by remember { mutableStateOf("") }
    var next by remember { mutableStateOf<String?>(null) }
    val inc: Incident? = d.data?.incident

    Screen("Incidente", inc?.title) {
        OutlinedButton(onClick = onBack) { Text("‹ Volver") }
        StateBox(d.loading, d.error, inc == null, "No encontrado", { d.reload() }) {
            if (inc != null) {
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { StatusChip(inc.severity); StatusChip(inc.status) }
                        inc.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                        InfoRow("Asignado", inc.assignedTo ?: "—"); InfoRow("Origen", inc.source + (inc.appKey?.let { " · $it" } ?: ""))
                        InfoRow("Creado", dateTime(inc.createdAt)); InfoRow("Reconocido", dateTime(inc.acknowledgedAt)); InfoRow("Resuelto", dateTime(inc.resolvedAt))
                    }
                }
                if (perms.canWrite) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { text = ""; dlg = Dlg.Assign }) { Text("Asignar") }
                    OutlinedButton(onClick = { text = ""; next = inc.status; dlg = Dlg.Transition }) { Text("Estado") }
                    Button(onClick = { text = ""; dlg = Dlg.Comment }) { Text("Comentar") }
                }
                SectionTitle("Línea de tiempo")
                d.data?.events?.forEach { e ->
                    GlassCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(e.type + if (e.fromStatus != null && e.toStatus != null) " · ${e.fromStatus} → ${e.toStatus}" else "", style = MaterialTheme.typography.titleSmall)
                            e.body?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                            Text("${e.author} · ${dateTime(e.createdAt)}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }

    if (inc != null) when (dlg) {
        Dlg.Assign -> FormDialog("Asignar incidente", "Asignar", text.isNotBlank(), { dlg = null },
            { container.ops.assignIncident(inc, text).errorOrNull().also { if (it == null) d.reload() } }) {
            OutlinedTextField(text, { text = it }, label = { Text("Usuario (subject)") }, singleLine = true)
        }
        Dlg.Transition -> FormDialog("Cambiar estado", "Aplicar", next != null && next != inc.status, { dlg = null },
            { container.ops.transitionIncident(inc, next!!, text).errorOrNull().also { if (it == null) d.reload() } }) {
            Picker("Nuevo estado", INCIDENT_STATUSES, next, { it }, { next = it })
            OutlinedTextField(text, { text = it }, label = { Text("Nota (opcional)") })
        }
        Dlg.Comment -> FormDialog("Comentar", "Publicar", text.isNotBlank(), { dlg = null },
            { container.ops.commentIncident(id, text).errorOrNull().also { if (it == null) d.reload() } }) {
            OutlinedTextField(text, { text = it.take(2000) }, label = { Text("Comentario") })
        }
        null -> Unit
    }
}
