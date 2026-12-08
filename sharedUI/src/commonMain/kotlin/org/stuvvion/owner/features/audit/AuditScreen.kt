package org.stuvvion.manager.features.audit

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import org.stuvvion.manager.ui.GlassCard
import androidx.compose.material3.MaterialTheme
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
import org.stuvvion.manager.ui.LoadMoreButton
import org.stuvvion.manager.ui.OrgPicker
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.rememberPaged
import org.stuvvion.manager.ui.statusLabel

// El backend solo filtra por organizationId; filtros por actor/acción/período: PENDIENTE_BACKEND.
@Composable
fun AuditScreen(container: AppContainer) {
    var org by remember { mutableStateOf<Organization?>(null) }
    val list = rememberPaged(org?.id) { container.platform.audit(orgId = org?.id, cursor = it) }
    Screen("Auditoría", "Eventos administrativos inmutables (solo lectura).") {
        OrgPicker(container, org, { org = it }, allowClear = "Todos los clientes")
        StateBox(list.loading, list.error, list.items.isEmpty(), "Sin eventos de auditoría", { list.reload() }) {
            list.items.forEach { e ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(e.action, style = MaterialTheme.typography.titleSmall)
                        Text("${dateTime(e.occurredAt)} · ${e.actorId} (${e.actorType})", style = MaterialTheme.typography.bodySmall)
                        Text("${e.targetType} ${e.targetId ?: ""}".trim(), style = MaterialTheme.typography.bodySmall)
                        Text(statusLabel(e.outcome), style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            LoadMoreButton(list)
        }
    }
}
