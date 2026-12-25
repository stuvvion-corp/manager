import type { ColumnDef } from '@tanstack/react-table';
import { Check, CreditCard } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Panel, Segmented } from '@/components/glass';
import { AppCell, splitAppName } from '@/components/portal/app-cell';
import { PortalStatus } from '@/components/portal/portal-status';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api, errorMessage } from '@/lib/api';
import { PayInvoiceDrawer } from '@/components/portal/pay-invoice-drawer';
import { AutoRenewalCard } from '@/components/portal/auto-renewal-card';
import { clearIntent, isOwner, money, shortDate, type Invoice, type PlanGrant, type PublishedPlan, type TenantApp } from '@/lib/portal';
import { cn } from '@/lib/utils';

type Period = 'MONTH' | 'YEAR';

const priceOf = (p: PublishedPlan) => (p.price.amountMinor === 0 ? t('free') : money(p.price.amountMinor, p.price.currency));
const periodOf = (p: PublishedPlan) => (p.price.amountMinor === 0 || !p.price.period ? '' : p.price.period === 'YEAR' ? t('perYear') : t('perMonth'));
const labelOf = (key: string) => { const s = key.replace(/[._-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
const valueOf = (g: PlanGrant | undefined) => {
    if (!g) return '—';
    if (g.type === 'BOOLEAN') return g.boolValue ? '✓' : '—';
    return g.intValue == null ? '—' : g.intValue.toLocaleString();
};

/** Plans of ONE app (like an admin-center "Subscriptions" screen): current plan, monthly/yearly switch, cards, comparison table and a confirm step. */
export default function PortalPlans() {
    const [params] = useSearchParams();
    const { profile } = usePortal();
    const apps = useApi<TenantApp[]>('/api/v1/tenant/apps');
    const appKey = params.get('app');
    const app = (apps.data ?? []).find((a) => a.appKey === appKey) ?? null;
    const plans = useApi<{ items: PublishedPlan[] }>(appKey ? '/api/v1/plans' : null, { app: appKey, limit: 50 });
    const items = plans.data?.items ?? [];
    const sub = app?.subscription ?? null;
    const current = items.find((p) => p.versionId === sub?.planVersionId) ?? null;
    const pending = items.find((p) => p.versionId === sub?.pendingPlanVersionId) ?? null;

    // Grants (features) per plan: the list endpoint does not carry them, the detail one does.
    const [grants, setGrants] = useState<Record<string, PlanGrant[]>>({});
    useEffect(() => {
        let live = true;
        void Promise.allSettled(items.map((p) => api.get<PublishedPlan>(`/api/v1/plans/${p.planId}`))).then((rs) => {
            if (!live) return;
            const m: Record<string, PlanGrant[]> = {};
            rs.forEach((r, i) => { if (r.status === 'fulfilled') m[items[i].planId] = r.value.grants ?? []; });
            setGrants(m);
        });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [plans.data]);

    const hasYear = items.some((p) => p.price.period === 'YEAR');
    const hasMonth = items.some((p) => p.price.period !== 'YEAR');
    const [period, setPeriod] = useState<Period | null>(null);
    const active: Period = period ?? (current?.price.period === 'YEAR' ? 'YEAR' : hasMonth ? 'MONTH' : 'YEAR');
    // Free plans belong to both tabs: they have no billing period.
    const visible = items.filter((p) => p.price.amountMinor === 0 || (active === 'YEAR' ? p.price.period === 'YEAR' : p.price.period !== 'YEAR'))
        .sort((a, b) => a.price.amountMinor - b.price.amountMinor);

    const keys = useMemo(() => {
        const set = new Set<string>();
        visible.forEach((p) => (grants[p.planId] ?? []).forEach((g) => set.add(g.key)));
        return [...set].sort();
    }, [visible, grants]);

    const [pick, setPick] = useState<PublishedPlan | null>(null);
    const [done, setDone] = useState(false);
    const canChange = isOwner(profile);
    const [paying, setPaying] = useState<Invoice | null>(null);
    const [renewalSeq, setRenewalSeq] = useState(0);
    const [payError, setPayError] = useState<string | null>(null);

    // Plan chosen on the public site: once the plans are loaded, open its contract step (only for a first contract).
    const wanted = params.get('plan');
    const [intentUsed, setIntentUsed] = useState(false);
    useEffect(() => {
        if (intentUsed || !wanted || !canChange || apps.loading || plans.loading || sub) return;
        const hit = items.find((p) => p.planKey === wanted);
        if (hit) setPick(hit);
        setIntentUsed(true);
        clearIntent();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wanted, items.length, apps.loading, plans.loading, sub, canChange]);

    // A paid first contract starts PENDING_PAYMENT: get its first invoice and open the card drawer.
    const startPayment = async (to: PublishedPlan) => {
        setPayError(null);
        try {
            const r = await api.post<{ invoiceId: string; totalMinor: number; currency: string; period: string }>(`/api/v1/organizations/${profile?.organizationId}/apps/${appKey}/first-payment-invoice`, {});
            setPaying({ id: r.invoiceId, organizationId: profile?.organizationId ?? '', period: r.period, status: 'ISSUED', currency: r.currency, totalMinor: r.totalMinor });
        } catch (e) { setPayError(errorMessage(e)); }
        void to;
    };

    if (!appKey) return <SubscriptionsOverview apps={apps.data ?? []} loading={apps.loading} error={apps.error} reload={apps.reload} />;

    return (
        <>
            <PageHeader title={t('plansFor', { app: app ? splitAppName(app.name).title : appKey })} description={t('plansHint')}
                actions={<>
                    {hasYear && hasMonth && <Segmented label={t('plansTitle')} value={active} options={['MONTH', 'YEAR'] as const} onChange={setPeriod} format={(k) => (k === 'MONTH' ? t('monthly') : t('yearly'))} />}
                    <Button variant="outline" asChild><Link to="/portal">{t('backToApps')}</Link></Button>
                </>} />
            {done && <Alert>{t('planChanged')}</Alert>}
            {payError && <Alert variant="destructive">{payError}</Alert>}
            <QueryState loading={apps.loading || plans.loading} error={apps.error ?? plans.error} onRetry={() => { apps.reload(); plans.reload(); }}>
                {sub && (
                    <Panel icon={<CreditCard className="size-4" />} title={t('currentPlan')} action={<PortalStatus value={sub.status} />}>
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <div className="min-w-0 space-y-1">
                                <p className="text-2xl font-semibold tracking-tight">{current?.name ?? '—'}</p>
                                {sub.periodEnd && <p className="text-sm text-muted-foreground">{t('periodEnd')}: {shortDate(sub.periodEnd)}</p>}
                                {pending && <p className="text-sm text-warning">{t('scheduledChange', { name: pending.name, date: shortDate(sub.periodEnd) })}</p>}
                            </div>
                            {current && <p className="text-3xl font-semibold tracking-tight tabular-nums">{priceOf(current)}<span className="text-sm font-normal text-muted-foreground"> {periodOf(current)}</span></p>}
                        </div>
                    </Panel>
                )}
                {sub && canChange && profile && <AutoRenewalCard key={renewalSeq} organizationId={profile.organizationId} appKey={appKey} periodEnd={sub.periodEnd ?? null} />}
                {!canChange && <Alert>{t('onlyOwnerChanges')}</Alert>}
                {items.length === 0 && <p className="text-sm text-muted-foreground">{t('plansEmpty')}</p>}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {visible.map((p) => {
                        const isCurrent = p.versionId === current?.versionId;
                        return (
                            <article key={p.versionId} className={cn('glass flex flex-col gap-4 p-5', isCurrent && 'ring-1 ring-primary')}>
                                <div className="flex items-start justify-between gap-2">
                                    <p className="font-semibold">{p.name}</p>
                                    {isCurrent && <Badge variant="outline">{t('currentPlan')}</Badge>}
                                </div>
                                <p className="text-3xl font-semibold tracking-tight tabular-nums">{priceOf(p)}<span className="text-sm font-normal text-muted-foreground"> {periodOf(p)}</span></p>
                                <Button variant={isCurrent ? 'outline' : 'default'} disabled={isCurrent || !canChange} onClick={() => { setDone(false); setPick(p); }}>
                                    {isCurrent ? t('currentPlan') : sub ? t('switchToPlan') : t('chooseThisPlan')}
                                </Button>
                                <ul className="space-y-1.5 text-sm">
                                    {(grants[p.planId] ?? []).slice(0, 6).map((g) => (
                                        <li key={g.key} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span>{labelOf(g.key)}{g.type !== 'BOOLEAN' && g.intValue != null ? `: ${g.intValue.toLocaleString()}` : ''}</span></li>
                                    ))}
                                </ul>
                            </article>
                        );
                    })}
                </div>
                {keys.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold">{t('comparePlans')}</h2>
                        <div className="glass-table">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="px-4">{t('featureCol')}</TableHead>
                                        {visible.map((p) => <TableHead key={p.versionId} className="px-4">{p.name}</TableHead>)}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {keys.map((k) => (
                                        <TableRow key={k}>
                                            <TableCell className="px-4 py-2.5 text-muted-foreground">{labelOf(k)}</TableCell>
                                            {visible.map((p) => <TableCell key={p.versionId} className="px-4 py-2.5 tabular-nums">{valueOf((grants[p.planId] ?? []).find((g) => g.key === k))}</TableCell>)}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </section>
                )}
            </QueryState>
            {pick && (
                <ChangePlanDialog
                    from={current} to={pick} grants={grants} periodEnd={sub?.periodEnd ?? null} hasSubscription={!!sub} appKey={appKey}
                    onClose={() => setPick(null)} onDone={() => { const first = !sub; setDone(true); apps.reload(); plans.reload(); if (first && pick.price.amountMinor > 0) void startPayment(pick); }}
                />
            )}
            <PayInvoiceDrawer invoice={paying} userId={profile?.organizationId ?? ''} email={profile?.email ?? ''} onClose={() => setPaying(null)} onPaid={() => { apps.reload(); plans.reload(); setRenewalSeq((n) => n + 1); }} />
        </>
    );
}

function ChangePlanDialog({ from, to, grants, periodEnd, hasSubscription, appKey, onClose, onDone }: {
    from: PublishedPlan | null; to: PublishedPlan; grants: Record<string, PlanGrant[]>; periodEnd: string | null; hasSubscription: boolean; appKey: string;
    onClose: () => void; onDone: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // A paid subscription changes at the end of the period (no proration); a free one or a first contract applies now.
    const immediately = !hasSubscription || !from || from.price.amountMinor === 0 || !periodEnd;
    const a = new Map((from ? grants[from.planId] ?? [] : []).map((g) => [g.key, g]));
    const b = new Map((grants[to.planId] ?? []).map((g) => [g.key, g]));
    const diffs = [...new Set([...a.keys(), ...b.keys()])].filter((k) => valueOf(a.get(k)) !== valueOf(b.get(k))).sort();

    const run = async () => {
        if (busy) return;
        setBusy(true); setError(null);
        try {
            if (hasSubscription) await api.post(`/api/v1/tenant/apps/${appKey}/change-plan`, { planVersionId: to.versionId, immediately });
            else await api.post(`/api/v1/tenant/apps/${appKey}/subscribe`, { planVersionId: to.versionId });
            onDone(); onClose();
        } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{hasSubscription ? t('changePlanTitle') : t('confirmPlan')}</DialogTitle>
                    <DialogDescription>
                        {hasSubscription && from ? t('changePlanBody', { from: from.name, to: to.name }) : t('confirmPlanBody', { name: to.name, price: priceOf(to) })}
                    </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-3 text-sm">
                    {from && <div className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">{t('currentPlan')}</p><p className="font-semibold">{from.name}</p><p>{priceOf(from)} {periodOf(from)}</p></div>}
                    <div className={cn('rounded-lg border border-primary p-3', !from && 'col-span-2')}><p className="text-xs text-muted-foreground">{to.name}</p><p className="text-lg font-semibold">{priceOf(to)} <span className="text-sm font-normal text-muted-foreground">{periodOf(to)}</span></p></div>
                </div>
                {hasSubscription && (
                    <div className="space-y-2 text-sm">
                        <p className="font-medium">{t('whatChanges')}</p>
                        {diffs.length === 0 ? <p className="text-muted-foreground">{t('noDifferences')}</p> : (
                            <ul className="space-y-1">{diffs.map((k) => <li key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{labelOf(k)}</span><span>{valueOf(a.get(k))} → <strong>{valueOf(b.get(k))}</strong></span></li>)}</ul>
                        )}
                        <p className="text-muted-foreground">{immediately ? t('changeNowHint') : periodEnd ? t('changeAtPeriodEnd', { date: new Date(periodEnd).toLocaleDateString() }) : t('changeAtPeriodEndNoDate')}</p>
                    </div>
                )}
                {error && <Alert variant="destructive">{error}</Alert>}
                <DialogFooter>
                    <Button variant="outline" disabled={busy} onClick={onClose}>{t('cancel')}</Button>
                    <Button disabled={busy} onClick={run}>{busy ? '…' : hasSubscription ? t('changePlan') : t('contract')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Entry of "Plans": table of contracted apps (plan, price, renewal) and, below, a card for each app without a plan. */
function SubscriptionsOverview({ apps, loading, error, reload }: { apps: TenantApp[]; loading: boolean; error: string | null; reload: () => void }) {
    const contracted = apps.filter((a) => a.subscription);
    const others = apps.filter((a) => !a.subscription);
    const [plans, setPlans] = useState<Record<string, PublishedPlan[]>>({});
    useEffect(() => {
        let live = true;
        void Promise.allSettled(contracted.map((a) => api.get<{ items: PublishedPlan[] }>('/api/v1/plans', { app: a.appKey, limit: 50 }))).then((rs) => {
            if (!live) return;
            const m: Record<string, PublishedPlan[]> = {};
            rs.forEach((r, i) => { if (r.status === 'fulfilled') m[contracted[i].appKey] = r.value.items; });
            setPlans(m);
        });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apps]);
    const planOf = (a: TenantApp, versionId?: string | null) => (plans[a.appKey] ?? []).find((p) => p.versionId === versionId);

    const columns: ColumnDef<TenantApp>[] = [
        { id: 'app', header: t('colApp'), cell: ({ row: { original: a } }) => <AppCell name={a.name} active extra={<span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><PortalStatus value={a.subscription!.status} />{planOf(a, a.subscription!.planVersionId)?.name}</span>} /> },
        {
            id: 'plan', header: t('currentPlan'), meta: { className: 'hidden md:table-cell' },
            cell: ({ row: { original: a } }) => {
                const plan = planOf(a, a.subscription!.planVersionId);
                return <div><p className="font-medium">{plan?.name ?? '—'}</p>{plan && <p className="text-xs text-muted-foreground">{priceOf(plan)} {periodOf(plan)}</p>}</div>;
            },
        },
        { id: 'status', header: t('status'), cell: ({ row }) => <PortalStatus value={row.original.subscription!.status} />, meta: { className: 'hidden md:table-cell' } },
        {
            id: 'end', header: t('periodEnd'), meta: { className: 'hidden md:table-cell' },
            cell: ({ row: { original: a } }) => {
                const sub = a.subscription!;
                const next = planOf(a, sub.pendingPlanVersionId);
                return (
                    <div>
                        <Muted>{shortDate(sub.periodEnd)}</Muted>
                        {next && <p className="text-xs whitespace-normal text-warning">{t('scheduledChange', { name: next.name, date: shortDate(sub.periodEnd) })}</p>}
                        {sub.cancelAtPeriodEnd && <p className="text-xs text-warning">{t('cancelAtPeriodEnd')}</p>}
                    </div>
                );
            },
        },
        { id: 'actions', header: '', cell: ({ row }) => <Actions><Button size="sm" variant="outline" asChild><Link to={`/portal/plans?app=${row.original.appKey}`}>{t('changePlan')}</Link></Button></Actions> },
    ];

    return (
        <>
            <PageHeader title={t('plansTitle')} description={t('subscriptionsHint')} />
            <QueryState loading={loading} error={error} onRetry={reload}>
                <section className="space-y-3">
                    <h2 className="text-lg font-semibold">{t('activeSubscriptions')}</h2>
                    <DataTable columns={columns} data={contracted} emptyState={t('noSubscriptions')} />
                </section>
                {others.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold">{t('availableApps')}</h2>
                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {others.map((a) => (
                                <div key={a.appKey} className="glass flex flex-col justify-between gap-4 p-5">
                                    <AppCell name={a.name} active={false} />
                                    <Button variant="outline" asChild><Link to={`/portal/plans?app=${a.appKey}`}>{t('viewPlans')}</Link></Button>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </QueryState>
        </>
    );
}
