import type { ColumnDef } from '@tanstack/react-table';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ApprovalPicker } from '@/components/shared/pickers';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePaymentContexts } from '@/hooks/use-payment-contexts';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import type { Application, Payment, ReconcileResult, Refund } from '@/lib/types';
import { label } from '@/lib/labels';

/** Estado a mostrar: el reembolso es un hecho aparte, el cobro conserva SUCCEEDED. */
const shownStatus = (p: Payment) => p.status !== 'SUCCEEDED' || !p.refundedMinor ? p.status : p.refundedMinor >= p.amountMinor ? 'REFUNDED' : 'PARTIAL_REFUND';

type Dlg = { kind: 'refund'; p: Payment } | { kind: 'manual'; r: Refund } | null;

function Refunds({ payment, canRefund, onRefund }: { payment: Payment; canRefund: boolean; onRefund: () => void }) {
    const list = useApi<Refund[]>(`api/v1/platform/payments/${payment.id}/refunds`);
    const [manual, setManual] = useState<Refund | null>(null);
    const [ref, setRef] = useState('');
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Reembolsos</h3>
                {canRefund && payment.status === 'SUCCEEDED' && !((payment.refundedMinor ?? 0) >= payment.amountMinor) && <Button size="sm" onClick={onRefund}>Reembolsar</Button>}</div>
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                {(list.data ?? []).length === 0 ? <Muted>Sin reembolsos.</Muted> : (list.data ?? []).map((r) => (
                    <div key={r.id} className="glass-inset space-y-1 p-3 text-sm">
                        <div className="flex items-center justify-between"><span className="font-medium">{money(r.amountMinor, r.currency)}</span><StatusBadge value={r.status} /></div>
                        <p className="text-muted-foreground">{r.reason}</p>
                        {r.failureReason && <p className="text-xs text-destructive">{r.failureReason}</p>}
                        <p className="text-xs text-muted-foreground">{r.requestedBy} · {dateTime(r.createdAt)}</p>
                        {canRefund && r.status === 'MANUAL_REQUIRED' && <Button size="sm" variant="outline" onClick={() => { setRef(''); setManual(r); }}>Confirmar manualmente</Button>}
                    </div>
                ))}
            </QueryState>
            <FormDialog open={manual !== null} onOpenChange={(o) => !o && setManual(null)} title="Confirmar reembolso manual" submitLabel="Confirmar" canSubmit={ref.trim().length >= 3}
                onSubmit={async () => { await api.post(`api/v1/platform/payments/refunds/${manual!.id}/confirm-manual`, { reference: ref }); await list.reload(); }}>
                <Field label="Referencia (3–200 caracteres)"><Input value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
            </FormDialog>
        </div>
    );
}

