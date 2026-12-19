import { ChevronRight, LayoutGrid, Mail, Receipt, ShieldCheck, UserRound, Users } from 'lucide-react';
import { useState } from 'react';
import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { QueryState } from '@/components/shared/query-state';
import { RoleBadge } from '@/components/portal/role-badge';
import { StatusBadge } from '@/components/shared/status-badge';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { t, type Key } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api, errorMessage } from '@/lib/api';
import { isOwner, safeNavigate, type TenantApp } from '@/lib/portal';
import { cn } from '@/lib/utils';

/** Portal home: who I am + my organization, the apps I can open, and shortcuts to administration. */
export default function PortalApps() {
    const { profile, profileLoading, profileError, reloadProfile } = usePortal();
    const { data, loading, error, reload } = useApi<TenantApp[]>('/api/v1/tenant/apps');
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
    const active = apps.filter((a) => a.launchable).length;
    // Contracted apps first, then alphabetical: what people open most sits on top.
    const sorted = [...apps].sort((a, b) => Number(b.launchable) - Number(a.launchable) || a.name.localeCompare(b.name));

    return (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-6">
                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                    <QueryState loading={profileLoading} error={profileError} onRetry={reloadProfile}>
                        {profile && (
                            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                                <div className="flex min-w-0 items-start gap-4">
                                    <UserAvatar name={profile.displayName || profile.email} size="lg" />
                                    <div className="min-w-0 space-y-1.5">
                                        <p className="truncate text-lg font-semibold">{profile.displayName}</p>
                                        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground"><Mail className="size-4 shrink-0" /><span className="truncate">{profile.email}</span></p>
                                        <div className="flex flex-wrap gap-1.5">
                                            <RoleBadge role={profile.role} />
                                            {!profile.emailVerified && <Badge variant="outline" className="border-transparent bg-warning/20">{t('emailNotVerified')}</Badge>}
                                        </div>
                                        <Link to="/portal/account" className="inline-block pt-1 text-sm font-medium text-primary hover:underline">{t('editProfile')}</Link>
                                    </div>
                                </div>
                                <div className="hidden w-px bg-border md:block" />
                                <div className="min-w-0 space-y-1.5 border-t border-border pt-5 md:border-t-0 md:pt-0">
                                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{t('organization')}</p>
                                    <p className="truncate text-lg font-semibold">{profile.organizationName}</p>
                                    <p className="truncate font-mono text-xs text-muted-foreground" title={profile.organizationSlug}>{t('workspaceId')}: {profile.organizationSlug}</p>
                                    {!loading && apps.length > 0 && <p className="text-sm text-muted-foreground">{t('appsActive', { n: active, m: apps.length })}</p>}
                                </div>
                            </div>
                        )}
                    </QueryState>
                </section>

                <section className="rounded-2xl border border-border bg-card">
                    <div className="border-b border-border px-5 sm:px-6">
                        <span className="-mb-px inline-block border-b-2 border-primary py-3 text-sm font-medium text-primary">{t('myApps')}</span>
                    </div>
                    <div className="space-y-4 p-5 sm:p-6">
                        <div>
                            <h2 className="text-lg font-semibold">{t('myApps')}</h2>
                            <p className="text-sm text-muted-foreground">{t('myAppsHint')}</p>
                        </div>
                        {failure && <Alert variant="destructive" role="alert">{failure}</Alert>}
                        <QueryState loading={loading} error={error} onRetry={reload}>
                            {apps.length === 0 && <p className="text-sm text-muted-foreground">{t('appsEmpty')}</p>}
                            <ul className="space-y-3">
                                {sorted.map((app) => (
                                    <li key={app.appKey} className="grid items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 sm:p-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                                        <div className="flex min-w-0 items-center gap-4">
                                            <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl text-base font-bold uppercase', app.launchable ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{app.name.slice(0, 1)}</span>
                                            <div className="min-w-0 space-y-1">
                                                <p className="line-clamp-2 font-semibold" title={app.name}>{app.name}</p>
                                                <p className="truncate font-mono text-xs text-muted-foreground">{app.appKey}</p>
                                                <div>{app.subscription ? <StatusBadge value={app.subscription.status} /> : <span className="text-xs text-muted-foreground">{t('notContracted')}</span>}</div>
                                            </div>
                                        </div>
                                        <div className="min-w-0 space-y-1 text-sm">
                                            <p className="text-xs text-muted-foreground">{t('periodEnd')}</p>
                                            <p className="font-medium">{app.subscription?.periodEnd ? new Date(app.subscription.periodEnd).toLocaleDateString() : '—'}</p>
                                            {app.subscription?.cancelAtPeriodEnd && <p className="text-xs text-warning">{t('cancelAtPeriodEnd')}</p>}
                                        </div>
                                        <div className="flex flex-wrap gap-2 md:justify-end">
                                            {app.subscription && <Button variant="ghost" asChild><Link to={`/portal/plans?app=${app.appKey}`}>{t('changePlan')}</Link></Button>}
                                            {app.launchable
                                                ? <Button className="min-w-32" disabled={busy !== null} onClick={() => launch(app.appKey)}>{busy === app.appKey ? t('opening') : t('open')}</Button>
                                                : <Button variant="outline" className="min-w-32" asChild><Link to={`/portal/plans?app=${app.appKey}`}>{t('choosePlan')}</Link></Button>}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </QueryState>
                    </div>
                </section>
            </div>

            <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
                <h2 className="px-1 text-sm font-semibold text-muted-foreground">{t('manage')}</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    {isOwner(profile) && <Shortcut to="/portal/team" icon={Users} title="usersTitle" hint="usersCardHint" />}
                    <Shortcut to="/portal/plans" icon={LayoutGrid} title="portalPlans" hint="plansCardHint" />
                    <Shortcut to="/portal/billing" icon={Receipt} title="portalBilling" hint="billingCardHint" />
                    <Shortcut to="/portal/account" icon={UserRound} title="portalAccount" hint="accountCardHint" />
                </div>
                {profile && !profile.emailVerified && (
                    <p className="flex items-start gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />{t('emailNotVerified')}</p>
                )}
            </aside>
        </div>
    );
}

function Shortcut({ to, icon: Icon, title, hint }: { to: string; icon: ComponentType<{ className?: string }>; title: Key; hint: Key }) {
    return (
        <Link to={to} className="group flex items-start gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent/40">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-primary"><Icon className="size-[18px]" /></span>
            <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(title)}</span>
                <span className="block text-sm text-muted-foreground">{t(hint)}</span>
            </span>
            <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
    );
}
