import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppSelect } from '@/components/shared/pickers';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Incident } from '@/lib/types';
import { label } from '@/lib/labels';

export const INCIDENT_STATUSES = ['OPEN', 'ACK', 'INVESTIGATING', 'MITIGATED', 'RESOLVED', 'CLOSED'];

export default function Incidents() {
    const { canWrite } = usePermissions();
    const [status, setStatus] = useState('');
    const list = usePagedList<Incident>('api/v1/platform/incidents', { status });
    const [open, setOpen] = useState(false);
    const [f, setF] = useState({ title: '', description: '', severity: 'SEV3', appKey: '' });

    const columns = useMemo<ColumnDef<Incident>[]>(() => [
        { id: 'sev', header: 'Sev.', cell: ({ row }) => <StatusBadge value={row.original.severity} /> },
        { id: 't', header: 'Incidente', cell: ({ row }) => <Link to={`/incidents/${row.original.id}`} className="font-medium hover:underline">{row.original.title}</Link> },
        { id: 's', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'a', header: 'Asignado', cell: ({ row }) => <Muted>{row.original.assignedTo ?? '—'}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'o', header: 'Origen', cell: ({ row }) => <Muted>{row.original.source}{row.original.appKey ? ` · ${row.original.appKey}` : ''}</Muted>, meta: { className: 'hidden lg:table-cell' } },
        { id: 'c', header: 'Creado', cell: ({ row }) => <Muted>{dateTime(row.original.createdAt)}</Muted> },
    ], []);

    return (
        <>
            <PageHeader title="Incidentes" description="Alertas y eventos operativos. SEV1/SEV2 envían notificación push."
                actions={<>
                    <NativeSelect className="w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado">
                        <option value="">Todos</option>{INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                    </NativeSelect>
                    {canWrite && <Button onClick={() => setOpen(true)}><Plus />Nuevo incidente</Button>}
                </>} />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="Sin incidentes para este filtro" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>
            <FormDialog open={open} onOpenChange={setOpen} title="Nuevo incidente" submitLabel="Crear" canSubmit={f.title.trim().length > 2}
                onSubmit={async () => { await api.post('api/v1/platform/incidents', { ...f, description: f.description || null, appKey: f.appKey || null }); await list.reload(); }}>
                <Field label="Título"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={200} /></Field>
                <Field label="Descripción"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Severidad"><NativeSelect value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}>{['SEV1', 'SEV2', 'SEV3', 'SEV4'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</NativeSelect></Field>
                    <Field label="Aplicación (opcional)"><AppSelect value={f.appKey} onChange={(k) => setF({ ...f, appKey: k })} none="Ninguna" /></Field>
                </div>
            </FormDialog>
        </>
    );
}
