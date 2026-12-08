export type PaymentRow = {
    id: string;
    provider: 'STRIPE' | 'NUVEI' | string;
    purpose: string;
    referenceId: string;
    organizationId: string;
    amountMinor: number;
    currency: string;
    status: 'PENDING' | 'SUCCEEDED' | 'EXPIRED' | 'CANCELLED' | string;
    providerReference: string | null;
    createdAt: string;
    settledAt: string | null;
    notifiedAt: string | null;
};

export type AuditRow = {
    id: string;
    occurredAt: string;
    actorId: string;
    actorType: 'PLATFORM_USER' | 'SERVICE' | 'SYSTEM' | string;
    action: string;
    targetType: string;
    targetId: string | null;
    organizationId: string | null;
    outcome: 'SUCCESS' | 'DENIED' | 'FAILURE' | string;
    correlationId: string | null;
};

export type PlanRow = {
    id: string;
    appKey: string;
    planKey: string;
    name: string;
    visibility: 'PUBLIC' | 'PRIVATE' | string;
    organizationId: string | null;
    createdBy: string;
    createdAt: string;
    updatedAt: string;
};

export type IntegrationRow = {
    id: string;
    key: string;
    name: string;
    description: string | null;
    appKeys: string[];
    entitlementKey: string | null;
    status: string;
    version: number;
};

export type InstallRow = {
    id: string;
    integrationId: string;
    organizationId: string;
    appKey: string;
    status: 'REQUESTED' | 'PENDING_PAYMENT' | 'ACTIVE' | 'DISABLED' | 'REJECTED' | string;
    paymentReference: string | null;
    createdAt: string;
    activatedAt: string | null;
    disabledAt: string | null;
};

export type ServiceAccountRow = {
    clientId: string;
    description: string;
    scopes: string[];
    appKey: string | null;
    enabled: boolean;
    lastUsedAt: string | null;
    rotatedAt: string | null;
    createdAt: string;
};

export type AdminRow = {
    id: string;
    email: string;
    displayName: string;
    roles: string[];
    enabled: boolean;
    twoFactorEnabled: boolean;
    lastLoginAt: string | null;
    createdAt: string;
};

export type SettlementRow = {
    id: string;
    provider: string;
    periodFrom: string;
    periodTo: string;
    uploadedBy: string;
    uploadedAt: string;
    linesCount: number;
    matchedCount: number;
    clean: boolean;
    findings: {
        kind: string;
        providerReference: string | null;
        paymentId: string | null;
        expectedMinor: number | null;
        actualMinor: number | null;
        currency: string | null;
    }[];
};