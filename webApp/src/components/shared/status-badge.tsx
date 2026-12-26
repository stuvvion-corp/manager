import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { label } from '@/lib/labels';

type Tone = 'success' | 'warning' | 'danger' | 'muted' | 'neutral';
const TONE: Record<Tone, string> = {
    success: 'border-transparent bg-success/15 text-success',
    warning: 'border-transparent bg-warning/20 text-foreground',
    danger: 'border-transparent bg-destructive/10 text-destructive',
    muted: 'border-transparent bg-muted text-muted-foreground',
    neutral: 'border-border text-foreground',
};
const TONES: Record<string, Tone> = {
    ACTIVE: 'success', SUSPENDED: 'danger', RETIRED: 'muted', TRIAL: 'warning', PAST_DUE: 'warning', CANCELED: 'muted', DRAFT: 'muted', PUBLISHED: 'success', ISSUED: 'warning', PAID: 'success', VOID: 'danger', SUCCESS: 'success', FAILURE: 'danger', DENIED: 'danger', PUBLIC: 'neutral', PRIVATE: 'neutral', OWNER: 'neutral', MEMBER: 'neutral', PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', EXPIRED: 'muted', CONSUMED: 'muted', ENDED: 'muted', REVOKED: 'danger', OPEN: 'danger', ACK: 'warning', INVESTIGATING: 'warning', MITIGATED: 'neutral', RESOLVED: 'success', CLOSED: 'muted', SEV1: 'danger', SEV2: 'danger', SEV3: 'warning', SEV4: 'muted', REQUESTED: 'warning', PENDING_PAYMENT: 'warning', DISABLED: 'muted', SUCCEEDED: 'success', FAILED: 'danger', CANCELLED: 'muted', MANUAL_REQUIRED: 'warning', SENT: 'warning', AUTHORIZED: 'success', VOID_REQUIRED: 'warning', VOIDED: 'muted', REFUNDED: 'neutral', PARTIAL_REFUND: 'warning',
};

/** Valores desconocidos se muestran tal cual (el backend puede añadir estados). `label` reemplaza el texto (portal, que se traduce). */
export function StatusBadge({ value, label: custom }: { value: string; label?: string }) {
    const tone = TONES[value] ?? 'neutral';
    return <Badge variant="outline" className={cn(TONE[tone])}>{custom ?? label(value)}</Badge>;
}