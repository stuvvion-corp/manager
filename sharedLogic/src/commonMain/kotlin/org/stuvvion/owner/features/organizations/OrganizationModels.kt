package org.stuvvion.manager.features.organizations

import kotlinx.serialization.Serializable

/** Contrato real del backend: OrganizationStatus { ACTIVE, SUSPENDED }. UNKNOWN solo protege ante valores futuros. */
@Serializable
enum class OrganizationStatus { ACTIVE, SUSPENDED, UNKNOWN }

/** OrganizationResponse. `id` es UUID; fechas `Instant` ISO-8601 UTC (se conservan como texto). */
@Serializable
class Organization(
    val id: String,
    val slug: String,
    val name: String,
    val status: OrganizationStatus = OrganizationStatus.UNKNOWN,
    val createdAt: String,
    val updatedAt: String,
    val version: Long,
)

@Serializable
class OrganizationPage(val items: List<Organization>, val nextCursor: String? = null)

@Serializable
internal class CreateOrganizationRequest(val slug: String, val name: String)

/** `expectedVersion` obligatorio (control optimista): 409 si cambió. */
@Serializable
internal class ChangeStatusRequest(val status: OrganizationStatus, val expectedVersion: Long)
