package org.stuvvion.manager.features.impersonations

import org.stuvvion.manager.ui.wideDialog
import org.stuvvion.manager.ui.WideDialogProperties
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.ops.Impersonation
import org.stuvvion.manager.features.ops.StartedImpersonation
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.features.platform.Application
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
import org.stuvvion.manager.ui.rememberLoader
import org.stuvvion.manager.ui.rememberPaged

@Composable
fun ImpersonationsScreen(container: AppContainer, perms: Perms) {
    var org by remember { mutableStateOf<Organization?>(null) }
    val list = rememberPaged(org?.id) { container.ops.impersonations(org?.id, it) }
    var creating by remember { mutableStateOf(false) }
    var ending by remember { mutableStateOf<Impersonation?>(null) }
    var grant by remember { mutableStateOf<StartedImpersonation?>(null) }

    Screen("Impersonación", "Acceso temporal y auditado (máx. 30 min, una sesión activa por administrador).") {
        OrgPicker(container, org, { org = it }, allowClear = "Todos los clientes")
        if (perms.canImpersonate) OutlinedButton(onClick = { creating = true }) { Text("Iniciar sesión suplantada") }
        StateBox(list.loading, list.error, list.items.isEmpty(), "Sin sesiones de impersonación", { list.reload() }) {
            list.items.forEach { s ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(s.targetUserId, style = MaterialTheme.typography.titleSmall); StatusChip(s.status) }
                        Text(s.reason, style = MaterialTheme.typography.bodyMedium)
                        InfoRow("Aplicación", s.appKey); InfoRow("Actor", s.actorId); InfoRow("Vence", dateTime(s.expiresAt))
                        if (s.status == "ACTIVE" && perms.canImpersonate) OutlinedButton(onClick = { ending = s }) { Text("Terminar") }
                    }
                }
            }
            LoadMoreButton(list)
        }
    }

    if (creating) StartDialog(container, { creating = false }) { grant = it; list.reload() }
    ending?.let { s ->
        ConfirmDialog("Terminar sesión", "Se cerrará la sesión suplantada de ${s.targetUserId}.", "Terminar", { ending = null },
            { container.ops.endImpersonation(s.id).errorOrNull().also { if (it == null) list.reload() } })
    }
    grant?.let { g ->
        AlertDialog(modifier = Modifier.wideDialog(), properties = WideDialogProperties, 
            onDismissRequest = { grant = null },
            title = { Text("Token de acceso") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Se muestra una sola vez. Caduca ${dateTime(g.session.expiresAt)}.", style = MaterialTheme.typography.bodySmall)
                SelectionContainer { Text(g.grantToken, style = MaterialTheme.typography.bodySmall) }
                Text("Mantén pulsado el token para seleccionarlo y copiarlo.", style = MaterialTheme.typography.labelSmall)
            } },
            confirmButton = { TextButton(onClick = { grant = null }) { Text("Listo") } },
        )
    }
}

@Composable
private fun StartDialog(container: AppContainer, onDismiss: () -> Unit, onStarted: (StartedImpersonation) -> Unit) {
    var org by remember { mutableStateOf<Organization?>(null) }
    var app by remember { mutableStateOf<Application?>(null) }
    var target by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }
    var minutes by remember { mutableStateOf("15") }
    var approval by remember { mutableStateOf("") }
    val apps = rememberLoader("apps") { container.platform.applications() }
    FormDialog("Iniciar impersonación", "Iniciar", org != null && app != null && target.isNotBlank() && reason.trim().length >= 10, onDismiss, {
        when (val r = container.ops.startImpersonation(target, org!!.id, app!!.key, reason, minutes.toLongOrNull() ?: 15, approval.ifBlank { null })) {
            is ApiResult.Success -> { onStarted(r.value); null }
            is ApiResult.Failure -> r.error.message
        }
    }) {
        OrgPicker(container, org, { org = it })
        Picker("Aplicación", apps.data ?: emptyList(), app, { it.name }, { app = it })
        OutlinedTextField(target, { target = it }, label = { Text("Usuario objetivo (subject)") }, singleLine = true)
        OutlinedTextField(reason, { reason = it.take(500) }, label = { Text("Motivo (10–500)") })
        OutlinedTextField(minutes, { minutes = it.filter(Char::isDigit).take(2) }, label = { Text("Duración (1–30 min)") }, singleLine = true)
        OutlinedTextField(approval, { approval = it }, label = { Text("Id de aprobación (si se exige)") }, singleLine = true)
    }
}
