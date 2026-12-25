import type { ColumnDef } from '@tanstack/react-table';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Panel } from '@/components/glass';
import { AutoRenewalCard } from '@/components/portal/auto-renewal-card';
import { BillingProfileForm, idTypeLabel } from '@/components/portal/billing-profile-form';
import { PayInvoiceDrawer } from '@/components/portal/pay-invoice-drawer';
import { PortalStatus } from '@/components/portal/portal-status';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Metrics } from '@/components/shared/dashboard-parts';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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

    const docOf = (inv: Invoice) => documents.data?.find((d) => d.invoiceId === inv.id);
    const columns: ColumnDef<Invoice>[] = [
        {
            accessorKey: 'period', header: t('colPeriod'),
            cell: ({ row: { original: inv } }) => <div className="font-medium">{inv.period}<div className="mt-1 md:hidden"><PortalStatus value={inv.status} /></div></div>,
        },
        { id: 'total', header: t('colTotal'), cell: ({ row }) => <span className="tabular-nums">{money(row.original.totalMinor, row.original.currency)}</span> },
        { id: 'status', header: t('status'), cell: ({ row }) => <PortalStatus value={row.original.status} />, meta: { className: 'hidden md:table-cell' } },
        { id: 'doc', header: t('colTaxDoc'), cell: ({ row }) => { const doc = docOf(row.original); return <Muted>{doc ? taxDocLabel(doc) : '—'}</Muted>; }, meta: { className: 'hidden lg:table-cell whitespace-normal' } },
        {
            id: 'actions', header: '',
            cell: ({ row: { original: inv } }) => (
                <Actions>
                    {docOf(inv)?.status === 'AUTHORIZED' && <Button size="sm" variant="outline" onClick={() => void download(inv)}>{t('downloadPdf')}</Button>}
                    {canManage && inv.status === 'ISSUED' && <Button size="sm" onClick={() => setPaying(inv)}>{t('payNow')}</Button>}
                </Actions>
            ),
        },
    ];

    return (
        <>
            <PageHeader title={t('billingTitle')} description={t('billingHint')} />
            {error && <Alert variant="destructive" role="alert" >{error}</Alert>}
            {canManage && org && (
                <div className="space-y-3 empty:hidden">
                    {(apps.data ?? []).filter((a) => a.subscription).map((a) => (
                        <AutoRenewalCard key={`${a.appKey}-${renewalSeq}`} organizationId={org} appKey={a.appKey} appName={a.name} periodEnd={a.subscription?.periodEnd ?? null} />
                    ))}
                </div>
            )}
            <QueryState loading={profileLoading || invoices.loading} error={profileError ?? invoices.error} onRetry={() => { reloadProfile(); invoices.reload(); }}>
                <section className="space-y-3">
                    <h2 className="text-lg font-semibold">{t('invoices')}</h2>
                    <DataTable columns={columns} data={invoices.data?.items ?? []} emptyState={t('billingEmpty')} />
                </section>
            </QueryState>
            {billing.data && (
                <Panel icon={<FileText className="size-4" />} title={t('billingDetails')}
                    action={canManage && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>{details ? t('billingDetailsEdit') : t('billingDetailsAdd')}</Button>}>
                    {details
                        ? <Metrics rows={[
                            { label: t('legalNameLabel'), value: details.legalName },
                            { label: idTypeLabel(details.idType), value: details.idNumber },
                            { label: t('addressLabel'), value: details.address },
                            { label: t('invoiceEmailLabel'), value: details.email },
                        ].map((r) => ({ ...r, value: <span className="block min-w-0 break-words text-right">{r.value}</span> }))} />
                        : <p className="text-sm text-muted-foreground">{t('billingDetailsHint')}</p>}
                </Panel>
            )}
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
