import type { ColumnDef } from '@tanstack/react-table';
import { Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ClientsBilling } from '@/components/billing/clients-billing';
import { RunDialog, VoidDialog } from '@/components/billing/billing-dialogs';
import { TaxDocuments } from '@/components/billing/tax-documents';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api, errorMessage } from '@/lib/api';
import { money } from '@/lib/format';
import type { Invoice, InvoiceReconciliation, RunResult } from '@/lib/types';

type Kind = 'run' | 'issue' | 'pay' | 'void' | 'sri';

/** Motivos de Management que el operador puede resolver. */
const SRI_ERRORS: Record<string, string> = {
    einvoicing_disabled: 'La facturación electrónica está apagada en el servidor (BILLING_EINVOICING_ENABLED).',
    billing_profile_required: 'El cliente todavía no guardó sus datos fiscales (RUC o cédula, razón social, dirección y correo).',
};
type Discrepancy = InvoiceReconciliation['items'][number];

const reconColumns: ColumnDef<Discrepancy>[] = [
    { accessorKey: 'invoiceId', header: 'Factura', cell: ({ row }) => <span className="font-mono text-xs">{row.original.invoiceId}</span> },
    { accessorKey: 'totalMinor', header: 'Total' },
    { accessorKey: 'linesSumMinor', header: 'Suma de líneas' },
];

// Tarifas (PUT /platform/billing/rates) y detalle individual: pendientes de UI.
export default function Billing() {
    const { canBilling } = usePermissions();
    const [orgId, setOrgId] = useState('');
    const list = usePagedList<Invoice>(orgId ? `api/v1/organizations/${orgId}/invoices` : null);
    const recon = useApi<InvoiceReconciliation>('api/v1/platform/billing/reconciliation');
    const [dialog, setDialog] = useState<{ kind: Kind; invoice: Invoice | null } | null>(null);
    const [run, setRun] = useState<RunResult | null>(null);
    const tax = useApi<{ invoiceId: string }[]>(orgId ? `api/v1/organizations/${orgId}/tax-documents` : null);
    const [taxVersion, setTaxVersion] = useState(0);
    const [runs, setRuns] = useState(0);
    const withTax = useMemo(() => new Set((tax.data ?? []).map((d) => d.invoiceId)), [tax.data]);
    const reloadAll = async () => { setTaxVersion((v) => v + 1); await Promise.all([list.reload(), tax.reload()]); };
    const emitSri = async () => {
        if (!inv) return;
        try {
            await api.post(`api/v1/platform/billing/tax-documents/${inv.id}/emit`);
        } catch (e) {
            const code = Object.keys(SRI_ERRORS).find((k) => errorMessage(e).includes(k));
            throw code ? new Error(SRI_ERRORS[code]) : e;
        }
        await reloadAll();
    };
    const close = () => setDialog(null);
    const inv = dialog?.invoice ?? null;

    const transition = async (path: 'issue' | 'pay') => {
        if (!inv) return;
        await api.post(`api/v1/platform/billing/invoices/${inv.id}/${path}`, { expectedVersion: inv.version });
        await list.reload();
    };

    const columns = useMemo<ColumnDef<Invoice>[]>(() => [
        { accessorKey: 'period', header: 'Período', cell: ({ row }) => <span className="font-medium">{row.original.period}</span> },
        { id: 'status', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'total', header: 'Total', cell: ({ row }) => money(row.original.totalMinor, row.original.currency) },
        { id: 'lines', header: 'Líneas', cell: ({ row }) => (
            <details><summary className="cursor-pointer text-xs text-muted-foreground">{row.original.lines.length} línea(s)</summary>
                <ul className="mt-1 space-y-0.5 text-xs">{row.original.lines.map((l, k) => <li key={k}>{l.description} · {String(l.quantity)} × {money(l.unitPriceMinor, row.original.currency)} = {money(l.amountMinor, row.original.currency)}</li>)}</ul>
            </details>
        ), meta: { className: 'hidden md:table-cell' } },
        ...(canBilling ? [{
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: Invoice } }) => {
                const i = row.original;
                return (
                    <Actions>
                        {i.status === 'DRAFT' && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'issue', invoice: i })}>Emitir</Button>}
                        {i.status === 'ISSUED' && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'pay', invoice: i })}>Marcar pagada</Button>}
                        {i.status === 'PAID' && tax.data && !withTax.has(i.id) && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'sri', invoice: i })}>Emitir factura SRI</Button>}
                        {i.status !== 'VOID' && <Button size="sm" variant="destructive" onClick={() => setDialog({ kind: 'void', invoice: i })}>Anular</Button>}
                    </Actions>
                );
            },
        } as ColumnDef<Invoice>] : []),
    ], [canBilling, tax.data, withTax]);

    return (
        <>
            <PageHeader
                title="Facturación" description="Estado de facturación de todos los clientes. Elige uno para gestionar sus facturas."
                actions={<>
                    <OrgSelect value={orgId} onChange={setOrgId} allowAll className="w-64" />
                    {canBilling && <Button onClick={() => setDialog({ kind: 'run', invoice: null })}><Play />Ejecutar facturación</Button>}
                </>}
            />
            {run && <Alert>Período {run.period}: {run.created} creadas · {run.skippedExisting} ya existentes · {run.skippedEmpty} sin consumo.</Alert>}

            {!orgId ? <ClientsBilling key={runs} onSelect={setOrgId} /> : (
                <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                    <DataTable columns={columns} data={list.items} emptyState="El cliente no tiene facturas" />
                    <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
                </QueryState>
            )}

            <TaxDocuments key={taxVersion} />

            <Card>
                <CardHeader><CardTitle>Conciliación de facturas</CardTitle></CardHeader>
                <CardContent>
                    <QueryState loading={recon.loading} error={recon.error} onRetry={recon.reload}>
                        <DataTable columns={reconColumns} data={recon.data?.items ?? []} emptyState="Sin discrepancias entre totales y líneas" />
                        {recon.data?.hasMore && <Muted>Hay más discrepancias; se muestra la primera página.</Muted>}
                    </QueryState>
                </CardContent>
            </Card>

            <RunDialog orgId={orgId} open={dialog?.kind === 'run'} onOpenChange={(o) => !o && close()} onResult={(r) => { setRun(r); setRuns((n) => n + 1); void list.reload(); void recon.reload(); }} />
            <VoidDialog invoice={inv} open={dialog?.kind === 'void'} onOpenChange={(o) => !o && close()} onDone={() => void reloadAll()} />
            <ConfirmDialog open={dialog?.kind === 'issue'} onOpenChange={(o) => !o && close()} title="Emitir factura" confirmLabel="Emitir"
                description={`Se emitirá la factura de ${inv?.period}. Dejará de ser un borrador.`} onConfirm={() => transition('issue')} />
            <ConfirmDialog open={dialog?.kind === 'sri'} onOpenChange={(o) => !o && close()} title="Emitir factura electrónica" confirmLabel="Emitir"
                description={`Se enviará al SRI la factura del cobro de ${inv?.period}, con los datos fiscales actuales del cliente.`} onConfirm={emitSri} />
            <ConfirmDialog open={dialog?.kind === 'pay'} onOpenChange={(o) => !o && close()} title="Marcar como pagada" confirmLabel="Marcar pagada"
                description={`Se registrará el pago de la factura de ${inv?.period}.`} onConfirm={() => transition('pay')} />
        </>
    );
}