package org.stuvvion.manager.features.platform

import kotlinx.serialization.Serializable

// Contratos reales del backend (DTOs de los Input Adapters). UUID/Instant llegan como texto; importes en unidades menores.
@Serializable class Page<T>(val items: List<T>, val nextCursor: String? = null)

@Serializable class Application(val id: String, val key: String, val name: String, val kind: String, val status: String)

@Serializable class Price(val currency: String, val amountMinor: Long, val chargeType: String, val period: String? = null)
@Serializable class Grant(val key: String, val type: String = "", val intValue: Long? = null, val boolValue: Boolean? = null)
@Serializable class EntitlementDefinition(val key: String, val type: String = "", val unit: String? = null, val description: String = "")

@Serializable class Plan(
    val id: String, val appKey: String, val planKey: String, val name: String, val visibility: String,
    val organizationId: String? = null, val createdBy: String = "", val createdAt: String = "", val updatedAt: String = "",
)
@Serializable class PlanVersionSummary(
    val id: String, val number: Int, val status: String, val price: Price,
    val publishedAt: String? = null, val retiredAt: String? = null, val version: Long,
)
@Serializable class PlanVersion(
    val id: String, val planId: String, val number: Int, val status: String, val price: Price,
    val grants: List<Grant> = emptyList(), val version: Long,
)
@Serializable class PlanDetail(val plan: Plan, val versions: List<PlanVersionSummary>)

@Serializable class Subscription(
    val id: String, val organizationId: String, val appKey: String, val planVersionId: String, val status: String,
    val periodStart: String = "", val periodEnd: String? = null, val trialEnd: String? = null,
    val cancelAtPeriodEnd: Boolean = false, val pendingPlanVersionId: String? = null, val version: Long,
)

@Serializable class MetricUsage(val metric: String, val unit: String = "", val quantity: Double = 0.0, val included: Long? = null, val overage: Double = 0.0)
@Serializable class UsageSummary(val organizationId: String, val appKey: String, val period: String, val metrics: List<MetricUsage> = emptyList())
@Serializable class UsageDiscrepancy(val organizationId: String, val appKey: String, val metric: String, val eventsSum: Double = 0.0, val aggregate: Double = 0.0)

@Serializable class InvoiceLine(val description: String, val quantity: Double = 0.0, val unitPriceMinor: Long = 0, val amountMinor: Long = 0)
@Serializable class Invoice(
    val id: String, val organizationId: String, val period: String, val status: String, val currency: String,
    val totalMinor: Long, val version: Long, val lines: List<InvoiceLine> = emptyList(),
)
@Serializable class InvoiceDiscrepancy(val invoiceId: String, val totalMinor: Long, val linesSumMinor: Long)
@Serializable class InvoiceReconciliation(val items: List<InvoiceDiscrepancy> = emptyList(), val nextAfterId: String? = null, val hasMore: Boolean = false)
@Serializable class RunResult(val period: String, val created: Int = 0, val skippedExisting: Int = 0, val skippedEmpty: Int = 0)

@Serializable class AuditEvent(
    val id: String, val occurredAt: String, val actorId: String, val actorType: String = "", val action: String,
    val targetType: String = "", val targetId: String? = null, val organizationId: String? = null, val outcome: String = "",
)
