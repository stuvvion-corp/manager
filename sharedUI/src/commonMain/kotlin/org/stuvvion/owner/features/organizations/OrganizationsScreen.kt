package org.stuvvion.manager.features.organizations

import org.stuvvion.manager.ui.wideDialog
import org.stuvvion.manager.ui.WideDialogProperties
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import org.stuvvion.manager.ui.GlassCard
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * Clientes (organizaciones). `canWrite` solo oculta acciones en la UI; el backend valida
 * el scope organizations:write en cada petición.
 */
@Composable
fun OrganizationsScreen(viewModel: OrganizationsViewModel, canWrite: Boolean, modifier: Modifier = Modifier) {
    val state by viewModel.state.collectAsState()
    var showCreate by remember { mutableStateOf(false) }
    var pending by remember { mutableStateOf<Pair<Organization, OrganizationStatus>?>(null) }

    Column(modifier.fillMaxSize()) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            FilterChip(selected = state.filter == null, onClick = { viewModel.refresh(null) }, label = { Text("Todas") })
            FilterChip(selected = state.filter == OrganizationStatus.ACTIVE, onClick = { viewModel.refresh(OrganizationStatus.ACTIVE) }, label = { Text("Activas") })
            FilterChip(selected = state.filter == OrganizationStatus.SUSPENDED, onClick = { viewModel.refresh(OrganizationStatus.SUSPENDED) }, label = { Text("Suspendidas") })
        }
        if (canWrite) {
            Spacer(Modifier.height(8.dp))
            Button(onClick = { showCreate = true }, enabled = !state.isCreating) { Text("Nuevo cliente") }
        }
        Spacer(Modifier.height(12.dp))

        state.error?.let {
            Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
            OutlinedButton(onClick = { viewModel.refresh() }) { Text("Reintentar") }
            Spacer(Modifier.height(8.dp))
        }

        when {
            state.isLoading && state.items.isEmpty() -> CircularProgressIndicator()
            state.isEmpty -> Text("No hay clientes para este filtro", style = MaterialTheme.typography.bodyMedium)
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(state.items, key = { it.id }) { org ->
                    OrganizationCard(
                        org = org,
                        actionsEnabled = canWrite && !state.isChangingStatus,
                        onToggle = { target -> pending = org to target },
                    )
                }
                if (state.canLoadMore || state.isLoadingMore) item {
                    if (state.isLoadingMore) CircularProgressIndicator()
                    else TextButton(onClick = { viewModel.loadMore() }) { Text("Cargar más") }
                }
            }
        }
    }

    if (showCreate) {
        var slug by remember { mutableStateOf("") }
        var name by remember { mutableStateOf("") }
        AlertDialog(modifier = Modifier.wideDialog(), properties = WideDialogProperties, 
            onDismissRequest = { showCreate = false },
            title = { Text("Nuevo cliente") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(slug, { slug = it }, label = { Text("Identificador (slug)") }, singleLine = true)
                    OutlinedTextField(name, { name = it }, label = { Text("Nombre") }, singleLine = true)
                }
            },
            confirmButton = {
                Button(
                    enabled = slug.isNotBlank() && name.isNotBlank() && !state.isCreating,
                    onClick = { viewModel.create(slug, name) { showCreate = false } },
                ) { Text("Crear") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Cancelar") } },
        )
    }

    pending?.let { (org, target) ->
        val verb = if (target == OrganizationStatus.SUSPENDED) "Suspender" else "Reactivar"
        AlertDialog(modifier = Modifier.wideDialog(), properties = WideDialogProperties, 
            onDismissRequest = { pending = null },
            title = { Text("$verb cliente") },
            text = { Text("¿Confirmas ${verb.lowercase()} «${org.name}»? Esta acción queda registrada en auditoría.") },
            confirmButton = {
                Button(onClick = { viewModel.changeStatus(org, target); pending = null }) { Text(verb) }
            },
            dismissButton = { TextButton(onClick = { pending = null }) { Text("Cancelar") } },
        )
    }
}

@Composable
private fun OrganizationCard(org: Organization, actionsEnabled: Boolean, onToggle: (OrganizationStatus) -> Unit) {
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text(org.name, style = MaterialTheme.typography.titleMedium)
            Text(org.slug, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(4.dp))
            Text(
                when (org.status) {
                    OrganizationStatus.ACTIVE -> "Activa"
                    OrganizationStatus.SUSPENDED -> "Suspendida"
                    OrganizationStatus.UNKNOWN -> "Estado desconocido"
                },
                style = MaterialTheme.typography.labelMedium,
                color = if (org.status == OrganizationStatus.SUSPENDED) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
            )
            if (actionsEnabled && org.status != OrganizationStatus.UNKNOWN) {
                Spacer(Modifier.height(8.dp))
                val target = if (org.status == OrganizationStatus.ACTIVE) OrganizationStatus.SUSPENDED else OrganizationStatus.ACTIVE
                OutlinedButton(onClick = { onToggle(target) }) {
                    Text(if (target == OrganizationStatus.SUSPENDED) "Suspender" else "Reactivar")
                }
            }
        }
    }
}
