import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeft, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { VersionDialog } from '@/components/plans/version-dialog';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import type { PlanDetail, PlanVersion, PlanVersionSummary } from '@/lib/types';
import { label } from '@/lib/labels';

export default function PlanShow() {
    const { planId = '' } = useParams();
    const { canWrite, canPublishPlans } = usePermissions();
    const { data, loading, error, reload } = useApi<PlanDetail>(`api/v1/platform/plans/${planId}`);
    const [dialog, setDialog] = useState<{ editing: PlanVersion | null } | null>(null);
    const [action, setAction] = useState<{ v: PlanVersionSummary; kind: 'publish' | 'retire' } | null>(null);

    const openEdit = async (v: PlanVersionSummary) => {
        const full = await api.get<PlanVersion>(`api/v1/platform/plans/${planId}/versions/${v.id}`);
        setDialog({ editing: full });
    };

    const columns = useMemo<ColumnDef<PlanVersionSummary>[]>(() => [
        { accessorKey: 'number', header: 'Versión', cell: ({ row }) => <span className="font-medium">v{row.original.number}</span> },
        { id: 'status', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'price', header: 'Precio', cell: ({ row }) => <span>{money(row.original.price.amountMinor, row.original.price.currency)} <Muted>{label(row.original.price.chargeType)}{row.original.price.period ? ` · ${label(row.original.price.period)}` : ''}</Muted></span> },
        { id: 'published', header: 'Publicada', cell: ({ row }) => <Muted>{dateTime(row.original.publishedAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'retired', header: 'Retirada', cell: ({ row }) => <Muted>{dateTime(row.original.retiredAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'actions', header: '', cell: ({ row }) => {
            const v = row.original;
            return (
                <Actions>
                    {canWrite && v.status === 'DRAFT' && <Button size="sm" variant="outline" onClick={() => void openEdit(v)}>Editar</Button>}
                    {canPublishPlans && v.status === 'DRAFT' && <Button size="sm" onClick={() => setAction({ v, kind: 'publish' })}>Publicar</Button>}
                    {canPublishPlans && v.status === 'PUBLISHED' && <Button size="sm" variant="destructive" onClick={() => setAction({ v, kind: 'retire' })}>Retirar</Button>}
                </Actions>
            );
        } },
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [canWrite, canPublishPlans, planId]);

    return (
        <>
            <PageHeader
                title={data?.plan.name ?? 'Plan'} description={data ? `${data.plan.appKey} · ${data.plan.planKey}` : undefined}
                actions={<>
                    <Button asChild variant="outline"><Link to="/plans"><ArrowLeft />Planes</Link></Button>
                    {canWrite && <Button onClick={() => setDialog({ editing: null })}><Plus />Nueva versión</Button>}
                </>}
            />
            <Alert>Publicar y retirar exigen que el aprobador sea distinto al autor de la versión (regla de cuatro ojos del backend).</Alert>
            <QueryState loading={loading} error={error} onRetry={reload}>
                <DataTable columns={columns} data={data?.versions ?? []} emptyState="Este plan aún no tiene versiones" />
            </QueryState>

            <VersionDialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)} planId={planId} editing={dialog?.editing} onDone={reload} />
            <ConfirmDialog
                open={action !== null} onOpenChange={(o) => !o && setAction(null)}
                title={action?.kind === 'publish' ? 'Publicar versión' : 'Retirar versión'}
                description={action?.kind === 'publish'
                    ? `La versión v${action?.v.number} quedará disponible para nuevas suscripciones y ya no podrá editarse.`
                    : `La versión v${action?.v.number} dejará de estar disponible para nuevas suscripciones.`}
                confirmLabel={action?.kind === 'publish' ? 'Publicar' : 'Retirar'} destructive={action?.kind === 'retire'}
                onConfirm={async () => {
                    if (!action) return;
                    await api.post(`api/v1/platform/plans/${planId}/versions/${action.v.id}/${action.kind}`, { expectedVersion: action.v.version });
                    await reload();
                }}
            />
        </>
    );
}