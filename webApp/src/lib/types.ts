// Contratos reales del backend (DTOs de los Input Adapters). Los UUID e Instant llegan como string.
export type Page<T> = { items: T[]; nextCursor: string | null };

export type Organization = {
  id: string; slug: string; name: string; status: 'ACTIVE' | 'SUSPENDED' | string;
  createdAt: string; updatedAt: string; version: number;
};
export type Application = { id: string; key: string; name: string; kind: string; status: string };

export type Price = { currency: string; amountMinor: number; chargeType: string; period: string | null };
export type Grant = { key: string; type: string; intValue: number | null; boolValue: boolean | null };
export type EntitlementDefinition = { key: string; type: string; unit: string | null; description: string; failurePolicy: string };
export type Plan = {
  id: string; appKey: string; planKey: string; name: string; visibility: 'PUBLIC' | 'PRIVATE';
  organizationId: string | null; createdBy: string; createdAt: string; updatedAt: string;
};
export type PlanVersionSummary = {
  id: string; number: number; status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | string; price: Price;
  publishedAt: string | null; retiredAt: string | null; version: number;
};
export type PlanVersion = PlanVersionSummary & {
  planId: string; grants: Grant[]; createdBy: string; createdAt: string; modifiedBy: string; updatedAt: string;
  approvedBy: string | null; approvedAt: string | null;
};
export type PlanDetail = { plan: Plan; versions: PlanVersionSummary[] };

export type Subscription = {
  id: string; organizationId: string; appKey: string; planVersionId: string; status: string;
  periodStart: string; periodEnd: string | null; trialEnd: string | null; cancelAtPeriodEnd: boolean;
  pendingPlanVersionId: string | null; createdAt: string; updatedAt: string; version: number;
};

export type MetricUsage = { metric: string; unit: string; quantity: number | string; included: number | null; overage: number | string };
export type UsageSummary = { organizationId: string; appKey: string; period: string; metrics: MetricUsage[] };
export type UsageDiscrepancy = { organizationId: string; appKey: string; metric: string; eventsSum: number | string; aggregate: number | string };

export type InvoiceLine = { description: string; quantity: number | string; unitPriceMinor: number; amountMinor: number };
export type Invoice = {
  id: string; organizationId: string; period: string; status: 'DRAFT' | 'ISSUED' | 'PAID' | 'VOID' | string;
  currency: string; totalMinor: number; version: number; lines: InvoiceLine[];
};
export type InvoiceReconciliation = { items: { invoiceId: string; totalMinor: number; linesSumMinor: number }[]; nextAfterId: string | null; hasMore: boolean };
export type RunResult = { period: string; created: number; skippedExisting: number; skippedEmpty: number };

export type AuditEvent = {
  id: string; occurredAt: string; actorId: string; actorType: string; action: string; targetType: string;
  targetId: string | null; organizationId: string | null; outcome: string; correlationId: string | null;
};

