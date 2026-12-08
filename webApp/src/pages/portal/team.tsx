import { useState } from 'react';
import { FormDialog, Field } from '@/components/shared/form-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import type { TenantMember } from '@/lib/portal';

export default function PortalTeam() {
    const { data, loading, error, reload } = useApi<TenantMember[]>('/api/v1/tenant/members');
    const [open, setOpen] = useState(false);
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    return (
        <>
            <PageHeader title={t('teamTitle')} description={t('teamHint')} />
            <div><Button onClick={() => { setEmail(''); setName(''); setOpen(true); }}>{t('invite')}</Button></div>
            <QueryState loading={loading} error={error} onRetry={reload}>
                {data && data.length <= 1 && <p className="text-sm text-muted-foreground">{t('teamEmpty')}</p>}
                <div className="space-y-3">
                    {(data ?? []).map((m) => (
                        <Card key={m.id}><CardContent className="flex flex-wrap items-center justify-between gap-2 pt-6">
                            <div><p className="font-medium">{m.displayName}</p><p className="text-sm text-muted-foreground">{m.email} · {m.role}</p></div>
                            <span className="text-xs text-muted-foreground">{m.invitationPending ? t('invited') : m.enabled ? t('active') : t('disabled')}</span>
                        </CardContent></Card>
                    ))}
                </div>
            </QueryState>
            <FormDialog open={open} onOpenChange={setOpen} title={t('invite')} submitLabel={t('inviteSend')} canSubmit={email.trim() !== '' && name.trim() !== ''}
                onSubmit={async () => { await api.post('/api/v1/tenant/members', { email: email.trim(), displayName: name.trim() }); reload(); }}>
                <Field label={t('name')}><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
                <Field label={t('email')}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            </FormDialog>
        </>
    );
}
