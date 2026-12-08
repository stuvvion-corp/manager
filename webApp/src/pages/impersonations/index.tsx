import type { ColumnDef } from '@tanstack/react-table';
import { Copy, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { AppSelect, ApprovalPicker } from '@/components/shared/pickers';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Impersonation, StartedImpersonation } from '@/lib/types';

export default function Impersonations() {
    const { canImpersonate } = usePermissions();
    const [orgFilter, setOrgFilter] = useState('');
    const list = usePagedList<Impersonation>('api/v1/platform/impersonations', { organizationId: orgFilter });
    const [open, setOpen] = useState(false);
    const [end, setEnd] = useState<Impersonation | null>(null);
    const [grant, setGrant] = useState<StartedImpersonation | null>(null);
    const [f, setF] = useState({ targetUserId: '', organizationId: '', appKey: '', reason: '', durationMinutes: '15', approvalId: '' });
    const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

    const columns = useMemo<ColumnDef<Impersonation>[]>(() => [
        { id: 'u', header: 'Usuario suplantado', cell: ({ row }) => <div><div className="font-medium">{row.original.targetUserId}</div><div className="text-xs text-muted-foreground">{row.original.appKey} · por {row.original.actorId}</div></div> },
        { id: 'r', header: 'Motivo', cell: ({ row }) => <span className="line-clamp-2 max-w-xs text-sm">{row.original.reason}</span>, meta: { className: 'hidden lg:table-cell' } },
        { id: 's', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'e', header: 'Vence', cell: ({ row }) => <Muted>{dateTime(row.original.expiresAt)}</Muted> },
        { id: 'a', header: '', cell: ({ row }) => row.original.status === 'ACTIVE' ? <Actions><Button size="sm" variant="outline" onClick={() => setEnd(row.original)}>Terminar</Button></Actions> : null },
    ], []);

    const start = async () => {
        const r = await api.post<StartedImpersonation>('api/v1/platform/impersonations', {
            targetUserId: f.targetUserId, organizationId: f.organizationId, appKey: f.appKey, reason: f.reason,
            durationMinutes: Number(f.durationMinutes) || 15, approvalId: f.approvalId || null,
        });
        setGrant(r); await list.reload();
    };

    return (
        <>
            <PageHeader title="Impersonación" description="Acceso temporal y auditado como usuario de un cliente."
                actions={<>
                    <OrgSelect className="w-56" value={orgFilter} onChange={setOrgFilter} allowAll />
                    {canImpersonate && <Button onClick={() => setOpen(true)}><Plus />Iniciar sesión suplantada</Button>}
                </>} />
            <Alert>Máximo 30 minutos, una sesión activa por administrador. La suplantación no permite operar Management y puede requerir una aprobación previa.</Alert>
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="Sin sesiones de impersonación" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>

            <FormDialog open={open} onOpenChange={setOpen} title="Iniciar impersonación" submitLabel="Iniciar" onSubmit={start}
                canSubmit={!!f.targetUserId && !!f.organizationId && !!f.appKey && f.reason.trim().length >= 10}>
                <Field label="Cliente"><OrgSelect value={f.organizationId} onChange={set('organizationId')} /></Field>
                <Field label="Aplicación"><AppSelect value={f.appKey} onChange={set('appKey')} /></Field>
                <Field label="Usuario objetivo (subject)"><Input value={f.targetUserId} onChange={(e) => set('targetUserId')(e.target.value)} /></Field>
                <Field label="Motivo (10–500 caracteres)"><Textarea value={f.reason} onChange={(e) => set('reason')(e.target.value)} maxLength={500} /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Duración (min, 1–30)"><Input type="number" min={1} max={30} value={f.durationMinutes} onChange={(e) => set('durationMinutes')(e.target.value)} /></Field>
                    <Field label="Aprobación (si se exige)"><ApprovalPicker value={f.approvalId} onChange={set('approvalId')} action="impersonation.start" targetType="user" targetId={f.targetUserId} organizationId={f.organizationId} reason={f.reason} /></Field>
                </div>
            </FormDialog>

            <ConfirmDialog open={end !== null} onOpenChange={(o) => !o && setEnd(null)} title="Terminar sesión" confirmLabel="Terminar" destructive
                description={`Se cerrará la sesión suplantada de ${end?.targetUserId}.`}
                onConfirm={async () => { if (!end) return; await api.post(`api/v1/platform/impersonations/${end.id}/end`); await list.reload(); }} />

            <Dialog open={grant !== null} onOpenChange={(o) => !o && setGrant(null)}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Token de acceso</DialogTitle><DialogDescription>Se muestra una sola vez. Entrégalo a la aplicación destino; caduca el {dateTime(grant?.session.expiresAt)}.</DialogDescription></DialogHeader>
                    <code className="block break-all rounded-xl bg-muted p-3 text-xs">{grant?.grantToken}</code>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => navigator.clipboard.writeText(grant?.grantToken ?? '')}><Copy />Copiar</Button>
                        <Button onClick={() => setGrant(null)}>Listo</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
