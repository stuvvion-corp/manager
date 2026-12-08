import type { ColumnDef } from '@tanstack/react-table';
import { useState } from 'react';
import { NativeSelect } from '@/components/shared/native-select';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { currentPeriod } from '@/lib/format';
import type { Application, MetricUsage, UsageDiscrepancy, UsageSummary } from '@/lib/types';

const usageColumns: ColumnDef<MetricUsage>[] = [
    { accessorKey: 'metric', header: 'Métrica', cell: ({ row }) => <span className="font-mono text-xs">{row.original.metric}</span> },
    { id: 'qty', header: 'Consumo', cell: ({ row }) => <span>{String(row.original.quantity)} {row.original.unit}</span> },
    { id: 'included', header: 'Incluido', cell: ({ row }) => <Muted>{row.original.included ?? 'Sin límite'}</Muted> },
    { id: 'overage', header: 'Exceso', cell: ({ row }) => <span className={Number(row.original.overage) > 0 ? 'font-medium text-destructive' : ''}>{String(row.original.overage)}</span> },
];
const reconColumns: ColumnDef<UsageDiscrepancy>[] = [
    { accessorKey: 'organizationId', header: 'Cliente', cell: ({ row }) => <span className="font-mono text-xs">{row.original.organizationId}</span> },
    { accessorKey: 'appKey', header: 'App' },
    { accessorKey: 'metric', header: 'Métrica' },
    { id: 'events', header: 'Eventos', cell: ({ row }) => String(row.original.eventsSum) },
    { id: 'aggregate', header: 'Agregado', cell: ({ row }) => String(row.original.aggregate) },
];

export default function Usage() {
    const [orgId, setOrgId] = useState('');
    const [appKey, setAppKey] = useState('');
    const [period, setPeriod] = useState(currentPeriod());
    const apps = useApi<Application[]>('api/v1/applications');
    const usage = useApi<UsageSummary>(orgId && appKey ? `api/v1/organizations/${orgId}/usage` : null, { appKey, period });
    const recon = useApi<UsageDiscrepancy[]>('api/v1/platform/usage/reconciliation', { period });

    return (
        <>
            <PageHeader title="Consumo" description="Uso por cliente, aplicación y período; conciliación global." />
            <div className="flex flex-wrap gap-2">
                <OrgSelect value={orgId} onChange={setOrgId} className="w-64" />
                <NativeSelect className="w-48" value={appKey} onChange={(e) => setAppKey(e.target.value)} aria-label="Aplicación">
                    <option value="">Aplicación…</option>{apps.data?.map((a) => <option key={a.id} value={a.key}>{a.name}</option>)}
                </NativeSelect>
                <Input className="w-40" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Período" />
            </div>

            <Card>
                <CardHeader><CardTitle>Uso del período</CardTitle></CardHeader>
                <CardContent>
                    {!orgId || !appKey ? <p className="text-sm text-muted-foreground">Selecciona cliente y aplicación.</p> : (
                        <QueryState loading={usage.loading} error={usage.error} onRetry={usage.reload}>
                            <DataTable columns={usageColumns} data={usage.data?.metrics ?? []} emptyState="Sin consumo registrado en el período" />
                        </QueryState>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Conciliación del período {period}</CardTitle></CardHeader>
                <CardContent>
                    <QueryState loading={recon.loading} error={recon.error} onRetry={recon.reload}>
                        <DataTable columns={reconColumns} data={recon.data ?? []} emptyState="Sin discrepancias entre eventos y agregados" />
                    </QueryState>
                </CardContent>
            </Card>
        </>
    );
}