import type { ColumnDef } from '@tanstack/react-table';
import { CreditCard, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Legend, Panel, Segmented } from '@/components/glass';
import { C1, C3, PERIODS, Timeline, inRange, type Period } from '@/components/shared/dashboard-charts';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { AssignDialog, ChangePlanDialog, SuspendDialog } from '@/components/subscriptions/subscription-dialogs';
import { Actions, Muted, NameCell } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Button } from '@/components/ui/button';
import { usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import type { Organization, Page, Subscription } from '@/lib/types';

type Kind = 'assign' | 'change' | 'suspend' | 'cancel' | 'reactivate' | 'activate';
type Row = { org: Organization; subs: Subscription[]; main: Subscription | null };
type Filter = 'all' | 'with' | 'without';

const LIVE = ['TRIAL', 'ACTIVE', 'PAST_DUE'];
const FILTERS: Record<Filter, string> = { all: 'Todos los clientes', with: 'Con plan asignado', without: 'Sin plan asignado' };

/** El backend lista suscripciones solo por organización: se consultan todas (en paralelo, de a pocas) para armar la vista global. */
function useAllSubscriptions(orgs: Organization[]) {
    const [bySub, setBySub] = useState<Record<string, Subscription[]>>({});
    const [loading, setLoading] = useState(false);
    const [version, setVersion] = useState(0);
    const reload = useCallback(() => setVersion((v) => v + 1), []);
    useEffect(() => {
        if (orgs.length === 0) { setBySub({}); return; }
        let cancelled = false;
        setLoading(true);
        const out: Record<string, Subscription[]> = {};
        let next = 0;
        const worker = async () => {
            while (!cancelled) {
                const o = orgs[next++];
                if (!o) return;
                try { out[o.id] = (await api.get<Page<Subscription>>(`api/v1/platform/organizations/${o.id}/subscriptions`, { limit: 50 })).items; }
                catch { out[o.id] = []; }
            }
        };
        void Promise.all(Array.from({ length: 6 }, worker)).then(() => { if (!cancelled) { setBySub(out); setLoading(false); } });
        return () => { cancelled = true; };
    }, [orgs, version]);
    return { bySub, loading, reload };
}

export default function Subscriptions() {
    const { canWrite } = usePermissions();
    const orgs = usePagedList<Organization>('api/v1/organizations', undefined, 200);
    const { bySub, loading, reload } = useAllSubscriptions(orgs.items);
    const [period, setPeriod] = useState<Period>('30d');
    const [filter, setFilter] = useState<Filter>('all');
    const [dialog, setDialog] = useState<{ kind: Kind; sub: Subscription | null; orgId: string } | null>(null);
    const close = () => setDialog(null);
    const base = { onDone: reload };
    const sub = dialog?.sub ?? null;

    const rows = useMemo<Row[]>(() => orgs.items.map((org) => {
        const subs = bySub[org.id] ?? [];
        const main = subs.find((x) => LIVE.includes(x.status)) ?? subs.find((x) => x.status === 'SUSPENDED') ?? subs[0] ?? null;
        return { org, subs, main };
    }), [orgs.items, bySub]);
    const all = useMemo(() => rows.flatMap((r) => r.subs), [rows]);
    const shown = rows.filter((r) => filter === 'all' || (filter === 'with' ? r.main !== null : r.main === null));
    const withPlan = rows.filter((r) => r.main && LIVE.includes(r.main.status)).length;

    const act = async (path: 'cancel' | 'reactivate' | 'activate') => {
        if (!sub) return;
        await api.post(`api/v1/platform/organizations/${sub.organizationId}/subscriptions/${sub.id}/${path}`, { expectedVersion: sub.version });
        reload();
    };

    const columns = useMemo<ColumnDef<Row>[]>(() => [
        { id: 'org', header: 'Cliente', cell: ({ row }) => <NameCell title={row.original.org.name} subtitle={row.original.org.slug} /> },
        { id: 'plan', header: 'Plan', cell: ({ row }) => row.original.main
            ? <span className="inline-flex items-center gap-2"><StatusBadge value={row.original.main.status} /><Muted>{row.original.subs.filter((x) => x.status !== 'CANCELED').map((x) => x.appKey).join(', ') || row.original.main.appKey}</Muted></span>
            : <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Sin plan</span> },
        { id: 'period', header: 'Período', cell: ({ row }) => row.original.main ? <span className="whitespace-nowrap">{date(row.original.main.periodStart)} → {date(row.original.main.periodEnd)}</span> : <Muted>—</Muted>, meta: { className: 'hidden md:table-cell' } },
        { id: 'trial', header: 'Prueba hasta', cell: ({ row }) => <Muted>{date(row.original.main?.trialEnd ?? null)}</Muted>, meta: { className: 'hidden lg:table-cell' } },
        { id: 'notes', header: 'Notas', cell: ({ row }) => <Muted>{row.original.main?.cancelAtPeriodEnd ? 'Cancela al fin del período. ' : ''}{row.original.main?.pendingPlanVersionId ? 'Cambio de plan pendiente.' : ''}</Muted>, meta: { className: 'hidden xl:table-cell' } },
        ...(canWrite ? [{
            id: 'actions', header: '',
            cell: ({ row }: { row: { original: Row } }) => {
                const { org, main: s } = row.original;
                const open = (kind: Kind) => setDialog({ kind, sub: s, orgId: org.id });
                return (
                    <Actions>
                        {(!s || s.status === 'CANCELED') && <Button size="sm" onClick={() => open('assign')}><Plus />Asignar plan</Button>}
                        {s && s.status !== 'CANCELED' && s.status !== 'SUSPENDED' && <Button size="sm" variant="outline" onClick={() => open('change')}>Cambiar plan</Button>}
                        {s && ['TRIAL', 'ACTIVE', 'PAST_DUE'].includes(s.status) && <Button size="sm" variant="outline" onClick={() => open('suspend')}>Suspender</Button>}
                        {s && ['TRIAL', 'PAST_DUE'].includes(s.status) && <Button size="sm" onClick={() => open('activate')}>Activar</Button>}
                        {s?.status === 'SUSPENDED' && <Button size="sm" variant="outline" onClick={() => open('reactivate')}>Reactivar</Button>}
                        {s && s.status !== 'CANCELED' && <Button size="sm" variant="destructive" onClick={() => open('cancel')}>Cancelar</Button>}
                    </Actions>
                );
            },
        } as ColumnDef<Row>] : []),
    ], [canWrite]);

    return (
        <>
            <PageHeader
                title="Suscripciones" description="Todos los clientes y el plan que tienen asignado."
                actions={<>
                    <Segmented label="Período" value={period} options={PERIODS} onChange={setPeriod} />
                    <NativeSelect className="w-52" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Filtro">
                        {(Object.keys(FILTERS) as Filter[]).map((k) => <option key={k} value={k}>{FILTERS[k]}</option>)}
                    </NativeSelect>
                </>}
            />
            <Panel
                icon={<CreditCard className="size-4" />} title="Suscripciones en el período"
                action={<Legend items={[{ label: 'Vigentes', color: C1 }, { label: 'Otras', color: C3 }]} />}
            >
                <div className="mb-4 flex flex-wrap items-baseline gap-3">
                    <span className="text-5xl font-semibold tracking-tight tabular-nums">{inRange(all, (x) => Date.parse(x.createdAt), period).length}</span>
                    <span className="text-sm text-muted-foreground">nuevas en {period} · {withPlan} de {rows.length} clientes con plan vigente</span>
                </div>
                <Timeline items={all} at={(x) => Date.parse(x.createdAt)} split={(x) => LIVE.includes(x.status)} period={period} names={['Vigentes', 'Otras']} />
            </Panel>
            <QueryState loading={orgs.loading || loading} error={orgs.error} onRetry={orgs.reload}>
                <DataTable columns={columns} data={shown} emptyState="No hay clientes para este filtro" />
            </QueryState>

            <AssignDialog orgId={dialog?.orgId ?? ''} open={dialog?.kind === 'assign'} onOpenChange={(o) => !o && close()} {...base} />
            <ChangePlanDialog sub={sub} open={dialog?.kind === 'change'} onOpenChange={(o) => !o && close()} {...base} />
            <SuspendDialog sub={sub} open={dialog?.kind === 'suspend'} onOpenChange={(o) => !o && close()} {...base} />
            <ConfirmDialog
                open={dialog?.kind === 'cancel'} onOpenChange={(o) => !o && close()} title="Cancelar suscripción" destructive confirmLabel="Cancelar suscripción"
                description={`Se cancelará la suscripción de ${sub?.appKey}. La operación queda registrada en auditoría.`} onConfirm={() => act('cancel')}
            />
            <ConfirmDialog
                open={dialog?.kind === 'activate'} onOpenChange={(o) => !o && close()} title="Activar suscripción" confirmLabel="Activar"
                description={`La suscripción de ${sub?.appKey} pasará de prueba a activa y se podrá facturar. La operación queda registrada en auditoría.`} onConfirm={() => act('activate')}
            />
            <ConfirmDialog
                open={dialog?.kind === 'reactivate'} onOpenChange={(o) => !o && close()} title="Reactivar suscripción" confirmLabel="Reactivar"
                description={`Se reactivará la suscripción de ${sub?.appKey}.`} onConfirm={() => act('reactivate')}
            />
        </>
    );
}