// ── Operaciones de plataforma (V10–V17) ──
export type Approval = {
  id: string; action: string; targetType: string; targetId: string; organizationId: string | null; requestedBy: string; reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELED' | 'CONSUMED' | string;
  decidedBy: string | null; decidedAt: string | null; decisionNote: string | null; expiresAt: string; createdAt: string; version: number;
};
export type Incident = {
  id: string; title: string; description: string | null; severity: 'SEV1' | 'SEV2' | 'SEV3' | 'SEV4' | string;
  status: 'OPEN' | 'ACK' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED' | 'CLOSED' | string; appKey: string | null; organizationId: string | null;
  source: string; assignedTo: string | null; createdBy: string; createdAt: string; updatedAt: string; acknowledgedAt: string | null; resolvedAt: string | null; version: number;
};
export type IncidentEvent = { id: string; type: string; author: string; body: string | null; fromStatus: string | null; toStatus: string | null; createdAt: string };
export type IncidentDetail = { incident: Incident; events: IncidentEvent[] };
export type Impersonation = {
  id: string; actorId: string; targetUserId: string; organizationId: string; appKey: string; reason: string;
  status: 'ACTIVE' | 'ENDED' | 'EXPIRED' | 'REVOKED' | string; startedAt: string; expiresAt: string; endedAt: string | null; endedBy: string | null;
};
export type StartedImpersonation = { session: Impersonation; grantToken: string };
export type Terms = {
  pricingModel: string; currency: string; activationFeeMinor: number; recurringFeeMinor: number; usageUnit: string | null;
  usagePriceMinor: number; includedUnits: number; requiresPayment: boolean;
};
export type Integration = {
  id: string; key: string; name: string; description: string | null; appKeys: string[]; terms: Terms; entitlementKey: string | null;
  status: 'ACTIVE' | 'RETIRED' | string; version: number;
};
export type IntegrationInstall = {
  id: string; integrationId: string; organizationId: string; appKey: string; status: 'REQUESTED' | 'PENDING_PAYMENT' | 'ACTIVE' | 'DISABLED' | 'REJECTED' | string;
  terms: Terms; configRef: string | null; paymentReference: string | null; checkoutUrl: string | null; requestedBy: string;
  createdAt: string; activatedAt: string | null; disabledAt: string | null; version: number;
};
export type Payment = {
  id: string; provider: 'STRIPE' | 'NUVEI' | string; purpose: string; referenceId: string; organizationId: string; amountMinor: number; currency: string;
  status: 'PENDING' | 'SUCCEEDED' | 'EXPIRED' | 'CANCELLED' | string; providerReference: string | null; createdAt: string; settledAt: string | null; notifiedAt: string | null;
  /** Importe ya reembolsado con éxito; el estado del cobro sigue siendo SUCCEEDED. */
  refundedMinor?: number;
};
export type Refund = {
  id: string; paymentId: string; amountMinor: number; currency: string; reason: string; status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'MANUAL_REQUIRED' | string;
  providerRefundId: string | null; failureReason: string | null; requestedBy: string; createdAt: string; updatedAt: string;
};
export type ReconcileResult = { checked: number; settled: number; expired: number; refundsUpdated: number; unsupported: number };
export type Device = { id: string; platform: string; label: string | null; minSeverity: number; enabled: boolean; tokenSuffix: string; createdAt: string; lastSeenAt: string };

export type TaxDocumentStatus = 'PENDING' | 'SENT' | 'AUTHORIZED' | 'REJECTED' | 'CANCELLED' | 'VOID_REQUIRED' | 'VOIDED';
export interface TaxDocumentAdmin {
    invoiceId: string; organizationId: string; status: TaxDocumentStatus; externalId?: string | null; accessKey?: string | null;
    attempts: number; nextAttemptAt: string; lastError?: string | null; createdAt: string; updatedAt: string;
}

export type ObservabilityPeriod = '24h' | '7d' | '30d';
export interface PaymentTotals { succeeded: number; notCompleted: number; pending: number }
export interface PlatformObservability {
    period: ObservabilityPeriod; from: string;
    attention: {
        taxDocumentsRejected: number; taxDocumentsDelayed: number; taxDocumentsToVoid: number;
        paymentsNotApplied: number; receiptsNotSent: number; refundsManual: number; openIncidents: number;
    };
    payments: PaymentTotals; previousPayments: PaymentTotals;
    taxDocuments: { authorized: number; rejected: number; pending: number; authorizationP50Seconds: number | null };
    api: {
        requests: number; errors4xx: number; errors5xx: number; p50Ms: number; p95Ms: number;
        series: { at: string; requests: number; errors5xx: number }[];
        routes: { method: string; route: string; requests: number; errors: number; p95Ms: number }[];
        callers: { caller: RequestCaller; client: string | null; requests: number; errors: number }[];
    };
}
export type RequestCaller = 'ADMIN' | 'CUSTOMER' | 'SERVICE' | 'ANONYMOUS';
export interface PlatformRequest {
    id: number; requestId: string; caller: RequestCaller; client: string | null; organizationId: string | null;
    method: string; route: string; status: number; durationMs: number; error: string | null; createdAt: string;
}
export interface PlatformRequestPage { items: PlatformRequest[]; nextBefore: number | null }
