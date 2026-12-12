import type { ColumnDef } from '@tanstack/react-table';
import { MailCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { type AdminUser } from '@/components/shared/pickers';
import { QueryState } from '@/components/shared/query-state';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';

type Source = 'DATABASE' | 'ENVIRONMENT' | 'UNSET';
type Credential = {
    key: string; integration: string; label: string; description: string; secret: boolean; source: Source; configured: boolean;
    value: string | null; masked: string | null; envVar: string | null; allowedValues: string[]; version: number;
    updatedBy: string | null; updatedAt: string | null;
};
type Change = {
    id: string; key: string; action: 'SET' | 'CLEAR'; version: number; actorId: string; reason: string;
    masked: string | null; value: string | null; correlationId: string | null; occurredAt: string;
};
const BASE = 'api/v1/platform/credentials';

const SOURCE: Record<Source, { label: string; className: string }> = {
    DATABASE: { label: 'Manager', className: 'text-success' },
    ENVIRONMENT: { label: '.env (arranque)', className: 'text-warning' },
    UNSET: { label: 'Sin configurar', className: 'text-muted-foreground' },
};
const INTEGRATION: Record<string, string> = { mail: 'Correo' };

/**
 * Credentials area: API keys and settings of integrations (email provider, …), managed here instead of editing the server's
 * `.env` by hand. Secrets are write-only (shown masked), every change asks for a reason and lands in an immutable history.
 * Reading: platform admins (`credentials:read`). Changing and sending test emails: super admin only (`credentials:write`).
 */
export default function Credentials() {
    const { canWriteCredentials, canManageUsers } = usePermissions();
    const list = useApi<Credential[]>(BASE);
    const [historyKey, setHistoryKey] = useState('');
    const history = usePagedList<Change>(`${BASE}/changes`, { key: historyKey }, 25);
    const admins = useApi<AdminUser[]>(canManageUsers ? 'api/v1/platform/admins' : null, { limit: 200 });
    const who = useMemo(() => new Map((admins.data ?? []).map((a) => [a.id, a.email])), [admins.data]);
    const actor = (id: string | null) => (id ? who.get(id) ?? id : '—');

    const [editing, setEditing] = useState<Credential | null>(null);
    const [form, setForm] = useState({ value: '', reason: '' });
    const [clearing, setClearing] = useState<Credential | null>(null);
    const [clearReason, setClearReason] = useState('');
    const [testing, setTesting] = useState(false);
    const [testTo, setTestTo] = useState('');

    const reloadAll = async () => { await Promise.all([list.reload(), history.reload()]); };
    const openEdit = (c: Credential) => { setForm({ value: c.secret ? '' : c.value ?? '', reason: '' }); setEditing(c); };

    const columns = useMemo<ColumnDef<Credential>[]>(() => [
        { id: 'name', header: 'Credencial', cell: ({ row }) => <NameCell title={row.original.label} subtitle={row.original.key} /> },
        { id: 'int', header: 'Integración', cell: ({ row }) => <Muted>{INTEGRATION[row.original.integration] ?? row.original.integration}</Muted>, meta: { className: 'hidden md:table-cell' } },
        {
            id: 'value', header: 'Valor',
            cell: ({ row }) => {
                const c = row.original;
                if (!c.configured) return <Muted>—</Muted>;
                return <span className="font-mono text-xs">{c.secret ? c.masked : c.value}</span>;
            },
        },
        {
            id: 'source', header: 'Origen',
            cell: ({ row }) => (
                <div className="grid gap-0.5">
                    <Badge variant="outline" className={SOURCE[row.original.source].className}>{SOURCE[row.original.source].label}</Badge>
                    {row.original.source !== 'DATABASE' && row.original.envVar && <span className="font-mono text-[11px] text-muted-foreground">{row.original.envVar}</span>}
                </div>
            ),
        },
        {
            id: 'updated', header: 'Último cambio', meta: { className: 'hidden lg:table-cell' },
            cell: ({ row }) => row.original.updatedAt
                ? <div className="grid"><Muted>{dateTime(row.original.updatedAt)}</Muted><Muted>{actor(row.original.updatedBy)}</Muted></div>
                : <Muted>—</Muted>,
        },
        ...(canWriteCredentials ? [{
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: Credential } }) => (
                <Actions>
                    <Button size="sm" variant="outline" onClick={() => openEdit(row.original)}>{row.original.secret && row.original.configured ? 'Rotar' : 'Editar'}</Button>
                    {row.original.source === 'DATABASE' && (
                        <Button size="sm" variant="outline" onClick={() => { setClearReason(''); setClearing(row.original); }}>Usar .env</Button>
                    )}
                </Actions>
            ),
        } as ColumnDef<Credential>] : []),
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [canWriteCredentials, who]);

    const historyColumns = useMemo<ColumnDef<Change>[]>(() => [
        { id: 'at', header: 'Fecha', cell: ({ row }) => <span className="whitespace-nowrap">{dateTime(row.original.occurredAt)}</span> },
        { id: 'who', header: 'Quién', cell: ({ row }) => <span>{actor(row.original.actorId)}</span> },
        {
            id: 'what', header: 'Cambio',
            cell: ({ row }) => (
                <div className="grid">
                    <span className="font-mono text-xs">{row.original.key}</span>
                    <Muted>{row.original.action === 'CLEAR' ? 'Vuelve al valor del .env' : `Nuevo valor: ${row.original.value ?? row.original.masked ?? '—'}`}</Muted>
                </div>
            ),
        },
        { id: 'why', header: 'Motivo', cell: ({ row }) => <span className="text-sm">{row.original.reason}</span>, meta: { className: 'hidden md:table-cell' } },
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [who]);

    const editingInvalid = editing !== null && (form.value.length === 0 || form.reason.trim().length < 3);

    return (
        <>
            <PageHeader
                title="Credenciales"
                description="Claves y configuración de integraciones. El .env solo sirve de arranque: lo que se guarda aquí se cifra, prevalece y queda auditado."
                actions={canWriteCredentials ? <Button variant="outline" onClick={() => setTesting(true)}><MailCheck />Enviar correo de prueba</Button> : undefined}
            />
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.data ?? []} emptyState="No hay credenciales definidas" />
            </QueryState>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">Historial de cambios</h2>
                    <p className="text-sm text-muted-foreground">Registro inmutable: quién cambió qué, cuándo y por qué. Nunca guarda valores secretos.</p>
                </div>
                <Select value={historyKey} onChange={(e) => setHistoryKey(e.target.value)} aria-label="Filtrar por credencial" className="w-64">
                    <option value="">Todas las credenciales</option>
                    {(list.data ?? []).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </Select>
            </div>
            <div className="mt-3">
                <QueryState loading={history.loading} error={history.error} onRetry={history.reload}>
                    <DataTable columns={historyColumns} data={history.items} emptyState="Sin cambios registrados" />
                    <LoadMore hasMore={history.hasMore} loading={history.loadingMore} onClick={history.loadMore} />
                </QueryState>
            </div>

            <FormDialog
                open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}
                title={editing ? `${editing.secret && editing.configured ? 'Rotar' : 'Editar'}: ${editing.label}` : ''}
                description={editing?.secret ? 'El valor se guarda cifrado y no se vuelve a mostrar. Desde ahora prevalece sobre el .env.' : editing?.description}
                submitLabel="Guardar" canSubmit={!editingInvalid}
                onSubmit={async () => {
                    if (!editing) return;
                    await api.put(`${BASE}/${encodeURIComponent(editing.key)}`, { value: form.value, reason: form.reason.trim(), expectedVersion: editing.version });
                    await reloadAll();
                }}>
                <Field label="Valor">
                    {editing && editing.allowedValues.length > 0 ? (
                        <Select value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} aria-label="Valor">
                            <option value="">Selecciona…</option>
                            {editing.allowedValues.map((v) => <option key={v} value={v}>{v}</option>)}
                        </Select>
                    ) : (
                        <Input type={editing?.secret ? 'password' : 'text'} autoComplete="off" value={form.value} maxLength={4096}
                            onChange={(e) => setForm({ ...form, value: e.target.value })}
                            placeholder={editing?.secret ? (editing.masked ?? 'Nuevo valor') : undefined} />
                    )}
                </Field>
                <Field label="Motivo del cambio (queda en el historial)">
                    <Input value={form.reason} maxLength={500} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Ej.: rotación trimestral de la API key" />
                </Field>
            </FormDialog>

            <FormDialog
                open={clearing !== null} onOpenChange={(o) => !o && setClearing(null)}
                title={clearing ? `Usar el valor del .env: ${clearing.label}` : ''}
                description={clearing?.envVar ? `Se borra el valor guardado y vuelve a aplicarse ${clearing.envVar} del servidor (si existe).` : 'Se borra el valor guardado.'}
                submitLabel="Confirmar" canSubmit={clearReason.trim().length >= 3}
                onSubmit={async () => {
                    if (!clearing) return;
                    await api.post(`${BASE}/${encodeURIComponent(clearing.key)}/clear`, { reason: clearReason.trim(), expectedVersion: clearing.version });
                    await reloadAll();
                }}>
                <Field label="Motivo"><Input value={clearReason} maxLength={500} onChange={(e) => setClearReason(e.target.value)} /></Field>
            </FormDialog>

            <FormDialog
                open={testing} onOpenChange={setTesting}
                title="Enviar correo de prueba"
                description="Se envía con el proveedor activo y queda registrado en la auditoría."
                submitLabel="Enviar" canSubmit={/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(testTo.trim())}
                onSubmit={async () => {
                    const r = await api.post<{ provider: string }>('api/v1/platform/mail/test', { to: testTo.trim() });
                    toast.success(`Correo de prueba enviado con ${r.provider}.`);
                }}>
                <Field label="Destinatario"><Input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="ops@stuvvion.com" /></Field>
            </FormDialog>
        </>
    );
}
