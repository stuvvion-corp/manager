import type { ColumnDef } from '@tanstack/react-table';
import { Copy, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { AppSelect } from '@/components/shared/pickers';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { type RoleInfo } from '@/components/shared/role-labels';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';

type Account = { clientId: string; description: string; scopes: string[]; appKey: string | null; enabled: boolean; lastUsedAt: string | null; rotatedAt: string | null; createdAt: string };
/** Scopes of an app's own service account: redeem SSO codes, read the customer's entitlements, report usage. */
const APP_SCOPES = ['tenant:sso:validate', 'entitlements:read', 'usage:write'];

type Secret = { clientId: string; clientSecret: string; scopes: string[] };
const BASE = 'api/v1/platform/service-accounts';

/** Machine identities for first-party apps (OAuth client credentials). Secrets are shown once and never stored in clear. */
export default function ServiceAccounts() {
    const { canManageUsers } = usePermissions();
    const list = useApi<Account[]>(BASE);
    const roles = useApi<RoleInfo[]>(canManageUsers ? 'api/v1/platform/admin-roles' : null);
    // Admin-role scopes plus the ones only apps use (an app such as StuvGraph CMS needs these three, with its Aplicación set).
    const scopeOptions = useMemo(() => [...new Set([...APP_SCOPES, ...(roles.data ?? []).flatMap((r) => r.scopes)])].sort(), [roles.data]);
    const [creating, setCreating] = useState(false);
    const [editing, setEditing] = useState<Account | null>(null);
    const [f, setF] = useState({ clientId: '', description: '', appKey: '', scopes: [] as string[] });
    const [secret, setSecret] = useState<Secret | null>(null);
    const [target, setTarget] = useState<{ kind: 'rotate' | 'disable' | 'enable'; a: Account } | null>(null);
    const empty = { clientId: '', description: '', appKey: '', scopes: [] as string[] };
    const toggle = (s: string) => setF((x) => ({ ...x, scopes: x.scopes.includes(s) ? x.scopes.filter((y) => y !== s) : [...x.scopes, s] }));

    const columns = useMemo<ColumnDef<Account>[]>(() => [
        { id: 'id', header: 'Cuenta', cell: ({ row }) => <NameCell title={row.original.clientId} subtitle={row.original.description || undefined} /> },
        { id: 'app', header: 'App', cell: ({ row }) => <Muted>{row.original.appKey ?? 'Todas'}</Muted> },
        { id: 'scopes', header: 'Permisos', cell: ({ row }) => <Badge variant="outline">{row.original.scopes.length}</Badge>, meta: { className: 'hidden md:table-cell' } },
        { id: 'st', header: 'Estado', cell: ({ row }) => <Badge variant="outline" className={row.original.enabled ? 'text-success' : 'text-muted-foreground'}>{row.original.enabled ? 'Activa' : 'Deshabilitada'}</Badge> },
        { id: 'used', header: 'Último uso', cell: ({ row }) => <Muted>{row.original.lastUsedAt ? dateTime(row.original.lastUsedAt) : 'Nunca'}</Muted>, meta: { className: 'hidden lg:table-cell' } },
        ...(canManageUsers ? [{
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: Account } }) => (
                <Actions>
                    <Button size="sm" variant="outline" onClick={() => { const a = row.original; setF({ clientId: a.clientId, description: a.description, appKey: a.appKey ?? '', scopes: a.scopes }); setEditing(a); }}>Editar</Button>
                    <Button size="sm" variant="outline" onClick={() => setTarget({ kind: 'rotate', a: row.original })}>Rotar secreto</Button>
                    <Button size="sm" variant="outline" onClick={() => setTarget({ kind: row.original.enabled ? 'disable' : 'enable', a: row.original })}>{row.original.enabled ? 'Deshabilitar' : 'Habilitar'}</Button>
                </Actions>
            ),
        } as ColumnDef<Account>] : []),
    ], [canManageUsers]);

    return (
        <>
            <PageHeader title="Cuentas de servicio" description="Identidades de máquina para que las apps hablen con Management."
                actions={canManageUsers ? <Button onClick={() => { setF(empty); setCreating(true); }}><Plus />Nueva cuenta</Button> : undefined} />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.data ?? []} emptyState="No hay cuentas de servicio" />
            </QueryState>

            <FormDialog wide open={creating || editing !== null} onOpenChange={(o) => { if (!o) { setCreating(false); setEditing(null); } }}
                title={editing ? `Editar ${editing.clientId}` : 'Nueva cuenta de servicio'} submitLabel={editing ? 'Guardar' : 'Crear'} canSubmit={f.clientId.trim().length >= 3 && f.scopes.length > 0}
                onSubmit={async () => {
                    const body = { description: f.description.trim(), scopes: f.scopes, appKey: f.appKey || null };
                    if (editing) await api.put(`${BASE}/${editing.clientId}`, body);
                    else setSecret(await api.post<Secret>(BASE, { clientId: f.clientId.trim(), ...body }));
                    setF(empty); await list.reload();
                }}>
                <Field label="Identificador (client id)"><Input value={f.clientId} maxLength={63} disabled={editing !== null} onChange={(e) => setF({ ...f, clientId: e.target.value })} placeholder="stuvvion-stuvcommerce" /></Field>
                <Field label="Descripción"><Input value={f.description} maxLength={200} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
                <Field label="Aplicación (opcional)"><AppSelect value={f.appKey} onChange={(k) => setF({ ...f, appKey: k })} none="Todas" /></Field>
                <Field label="Permisos">
                    <div className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-2">
                        {scopeOptions.map((s) => <label key={s} className="flex items-center gap-2 font-mono text-xs"><Checkbox checked={f.scopes.includes(s)} onCheckedChange={() => toggle(s)} />{s}</label>)}
                    </div>
                </Field>
            </FormDialog>

            <ConfirmDialog open={target !== null} onOpenChange={(o) => !o && setTarget(null)}
                title={target?.kind === 'rotate' ? 'Rotar secreto' : target?.kind === 'disable' ? 'Deshabilitar cuenta' : 'Habilitar cuenta'}
                description={target?.kind === 'rotate' ? `Se generará un secreto nuevo para ${target.a.clientId}; el anterior sigue válido durante el período de gracia.` : `Cuenta ${target?.a.clientId}.`}
                confirmLabel="Confirmar" destructive={target?.kind === 'disable'}
                onConfirm={async () => {
                    if (!target) return;
                    const r = await api.post<Secret | undefined>(`${BASE}/${target.a.clientId}/${target.kind}`, target.kind === 'rotate' ? { graceSeconds: 3600 } : {});
                    if (target.kind === 'rotate' && r) setSecret(r);
                    await list.reload();
                }} />

            <Dialog open={secret !== null} onOpenChange={(o) => !o && setSecret(null)}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Secreto de {secret?.clientId}</DialogTitle><DialogDescription>Se muestra una sola vez. Guárdalo en el gestor de secretos de la app.</DialogDescription></DialogHeader>
                    <code className="block break-all rounded-lg bg-muted p-3 text-xs">{secret?.clientSecret}</code>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => navigator.clipboard.writeText(secret?.clientSecret ?? '')}><Copy />Copiar</Button>
                        <Button onClick={() => setSecret(null)}>Listo</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
