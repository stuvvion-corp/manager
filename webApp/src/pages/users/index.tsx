import type { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { type AdminUser, ApprovalPicker } from '@/components/shared/pickers';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { ROLE_LABEL, type RoleInfo } from '@/components/shared/role-labels';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';

type Mode = { kind: 'create' } | { kind: 'roles' | 'disable' | 'enable' | 'revoke' | 'mfa'; u: AdminUser } | { kind: 'resend'; u: AdminUser } | null;
const BASE = 'api/v1/platform/admins';

/** Platform team accounts. Who each person is (their type) is decided by the roles they carry; there is no "staff" switch. */
export default function Users() {
    const { canManageUsers, superAdmin } = usePermissions();
    const users = useApi<AdminUser[]>(BASE, { limit: 200 });
    const roles = useApi<RoleInfo[]>('api/v1/platform/admin-roles');
    const [mode, setMode] = useState<Mode>(null);
    const [f, setF] = useState({ email: '', displayName: '', roles: [] as string[], reason: '', approvalId: '' });
    const open = (m: Mode, preset?: Partial<typeof f>) => { setF({ email: '', displayName: '', roles: [], reason: '', approvalId: '', ...preset }); setMode(m); };
    const assignable = (roles.data ?? []).filter((r) => superAdmin || r.role !== 'platform-superadmin');
    const toggle = (r: string) => setF((s) => ({ ...s, roles: s.roles.includes(r) ? s.roles.filter((x) => x !== r) : [...s.roles, r] }));
    const close = (o: boolean) => { if (!o) setMode(null); };

    const columns = useMemo<ColumnDef<AdminUser>[]>(() => [
        { id: 'user', header: 'Usuario', cell: ({ row }) => <NameCell title={row.original.displayName} subtitle={row.original.email} /> },
        { id: 'roles', header: 'Roles', cell: ({ row }) => <div className="flex flex-wrap gap-1">{row.original.roles.map((r) => <Badge key={r} variant="outline">{ROLE_LABEL[r] ?? r}</Badge>)}</div> },
        { id: 'state', header: 'Estado', cell: ({ row }) => <Badge variant="outline" className={row.original.enabled ? 'text-success' : 'text-muted-foreground'}>{row.original.enabled ? 'Activo' : 'Deshabilitado'}</Badge> },
        { id: 'mfa', header: '2FA', cell: ({ row }) => <Muted>{row.original.twoFactorEnabled ? 'Activo' : 'No'}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'last', header: 'Último acceso', cell: ({ row }) => <Muted>{row.original.lastLoginAt ? dateTime(row.original.lastLoginAt) : 'Nunca'}</Muted>, meta: { className: 'hidden lg:table-cell' } },
        ...(canManageUsers ? [{
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: AdminUser } }) => {
                const u = row.original;
                return (
                    <Actions>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`Acciones de ${u.displayName}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => open({ kind: 'roles', u }, { roles: u.roles })}>Cambiar roles</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => open({ kind: 'revoke', u })}>Cerrar sesiones</DropdownMenuItem>
                                {u.twoFactorEnabled && <DropdownMenuItem onSelect={() => open({ kind: 'mfa', u })}>Reiniciar 2FA</DropdownMenuItem>}
                                {!u.lastLoginAt && <DropdownMenuItem onSelect={() => setMode({ kind: 'resend', u })}>Reenviar invitación</DropdownMenuItem>}
                                <DropdownMenuSeparator />
                                {u.enabled
                                    ? <DropdownMenuItem variant="destructive" onSelect={() => open({ kind: 'disable', u })}>Deshabilitar</DropdownMenuItem>
                                    : <DropdownMenuItem onSelect={() => open({ kind: 'enable', u })}>Habilitar</DropdownMenuItem>}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </Actions>
                );
            },
        } as ColumnDef<AdminUser>] : []),
    ], [canManageUsers]);

    const done = () => users.reload();
    const reasonOk = f.reason.trim().length >= 5;
    const target = mode && mode.kind !== 'create' ? mode.u : null;

    return (
        <>
            <PageHeader title="Usuarios" description="Personas del equipo de plataforma. Sus permisos dependen de los roles asignados."
                actions={canManageUsers ? <Button onClick={() => open({ kind: 'create' })}><Plus />Invitar usuario</Button> : undefined} />
            <QueryState loading={users.loading} error={users.error} onRetry={users.reload}>
                <DataTable columns={columns} data={users.data ?? []} emptyState="Aún no hay usuarios" />
            </QueryState>

            <FormDialog open={mode?.kind === 'create'} onOpenChange={close} title="Invitar usuario" submitLabel="Enviar invitación"
                description="Recibirá un correo para definir su contraseña."
                canSubmit={/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email) && f.displayName.trim() !== '' && f.roles.length > 0}
                onSubmit={async () => { await api.post(BASE, { email: f.email.trim(), displayName: f.displayName.trim(), roles: f.roles }); await done(); }}>
                <Field label="Nombre"><Input value={f.displayName} maxLength={100} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
                <Field label="Correo"><Input type="email" value={f.email} maxLength={254} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
                <RoleChecks roles={assignable} value={f.roles} onToggle={toggle} />
            </FormDialog>

            <FormDialog open={mode?.kind === 'roles'} onOpenChange={close} title="Cambiar roles" description={target?.email} submitLabel="Guardar" canSubmit={reasonOk && f.roles.length > 0}
                onSubmit={async () => { await api.patch(`${BASE}/${target!.id}/roles`, { roles: f.roles, reason: f.reason.trim() }); await done(); }}>
                <RoleChecks roles={assignable} value={f.roles} onToggle={toggle} />
                <Field label="Motivo (mínimo 5 caracteres)"><Textarea value={f.reason} maxLength={300} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
            </FormDialog>

            <FormDialog open={mode?.kind === 'disable' || mode?.kind === 'enable'} onOpenChange={close}
                title={mode?.kind === 'disable' ? 'Deshabilitar usuario' : 'Habilitar usuario'} description={target?.email}
                submitLabel={mode?.kind === 'disable' ? 'Deshabilitar' : 'Habilitar'} canSubmit={reasonOk}
                onSubmit={async () => { await api.post(`${BASE}/${target!.id}/${mode!.kind}`, { reason: f.reason.trim() }); await done(); }}>
                <Field label="Motivo (mínimo 5 caracteres)"><Textarea value={f.reason} maxLength={300} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
            </FormDialog>

            <FormDialog open={mode?.kind === 'revoke'} onOpenChange={close} title="Cerrar todas las sesiones" description={target?.email} submitLabel="Cerrar sesiones" canSubmit={reasonOk}
                onSubmit={async () => { await api.post(`${BASE}/${target!.id}/revoke-sessions`, { reason: f.reason.trim() }); }}>
                <Field label="Motivo (mínimo 5 caracteres)"><Textarea value={f.reason} maxLength={300} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
            </FormDialog>

            <FormDialog open={mode?.kind === 'mfa'} onOpenChange={close} title="Reiniciar 2FA" submitLabel="Reiniciar" canSubmit={reasonOk && !!f.approvalId}
                description="Requiere la aprobación de otro administrador; el superadministrador puede autoaprobar."
                onSubmit={async () => { await api.post(`${BASE}/${target!.id}/reset-mfa`, { reason: f.reason.trim(), approvalId: f.approvalId }); await done(); }}>
                <Field label="Motivo (mínimo 10 caracteres para la aprobación)"><Textarea value={f.reason} maxLength={300} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
                <Field label="Aprobación"><ApprovalPicker value={f.approvalId} onChange={(id) => setF({ ...f, approvalId: id })} action="admin.mfa.reset" targetType="admin" targetId={target?.id ?? ''} reason={f.reason} /></Field>
            </FormDialog>

            <ConfirmDialog open={mode?.kind === 'resend'} onOpenChange={close} title="Reenviar invitación" confirmLabel="Reenviar"
                description={`Se enviará un nuevo enlace a ${target?.email}.`}
                onConfirm={async () => { await api.post(`${BASE}/${target!.id}/resend-invitation`); }} />
        </>
    );
}

function RoleChecks({ roles, value, onToggle }: { roles: RoleInfo[]; value: string[]; onToggle: (r: string) => void }) {
    return (
        <Field label="Roles">
            <div className="grid gap-2">
                {roles.map((r) => (
                    <label key={r.role} className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
                        <Checkbox checked={value.includes(r.role)} onCheckedChange={() => onToggle(r.role)} className="mt-0.5" />
                        <span><span className="font-medium">{ROLE_LABEL[r.role] ?? r.role}</span><span className="block text-xs text-muted-foreground">{r.description}</span></span>
                    </label>
                ))}
            </div>
        </Field>
    );
}
