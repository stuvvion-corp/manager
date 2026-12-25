import { StatusBadge } from '@/components/shared/status-badge';
import { hasText, t } from '@/i18n';

/** Status of a subscription, renewal or invoice in the customer's language; unknown values are shown as they come. */
export function PortalStatus({ value }: { value: string }) {
    const key = `st${value}`;
    return <StatusBadge value={value} label={hasText(key) ? t(key) : value} />;
}
