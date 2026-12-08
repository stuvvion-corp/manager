package org.stuvvion.manager.features.ops

import kotlinx.serialization.Serializable

// Contratos de operaciones de plataforma (V10–V17). UUID e Instant llegan como String.

@Serializable class Approval(
    val id: String, val action: String, val targetType: String, val targetId: String, val organizationId: String? = null,
    val requestedBy: String, val reason: String, val status: String, val decidedBy: String? = null, val decidedAt: String? = null,
    val decisionNote: String? = null, val expiresAt: String, val createdAt: String, val version: Long,
)

@Serializable class Incident(
    val id: String, val title: String, val description: String? = null, val severity: String, val status: String,
    val appKey: String? = null, val organizationId: String? = null, val source: String = "", val assignedTo: String? = null,
    val createdBy: String = "", val createdAt: String, val updatedAt: String = "", val acknowledgedAt: String? = null,
    val resolvedAt: String? = null, val version: Long,
)
@Serializable class IncidentEvent(
    val id: String, val type: String, val author: String, val body: String? = null,
    val fromStatus: String? = null, val toStatus: String? = null, val createdAt: String,
)
@Serializable class IncidentDetail(val incident: Incident, val events: List<IncidentEvent> = emptyList())

@Serializable class Impersonation(
    val id: String, val actorId: String, val targetUserId: String, val organizationId: String, val appKey: String,
    val reason: String, val status: String, val startedAt: String, val expiresAt: String, val endedAt: String? = null, val endedBy: String? = null,
)
@Serializable class StartedImpersonation(val session: Impersonation, val grantToken: String)

@Serializable class Terms(
    val pricingModel: String = "FREE", val currency: String = "USD", val activationFeeMinor: Long = 0, val recurringFeeMinor: Long = 0,
    val usageUnit: String? = null, val usagePriceMinor: Long = 0, val includedUnits: Long = 0, val requiresPayment: Boolean = false,
)
@Serializable class Integration(
    val id: String, val key: String, val name: String, val description: String? = null, val appKeys: List<String> = emptyList(),
    val terms: Terms = Terms(), val entitlementKey: String? = null, val status: String, val version: Long,
)
@Serializable class IntegrationInstall(
    val id: String, val integrationId: String, val organizationId: String, val appKey: String, val status: String,
    val terms: Terms = Terms(), val configRef: String? = null, val paymentReference: String? = null, val checkoutUrl: String? = null,
    val requestedBy: String = "", val createdAt: String, val activatedAt: String? = null, val disabledAt: String? = null, val version: Long,
)

@Serializable class Payment(
    val id: String, val provider: String, val purpose: String, val referenceId: String, val organizationId: String,
    val amountMinor: Long, val currency: String, val status: String, val providerReference: String? = null,
    val createdAt: String, val settledAt: String? = null, val notifiedAt: String? = null,
)
@Serializable class Refund(
    val id: String, val paymentId: String, val amountMinor: Long, val currency: String, val reason: String, val status: String,
    val providerRefundId: String? = null, val failureReason: String? = null, val requestedBy: String = "", val createdAt: String, val updatedAt: String = "",
)
@Serializable class ReconcileResult(val checked: Int = 0, val settled: Int = 0, val expired: Int = 0, val refundsUpdated: Int = 0, val unsupported: Int = 0)

@Serializable class Device(
    val id: String, val platform: String, val label: String? = null, val minSeverity: Int = 2, val enabled: Boolean = true,
    val tokenSuffix: String = "", val createdAt: String = "", val lastSeenAt: String = "",
)
