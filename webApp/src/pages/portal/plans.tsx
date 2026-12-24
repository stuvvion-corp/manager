import { Check } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api, errorMessage } from '@/lib/api';
import { PayInvoiceDrawer } from '@/components/portal/pay-invoice-drawer';
import { AutoRenewalCard } from '@/components/portal/auto-renewal-card';
import { clearIntent, isOwner, money, type Invoice, type PlanGrant, type PublishedPlan, type TenantApp } from '@/lib/portal';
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
        <div className="space-y-6">
            <div className="space-y-3">
                <Link to="/portal" className="text-sm text-muted-foreground hover:text-foreground">← {t('backToApps')}</Link>
                <PageHeader title={t('plansFor', { app: app?.name ?? appKey })} description={t('plansHint')} />
            </div>
            {done && <Alert>{t('planChanged')}</Alert>}
            {payError && <Alert variant="destructive">{payError}</Alert>}
            <QueryState loading={apps.loading || plans.loading} error={apps.error ?? plans.error} onRetry={() => { apps.reload(); plans.reload(); }}>
                {sub && (
                    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
                        <div className="space-y-1">
                            <p className="text-xs text-muted-foreground">{t('currentPlan')}</p>
                            <p className="flex items-center gap-2 text-lg font-semibold">{current?.name ?? '—'} <StatusBadge value={sub.status} /></p>
                            {sub.periodEnd && <p className="text-sm text-muted-foreground">{t('periodEnd')}: {new Date(sub.periodEnd).toLocaleDateString()}</p>}
                            {pending && <p className="text-sm text-warning">{t('scheduledChange', { name: pending.name, date: sub.periodEnd ? new Date(sub.periodEnd).toLocaleDateString() : '—' })}</p>}
                        </div>
                        {current && <p className="text-right text-2xl font-semibold">{priceOf(current)}<span className="text-sm font-normal text-muted-foreground"> {periodOf(current)}</span></p>}
                    </section>
                )}
                {sub && canChange && profile && <AutoRenewalCard key={renewalSeq} organizationId={profile.organizationId} appKey={appKey} periodEnd={sub.periodEnd ?? null} />}
                {!canChange && <Alert>{t('onlyOwnerChanges')}</Alert>}
                {items.length === 0 && <p className="text-sm text-muted-foreground">{t('plansEmpty')}</p>}
                {hasYear && hasMonth && (
                    <div className="inline-flex rounded-lg bg-muted p-1" role="tablist">
                        {(['MONTH', 'YEAR'] as const).map((k) => (
                            <button key={k} role="tab" aria-selected={active === k} onClick={() => setPeriod(k)}
                                className={cn('rounded-md px-4 py-1.5 text-sm font-medium transition-colors', active === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                                {k === 'MONTH' ? t('monthly') : t('yearly')}
                            </button>
                        ))}
                    </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {visible.map((p) => {
                        const isCurrent = p.versionId === current?.versionId;
                        return (
                            <article key={p.versionId} className={cn('flex flex-col gap-4 rounded-xl border bg-card p-5', isCurrent ? 'border-primary ring-1 ring-primary' : 'border-border')}>
                                <div className="flex items-start justify-between gap-2">
                                    <p className="font-semibold">{p.name}</p>
                                    {isCurrent && <Badge variant="outline">{t('currentPlan')}</Badge>}
                                </div>
                                <p className="text-3xl font-semibold">{priceOf(p)}<span className="text-sm font-normal text-muted-foreground"> {periodOf(p)}</span></p>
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
                        <div className="overflow-x-auto rounded-xl border border-border bg-card">
                            <table className="w-full min-w-[40rem] text-sm">
                                <thead>
                                    <tr className="border-b border-border bg-muted/40 text-left">
                                        <th className="px-4 py-3 font-medium text-muted-foreground">{t('featureCol')}</th>
                                        {visible.map((p) => <th key={p.versionId} className="px-4 py-3 font-semibold">{p.name}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {keys.map((k) => (
                                        <tr key={k} className="border-b border-border last:border-0">
                                            <td className="px-4 py-2.5 text-muted-foreground">{labelOf(k)}</td>
                                            {visible.map((p) => <td key={p.versionId} className="px-4 py-2.5">{valueOf((grants[p.planId] ?? []).find((g) => g.key === k))}</td>)}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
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
        </div>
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

/** Entry of "Plans": one row per app with its ACTIVE plan (name, price, renewal) and a clear action; apps without a plan offer to contract one. */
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

    return (
        <div className="space-y-6">
            <PageHeader title={t('plansTitle')} description={t('subscriptionsHint')} />
            <QueryState loading={loading} error={error} onRetry={reload}>
                <section className="space-y-3">
                    <h2 className="text-lg font-semibold">{t('activeSubscriptions')}</h2>
                    {contracted.length === 0 && <p className="text-sm text-muted-foreground">{t('noSubscriptions')}</p>}
                    <ul className="space-y-3">
                        {contracted.map((a) => {
                            const sub = a.subscription!;
                            const plan = (plans[a.appKey] ?? []).find((p) => p.versionId === sub.planVersionId);
                            const next = (plans[a.appKey] ?? []).find((p) => p.versionId === sub.pendingPlanVersionId);
                            return (
                                <li key={a.appKey} className="grid items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 sm:p-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-base font-bold uppercase text-primary-foreground">{a.name.slice(0, 1)}</span>
                                        <div className="min-w-0"><p className="line-clamp-2 font-semibold" title={a.name}>{a.name}</p><StatusBadge value={sub.status} /></div>
                                    </div>
                                    <div className="space-y-1 text-sm">
                                        <p className="text-xs text-muted-foreground">{t('currentPlan')}</p>
                                        <p className="font-medium">{plan?.name ?? '—'}</p>
                                        {plan && <p className="text-muted-foreground">{priceOf(plan)} {periodOf(plan)}</p>}
                                    </div>
                                    <div className="space-y-1 text-sm">
                                        <p className="text-xs text-muted-foreground">{t('periodEnd')}</p>
                                        <p className="font-medium">{sub.periodEnd ? new Date(sub.periodEnd).toLocaleDateString() : '—'}</p>
                                        {next && <p className="text-xs text-warning">{t('scheduledChange', { name: next.name, date: sub.periodEnd ? new Date(sub.periodEnd).toLocaleDateString() : '—' })}</p>}
                                        {sub.cancelAtPeriodEnd && <p className="text-xs text-warning">{t('cancelAtPeriodEnd')}</p>}
                                    </div>
                                    <div className="flex md:justify-end"><Button variant="outline" className="min-w-32" asChild><Link to={`/portal/plans?app=${a.appKey}`}>{t('changePlan')}</Link></Button></div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
                {others.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold">{t('availableApps')}</h2>
                        <ul className="space-y-3">
                            {others.map((a) => (
                                <li key={a.appKey} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card p-4 sm:p-5">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-base font-bold uppercase text-muted-foreground">{a.name.slice(0, 1)}</span>
                                        <div className="min-w-0"><p className="font-semibold" title={a.name}>{a.name}</p><p className="text-xs text-muted-foreground">{t('notContracted')}</p></div>
                                    </div>
                                    <Button asChild><Link to={`/portal/plans?app=${a.appKey}`}>{t('viewPlans')}</Link></Button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </QueryState>
        </div>
    );
}
