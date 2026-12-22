package org.stuvvion.manager.features.customer

import kotlinx.serialization.Serializable

// Contracts of the customer-portal endpoints (`/api/v1/tenant/*`, `/api/v1/plans`, invoices, usage).
// UUID/Instant arrive as text; amounts are in minor units.

@Serializable
class TenantProfile(
    val userId: String, val email: String, val displayName: String, val role: String, val emailVerified: Boolean,
    val organizationId: String, val organizationSlug: String, val organizationName: String, val lastLoginAt: String? = null,
)

@Serializable
class TenantSubscription(
    val subscriptionId: String, val planVersionId: String, val status: String,
    val periodEnd: String? = null, val trialEnd: String? = null, val cancelAtPeriodEnd: Boolean = false,
)

@Serializable
class TenantApp(
    val appKey: String, val name: String, val kind: String,
    val subscription: TenantSubscription? = null, val launchable: Boolean = false,
)

@Serializable
class PublishedPlan(
    val planId: String, val appKey: String, val planKey: String, val name: String, val visibility: String,
    val versionId: String, val versionNumber: Int, val price: PlanPrice, val publishedAt: String = "",
    val grants: List<PlanGrant>? = null,
)

@Serializable class PlanPrice(val currency: String, val amountMinor: Long, val chargeType: String, val period: String? = null)
@Serializable class PlanGrant(val key: String, val type: String = "", val intValue: Long? = null, val boolValue: Boolean? = null)
@Serializable class PublishedPlanPage(val items: List<PublishedPlan>, val nextCursor: String? = null)

@Serializable class LaunchResult(val launchUrl: String, val expiresInSeconds: Long)

@Serializable
class TenantMember(
    val id: String, val email: String, val displayName: String, val role: String, val enabled: Boolean,
    val emailVerified: Boolean, val invitationPending: Boolean, val createdAt: String = "",
)

@Serializable class InvoiceLine(val description: String, val quantity: String = "1", val unitPriceMinor: Long, val amountMinor: Long)

@Serializable
class Invoice(
    val id: String, val organizationId: String, val period: String, val status: String, val currency: String,
    val totalMinor: Long, val version: Long = 0, val lines: List<InvoiceLine> = emptyList(),
)

@Serializable class InvoicePage(val items: List<Invoice>, val nextCursor: String? = null)
@Serializable class InvoiceCheckout(val paymentId: String, val provider: String, val checkoutUrl: String)

@Serializable
class MetricUsage(val metric: String, val unit: String = "", val quantity: Double = 0.0, val included: Double? = null, val overage: Double = 0.0)

@Serializable class UsageSummary(val organizationId: String, val appKey: String, val period: String, val metrics: List<MetricUsage> = emptyList())

/** `idType`: RUC, CEDULA, PASSPORT or FOREIGN_ID. */
@Serializable
class BillingProfile(val idType: String, val idNumber: String, val legalName: String, val address: String, val email: String)

@Serializable class BillingProfileState(val required: Boolean = false, val profile: BillingProfile? = null)

@Serializable
class TaxDocument(
    val invoiceId: String, val status: String, val needsProfile: Boolean = false, val authorizationNumber: String? = null, val sentTo: String? = null,
)
