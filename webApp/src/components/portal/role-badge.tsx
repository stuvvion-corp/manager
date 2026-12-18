import { Badge } from '@/components/ui/badge';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';

/** Label of a tenant role; unknown values (a future role added by Management) are shown as they come. */
export const roleLabel = (role: string) => (role === 'OWNER' ? t('roleOWNER') : role === 'MEMBER' ? t('roleMEMBER') : role);

export function RoleBadge({ role, className }: { role: string; className?: string }) {
    return (
        <Badge variant="outline" className={cn('border-transparent font-semibold uppercase tracking-wide', role === 'OWNER' ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground', className)}>
            {roleLabel(role)}
        </Badge>
    );
}
