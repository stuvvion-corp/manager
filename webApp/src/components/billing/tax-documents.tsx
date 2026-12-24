import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useApi, usePagedList } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Organization, TaxDocumentAdmin, TaxDocumentStatus } from '@/lib/types';

const LIMIT = 100;
const STATUSES: { value: TaxDocumentStatus | 'ALL'; label: string }[] = [
    { value: 'ALL', label: 'Todas' },
    { value: 'REJECTED', label: 'Rechazadas' },
    { value: 'VOID_REQUIRED', label: 'Por anular en el SRI' },
    { value: 'PENDING', label: 'Por enviar o sin datos fiscales' },
    { value: 'SENT', label: 'Esperando al SRI' },
    { value: 'AUTHORIZED', label: 'Autorizadas' },
    { value: 'VOIDED', label: 'Anuladas' },
    { value: 'CANCELLED', label: 'Canceladas antes de emitirse' },
];

type Action = { kind: 'reissue' | 'voided'; document: TaxDocumentAdmin };

/** Facturas electrónicas de los cobros de planes: seguimiento, reemisión y registro de la anulación. El filtro va en `?sri=`. */
export function TaxDocuments() {
    const [params, setParams] = useSearchParams();
    const status = STATUSES.find((s) => s.value === params.get('sri'))?.value ?? 'ALL';
    const list = useApi<TaxDocumentAdmin[]>('api/v1/platform/billing/tax-documents', { status: status === 'ALL' ? undefined : status, limit: LIMIT });
    const organizations = usePagedList<Organization>('api/v1/organizations', undefined, 200);
    const [action, setAction] = useState<Action | null>(null);
    const names = useMemo(() => new Map(organizations.items.map((o) => [o.id, o.name])), [organizations.items]);

    const columns = useMemo<ColumnDef<TaxDocumentAdmin>[]>(() => [
        { id: 'org', header: 'Cliente', cell: ({ row }) => names.get(row.original.organizationId) ?? <span className="font-mono text-xs">{row.original.organizationId.slice(0, 8)}</span> },
        { id: 'status', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'error', header: 'Motivo', cell: ({ row }) => <span className="block max-w-sm whitespace-normal break-words text-xs">{row.original.lastError ?? '—'}</span> },
        { id: 'key', header: 'Clave de acceso', cell: ({ row }) => <span className="block max-w-56 whitespace-normal break-all font-mono text-xs">{row.original.accessKey ?? '—'}</span>, meta: { className: 'hidden lg:table-cell' } },
        { id: 'at', header: 'Creada', cell: ({ row }) => <Muted>{dateTime(row.original.createdAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'actions', header: '', cell: ({ row }) => (
            <Actions>
                {row.original.status === 'REJECTED' && <Button size="sm" variant="outline" onClick={() => setAction({ kind: 'reissue', document: row.original })}>Volver a emitir</Button>}
                {row.original.status === 'VOID_REQUIRED' && <Button size="sm" variant="outline" onClick={() => setAction({ kind: 'voided', document: row.original })}>Registrar anulación</Button>}
            </Actions>
        ) },
    ], [names]);

    const run = async () => {
        await api.post(`api/v1/platform/billing/tax-documents/${action!.document.invoiceId}/${action!.kind}`);
        await list.reload();
    };

    return (
        <Card id="sri">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>Facturas electrónicas (SRI)</CardTitle>
                <NativeSelect className="w-64" value={status} aria-label="Estado de la factura electrónica"
                    onChange={(e) => setParams((p) => { p.set('sri', e.target.value); return p; }, { replace: true })}>
                    {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </NativeSelect>
            </CardHeader>
            <CardContent>
                <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                    <DataTable columns={columns} data={list.data ?? []} emptyState="Ninguna factura electrónica en este estado" />
                    {(list.data?.length ?? 0) >= LIMIT && <Muted>Se muestran las primeras {LIMIT}.</Muted>}
                </QueryState>
            </CardContent>
            <ConfirmDialog open={action?.kind === 'reissue'} onOpenChange={(o) => !o && setAction(null)} title="Volver a emitir la factura" confirmLabel="Volver a emitir"
                description="Se enviará de nuevo al SRI con los datos fiscales actuales del cliente. Corrígelos antes si ese fue el motivo del rechazo." onConfirm={run} />
            <ConfirmDialog open={action?.kind === 'voided'} onOpenChange={(o) => !o && setAction(null)} title="Registrar la anulación" confirmLabel="Ya está anulada"
                description="Confirma que la factura ya se anuló en el portal del SRI. Aquí solo se registra; no se envía nada al SRI." onConfirm={run} />
        </Card>
    );
}
