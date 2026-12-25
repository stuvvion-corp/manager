import { ArrowUpRight, Package, Receipt, UserRound } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Panel } from '@/components/glass';
import { AppCell, splitAppName } from '@/components/portal/app-cell';
import { PortalStatus } from '@/components/portal/portal-status';
import { roleLabel } from '@/components/portal/role-badge';
import { Kpi, Metrics, Pill } from '@/components/shared/dashboard-parts';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api, errorMessage } from '@/lib/api';
import { grantsAccess, isOwner, money, safeNavigate, shortDate, totalsByCurrency, type Invoice, type TenantApp, type TenantMember } from '@/lib/portal';
import { cn } from '@/lib/utils';

const APP_ROW = 'md:grid-cols-[minmax(0,1fr)_9rem_9rem_17rem]';
const INVOICE_ROW = 'grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,1fr)_8rem_8rem]';

/** Portal home, laid out like the staff dashboard: key figures, the apps I can open, latest invoices and my account. */
export default function PortalApps() {
    const { profile, profileLoading, profileError, reloadProfile } = usePortal();
    const owner = isOwner(profile);
    const org = profile?.organizationId ?? null;
    const { data, loading, error, reload } = useApi<TenantApp[]>('/api/v1/tenant/apps');
    const members = useApi<TenantMember[]>(owner ? '/api/v1/tenant/members' : null);
    const invoices = useApi<{ items: Invoice[]; nextCursor?: string | null }>(org ? `/api/v1/organizations/${org}/invoices` : null, { limit: 50 });
    const [busy, setBusy] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);

    const launch = async (appKey: string) => {
        if (busy) return;
        setBusy(appKey); setFailure(null);
        try { const r = await api.post<{ launchUrl: string }>(`/api/v1/tenant/apps/${appKey}/launch`, {}); safeNavigate(r.launchUrl, true); }
        catch (e) { setFailure(errorMessage(e)); }
        finally { setBusy(null); }
    };

    const apps = data ?? [];
    // What people open most sits on top: apps that open, then the other contracted ones, then alphabetical.
    const rank = (a: TenantApp) => (a.launchable ? 2 : a.subscription ? 1 : 0);
    const sorted = [...apps].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
    const active = apps.filter((a) => grantsAccess(a.subscription));
    const next = active.filter((a) => a.subscription?.periodEnd).sort((a, b) => Date.parse(a.subscription!.periodEnd!) - Date.parse(b.subscription!.periodEnd!))[0];
    const invited = (members.data ?? []).filter((m) => m.invitationPending).length;
    const bills = invoices.data?.items ?? [];
    const unpaid = bills.filter((i) => i.status === 'ISSUED');
    const figure = (q: { loading: boolean; error: string | null }, value: string | number) => (q.loading ? '…' : q.error ? '—' : value);

    return (
        <>
            <PageHeader title={t('portalHome')} description={profile ? t('homeHint', { org: profile.organizationName }) : undefined} />
            {profileError && <QueryState loading={false} error={profileError} onRetry={reloadProfile}>{null}</QueryState>}

            <div className={cn('grid gap-4 sm:grid-cols-2', owner ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
                <Kpi label={t('kpiActiveApps')} value={figure({ loading, error }, active.length)} sub={error ?? t('kpiOfAvailable', { n: apps.length })} to="/portal/plans" />
                {owner && (
                    <Kpi label={t('portalUsers')} value={figure(members, members.data?.length ?? 0)}
                        sub={members.error ?? (invited > 0 ? t('kpiPendingInvites', { n: invited }) : t('kpiCanSignIn'))} to="/portal/team" />
                )}
                <Kpi label={t('kpiNextRenewal')} value={figure({ loading, error }, shortDate(next?.subscription?.periodEnd))} sub={error ?? (next ? splitAppName(next.name).title : t('kpiNoRenewal'))} to="/portal/plans" />
                <Kpi label={t('kpiPendingInvoices')} value={figure({ loading: profileLoading || invoices.loading, error: invoices.error }, `${unpaid.length}${invoices.data?.nextCursor ? '+' : ''}`)}
                    sub={invoices.error ?? (unpaid.length > 0 ? t('kpiToPay', { total: totalsByCurrency(unpaid) }) : t('kpiAllPaid'))}
                    chip={unpaid.length > 0 && <Pill tone="warn">{t('due')}</Pill>} to="/portal/billing" />
            </div>

            <Panel icon={<Package className="size-4" />} title={t('myApps')} action={<PanelLink to="/portal/plans">{t('portalPlans')}</PanelLink>}>
                {failure && <Alert variant="destructive" role="alert" className="mb-3">{failure}</Alert>}
                <QueryState loading={loading} error={error} onRetry={reload}>
                    {apps.length === 0 ? <Empty>{t('appsEmpty')}</Empty> : (
                        <div className="space-y-1.5">
                            <div className={cn('glass-inset hidden gap-3 rounded-xl px-4 py-2 text-[11px] uppercase tracking-wide text-muted-foreground md:grid', APP_ROW)}>
                                <span>{t('colApp')}</span><span>{t('status')}</span><span>{t('periodEnd')}</span><span />
                            </div>
                            {sorted.map((app) => {
                                const status = app.subscription ? <PortalStatus value={app.subscription.status} /> : <span className="text-xs text-muted-foreground">{t('notContracted')}</span>;
                                return (
                                    <div key={app.appKey} className={cn('glass-inset grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-4 py-3', APP_ROW)}>
                                        <AppCell name={app.name} active={app.launchable} extra={status} />
                                        <div className="hidden md:block">{status}</div>
                                        <div className="hidden text-sm tabular-nums md:block">
                                            {shortDate(app.subscription?.periodEnd)}
                                            {app.subscription?.cancelAtPeriodEnd && <p className="text-xs text-warning">{t('cancelAtPeriodEnd')}</p>}
                                        </div>
                                        <div className="flex flex-wrap justify-end gap-2">
                                            <AppActions app={app} emailVerified={profile?.emailVerified ?? true} busy={busy} onLaunch={launch} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </QueryState>
            </Panel>

            <div className="grid items-start gap-4 lg:grid-cols-12">
                <Panel className="lg:col-span-8" icon={<Receipt className="size-4" />} title={t('recentInvoices')} action={<PanelLink to="/portal/billing">{t('viewAll')}</PanelLink>}>
                    <QueryState loading={profileLoading || invoices.loading} error={invoices.error} onRetry={invoices.reload}>
                        {bills.length === 0 ? <Empty>{t('billingEmpty')}</Empty> : (
                            <div className="space-y-1.5">
                                {bills.slice(0, 5).map((inv) => (
                                    <Link key={inv.id} to="/portal/billing" className={cn('glass-inset grid items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors hover:bg-foreground/10', INVOICE_ROW)}>
                                        <span className="font-medium">{inv.period}</span>
                                        <span className="tabular-nums">{money(inv.totalMinor, inv.currency)}</span>
                                        <span className="flex justify-end"><PortalStatus value={inv.status} /></span>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </QueryState>
                </Panel>

                <Panel className="lg:col-span-4" icon={<UserRound className="size-4" />} title={t('accountTitle')} action={<PanelLink to="/portal/account">{t('editProfile')}</PanelLink>}>
                    <QueryState loading={profileLoading} error={null}>
                        {profile && (
                            <Metrics rows={[
                                { label: t('name'), value: <Value>{profile.displayName}</Value> },
                                { label: t('email'), value: <Value>{profile.email}</Value> },
                                { label: t('role'), value: roleLabel(profile.role) },
                                { label: t('organization'), value: <Value>{profile.organizationName}</Value> },
                                { label: t('workspaceId'), value: <Value><span className="font-mono text-xs">{profile.organizationSlug}</span></Value> },
                                { label: t('emailVerified'), value: <Pill tone={profile.emailVerified ? 'ok' : 'warn'}>{profile.emailVerified ? t('yes') : t('no')}</Pill> },
                            ]} />
                        )}
                    </QueryState>
                </Panel>
            </div>
        </>
    );
}

/** What can be done with an app. A paid app that Management cannot open yet says so instead of offering a plan again. */
function AppActions({ app, emailVerified, busy, onLaunch }: { app: TenantApp; emailVerified: boolean; busy: string | null; onLaunch: (appKey: string) => void }) {
    const plans = `/portal/plans?app=${app.appKey}`;
    if (!app.subscription) return <Button size="sm" variant="outline" className="md:w-32" asChild><Link to={plans}>{t('choosePlan')}</Link></Button>;
    const open = app.launchable
        ? <Button size="sm" className="md:w-32" disabled={busy !== null} onClick={() => onLaunch(app.appKey)}>{busy === app.appKey ? t('opening') : t('open')}</Button>
        : grantsAccess(app.subscription) && (
            <span title={emailVerified ? t('accessUnavailableHint') : undefined}>
                <Button size="sm" variant="outline" className="md:w-32" disabled>{emailVerified ? t('accessUnavailable') : t('emailNotVerified')}</Button>
            </span>
        );
    // On phones there is room for one action: the plan link gives way only when there is something else to show.
    return <><Button size="sm" variant={open ? 'ghost' : 'outline'} className={open ? 'max-sm:hidden' : 'md:w-32'} asChild><Link to={plans}>{t('viewPlan')}</Link></Button>{open}</>;
}

function PanelLink({ to, children }: { to: string; children: ReactNode }) {
    return (
        <Link to={to} className="glass-inset inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-foreground/10">
            {children}<ArrowUpRight className="size-3" />
        </Link>
    );
}

function Value({ children }: { children: ReactNode }) {
    return <span className="block min-w-0 break-words text-right">{children}</span>;
}
