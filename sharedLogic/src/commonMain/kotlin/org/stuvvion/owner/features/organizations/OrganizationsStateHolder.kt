package org.stuvvion.manager.features.organizations

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import org.stuvvion.manager.core.http.ApiError
import org.stuvvion.manager.core.http.ApiResult

class OrganizationsUiState(
    val items: List<Organization> = emptyList(),
    val filter: OrganizationStatus? = null,
    val nextCursor: String? = null,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val isChangingStatus: Boolean = false,
    val isCreating: Boolean = false,
    val error: String? = null,
    val loaded: Boolean = false,
) {
    val isEmpty: Boolean get() = loaded && items.isEmpty() && error == null
    val canLoadMore: Boolean get() = nextCursor != null && !isLoading && !isLoadingMore
    fun copy(
        items: List<Organization> = this.items,
        filter: OrganizationStatus? = this.filter,
        nextCursor: String? = this.nextCursor,
        isLoading: Boolean = this.isLoading,
        isLoadingMore: Boolean = this.isLoadingMore,
        isChangingStatus: Boolean = this.isChangingStatus,
        isCreating: Boolean = this.isCreating,
        error: String? = this.error,
        loaded: Boolean = this.loaded,
    ) = OrganizationsUiState(items, filter, nextCursor, isLoading, isLoadingMore, isChangingStatus, isCreating, error, loaded)
}

/**
 * Estado de presentación del listado de clientes. Sin reglas de negocio: filtra/pagina/cambia estado
 * delegando en el backend. Los métodos son suspend; el ViewModel/UI los lanza en su scope.
 */
class OrganizationsStateHolder(private val repository: OrganizationsRepository) {
    private val _state = MutableStateFlow(OrganizationsUiState())
    val state: StateFlow<OrganizationsUiState> = _state.asStateFlow()

    suspend fun refresh(filter: OrganizationStatus? = _state.value.filter) {
        _state.update { it.copy(filter = filter, isLoading = true, error = null) }
        when (val r = repository.list(status = filter)) {
            is ApiResult.Success -> _state.update {
                it.copy(items = r.value.items, nextCursor = r.value.nextCursor, isLoading = false, loaded = true)
            }
            is ApiResult.Failure -> _state.update { it.copy(isLoading = false, loaded = true, error = r.error.userMessage()) }
        }
    }

    suspend fun loadMore() {
        val current = _state.value
        val cursor = current.nextCursor ?: return
        if (!current.canLoadMore) return
        _state.update { it.copy(isLoadingMore = true, error = null) }
        when (val r = repository.list(status = current.filter, cursor = cursor)) {
            is ApiResult.Success -> _state.update {
                it.copy(items = it.items + r.value.items, nextCursor = r.value.nextCursor, isLoadingMore = false)
            }
            is ApiResult.Failure -> _state.update { it.copy(isLoadingMore = false, error = r.error.userMessage()) }
        }
    }

    /** Limpia el estado (cierre de sesión) para no mostrar datos del usuario anterior. */
    fun reset() { _state.value = OrganizationsUiState() }

    /** Validación solo de presentación (obligatorios); formato y unicidad los decide el backend. Devuelve true si se creó. */
    suspend fun create(slug: String, name: String): Boolean {
        if (slug.isBlank() || name.isBlank()) {
            _state.update { it.copy(error = "Identificador y nombre son obligatorios") }
            return false
        }
        if (_state.value.isCreating) return false
        _state.update { it.copy(isCreating = true, error = null) }
        return when (val r = repository.create(slug, name)) {
            is ApiResult.Success -> {
                _state.update { it.copy(isCreating = false) }
                refresh()
                true
            }
            is ApiResult.Failure -> {
                val msg = if (r.error is ApiError.Conflict) r.error.message else r.error.userMessage()
                _state.update { it.copy(isCreating = false, error = msg) }
                false
            }
        }
    }

    /** Operación sensible: la UI debe pedir confirmación explícita antes de llamar. 409 ⇒ recarga. */
    suspend fun changeStatus(organization: Organization, newStatus: OrganizationStatus) {
        if (_state.value.isChangingStatus) return // evita duplicar solicitudes
        _state.update { it.copy(isChangingStatus = true, error = null) }
        when (val r = repository.changeStatus(organization.id, newStatus, organization.version)) {
            is ApiResult.Success -> {
                _state.update { s ->
                    val updated = s.items.map { if (it.id == r.value.id) r.value else it }
                    // Con filtro activo, la organización puede dejar de pertenecer al listado.
                    val visible = if (s.filter == null) updated else updated.filter { it.status == s.filter }
                    s.copy(items = visible, isChangingStatus = false)
                }
            }
            is ApiResult.Failure -> {
                _state.update { it.copy(isChangingStatus = false, error = r.error.userMessage()) }
                if (r.error is ApiError.Conflict) refresh()
            }
        }
    }
}

fun ApiError.userMessage(): String = when (this) {
    is ApiError.Network -> "Sin conexión con el servidor"
    ApiError.Timeout -> "El servidor tardó demasiado en responder"
    is ApiError.Unauthorized -> "Sesión no válida. Inicia sesión nuevamente"
    is ApiError.Forbidden -> "No tienes permisos para esta operación"
    is ApiError.NotFound -> "Recurso no encontrado"
    is ApiError.Conflict -> "El registro cambió. Se recargaron los datos; reintenta"
    is ApiError.RateLimited -> "Demasiadas solicitudes" + (retryAfterSeconds?.let { ". Reintenta en $it s" } ?: "")
    is ApiError.Validation -> message
    is ApiError.Server -> "Error del servidor ($status)"
    is ApiError.Unknown -> message
}