export default function Payments() {
    const { canRefund, canWrite } = usePermissions();
    const [f, setF] = useState({ organizationId: '', status: '', provider: '' });
    const list = usePagedList<Payment>('api/v1/platform/payments', f);
    const [sel, setSel] = useState<Payment | null>(null);
    const contexts = usePaymentContexts(list.items.map((p) => p.id));
    const apps = useApi<Application[]>('api/v1/applications');
    const appName = (key?: string | null) => (key ? apps.data?.find((a) => a.key === key)?.name ?? key : null);
    const [dlg, setDlg] = useState<Dlg>(null);
    // El drawer muestra la fila fresca de la lista (tras reembolsar se recarga y pasa a «Reembolsado» sin cerrar el drawer).
    useEffect(() => { setSel((s) => (s ? list.items.find((x) => x.id === s.id) ?? s : s)); }, [list.items]);
    const [refundsKey, setRefundsKey] = useState(0);
    const [rf, setRf] = useState({ amount: '', reason: '', approvalId: '' });
    const [recon, setRecon] = useState<ReconcileResult | null>(null);

    const columns = useMemo<ColumnDef<Payment>[]>(() => [
        { id: 'a', header: 'Pago', cell: ({ row }) => <div><div className="font-medium">{money(row.original.amountMinor, row.original.currency)}</div><div className="text-xs text-muted-foreground">{label(row.original.purpose)} · {label(row.original.provider)}</div></div> },
        { id: 'app', header: 'Servicio', cell: ({ row }) => <Muted>{appName(contexts[row.original.id]?.appKey) ?? label(row.original.purpose)}</Muted> },
        { id: 's', header: 'Estado', cell: ({ row }) => <StatusBadge value={shownStatus(row.original)} /> },
        { id: 'o', header: 'Cliente', cell: ({ row }) => {
            const c = contexts[row.original.id]?.client;
            return c ? <NameCell title={c.name} subtitle={[c.contactName, c.contactEmail].filter(Boolean).join(' · ') || undefined} />
                : <span className="font-mono text-xs">{row.original.organizationId.slice(0, 8)}</span>;
        } },
        { id: 'c', header: 'Creado', cell: ({ row }) => <Muted>{dateTime(row.original.createdAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'x', header: '', cell: ({ row }) => <Actions><Button size="sm" variant="outline" onClick={() => setSel(row.original)}>Detalle</Button></Actions> },
    ], [contexts, apps.data]);

    return (
        <>
            <PageHeader title="Pagos" description="Cobros de facturas e integraciones, reembolsos y conciliación con la pasarela."
                actions={canWrite && <Button variant="outline" onClick={async () => setRecon(await api.post<ReconcileResult>('api/v1/platform/payments/reconcile'))}><RefreshCw />Conciliar</Button>} />
            {recon && <Alert>Revisados {recon.checked} · liquidados {recon.settled} · vencidos {recon.expired} · reembolsos actualizados {recon.refundsUpdated} · no soportados {recon.unsupported}</Alert>}
            <div className="flex flex-wrap gap-2">
                <OrgSelect className="w-56" value={f.organizationId} onChange={(v) => setF({ ...f, organizationId: v })} allowAll />
                <NativeSelect className="w-44" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Estado">
                    <option value="">Todos los estados</option>{['PENDING', 'SUCCEEDED', 'EXPIRED', 'CANCELLED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                </NativeSelect>
                <NativeSelect className="w-44" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} aria-label="Pasarela">
                    <option value="">Todas las pasarelas</option><option value="STRIPE">Stripe</option><option value="NUVEI">Nuvei</option>
                </NativeSelect>
            </div>
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="Sin pagos para este filtro" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>

            <Sheet open={sel !== null} onOpenChange={(o) => !o && setSel(null)}>
                <SheetContent className="w-full overflow-y-auto p-6 sm:max-w-md">
                    <SheetHeader className="p-0"><SheetTitle>{sel && money(sel.amountMinor, sel.currency)}</SheetTitle><SheetDescription>{label(sel?.purpose)} · {label(sel?.provider)}</SheetDescription></SheetHeader>
                    {sel && <div className="space-y-4 py-4 text-sm">
                        <div className="space-y-1.5">
                            <p><StatusBadge value={shownStatus(sel)} /></p>
                            <p><span className="text-muted-foreground">Servicio: </span>{appName(contexts[sel.id]?.appKey) ?? '—'}</p>
                            <p><span className="text-muted-foreground">Cliente: </span>{contexts[sel.id]?.client.name ?? '—'}</p>
                            <p><span className="text-muted-foreground">Contacto: </span>{contexts[sel.id]?.client.contactName ?? '—'}</p>
                            <p><span className="text-muted-foreground">Correo: </span>{contexts[sel.id]?.client.contactEmail ?? '—'}</p>
                            <p><span className="text-muted-foreground">Referencia pasarela: </span><span className="font-mono text-xs">{sel.providerReference ?? '—'}</span></p>
                            <p><span className="text-muted-foreground">Creado: </span>{dateTime(sel.createdAt)}</p>
                            <p><span className="text-muted-foreground">Liquidado: </span>{dateTime(sel.settledAt)}</p>
                        </div>
                        <Refunds key={`${sel.id}-${refundsKey}`} payment={sel} canRefund={canRefund} onRefund={() => { setRf({ amount: '', reason: '', approvalId: '' }); setDlg({ kind: 'refund', p: sel }); }} />
                    </div>}
                </SheetContent>
            </Sheet>

            <FormDialog open={dlg?.kind === 'refund'} onOpenChange={(o) => !o && setDlg(null)} title="Reembolsar pago" submitLabel="Reembolsar" canSubmit={rf.reason.trim().length >= 3 && !!rf.approvalId}
                description="Requiere una aprobación «payment.refund» previa (otro administrador)."
                onSubmit={async () => {
                    if (dlg?.kind !== 'refund') return;
                    await api.post(`api/v1/platform/payments/${dlg.p.id}/refunds`, { amountMinor: dlg.p.amountMinor, reason: rf.reason, requestKey: crypto.randomUUID(), approvalId: rf.approvalId });
                    setRefundsKey((k) => k + 1); // vuelve a montar la lista (skeleton mientras carga) para que el reembolso aparezca al instante
                    void list.reload();
                }}>
                <Field label="Monto a reembolsar (total del pago)"><Input readOnly disabled value={dlg?.kind === 'refund' ? money(dlg.p.amountMinor, dlg.p.currency) : ''} /></Field>
                <Field label="Motivo"><Textarea value={rf.reason} onChange={(e) => setRf({ ...rf, reason: e.target.value })} /></Field>
                <Field label="Aprobación"><ApprovalPicker value={rf.approvalId} onChange={(id) => setRf({ ...rf, approvalId: id })} action="payment.refund" targetType="payment" targetId={dlg?.kind === 'refund' ? dlg.p.id : ''} reason={rf.reason} /></Field>
            </FormDialog>
        </>
    );
}
