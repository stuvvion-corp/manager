import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CreatePlanDialog } from '@/components/plans/create-plan-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Button } from '@/components/ui/button';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import type { Application, Plan } from '@/lib/types';

const columns: ColumnDef<Plan>[] = [
    { accessorKey: 'name', header: 'Plan', cell: ({ row }) => <NameCell title={row.original.name} subtitle={row.original.planKey} /> },
    { accessorKey: 'appKey', header: 'Aplicación', cell: ({ row }) => <Muted>{row.original.appKey}</Muted> },
    { id: 'visibility', header: 'Visibilidad', cell: ({ row }) => <StatusBadge value={row.original.visibility} /> },
    { id: 'actions', header: '', cell: ({ row }) => <Actions><Button asChild size="sm" variant="outline"><Link to={`/plans/${row.original.id}`}>Versiones</Link></Button></Actions> },
];

export default function Plans() {
    const { canWrite } = usePermissions();
    const [app, setApp] = useState('');
    const apps = useApi<Application[]>('api/v1/applications');
    const list = usePagedList<Plan>('api/v1/platform/plans', { app });
    const [creating, setCreating] = useState(false);
    return (
        <>
            <PageHeader
                title="Planes" description="Catálogo de planes y sus versiones."
                actions={<>
                    <NativeSelect className="w-48" value={app} onChange={(e) => setApp(e.target.value)} aria-label="Aplicación">
                        <option value="">Todas las aplicaciones</option>{apps.data?.map((a) => <option key={a.id} value={a.key}>{a.name}</option>)}
                    </NativeSelect>
                    {canWrite && <Button onClick={() => setCreating(true)}><Plus />Nuevo plan</Button>}
                </>}
            />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="No hay planes" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>
            <CreatePlanDialog open={creating} onOpenChange={setCreating} onDone={list.reload} />
        </>
    );
}