import { useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { PayInvoiceDrawer } from '@/components/portal/pay-invoice-drawer';
import { money, type Invoice } from '@/lib/portal';

/** Pago con tarjeta por la API directa de Nuvei: el SDK tokeniza en el navegador y esta app nunca envía el número a nuestro backend. */
export default function PortalBilling() {
    const { profile, profileLoading, profileError, reloadProfile } = usePortal();
    const org = profile?.organizationId ?? null;
    const invoices = useApi<{ items: Invoice[] }>(org ? `/api/v1/organizations/${org}/invoices` : null, { limit: 50 });
    const [paying, setPaying] = useState<Invoice | null>(null);

    return (
        <>
            <PageHeader title={t('billingTitle')} description={t('billingHint')} />
            <QueryState loading={profileLoading || invoices.loading} error={profileError ?? invoices.error} onRetry={() => { reloadProfile(); invoices.reload(); }}>
                {invoices.data && invoices.data.items.length === 0 && <p className="text-sm text-muted-foreground">{t('billingEmpty')}</p>}
                <div className="space-y-3">
                    {(invoices.data?.items ?? []).map((inv) => (
                        <Card key={inv.id}>
                            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                                <div><p className="font-semibold">{inv.period}</p><p className="text-sm text-muted-foreground">{money(inv.totalMinor, inv.currency)}</p></div>
                                <div className="flex items-center gap-3">
                                    <StatusBadge value={inv.status} />
                                    {inv.status === 'ISSUED' && <Button onClick={() => setPaying(inv)}>{t('payNow')}</Button>}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </QueryState>
            <PayInvoiceDrawer invoice={paying} userId={profile?.organizationId ?? ''} email={profile?.email ?? ''} onClose={() => setPaying(null)} onPaid={() => { void invoices.reload(); }} />
        </>
    );
}
