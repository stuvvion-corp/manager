import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CreateOrganizationDialog } from '@/components/organizations/create-organization-dialog';
import { MembersDialog } from '@/components/organizations/members-dialog';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Button } from '@/components/ui/button';
import { usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import type { Organization } from '@/lib/types';

export default function Organizations() {
    const { canWrite } = usePermissions();
    const [status, setStatus] = useState('');
    const list = usePagedList<Organization>('api/v1/organizations', { status });
    const [creating, setCreating] = useState(false);
    const [target, setTarget] = useState<Organization | null>(null);
    const [accessOf, setAccessOf] = useState<Organization | null>(null);
    const suspend = target?.status === 'ACTIVE';

    const columns = useMemo<ColumnDef<Organization>[]>(() => [
        { accessorKey: 'name', header: 'Cliente', cell: ({ row }) => <NameCell title={row.original.name} subtitle={row.original.slug} /> },
        { id: 'status', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { accessorKey: 'createdAt', header: 'Creado', cell: ({ row }) => <Muted>{date(row.original.createdAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        {
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: Organization } }) => (
                <Actions>
                    <Button size="sm" variant="outline" onClick={() => setAccessOf(row.original)}>Accesos</Button>
                    {canWrite && (row.original.status === 'ACTIVE' || row.original.status === 'SUSPENDED') && (
                        <Button size="sm" variant="outline" onClick={() => setTarget(row.original)}>{row.original.status === 'ACTIVE' ? 'Suspender' : 'Reactivar'}</Button>
                    )}
                </Actions>
            ),
        } as ColumnDef<Organization>,
    ], [canWrite]);

    return (
        <>
            <PageHeader
                title="Clientes" description="Organizaciones del ecosistema."
                actions={<>
                    <NativeSelect className="w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filtrar por estado">
                        <option value="">Todos los estados</option><option value="ACTIVE">Activas</option><option value="SUSPENDED">Suspendidas</option>
                    </NativeSelect>
                    {canWrite && <Button onClick={() => setCreating(true)}><Plus />Nuevo cliente</Button>}
                </>}
            />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="No hay clientes para este filtro" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>

            <CreateOrganizationDialog open={creating} onOpenChange={setCreating} onDone={list.reload} />
            <MembersDialog org={accessOf} canWrite={canWrite} onOpenChange={(o) => !o && setAccessOf(null)} />
            <ConfirmDialog
                open={target !== null} onOpenChange={(o) => !o && setTarget(null)}
                title={`${suspend ? 'Suspender' : 'Reactivar'} cliente`}
                description={`¿Confirmas ${suspend ? 'suspender' : 'reactivar'} «${target?.name}»? La operación queda registrada en auditoría.`}
                confirmLabel={suspend ? 'Suspender' : 'Reactivar'} destructive={suspend}
                onConfirm={async () => {
                    if (!target) return;
                    await api.patch(`api/v1/organizations/${target.id}/status`, { status: suspend ? 'SUSPENDED' : 'ACTIVE', expectedVersion: target.version });
                    await list.reload();
                }}
            />
        </>
    );
}