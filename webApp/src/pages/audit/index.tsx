import type { ColumnDef } from '@tanstack/react-table';
import { useState } from 'react';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { LoadMore } from '@/components/table/load-more';
import { Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { usePagedList } from '@/hooks/use-api';
import { dateTime } from '@/lib/format';
import type { AuditEvent } from '@/lib/types';
import { label } from '@/lib/labels';

const columns: ColumnDef<AuditEvent>[] = [
    { accessorKey: 'occurredAt', header: 'Fecha', cell: ({ row }) => <span className="whitespace-nowrap">{dateTime(row.original.occurredAt)}</span> },
    { id: 'actor', header: 'Actor', cell: ({ row }) => <div><div>{row.original.actorId}</div><Muted>{row.original.actorType}</Muted></div> },
    { accessorKey: 'action', header: 'Acción', cell: ({ row }) => <span className="font-mono text-xs">{row.original.action}</span> },
    { id: 'target', header: 'Objeto', cell: ({ row }) => <div><div>{label(row.original.targetType)}</div><span className="font-mono text-xs text-muted-foreground">{row.original.targetId ?? '—'}</span></div>, meta: { className: 'hidden md:table-cell' } },
    { id: 'outcome', header: 'Resultado', cell: ({ row }) => <StatusBadge value={row.original.outcome} /> },
];

// El backend solo filtra por organizationId (+cursor/limit). Filtros por actor/acción/período: PENDIENTE_BACKEND.
export default function Audit() {
    const [orgId, setOrgId] = useState('');
    const list = usePagedList<AuditEvent>('api/v1/audit-events', { organizationId: orgId });
    return (
        <>
            <PageHeader title="Auditoría" description="Eventos administrativos inmutables (solo lectura)." actions={<OrgSelect value={orgId} onChange={setOrgId} allowAll className="w-64" />} />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="Sin eventos de auditoría" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>
        </>
    );
}