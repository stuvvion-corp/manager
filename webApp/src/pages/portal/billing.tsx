import { useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api, errorMessage } from '@/lib/api';
import { money, safeNavigate, type Invoice } from '@/lib/portal';

/** Payments happen on the provider's hosted page (Nuvei/Stripe); this app never sees card data. */
export default function PortalBilling() {
    const { profile, profileLoading, profileError, reloadProfile } = usePortal();
    const org = profile?.organizationId ?? null;
    const invoices = useApi<{ items: Invoice[] }>(org ? `/api/v1/organizations/${org}/invoices` : null, { limit: 50 });
    const [busy, setBusy] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);

    const pay = async (inv: Invoice) => {
        if (busy) return;
        setBusy(inv.id); setFailure(null);
        try { const r = await api.post<{ checkoutUrl: string }>(`/api/v1/organizations/${inv.organizationId}/invoices/${inv.id}/checkout`, {}); safeNavigate(r.checkoutUrl, false); }
        catch (e) { setFailure(errorMessage(e)); }
        finally { setBusy(null); }
    };

    return (
        <>
            <PageHeader title={t('billingTitle')} description={t('billingHint')} />
            {failure && <Alert variant="destructive" role="alert">{failure}</Alert>}
            <QueryState loading={profileLoading || invoices.loading} error={profileError ?? invoices.error} onRetry={() => { reloadProfile(); invoices.reload(); }}>
                {invoices.data && invoices.data.items.length === 0 && <p className="text-sm text-muted-foreground">{t('billingEmpty')}</p>}
                <div className="space-y-3">
                    {(invoices.data?.items ?? []).map((inv) => (
                        <Card key={inv.id}>
                            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                                <div><p className="font-semibold">{inv.period}</p><p className="text-sm text-muted-foreground">{money(inv.totalMinor, inv.currency)}</p></div>
                                <div className="flex items-center gap-3">
                                    <StatusBadge value={inv.status} />
                                    {inv.status === 'ISSUED' && <Button disabled={busy !== null} onClick={() => pay(inv)}>{busy === inv.id ? t('preparing') : t('payNow')}</Button>}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </QueryState>
        </>
    );
}
