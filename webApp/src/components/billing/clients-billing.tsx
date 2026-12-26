import type { ColumnDef } from '@tanstack/react-table';
import { PieChart } from 'lucide-react';
import { useState } from 'react';
import { Panel, Stat } from '@/components/glass';
import { BarList } from '@/components/shared/bar-list';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { currentPeriod, money } from '@/lib/format';
import { label } from '@/lib/labels';
import type { Application, ClientBilling } from '@/lib/types';

/** Todos los clientes del período: quién tiene factura, en qué estado y su factura electrónica. */
export function ClientsBilling({ onSelect }: { onSelect: (organizationId: string) => void }) {
    const [period, setPeriod] = useState(currentPeriod());
    const rows = useApi<ClientBilling[]>('api/v1/platform/metrics/billing', { period });
    const apps = useApi<Application[]>('api/v1/applications');
    const data = rows.data ?? [];
    const clients = new Set(data.map((r) => r.client.organizationId));
    const invoiced = new Set(data.filter((r) => r.invoiceId).map((r) => r.client.organizationId));
    const byStatus = new Map<string, number>();
    for (const r of data) byStatus.set(r.invoiceStatus ?? '', (byStatus.get(r.invoiceStatus ?? '') ?? 0) + 1);

    const columns: ColumnDef<ClientBilling>[] = [
        { id: 'client', header: 'Cliente', cell: ({ row }) => <NameCell title={row.original.client.name} subtitle={[row.original.client.contactName, row.original.client.contactEmail].filter(Boolean).join(' · ') || 'Sin propietario registrado'} /> },
        { id: 'app', header: 'App', cell: ({ row }) => <Muted>{apps.data?.find((a) => a.key === row.original.appKey)?.name ?? row.original.appKey ?? '—'}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'invoice', header: 'Factura', cell: ({ row }) => row.original.invoiceStatus ? <StatusBadge value={row.original.invoiceStatus} /> : <Muted>Sin generar</Muted> },
        { id: 'total', header: 'Total', cell: ({ row }) => row.original.totalMinor == null ? '—' : money(row.original.totalMinor, row.original.currency ?? 'USD') },
        { id: 'tax', header: 'Factura SRI', cell: ({ row }) => row.original.taxStatus ? <StatusBadge value={row.original.taxStatus} /> : <Muted>—</Muted>, meta: { className: 'hidden lg:table-cell' } },
        { id: 'x', header: '', cell: ({ row }) => <Actions><Button size="sm" variant="outline" onClick={() => onSelect(row.original.client.organizationId)}>Ver facturas</Button></Actions> },
    ];

    return (
        <div className="space-y-4">
            <Input className="w-40" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Período" />
            <QueryState loading={rows.loading} error={rows.error} onRetry={rows.reload}>
                <div className="grid gap-4 sm:grid-cols-3">
                    <Stat label="Clientes" value={clients.size} />
                    <Stat label="Con factura en el período" value={invoiced.size} />
                    <Stat label="Sin factura" value={clients.size - invoiced.size} />
                </div>
                <Panel icon={<PieChart className="size-4" />} title="Estado de facturación">
                    <BarList rows={[...byStatus].map(([status, value]) => ({ key: status || 'none', label: status ? label(status) : 'Sin generar', value }))} />
                </Panel>
                <DataTable columns={columns} data={data} emptyState="No hay clientes" />
            </QueryState>
        </div>
    );
}
