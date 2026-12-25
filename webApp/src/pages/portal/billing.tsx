import { AutoRenewalCard } from '@/components/portal/auto-renewal-card';
import { useState } from 'react';
import { BillingProfileForm, idTypeLabel } from '@/components/portal/billing-profile-form';
import { PayInvoiceDrawer } from '@/components/portal/pay-invoice-drawer';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api, errorMessage } from '@/lib/api';
import { isOwner, money, type BillingProfileState, type Invoice, type TaxDocument, type TenantApp } from '@/lib/portal';

const taxDocLabel = (d: TaxDocument) => {
    if (d.needsProfile) return t('taxDocNeedsProfile');
    switch (d.status) {
        case 'AUTHORIZED': return t('taxDocSent', { email: d.sentTo ?? '' });
        case 'REJECTED': return t('taxDocReview');
        case 'CANCELLED': case 'VOID_REQUIRED': case 'VOIDED': return t('taxDocCancelled');
        default: return t('taxDocInProgress');
    }
};

/** Facturas del cliente. Se pagan en los formularios de Nuvei: esta app nunca ve el número de la tarjeta. */
export default function PortalBilling() {
    const { profile, profileLoading, profileError, reloadProfile } = usePortal();
    const org = profile?.organizationId ?? null;
    const invoices = useApi<{ items: Invoice[] }>(org ? `/api/v1/organizations/${org}/invoices` : null, { limit: 50 });
    // Si estas dos fallan, la lista de facturas sigue sirviendo.
    const billing = useApi<BillingProfileState>(org ? `/api/v1/organizations/${org}/billing-profile` : null);
    const documents = useApi<TaxDocument[]>(org ? `/api/v1/organizations/${org}/tax-documents` : null);
    const apps = useApi<TenantApp[]>('/api/v1/tenant/apps');
    // Cambia tras cada pago para volver a leer la tarjeta guardada.
    const [renewalSeq, setRenewalSeq] = useState(0);
    const [paying, setPaying] = useState<Invoice | null>(null);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const canManage = isOwner(profile);
    const details = billing.data?.profile ?? null;

    const download = async (inv: Invoice) => {
        setError(null);
        try { await api.download(`/api/v1/organizations/${org}/tax-documents/${inv.id}/pdf`, `factura-${inv.period}.pdf`, 'application/pdf'); }
        catch (e) { setError(errorMessage(e)); }
    };

    return (
        <>
            <PageHeader title={t('billingTitle')} description={t('billingHint')} />
            {error && <Alert variant="destructive" role="alert" className="mb-3">{error}</Alert>}
            {billing.data && (
                <Card className="mb-3">
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                        <div className="min-w-0">
                            <p className="font-semibold">{t('billingDetails')}</p>
                            {details
                                ? <p className="text-sm break-words text-muted-foreground">{details.legalName} · {idTypeLabel(details.idType)} {details.idNumber} · {details.email}</p>
                                : <p className="text-sm text-muted-foreground">{t('billingDetailsHint')}</p>}
                        </div>
                        {canManage && <Button variant="outline" onClick={() => setEditing(true)}>{details ? t('billingDetailsEdit') : t('billingDetailsAdd')}</Button>}
                    </CardContent>
                </Card>
            )}
            {canManage && org && (
                <div className="mb-3 space-y-3 empty:hidden">
                    {(apps.data ?? []).filter((a) => a.subscription).map((a) => (
                        <AutoRenewalCard key={`${a.appKey}-${renewalSeq}`} organizationId={org} appKey={a.appKey} appName={a.name} periodEnd={a.subscription?.periodEnd ?? null} />
                    ))}
                </div>
            )}
            <QueryState loading={profileLoading || invoices.loading} error={profileError ?? invoices.error} onRetry={() => { reloadProfile(); invoices.reload(); }}>
                {invoices.data && invoices.data.items.length === 0 && <p className="text-sm text-muted-foreground">{t('billingEmpty')}</p>}
                <div className="space-y-3">
                    {(invoices.data?.items ?? []).map((inv) => {
                        const doc = documents.data?.find((d) => d.invoiceId === inv.id);
                        return (
                            <Card key={inv.id}>
                                <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                                    <div className="min-w-0">
                                        <p className="font-semibold">{inv.period}</p>
                                        <p className="text-sm text-muted-foreground">{money(inv.totalMinor, inv.currency)}</p>
                                        {doc && <p className="text-sm break-words text-muted-foreground">{taxDocLabel(doc)}</p>}
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {doc?.status === 'AUTHORIZED' && <Button variant="outline" onClick={() => void download(inv)}>{t('downloadPdf')}</Button>}
                                        <StatusBadge value={inv.status} />
                                        {canManage && inv.status === 'ISSUED' && <Button onClick={() => setPaying(inv)}>{t('payNow')}</Button>}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            </QueryState>
            {editing && org && (
                <Dialog open onOpenChange={(o) => !o && !saving && setEditing(false)}>
                    <DialogContent>
                        <DialogHeader><DialogTitle>{t('billingDetails')}</DialogTitle><DialogDescription>{t('billingDetailsHint')}</DialogDescription></DialogHeader>
                        <BillingProfileForm formId="edit-billing-profile" organizationId={org} initial={details} defaultEmail={profile?.email ?? ''} onBusy={setSaving}
                            onSaved={() => { setEditing(false); void billing.reload(); void documents.reload(); }} />
                        <DialogFooter><Button type="submit" form="edit-billing-profile" disabled={saving}>{t('billingDetailsSave')}</Button></DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            <PayInvoiceDrawer invoice={paying} userId={profile?.organizationId ?? ''} email={profile?.email ?? ''} onClose={() => { setPaying(null); void billing.reload(); }}
                onPaid={() => { void invoices.reload(); void documents.reload(); setRenewalSeq((n) => n + 1); }} />
        </>
    );
}
