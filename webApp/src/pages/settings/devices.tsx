import type { ColumnDef } from '@tanstack/react-table';
import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Device } from '@/lib/types';

/** Dispositivos con notificaciones push (alertas SEV1/SEV2). Se registran desde las apps móviles. */
export default function Devices() {
    const list = useApi<Device[]>('api/v1/me/devices');
    const [target, setTarget] = useState<Device | null>(null);
    const columns = useMemo<ColumnDef<Device>[]>(() => [
        { id: 'd', header: 'Dispositivo', cell: ({ row }) => <div><div className="font-medium">{row.original.label ?? row.original.platform}</div><div className="font-mono text-xs text-muted-foreground">…{row.original.tokenSuffix}</div></div> },
        { accessorKey: 'platform', header: 'Plataforma' },
        { id: 's', header: 'Severidad mín.', cell: ({ row }) => <StatusBadge value={`SEV${row.original.minSeverity}`} /> },
        { id: 'e', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.enabled ? 'ACTIVE' : 'DISABLED'} /> },
        { id: 'l', header: 'Última actividad', cell: ({ row }) => <Muted>{dateTime(row.original.lastSeenAt)}</Muted> },
        { id: 'a', header: '', cell: ({ row }) => <Actions><Button size="icon-sm" variant="ghost" aria-label="Eliminar" onClick={() => setTarget(row.original)}><Trash2 /></Button></Actions> },
    ], []);
    return (
        <>
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.data ?? []} emptyState="Sin dispositivos registrados. Inicia sesión en la app móvil para registrar uno." />
            </QueryState>
            <ConfirmDialog open={target !== null} onOpenChange={(o) => !o && setTarget(null)} title="Eliminar dispositivo" confirmLabel="Eliminar" destructive
                description="Dejará de recibir alertas push." onConfirm={async () => { if (!target) return; await api.del(`api/v1/me/devices/${target.id}`); await list.reload(); }} />
        </>
    );
}
