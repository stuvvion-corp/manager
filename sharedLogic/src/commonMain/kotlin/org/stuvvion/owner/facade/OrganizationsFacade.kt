package org.stuvvion.manager.facade

import kotlin.js.JsExport
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.stuvvion.manager.features.organizations.Organization
import org.stuvvion.manager.features.organizations.OrganizationStatus
import org.stuvvion.manager.features.organizations.OrganizationsStateHolder
import org.stuvvion.manager.features.organizations.OrganizationsUiState

/** status: ACTIVE | SUSPENDED | UNKNOWN. La versión (control optimista) permanece dentro de Kotlin. */
@JsExport
class OrganizationItem(val id: String, val slug: String, val name: String, val status: String)

/** filter: ALL | ACTIVE | SUSPENDED. */
@JsExport
class OrganizationsSnapshot(
    val items: Array<OrganizationItem>,
    val filter: String,
    val isLoading: Boolean,
    val isLoadingMore: Boolean,
    val isBusy: Boolean,
    val canLoadMore: Boolean,
    val isEmpty: Boolean,
    val error: String?,
)

@JsExport
class OrganizationsFacade internal constructor(private val holder: OrganizationsStateHolder) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    fun observe(listener: (OrganizationsSnapshot) -> Unit): () -> Unit {
        val job = scope.launch { holder.state.collect { listener(it.toSnapshot()) } }
        return { job.cancel() }
    }

    /** filter: "ALL" | "ACTIVE" | "SUSPENDED". */
    fun refresh(filter: String) { scope.launch { holder.refresh(filter.toStatusOrNull()) } }

    fun loadMore() { scope.launch { holder.loadMore() } }

    /** Suspender (true) o reactivar (false). La UI debe confirmar antes. */
    fun changeStatus(id: String, targetSuspended: Boolean) {
        scope.launch {
            val org = holder.state.value.items.firstOrNull { it.id == id } ?: return@launch
            holder.changeStatus(org, if (targetSuspended) OrganizationStatus.SUSPENDED else OrganizationStatus.ACTIVE)
        }
    }

    fun create(slug: String, name: String) { scope.launch { holder.create(slug, name) } }
}

private fun String.toStatusOrNull(): OrganizationStatus? = when (this) {
    "ACTIVE" -> OrganizationStatus.ACTIVE
    "SUSPENDED" -> OrganizationStatus.SUSPENDED
    else -> null
}

private fun Organization.toItem() = OrganizationItem(id, slug, name, status.name)

private fun OrganizationsUiState.toSnapshot() = OrganizationsSnapshot(
    items = items.map { it.toItem() }.toTypedArray(),
    filter = filter?.name ?: "ALL",
    isLoading = isLoading,
    isLoadingMore = isLoadingMore,
    isBusy = isChangingStatus || isCreating,
    canLoadMore = canLoadMore,
    isEmpty = isEmpty,
    error = error,
)
