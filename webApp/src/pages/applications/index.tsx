import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { useApi } from '@/hooks/use-api';
import type { Application } from '@/lib/types';
import { label } from '@/lib/labels';

const columns: ColumnDef<Application>[] = [
    { accessorKey: 'name', header: 'Aplicación', cell: ({ row }) => <NameCell title={row.original.name} subtitle={row.original.key} /> },
    { accessorKey: 'kind', header: 'Tipo', cell: ({ row }) => <Muted>{label(row.original.kind)}</Muted> },
    { id: 'status', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
];

// GET /api/v1/applications devuelve un arreglo (catálogo de productos del ecosistema).
export default function Applications() {
    const { data, loading, error, reload } = useApi<Application[]>('api/v1/applications');
    return (
        <>
            <PageHeader title="Aplicaciones" description="Productos registrados en el ecosistema STUVVION (solo catálogo; el backend no expone estado operativo)." />
            <QueryState loading={loading} error={error} onRetry={reload}>
                <DataTable columns={columns} data={data ?? []} emptyState="No hay aplicaciones registradas" />
            </QueryState>
        </>
    );
}