package org.stuvvion.manager.features.organizations

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch

/** Adaptador Compose: delega todo en el OrganizationsStateHolder compartido (sharedLogic). */
class OrganizationsViewModel(private val holder: OrganizationsStateHolder) : ViewModel() {
    val state = holder.state

    fun refresh(filter: OrganizationStatus? = state.value.filter) { viewModelScope.launch { holder.refresh(filter) } }
    fun loadMore() { viewModelScope.launch { holder.loadMore() } }
    fun changeStatus(org: Organization, status: OrganizationStatus) { viewModelScope.launch { holder.changeStatus(org, status) } }
    fun create(slug: String, name: String, onCreated: () -> Unit) {
        viewModelScope.launch { if (holder.create(slug, name)) onCreated() }
    }
}
