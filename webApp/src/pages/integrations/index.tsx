import type { ColumnDef } from '@tanstack/react-table';
import { ExternalLink, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { AppChecklist, EntitlementSelect } from '@/components/shared/pickers';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { OrgSelect } from '@/components/shared/org-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { LoadMore } from '@/components/table/load-more';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import type { Integration, IntegrationInstall, Terms } from '@/lib/types';
import { label } from '@/lib/labels';

const price = (t: Terms) => t.pricingModel === 'FREE' ? 'Gratis'
    : t.pricingModel === 'ONE_TIME' ? money(t.activationFeeMinor, t.currency)
    : t.pricingModel === 'RECURRING' ? `${money(t.recurringFeeMinor, t.currency)}/mes`
    : `${money(t.usagePriceMinor, t.currency)}/${t.usageUnit ?? 'unidad'}`;

const empty = { key: '', name: '', description: '', appKeys: '', pricingModel: 'FREE', currency: 'USD', activationFeeMinor: '0', recurringFeeMinor: '0', usageUnit: '', usagePriceMinor: '0', includedUnits: '0', entitlementKey: '' };

function Catalog() {
    const { canWrite } = usePermissions();
    const list = useApi<Integration[]>('api/v1/platform/integrations');
    const [open, setOpen] = useState(false);
    const [retire, setRetire] = useState<Integration | null>(null);
    const [f, setF] = useState(empty);
    const set = (k: keyof typeof empty) => (v: string) => setF((s) => ({ ...s, [k]: v }));
    const n = (v: string) => Number(v) || 0;

    const columns = useMemo<ColumnDef<Integration>[]>(() => [
        { id: 'n', header: 'Integración', cell: ({ row }) => <NameCell title={row.original.name} subtitle={row.original.key} /> },
        { id: 'a', header: 'Apps', cell: ({ row }) => <Muted>{row.original.appKeys.join(', ')}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'p', header: 'Precio', cell: ({ row }) => price(row.original.terms) },
        { id: 's', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        ...(canWrite ? [{ id: 'x', header: '', cell: ({ row }: { row: { original: Integration } }) => row.original.status === 'ACTIVE' ? <Actions><Button size="sm" variant="outline" onClick={() => setRetire(row.original)}>Retirar</Button></Actions> : null } as ColumnDef<Integration>] : []),
    ], [canWrite]);

    return (
        <>
            {canWrite && <div className="flex justify-end"><Button onClick={() => setOpen(true)}><Plus />Nueva integración</Button></div>}
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.data ?? []} emptyState="Sin integraciones en el catálogo" />
            </QueryState>
            <FormDialog open={open} onOpenChange={setOpen} title="Nueva integración" submitLabel="Crear" canSubmit={!!f.key && !!f.name && !!f.appKeys.trim()}
                onSubmit={async () => {
                    await api.post('api/v1/platform/integrations', {
                        key: f.key, name: f.name, description: f.description || null, appKeys: f.appKeys.split(',').map((s) => s.trim()).filter(Boolean),
                        pricingModel: f.pricingModel, currency: f.currency, activationFeeMinor: n(f.activationFeeMinor), recurringFeeMinor: n(f.recurringFeeMinor),
                        usageUnit: f.usageUnit || null, usagePriceMinor: n(f.usagePriceMinor), includedUnits: n(f.includedUnits), entitlementKey: f.entitlementKey || null,
                    });
                    await list.reload(); setF(empty);
                }}>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Clave"><Input value={f.key} onChange={(e) => set('key')(e.target.value)} /></Field>
                    <Field label="Nombre"><Input value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
                </div>
                <Field label="Descripción"><Textarea value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
                <Field label="Aplicaciones compatibles"><AppChecklist value={f.appKeys.split(',').map((s) => s.trim()).filter(Boolean)} onChange={(k) => set('appKeys')(k.join(','))} /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Modelo"><NativeSelect value={f.pricingModel} onChange={(e) => set('pricingModel')(e.target.value)}>{['FREE', 'ONE_TIME', 'RECURRING', 'USAGE'].map((m) => <option key={m} value={m}>{label(m)}</option>)}</NativeSelect></Field>
                    <Field label="Moneda"><Input value={f.currency} onChange={(e) => set('currency')(e.target.value.toUpperCase())} maxLength={3} /></Field>
                    <Field label="Activación (centavos)"><Input type="number" value={f.activationFeeMinor} onChange={(e) => set('activationFeeMinor')(e.target.value)} /></Field>
                    <Field label="Recurrente (centavos)"><Input type="number" value={f.recurringFeeMinor} onChange={(e) => set('recurringFeeMinor')(e.target.value)} /></Field>
                    <Field label="Unidad de uso"><Input value={f.usageUnit} onChange={(e) => set('usageUnit')(e.target.value)} /></Field>
                    <Field label="Precio por unidad (centavos)"><Input type="number" value={f.usagePriceMinor} onChange={(e) => set('usagePriceMinor')(e.target.value)} /></Field>
                    <Field label="Unidades incluidas"><Input type="number" value={f.includedUnits} onChange={(e) => set('includedUnits')(e.target.value)} /></Field>
                    <Field label="Entitlement"><EntitlementSelect value={f.entitlementKey} onChange={set('entitlementKey')} /></Field>
                </div>
            </FormDialog>
            <ConfirmDialog open={retire !== null} onOpenChange={(o) => !o && setRetire(null)} title="Retirar integración" confirmLabel="Retirar" destructive
                description={`«${retire?.name}» dejará de estar disponible para nuevas instalaciones.`}
                onConfirm={async () => { if (!retire) return; await api.post(`api/v1/platform/integrations/${retire.key}/retire`, { expectedVersion: retire.version }); await list.reload(); }} />
        </>
    );
}

type Act = { kind: 'confirm' | 'reject' | 'disable'; i: IntegrationInstall } | null;

function Installs() {
    const { canWrite, canBilling } = usePermissions();
    const [orgId, setOrgId] = useState('');
    const [status, setStatus] = useState('');
    const list = usePagedList<IntegrationInstall>('api/v1/platform/integration-installs', { organizationId: orgId, status });
    const [act, setAct] = useState<Act>(null);
    const [ref, setRef] = useState('');
    const post = (path: string, body: object) => async () => { await api.post(`api/v1/platform/integration-installs/${act!.i.id}/${path}`, body); await list.reload(); };

    const columns = useMemo<ColumnDef<IntegrationInstall>[]>(() => [
        { id: 'a', header: 'Instalación', cell: ({ row }) => <NameCell title={row.original.appKey} subtitle={row.original.organizationId} /> },
        { id: 't', header: 'Términos', cell: ({ row }) => price(row.original.terms) },
        { id: 's', header: 'Estado', cell: ({ row }) => <StatusBadge value={row.original.status} /> },
        { id: 'c', header: 'Solicitada', cell: ({ row }) => <Muted>{dateTime(row.original.createdAt)}</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'x', header: '', cell: ({ row }) => {
            const i = row.original;
            return <Actions>
                {i.checkoutUrl && <Button asChild size="sm" variant="ghost"><a href={i.checkoutUrl} target="_blank" rel="noreferrer"><ExternalLink />Pago</a></Button>}
                {canBilling && i.status === 'PENDING_PAYMENT' && <Button size="sm" onClick={() => { setRef(''); setAct({ kind: 'confirm', i }); }}>Confirmar pago</Button>}
                {canWrite && (i.status === 'REQUESTED' || i.status === 'PENDING_PAYMENT') && <Button size="sm" variant="outline" onClick={() => setAct({ kind: 'reject', i })}>Rechazar</Button>}
                {canWrite && i.status === 'ACTIVE' && <Button size="sm" variant="outline" onClick={() => setAct({ kind: 'disable', i })}>Deshabilitar</Button>}
            </Actions>;
        } },
    ], [canWrite, canBilling]);

    return (
        <>
            <div className="flex flex-wrap justify-end gap-2">
                <OrgSelect className="w-56" value={orgId} onChange={setOrgId} allowAll />
                <NativeSelect className="w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado">
                    <option value="">Todos</option>{['REQUESTED', 'PENDING_PAYMENT', 'ACTIVE', 'DISABLED', 'REJECTED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                </NativeSelect>
            </div>
            <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
                <DataTable columns={columns} data={list.items} emptyState="Sin instalaciones" />
                <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
            </QueryState>
            <FormDialog open={act?.kind === 'confirm'} onOpenChange={(o) => !o && setAct(null)} title="Confirmar pago manual" submitLabel="Confirmar" canSubmit={ref.trim().length >= 3}
                onSubmit={() => post('confirm-payment', { reference: ref, expectedVersion: act!.i.version })()}>
                <Field label="Referencia del pago"><Input value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
            </FormDialog>
            <ConfirmDialog open={act?.kind === 'reject' || act?.kind === 'disable'} onOpenChange={(o) => !o && setAct(null)} destructive
                title={act?.kind === 'reject' ? 'Rechazar instalación' : 'Deshabilitar instalación'} confirmLabel={act?.kind === 'reject' ? 'Rechazar' : 'Deshabilitar'}
                description="La operación queda registrada en auditoría." onConfirm={() => post(act!.kind === 'reject' ? 'reject' : 'disable', { expectedVersion: act!.i.version })()} />
        </>
    );
}

export default function Integrations() {
    const [tab, setTab] = useState('catalog');
    return (
        <>
            <PageHeader title="Integraciones" description="Catálogo de integraciones e instalaciones por cliente." />
            <Tabs value={tab} onValueChange={setTab}>
                <TabsList><TabsTrigger value="catalog">Catálogo</TabsTrigger><TabsTrigger value="installs">Instalaciones</TabsTrigger></TabsList>
            </Tabs>
            {tab === 'catalog' ? <Catalog /> : <Installs />}
        </>
    );
}
