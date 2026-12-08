import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { AssignDialog, ChangePlanDialog, SuspendDialog } from '@/components/subscriptions/subscription-dialogs';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Button } from '@/components/ui/button';
import { usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import type { Subscription } from '@/lib/types';

type Kind = 'assign' | 'change' | 'suspend' | 'cancel' | 'reactivate';

// El backend lista suscripciones solo por organización (no hay listado global: PENDIENTE_BACKEND).
export default function Subscriptions() {
    const { canWrite } = usePermissions();
    const [orgId, setOrgId] = useState('');
    const list = usePagedList<Subscription>(orgId ? `api/v1/platform/organizations/${orgId}/subscriptions` : null);
    const [dialog, setDialog] = useState<{ kind: Kind; sub: Subscription | null } | null>(null);
    const close = () => setDialog(null);
    const base = { onDone: () => void list.reload() };
    const sub = dialog?.sub ?? null;

    const act = async (path: 'cancel' | 'reactivate') => {
        if (!sub) return;
        await api.post(`api/v1/platform/organizations/${sub.organizationId}/subscriptions/${sub.id}/${path}`, { expectedVersion: sub.version });
        await list.reload();
    };

    const columns = useMemo<ColumnDef<Subscription>[]>(() => [
        { accessorKey: 'appKey', header: 'Aplicación', cell: ({ row }) => <NameCell title={row.original.appKey} subtitle={row.original.planVersionId.slice(0, 8)} /> },
        { id: 'status', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'period', header: 'Período', cell: ({ row }) => <span className="whitespace-nowrap">{date(row.original.periodStart)} → {date(row.original.periodEnd)}</span> },
        { id: 'trial', header: 'Prueba hasta', cell: ({ row }) => <Muted>{date(row.original.trialEnd)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'notes', header: 'Notas', cell: ({ row }) => <Muted>{row.original.cancelAtPeriodEnd ? 'Cancela al fin del período. ' : ''}{row.original.pendingPlanVersionId ? 'Cambio de plan pendiente.' : ''}</Muted>, meta: { className: 'hidden lg:table-cell' } },
        ...(canWrite ? [{
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: Subscription } }) => {
                const s = row.original;
                return (
                    <Actions>
                        {s.status !== 'CANCELED' && s.status !== 'SUSPENDED' && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'change', sub: s })}>Cambiar plan</Button>}
                        {['TRIAL', 'ACTIVE', 'PAST_DUE'].includes(s.status) && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'suspend', sub: s })}>Suspender</Button>}
                        {s.status === 'SUSPENDED' && <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'reactivate', sub: s })}>Reactivar</Button>}
                        {s.status !== 'CANCELED' && <Button size="sm" variant="destructive" onClick={() => setDialog({ kind: 'cancel', sub: s })}>Cancelar</Button>}
                    </Actions>
                );
            },
        } as ColumnDef<Subscription>] : []),
    ], [canWrite]);

    return (
        <>
            <PageHeader
                title="Suscripciones" description="Planes contratados por cliente."
                actions={<>
                    <OrgSelect value={orgId} onChange={setOrgId} className="w-64" />
                    {canWrite && orgId && <Button onClick={() => setDialog({ kind: 'assign', sub: null })}><Plus />Asignar plan</Button>}
                </>}
            />
            {!orgId ? <p className="py-8 text-center text-sm text-muted-foreground">Selecciona un cliente para ver sus suscripciones.</p> : (
                <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                    <DataTable columns={columns} data={list.items} emptyState="El cliente no tiene suscripciones" />
                    <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
                </QueryState>
            )}

            <AssignDialog orgId={orgId} open={dialog?.kind === 'assign'} onOpenChange={(o) => !o && close()} {...base} />
            <ChangePlanDialog sub={sub} open={dialog?.kind === 'change'} onOpenChange={(o) => !o && close()} {...base} />
            <SuspendDialog sub={sub} open={dialog?.kind === 'suspend'} onOpenChange={(o) => !o && close()} {...base} />
            <ConfirmDialog
                open={dialog?.kind === 'cancel'} onOpenChange={(o) => !o && close()} title="Cancelar suscripción" destructive confirmLabel="Cancelar suscripción"
                description={`Se cancelará la suscripción de ${sub?.appKey}. La operación queda registrada en auditoría.`} onConfirm={() => act('cancel')}
            />
            <ConfirmDialog
                open={dialog?.kind === 'reactivate'} onOpenChange={(o) => !o && close()} title="Reactivar suscripción" confirmLabel="Reactivar"
                description={`Se reactivará la suscripción de ${sub?.appKey}.`} onConfirm={() => act('reactivate')}
            />
        </>
    );
}