package org.stuvvion.manager.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.organizations.Organization

/** Selector de cliente (hasta 200). */
@Composable
fun OrgPicker(container: AppContainer, selected: Organization?, onSelect: (Organization?) -> Unit, allowClear: String? = null, modifier: Modifier = Modifier) {
    val orgs = rememberPaged("orgs") { container.organizations.list(limit = 200) }
    Picker(
        label = if (orgs.loading) "Cargando clientes…" else "Selecciona un cliente",
        options = orgs.items, selected = selected, text = { it.name }, onSelect = onSelect, allowClear = allowClear, modifier = modifier,
    )
}
