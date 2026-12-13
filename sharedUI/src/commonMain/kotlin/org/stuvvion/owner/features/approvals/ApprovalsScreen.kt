package org.stuvvion.manager.features.approvals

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
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.ops.Approval
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.Perms
import org.stuvvion.manager.ui.Picker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.StatusChip
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.rememberPaged

private val STATUSES = listOf("PENDING", "APPROVED", "REJECTED", "EXPIRED", "CANCELED", "CONSUMED")

/** Cuatro ojos: quien solicita no puede aprobar su propia solicitud (el backend responde 403). */
@Composable
fun ApprovalsScreen(container: AppContainer, perms: Perms, me: String) {
    var status by remember { mutableStateOf<String?>("PENDING") }
    val list = rememberPaged(status) { container.ops.approvals(status, it) }
    var decision by remember { mutableStateOf<Pair<Approval, Boolean>?>(null) }
    var creating by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    var busyError by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Screen("Aprobaciones", "Operaciones sensibles con doble verificación.") {
        Picker("Estado", STATUSES, status, { it }, { status = it }, allowClear = "Todas")
        if (perms.canRequestApproval) OutlinedButton(onClick = { creating = true }) { Text("Solicitar aprobación") }
        busyError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        StateBox(list.loading, list.error, list.items.isEmpty(), "No hay aprobaciones para este filtro", { list.reload() }) {
            list.items.forEach { a ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(a.action, style = MaterialTheme.typography.titleSmall); StatusChip(a.status)
                        }
                        Text("${a.targetType}:${a.targetId}", style = MaterialTheme.typography.bodySmall)
                        Text(a.reason, style = MaterialTheme.typography.bodyMedium)
                        InfoRow("Solicitante", a.requestedBy); InfoRow("Vence", dateTime(a.expiresAt))
                        if (a.status == "PENDING") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            val own = a.requestedBy == me
                            if (perms.canDecide && !own) {
                                Button(onClick = { note = ""; decision = a to true }) { Text("Aprobar") }
                                OutlinedButton(onClick = { note = ""; decision = a to false }) { Text("Rechazar") }
                            }
                            if (own) OutlinedButton(onClick = { scope.launch { busyError = container.ops.cancelApproval(a).errorOrNull(); list.reload() } }) { Text("Cancelar") }
                        }
                    }
                }
            }
            LoadMoreButton(list)
        }
    }

    decision?.let { (a, approve) ->
        FormDialog(if (approve) "Aprobar solicitud" else "Rechazar solicitud", if (approve) "Aprobar" else "Rechazar", true, { decision = null },
            { container.ops.decideApproval(a, approve, note).errorOrNull().also { if (it == null) list.reload() } }) {
            Text("${a.action} · ${a.targetType}:${a.targetId}", style = MaterialTheme.typography.bodySmall)
            OutlinedTextField(note, { note = it.take(500) }, label = { Text("Nota (opcional)") })
        }
    }
    if (creating) RequestDialog(container, onDismiss = { creating = false }, onDone = { list.reload() })
}

@Composable
private fun RequestDialog(container: AppContainer, onDismiss: () -> Unit, onDone: () -> Unit) {
    // Acciones que el backend consume hoy (ImpersonationService): acción y tipo de objetivo van ligados.
    var action by remember { mutableStateOf("impersonation.start") }
    var type by remember { mutableStateOf("user") }
    var target by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }
    var ttl by remember { mutableStateOf("60") }
    FormDialog("Solicitar aprobación", "Enviar", action.isNotBlank() && type.isNotBlank() && target.isNotBlank() && reason.trim().length >= 10, onDismiss,
        { container.ops.requestApproval(action, type, target, null, reason, ttl.toLongOrNull() ?: 60).errorOrNull().also { if (it == null) onDone() } }) {
        Picker("Acción", APPROVAL_ACTIONS, APPROVAL_ACTIONS.firstOrNull { it.first == action }, { it.third }, { a -> if (a != null) { action = a.first; type = a.second } })
        OutlinedTextField(target, { target = it }, label = { Text("Id de objetivo") }, singleLine = true)
        OutlinedTextField(reason, { reason = it.take(500) }, label = { Text("Motivo (10–500)") })
        OutlinedTextField(ttl, { ttl = it.filter(Char::isDigit).take(4) }, label = { Text("Vigencia (minutos)") }, singleLine = true)
    }
}


private val APPROVAL_ACTIONS = listOf(Triple("impersonation.start", "user", "Suplantar a un usuario"))
