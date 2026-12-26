import type { ColumnDef } from '@tanstack/react-table';
import { Activity, AppWindow, Users } from 'lucide-react';
import { useState } from 'react';
import { Panel, Stat } from '@/components/glass';
import { BarList } from '@/components/shared/bar-list';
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
import type { Application, ClientUsage, MetricUsage, UsageDiscrepancy, UsageSummary } from '@/lib/types';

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
    const totals = useApi<ClientUsage[]>('api/v1/platform/metrics/usage', { period });
    const appName = (key: string) => apps.data?.find((a) => a.key === key)?.name ?? key;
    const shown = (totals.data ?? []).filter((r) => (!orgId || r.organizationId === orgId) && (!appKey || r.appKey === appKey));
    const metrics = [...new Set(shown.map((r) => r.metric))].sort();
    /** Suma por clave; las métricas tienen unidades distintas, por eso nunca se suman entre sí. */
    const sumBy = (metric: string, key: (r: ClientUsage) => string, name: (r: ClientUsage) => string) => {
        const acc = new Map<string, { key: string; label: string; value: number }>();
        for (const r of shown.filter((x) => x.metric === metric)) {
            const row = acc.get(key(r)) ?? { key: key(r), label: name(r), value: 0 };
            row.value += Number(r.quantity);
            acc.set(row.key, row);
        }
        return [...acc.values()];
    };
    const num = (n: number) => n.toLocaleString('es');

    return (
        <>
            <PageHeader title="Consumo" description="Consumo total del período. Elige un cliente para ver solo el suyo." />
            <div className="flex flex-wrap gap-2">
                <OrgSelect value={orgId} onChange={setOrgId} allowAll className="w-64" />
                <NativeSelect className="w-48" value={appKey} onChange={(e) => setAppKey(e.target.value)} aria-label="Aplicación">
                    <option value="">Todas las aplicaciones</option>{apps.data?.map((a) => <option key={a.id} value={a.key}>{a.name}</option>)}
                </NativeSelect>
                <Input className="w-40" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Período" />
            </div>

            <QueryState loading={totals.loading} error={totals.error} onRetry={totals.reload}>
                <div className="grid gap-4 sm:grid-cols-3">
                    <Stat label="Clientes con consumo" value={new Set(shown.map((r) => r.organizationId)).size} />
                    <Stat label="Aplicaciones usadas" value={new Set(shown.map((r) => r.appKey)).size} />
                    <Stat label="Métricas registradas" value={metrics.length} />
                </div>
                {metrics.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Sin consumo registrado en el período.</p>}
                {metrics.map((m) => (
                    <div key={m} className="grid gap-4 lg:grid-cols-2">
                        <Panel icon={<AppWindow className="size-4" />} title={`${m} por aplicación`}>
                            <BarList rows={sumBy(m, (r) => r.appKey, (r) => appName(r.appKey))} format={num} />
                        </Panel>
                        <Panel icon={<Users className="size-4" />} title={`${m} por cliente`}>
                            <BarList rows={sumBy(m, (r) => r.organizationId, (r) => r.organizationName)} format={num} onSelect={setOrgId} />
                        </Panel>
                    </div>
                ))}
            </QueryState>

            {orgId && appKey && (
                <Panel icon={<Activity className="size-4" />} title="Límites del plan">
                    <QueryState loading={usage.loading} error={usage.error} onRetry={usage.reload}>
                        <DataTable columns={usageColumns} data={usage.data?.metrics ?? []} emptyState="Sin consumo registrado en el período" />
                    </QueryState>
                </Panel>
            )}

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