import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { label } from '@/lib/labels';

type Req = { id: string; type: string; status: string; subjectContact: string; description: string; dueAt: string; overdue: boolean; resolution: string | null };
type Breach = { id: string; title: string; severity: string; status: string; detectedAt: string; authorityNotificationDueAt: string; authorityDeadlineMissed: boolean };
type Activity = { id: string; name: string; purpose: string; legalBasis: string; retentionPeriod: string; owner: string; active: boolean };
const BASE = 'api/v1/platform/privacy';
const REQ_TYPES = ['ACCESS', 'RECTIFICATION', 'ERASURE', 'OBJECTION', 'PORTABILITY', 'RESTRICTION', 'AUTOMATED_DECISION'];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const BASES = ['CONSENT', 'CONTRACT', 'LEGAL_OBLIGATION', 'VITAL_INTERESTS', 'PUBLIC_INTEREST', 'LEGITIMATE_INTEREST'];
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

/** GDPR/LOPDP records: data-subject requests (with legal deadlines), breaches, and the processing-activities register. */
export default function Privacy() {
    const { canManageUsers } = usePermissions();
    const [tab, setTab] = useState<'requests' | 'breaches' | 'activities'>('requests');
    const reqs = useApi<Req[]>(`${BASE}/subject-requests`, { limit: 100 });
    const breaches = useApi<Breach[]>(`${BASE}/breaches`, { limit: 100 });
    const acts = useApi<Activity[]>(`${BASE}/processing-activities`);
    const [dlg, setDlg] = useState<'req' | 'breach' | 'act' | { t: 'move'; r: Req } | { t: 'bmove'; b: Breach } | null>(null);
    const [f, setF] = useState<Record<string, string>>({});
    const set = (k: string) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
    const open = (d: typeof dlg, init: Record<string, string> = {}) => { setF(init); setDlg(d); };
    const close = (o: boolean) => { if (!o) setDlg(null); };

    const reqCols = useMemo<ColumnDef<Req>[]>(() => [
        { id: 'who', header: 'Solicitante', cell: ({ row }) => <NameCell title={row.original.subjectContact} subtitle={label(row.original.type)} /> },
        { id: 'st', header: 'Estado', cell: ({ row }) => <Badge variant="outline">{label(row.original.status)}</Badge> },
        { id: 'due', header: 'Vence', cell: ({ row }) => <span className={row.original.overdue ? 'text-destructive' : 'text-muted-foreground'}>{dateTime(row.original.dueAt)}</span> },
        { id: 'a', header: '', cell: ({ row }) => row.original.status === 'COMPLETED' || row.original.status === 'REJECTED' ? null : <Button size="sm" variant="outline" onClick={() => open({ t: 'move', r: row.original }, { status: 'IN_PROGRESS', resolution: '' })}>Actualizar</Button> },
    ], []);
    const brCols = useMemo<ColumnDef<Breach>[]>(() => [
        { id: 't', header: 'Brecha', cell: ({ row }) => <NameCell title={row.original.title} subtitle={dateTime(row.original.detectedAt)} /> },
        { id: 's', header: 'Severidad', cell: ({ row }) => <Badge variant="outline">{label(row.original.severity)}</Badge> },
        { id: 'st', header: 'Estado', cell: ({ row }) => <Badge variant="outline">{label(row.original.status)}</Badge> },
        { id: 'd', header: 'Aviso a la autoridad', cell: ({ row }) => <span className={row.original.authorityDeadlineMissed ? 'text-destructive' : 'text-muted-foreground'}>{dateTime(row.original.authorityNotificationDueAt)}</span> },
        { id: 'a', header: '', cell: ({ row }) => row.original.status === 'CLOSED' ? null : <Button size="sm" variant="outline" onClick={() => open({ t: 'bmove', b: row.original }, { status: row.original.status })}>Actualizar</Button> },
    ], []);
    const actCols = useMemo<ColumnDef<Activity>[]>(() => [
        { id: 'n', header: 'Actividad', cell: ({ row }) => <NameCell title={row.original.name} subtitle={row.original.purpose} /> },
        { id: 'b', header: 'Base legal', cell: ({ row }) => <Badge variant="outline">{label(row.original.legalBasis)}</Badge> },
        { id: 'r', header: 'Retención', cell: ({ row }) => <Muted>{row.original.retentionPeriod}</Muted> },
        { id: 'o', header: 'Responsable', cell: ({ row }) => <Muted>{row.original.owner}</Muted> },
    ], []);

    const current = tab === 'requests' ? reqs : tab === 'breaches' ? breaches : acts;
    const addLabel = tab === 'requests' ? 'Nueva solicitud' : tab === 'breaches' ? 'Registrar brecha' : 'Nueva actividad';
    const move = typeof dlg === 'object' && dlg ? dlg : null;

    return (
        <>
            <PageHeader title="Privacidad" description="Solicitudes de titulares, brechas y registro de tratamientos."
                actions={canManageUsers ? <Button onClick={() => open(tab === 'requests' ? 'req' : tab === 'breaches' ? 'breach' : 'act')}><Plus />{addLabel}</Button> : undefined} />
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
                <TabsList><TabsTrigger value="requests">Solicitudes</TabsTrigger><TabsTrigger value="breaches">Brechas</TabsTrigger><TabsTrigger value="activities">Tratamientos</TabsTrigger></TabsList>
            </Tabs>
            <QueryState loading={current.loading} error={current.error} onRetry={current.reload}>
                {tab === 'requests' && <DataTable columns={reqCols} data={reqs.data ?? []} emptyState="Sin solicitudes" />}
                {tab === 'breaches' && <DataTable columns={brCols} data={breaches.data ?? []} emptyState="Sin brechas registradas" />}
                {tab === 'activities' && <DataTable columns={actCols} data={acts.data ?? []} emptyState="Sin tratamientos registrados" />}
            </QueryState>

            <FormDialog open={dlg === 'req'} onOpenChange={close} title="Nueva solicitud de titular" submitLabel="Registrar" canSubmit={(f.subjectContact ?? '').length >= 3 && !!f.description?.trim()}
                onSubmit={async () => { await api.post(`${BASE}/subject-requests`, { type: f.type || 'ACCESS', subjectContact: f.subjectContact, description: f.description }); await reqs.reload(); }}>
                <Field label="Tipo"><NativeSelect value={f.type || 'ACCESS'} onChange={set('type')}>{REQ_TYPES.map((x) => <option key={x} value={x}>{label(x)}</option>)}</NativeSelect></Field>
                <Field label="Contacto del titular"><Input value={f.subjectContact ?? ''} maxLength={254} onChange={set('subjectContact')} /></Field>
                <Field label="Descripción"><Textarea value={f.description ?? ''} maxLength={2000} onChange={set('description')} /></Field>
            </FormDialog>

            <FormDialog open={move?.t === 'move'} onOpenChange={close} title="Actualizar solicitud" submitLabel="Guardar" canSubmit
                onSubmit={async () => { await api.post(`${BASE}/subject-requests/${(move as { r: Req }).r.id}/transition`, { status: f.status, resolution: f.resolution || null }); await reqs.reload(); }}>
                <Field label="Estado"><NativeSelect value={f.status ?? ''} onChange={set('status')}>{['IN_PROGRESS', 'COMPLETED', 'REJECTED'].map((x) => <option key={x} value={x}>{label(x)}</option>)}</NativeSelect></Field>
                <Field label="Resolución"><Textarea value={f.resolution ?? ''} maxLength={2000} onChange={set('resolution')} /></Field>
            </FormDialog>

            <FormDialog open={dlg === 'breach'} onOpenChange={close} title="Registrar brecha" submitLabel="Registrar" canSubmit={!!f.title?.trim() && !!f.description?.trim()}
                onSubmit={async () => { await api.post(`${BASE}/breaches`, { title: f.title, description: f.description, severity: f.severity || 'MEDIUM', dataCategories: list(f.categories ?? ''), affectedSubjectsEstimate: f.estimate ? Number(f.estimate) : null }); await breaches.reload(); }}>
                <Field label="Título"><Input value={f.title ?? ''} maxLength={200} onChange={set('title')} /></Field>
                <Field label="Severidad"><NativeSelect value={f.severity || 'MEDIUM'} onChange={set('severity')}>{SEVERITIES.map((x) => <option key={x} value={x}>{label(x)}</option>)}</NativeSelect></Field>
                <Field label="Descripción"><Textarea value={f.description ?? ''} maxLength={4000} onChange={set('description')} /></Field>
                <Field label="Categorías de datos (separadas por coma)"><Input value={f.categories ?? ''} onChange={set('categories')} /></Field>
                <Field label="Titulares afectados (estimado)"><Input type="number" min={0} value={f.estimate ?? ''} onChange={set('estimate')} /></Field>
            </FormDialog>

            <FormDialog open={move?.t === 'bmove'} onOpenChange={close} title="Actualizar brecha" submitLabel="Guardar" canSubmit
                onSubmit={async () => { await api.patch(`${BASE}/breaches/${(move as { b: Breach }).b.id}`, { status: f.status, containment: f.containment || null, rootCause: f.rootCause || null, authorityNotified: f.authority === 'yes', subjectsNotified: f.subjects === 'yes' }); await breaches.reload(); }}>
                <Field label="Estado"><NativeSelect value={f.status ?? ''} onChange={set('status')}>{['DETECTED', 'CONTAINED', 'NOTIFIED', 'CLOSED'].map((x) => <option key={x} value={x}>{label(x)}</option>)}</NativeSelect></Field>
                <Field label="Contención"><Textarea value={f.containment ?? ''} onChange={set('containment')} /></Field>
                <Field label="Causa raíz"><Textarea value={f.rootCause ?? ''} onChange={set('rootCause')} /></Field>
                <Field label="Autoridad notificada"><NativeSelect value={f.authority || 'no'} onChange={set('authority')}><option value="no">No</option><option value="yes">Sí</option></NativeSelect></Field>
                <Field label="Titulares notificados"><NativeSelect value={f.subjects || 'no'} onChange={set('subjects')}><option value="no">No</option><option value="yes">Sí</option></NativeSelect></Field>
            </FormDialog>

            <FormDialog open={dlg === 'act'} onOpenChange={close} title="Nuevo tratamiento" submitLabel="Crear" canSubmit={!!f.name?.trim() && !!f.purpose?.trim() && !!f.categories?.trim() && !!f.subjects?.trim() && !!f.retention?.trim() && !!f.owner?.trim()}
                onSubmit={async () => { await api.post(`${BASE}/processing-activities`, { name: f.name, purpose: f.purpose, legalBasis: f.basis || 'CONTRACT', dataCategories: list(f.categories), dataSubjects: list(f.subjects), retentionPeriod: f.retention, owner: f.owner, active: true }); await acts.reload(); }}>
                <Field label="Nombre"><Input value={f.name ?? ''} maxLength={150} onChange={set('name')} /></Field>
                <Field label="Finalidad"><Input value={f.purpose ?? ''} maxLength={500} onChange={set('purpose')} /></Field>
                <Field label="Base legal"><NativeSelect value={f.basis || 'CONTRACT'} onChange={set('basis')}>{BASES.map((x) => <option key={x} value={x}>{label(x)}</option>)}</NativeSelect></Field>
                <Field label="Categorías de datos (coma)"><Input value={f.categories ?? ''} onChange={set('categories')} /></Field>
                <Field label="Titulares (coma)"><Input value={f.subjects ?? ''} onChange={set('subjects')} /></Field>
                <Field label="Retención"><Input value={f.retention ?? ''} maxLength={200} onChange={set('retention')} /></Field>
                <Field label="Responsable"><Input value={f.owner ?? ''} maxLength={100} onChange={set('owner')} /></Field>
            </FormDialog>
        </>
    );
}
