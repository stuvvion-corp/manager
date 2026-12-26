import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminSelect, PaymentSelect } from '@/components/shared/pickers';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Approval } from '@/lib/types';
import { label } from '@/lib/labels';

type Mode = { kind: 'approve' | 'reject'; a: Approval } | { kind: 'request' } | null;

/** Cuatro ojos: quien solicita no puede aprobar su propia solicitud (el backend responde 403). */
/** Operations that require four-eyes approval and the kind of target each acts on. */
const ACTIONS: Record<string, string> = { 'impersonation.start': 'user', 'payment.refund': 'payment', 'admin.mfa.reset': 'admin' };

export default function Approvals() {
    const p = usePermissions();
    const me = useSession()?.username;
    const [status, setStatus] = useState('PENDING');
    const list = usePagedList<Approval>('api/v1/platform/approvals', { status });
    const [mode, setMode] = useState<Mode>(null);
    const [note, setNote] = useState('');
    const [f, setF] = useState({ action: '', targetType: '', targetId: '', organizationId: '', reason: '', ttlMinutes: '60' });
    const [self, setSelf] = useState(false);
    const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
    const close = (o: boolean) => { if (!o) { setMode(null); setNote(''); } };

    const columns = useMemo<ColumnDef<Approval>[]>(() => [
        { id: 'a', header: 'Acción', cell: ({ row }) => <div><div className="font-medium">{label(row.original.action)}</div><div className="font-mono text-xs text-muted-foreground">{row.original.targetType}:{row.original.targetId}</div></div> },
        { id: 'r', header: 'Motivo', cell: ({ row }) => <span className="line-clamp-2 max-w-xs text-sm">{row.original.reason}</span>, meta: { className: 'hidden lg:table-cell' } },
        { accessorKey: 'requestedBy', header: 'Solicitante', cell: ({ row }) => <Muted>{row.original.requestedBy}</Muted> },
        { id: 's', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'x', header: 'Vence', cell: ({ row }) => <Muted>{dateTime(row.original.expiresAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'act', header: '', cell: ({ row }) => {
            const a = row.original;
            if (a.status !== 'PENDING') return null;
            const own = a.requestedBy === me;
            return <Actions>
                {p.canDecide && !own && <><Button size="sm" onClick={() => setMode({ kind: 'approve', a })}>Aprobar</Button><Button size="sm" variant="outline" onClick={() => setMode({ kind: 'reject', a })}>Rechazar</Button></>}
                {own && <Button size="sm" variant="outline" onClick={async () => { await api.post(`api/v1/platform/approvals/${a.id}/cancel`); await list.reload(); }}>Cancelar</Button>}
            </Actions>;
        } },
    ], [p.canDecide, me, list]);

    const decide = async () => {
        if (!mode || mode.kind === 'request') return;
        await api.post(`api/v1/platform/approvals/${mode.a.id}/${mode.kind}`, { note: note || null, expectedVersion: mode.a.version });
        await list.reload();
    };
    const request = async () => {
        await api.post('api/v1/platform/approvals', { ...f, organizationId: f.organizationId || null, ttlMinutes: Number(f.ttlMinutes) || 60, selfApprove: self && p.superAdmin });
        await list.reload();
    };

    return (
        <>
            <PageHeader title="Aprobaciones" description="Operaciones sensibles con doble verificación."
                actions={<>
                    <NativeSelect className="w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado">
                        <option value="">Todas</option>{['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELED', 'CONSUMED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                    </NativeSelect>
                    {p.canRequestApproval && <Button onClick={() => setMode({ kind: 'request' })}><Plus />Solicitar</Button>}
                </>} />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="No hay aprobaciones para este filtro" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>

            <FormDialog open={mode?.kind === 'approve' || mode?.kind === 'reject'} onOpenChange={close}
                title={mode?.kind === 'approve' ? 'Aprobar solicitud' : 'Rechazar solicitud'}
                description={mode && mode.kind !== 'request' ? `${label(mode.a.action)} · ${mode.a.targetType}:${mode.a.targetId}` : undefined}
                submitLabel={mode?.kind === 'approve' ? 'Aprobar' : 'Rechazar'} onSubmit={decide}>
                <Field label="Nota (opcional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
            </FormDialog>

            <FormDialog open={mode?.kind === 'request'} onOpenChange={close} title="Solicitar aprobación" submitLabel="Enviar" onSubmit={request}
                canSubmit={!!f.action && !!f.targetType && !!f.targetId && f.reason.trim().length >= 10}>
                <Field label="Acción">
                    <NativeSelect value={f.action} onChange={(e) => setF((s) => ({ ...s, action: e.target.value, targetType: ACTIONS[e.target.value] ?? '', targetId: '' }))}>
                        <option value="">Selecciona una acción</option>
                        {Object.keys(ACTIONS).map((a) => <option key={a} value={a}>{label(a)}</option>)}
                    </NativeSelect>
                </Field>
                {f.action && (
                    <Field label="Objetivo">
                        {f.targetType === 'payment' ? <PaymentSelect value={f.targetId} onChange={set('targetId')} />
                            : f.targetType === 'admin' ? <AdminSelect value={f.targetId} onChange={set('targetId')} />
                            : <Input value={f.targetId} onChange={(e) => set('targetId')(e.target.value)} placeholder="Subject del usuario del cliente" />}
                    </Field>
                )}
                <Field label="Cliente (opcional)"><OrgSelect value={f.organizationId} onChange={set('organizationId')} allowAll /></Field>
                <Field label="Motivo (10–500 caracteres)"><Textarea value={f.reason} onChange={(e) => set('reason')(e.target.value)} maxLength={500} /></Field>
                {p.superAdmin && <label className="flex items-center gap-2 text-sm"><Checkbox checked={self} onCheckedChange={(v) => setSelf(v === true)} />Autoaprobar (solo superadministrador)</label>}
                <Field label="Vigencia (minutos, 1–1440)"><Input type="number" min={1} max={1440} value={f.ttlMinutes} onChange={(e) => set('ttlMinutes')(e.target.value)} /></Field>
            </FormDialog>
        </>
    );
}
