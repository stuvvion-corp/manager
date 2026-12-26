/** Texto visible de los valores (enum) que envía el backend. Un valor nuevo se muestra tal cual. */
const LABELS: Record<string, string> = {
    // Estados
    ACTIVE: 'Activa', SUSPENDED: 'Suspendida', RETIRED: 'Retirada', TRIAL: 'Prueba', PAST_DUE: 'En mora', CANCELED: 'Cancelada',
    CANCELLED: 'Cancelado', DRAFT: 'Borrador', PUBLISHED: 'Publicada', ISSUED: 'Emitida', PAID: 'Pagada', VOID: 'Anulada',
    PENDING: 'Pendiente', APPROVED: 'Aprobada', REJECTED: 'Rechazada', EXPIRED: 'Vencida', CONSUMED: 'Consumida', ENDED: 'Finalizada',
    REVOKED: 'Revocada', OPEN: 'Abierto', ACK: 'Reconocido', INVESTIGATING: 'Investigando', MITIGATED: 'Mitigado', RESOLVED: 'Resuelto',
    CLOSED: 'Cerrado', REQUESTED: 'Solicitada', PENDING_PAYMENT: 'Pago pendiente', DISABLED: 'Deshabilitada', SUCCEEDED: 'Exitoso',
    FAILED: 'Fallido', MANUAL_REQUIRED: 'Manual', SENT: 'Enviada', AUTHORIZED: 'Autorizada', VOID_REQUIRED: 'Por anular', VOIDED: 'Anulada',
    REFUNDED: 'Reembolsado', PARTIAL_REFUND: 'Reembolso parcial', IN_PROGRESS: 'En curso', COMPLETED: 'Completada', DETECTED: 'Detectada',
    CONTAINED: 'Contenida', NOTIFIED: 'Notificada',
    // Resultados, visibilidad y roles
    SUCCESS: 'Éxito', FAILURE: 'Fallo', DENIED: 'Denegado', PUBLIC: 'Pública', PRIVATE: 'Privada', OWNER: 'Propietario', MEMBER: 'Miembro',
    // Severidad
    SEV1: 'SEV1 (crítica)', SEV2: 'SEV2 (alta)', SEV3: 'SEV3 (media)', SEV4: 'SEV4 (baja)', LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', CRITICAL: 'Crítica',
    // Cobros y planes
    RECURRING: 'Recurrente', ONE_TIME: 'Pago único', USAGE: 'Por uso', FREE: 'Gratis', MONTH: 'Mensual', YEAR: 'Anual',
    INVOICE: 'Factura', INTEGRATION_INSTALL: 'Instalación de integración', STRIPE: 'Stripe', NUVEI: 'Nuvei',
    // Tipos de aplicación
    CMS: 'Gestor de contenidos', ECOMMERCE: 'Comercio electrónico', FITNESS: 'Fitness', INVOICING: 'Facturación electrónica', ERP: 'ERP', OTHER: 'Otra',
    // Privacidad
    ACCESS: 'Acceso', RECTIFICATION: 'Rectificación', ERASURE: 'Eliminación', OBJECTION: 'Oposición', PORTABILITY: 'Portabilidad',
    RESTRICTION: 'Limitación', AUTOMATED_DECISION: 'Decisión automatizada', CONSENT: 'Consentimiento', CONTRACT: 'Contrato',
    LEGAL_OBLIGATION: 'Obligación legal', VITAL_INTERESTS: 'Interés vital', PUBLIC_INTEREST: 'Interés público', LEGITIMATE_INTEREST: 'Interés legítimo',
    // Acciones y objetos auditados
    'impersonation.start': 'Iniciar impersonación', 'payment.refund': 'Reembolsar pago', 'admin.mfa.reset': 'Reiniciar 2FA de un administrador',
    user: 'Usuario', payment: 'Pago', admin: 'Administrador',
};

export const label = (value: string | null | undefined): string => (value ? LABELS[value] ?? value : '—');
