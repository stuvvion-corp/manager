import { Activity, ArrowRight, ArrowUpRight, ChevronRight, CreditCard, KeyRound, Layers, ListChecks, Plug, Scale, ScrollText, ShieldAlert, ShieldCheck, Siren, UserCog } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Legend, Panel, Segmented } from '@/components/glass';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import {
    ActivityLine,
    C1,
    C2,
    C3,
    C4,
    HBars,
    PERIODS,
    RadialGauge,
    StripeBars,
    Timeline,
    inRange,
} from '@/components/shared/dashboard-charts';
import type { Period } from '@/components/shared/dashboard-charts';
import { AttentionCard, Coverage, Delta, Kpi, Metrics, Pill } from '@/components/shared/dashboard-parts';
import type { Attention, Tone } from '@/components/shared/dashboard-parts';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { ago, countBy, isStale, money, settledAt, short, sumByCurrency, top, ts } from '@/lib/dashboard-metrics';
import type { AdminRow, AuditRow, InstallRow, IntegrationRow, PaymentRow, PlanRow, ServiceAccountRow, SettlementRow } from '@/lib/dashboard-types';
import { currentPeriod, dateTime } from '@/lib/format';
import type { Application, Approval, Incident, InvoiceReconciliation, Organization, UsageDiscrepancy } from '@/lib/types';
import { label } from '@/lib/labels';

/** Ajusta aquí si alguna ruta de tu router difiere. */
const ROUTES = {
    orgs: '/organizations',
    apps: '/applications',
    plans: '/plans',
    payments: '/payments',
    incidents: '/incidents',
    approvals: '/approvals',
    usage: '/usage',
    billing: '/billing',
    integrations: '/integrations',
    audit: '/audit',
    admins: '/users',
    serviceAccounts: '/service-accounts',
};

const HOUR = 3_600_000;

const OUTCOME_TONE: Record<string, Tone> = { SUCCESS: 'ok', DENIED: 'brand', FAILURE: 'warn' };

export default function Dashboard() {
    const p = usePermissions();
    const r = p.canReadPlatform;
    const [period, setPeriod] = useState<Period>('30d');

    const orgs = usePagedList<Organization>(r ? 'api/v1/organizations' : null, undefined, 200);
    const apps = useApi<Application[]>(r ? 'api/v1/applications' : null);
    const usage = useApi<UsageDiscrepancy[]>(r ? 'api/v1/platform/usage/reconciliation' : null, { period: currentPeriod() });
    const billing = useApi<InvoiceReconciliation>(p.canBilling ? 'api/v1/platform/billing/reconciliation' : null);
    const incidents = usePagedList<Incident>(r ? 'api/v1/platform/incidents' : null, undefined, 50);
    const approvals = usePagedList<Approval>(r ? 'api/v1/platform/approvals' : null, { status: 'PENDING' }, 50);
    const payments = usePagedList<PaymentRow>(r ? 'api/v1/platform/payments' : null, undefined, 100);
    const audit = usePagedList<AuditRow>(r ? 'api/v1/audit-events' : null, undefined, 100);
    const plans = usePagedList<PlanRow>(r ? 'api/v1/platform/plans' : null, undefined, 100);
    const integrations = useApi<IntegrationRow[]>(r ? 'api/v1/platform/integrations' : null);
    const installs = usePagedList<InstallRow>(r ? 'api/v1/platform/integration-installs' : null, undefined, 100);
    const settlements = useApi<SettlementRow[]>(r ? 'api/v1/platform/payments/settlement-reconciliations' : null, { limit: 20 });
    const accounts = useApi<ServiceAccountRow[]>(r ? 'api/v1/platform/service-accounts' : null);
    const admins = useApi<AdminRow[]>(r ? 'api/v1/platform/admins' : null, { limit: 100 });

    /* ───── clientes ───── */
    const active = orgs.items.filter((o) => o.status === 'ACTIVE').length;
    const suspended = orgs.items.filter((o) => o.status === 'SUSPENDED').length;
    const more = orgs.hasMore ? '+' : '';
    const totalOrgs = orgs.items.length;
    const activePct = totalOrgs ? Math.round((active / totalOrgs) * 100) : 0;

    /* ───── incidentes ───── */
    const openInc = incidents.items.filter((i) => !['RESOLVED', 'CLOSED'].includes(i.status));
    const sev = ['SEV1', 'SEV2', 'SEV3', 'SEV4'].map((k) => openInc.filter((i) => i.severity === k).length);
    const sev12 = sev[0] + sev[1];
    const incAt = (i: Incident) => ts(i.createdAt);
    const incScoped = inRange(incidents.items, incAt, period);
    const incPrev = inRange(incidents.items, incAt, period, 1);
    const incSample = incidents.hasMore ? `Últimos ${incidents.items.length} cargados` : 'Todos los registrados';

    /* ───── cobros ───── */
    const paid = payments.items.filter((x) => x.status === 'SUCCEEDED');
    const paidNow = inRange(paid, settledAt, period);
    const paidPrev = inRange(paid, settledAt, period, 1);
    const revenue = sumByCurrency(paidNow);
    const cur = revenue[0]?.[0] ?? payments.items[0]?.currency ?? 'USD';
    const sumCur = (l: PaymentRow[]) => l.filter((x) => x.currency === cur).reduce((a, b) => a + b.amountMinor, 0);
    const revNow = sumCur(paidNow);
    const revPrev = sumCur(paidPrev);
    const payScoped = inRange(payments.items, (x) => ts(x.createdAt), period);
    const pending = payments.items.filter((x) => x.status === 'PENDING');
    const stalePay = pending.filter((x) => Date.now() - ts(x.createdAt) > HOUR);
    const payStatus = countBy(payScoped, (x) => x.status);
    const byProvider = ['STRIPE', 'NUVEI'].map((k) => ({ k, minor: sumCur(paidNow.filter((x) => x.provider === k)), n: paidNow.filter((x) => x.provider === k).length }));

    /* ───── auditoría / seguridad ───── */
    const aud = audit.items;
    const audScoped = inRange(aud, (e) => ts(e.occurredAt), period);
    const denied = aud.filter((e) => e.outcome === 'DENIED').length;
    const failed = aud.filter((e) => e.outcome === 'FAILURE').length;
    const reuse = aud.filter((e) => e.action === 'auth.refresh.reuse_detected').length;
    const selfApprove = aud.filter((e) => e.action === 'approval.self_approve').length;
    const impersonations = aud.filter((e) => e.action === 'impersonation.start').length;
    const loginFail = aud.filter((e) => e.action.startsWith('auth.login') && e.outcome !== 'SUCCESS').length;
    const outcome = countBy(audScoped, (e) => e.outcome);
    const actors = countBy(audScoped, (e) => e.actorType);
    const topActions = top(countBy(audScoped, (e) => e.action), 6);

    /* ───── planes / integraciones / accesos ───── */
    const plansPublic = plans.items.filter((x) => x.visibility === 'PUBLIC').length;
    const plansByApp = top(countBy(plans.items, (x) => x.appKey), 5);
    const inst = countBy(installs.items, (x) => x.status);
    const pendingInstalls = inst.PENDING_PAYMENT ?? 0;
    const adminList = admins.data ?? [];
    const adminsOn = adminList.filter((a) => a.enabled);
    const no2fa = adminsOn.filter((a) => !a.twoFactorEnabled).length;
    const twoFaPct = adminsOn.length ? Math.round(((adminsOn.length - no2fa) / adminsOn.length) * 100) : 0;
    const sortedLogins = adminList
        .map((a) => a.lastLoginAt)
        .filter((x): x is string => !!x)
        .sort();
    const lastLogin = sortedLogins.length > 0 ? sortedLogins[sortedLogins.length - 1] : undefined;
    const accList = accounts.data ?? [];
    const accOn = accList.filter((a) => a.enabled);
    const accUnused = accOn.filter((a) => isStale(a.lastUsedAt, 30)).length;
    const accUnrotated = accOn.filter((a) => isStale(a.rotatedAt, 90)).length;
    const runs = settlements.data ?? [];
    const dirtyRuns = runs.slice(0, 5).filter((x) => !x.clean);
    const findings = dirtyRuns.reduce((a, b) => a + b.findings.length, 0);

    const nUsage = usage.data?.length ?? 0;
    const nBilling = billing.data?.items.length ?? 0;
    const nApprovals = approvals.items.length;

    const v = (loading: boolean, x: string | number | undefined) => (loading ? '…' : x ?? '—');
    const state = (loading: boolean, error: unknown, node: ReactNode) => {
        if (loading) return <Empty>Cargando…</Empty>;
        if (error) return <Empty>Sin acceso o no disponible: {String(error)}</Empty>;
        return node;
    };

    /* ───── requiere tu atención (ordenado por urgencia) ───── */
    const make = (key: string, n: number, o: { title: string; tag: string; tone: Tone; cta: string; to: string; weight: number; bad: string; ok: string }): Attention =>
        n > 0
            ? { key, tone: o.tone, tag: o.tag, title: o.title, body: o.bad, cta: o.cta, to: o.to, weight: o.weight + n }
            : { key, tone: 'ok', tag: 'Healthy', title: o.title, body: o.ok, cta: o.cta, to: o.to, weight: 0 };

    const all: Attention[] = [
        make('crit', sev12, { title: 'Incidentes críticos', tag: 'SEV1/SEV2', tone: 'brand', cta: 'Ver incidentes', to: ROUTES.incidents, weight: 100, bad: `${sev12} abiertos requieren acción inmediata.`, ok: 'Sin incidentes críticos abiertos.' }),
        make('reuse', reuse, { title: 'Reutilización de refresh token', tag: 'Seguridad', tone: 'brand', cta: 'Ver auditoría', to: ROUTES.audit, weight: 90, bad: `${reuse} eventos: posible robo de sesión.`, ok: 'Sin reutilización de tokens detectada.' }),
        make('no2fa', no2fa, { title: 'Admins sin 2FA', tag: 'Seguridad', tone: 'warn', cta: 'Ver equipo', to: ROUTES.admins, weight: 55, bad: `${no2fa} administradores activos sin segundo factor.`, ok: 'Todo el equipo tiene 2FA.' }),
        make('approvals', nApprovals, { title: 'Aprobaciones', tag: 'Pendiente', tone: 'warn', cta: 'Revisar', to: ROUTES.approvals, weight: 50, bad: `${nApprovals} esperan una segunda persona.`, ok: 'No hay aprobaciones en espera.' }),
        make('stale', stalePay.length, { title: 'Cobros sin confirmar', tag: 'Cobros', tone: 'warn', cta: 'Ver pagos', to: ROUTES.payments, weight: 52, bad: `${stalePay.length} cobros PENDING con más de 1 h.`, ok: 'Sin cobros atascados.' }),
        make('installs', pendingInstalls, { title: 'Instalaciones por pagar', tag: 'Integraciones', tone: 'warn', cta: 'Ver integraciones', to: ROUTES.integrations, weight: 48, bad: `${pendingInstalls} esperan confirmación de pago.`, ok: 'Sin instalaciones pendientes.' }),
        make('settle', findings, { title: 'Liquidaciones', tag: 'Discrepancia', tone: 'warn', cta: 'Ver pagos', to: ROUTES.payments, weight: 46, bad: `${findings} hallazgos en las últimas corridas.`, ok: 'Liquidaciones conciliadas.' }),
        make('billing', p.canBilling ? nBilling : 0, { title: 'Facturación', tag: 'Discrepancia', tone: 'warn', cta: 'Ver facturación', to: ROUTES.billing, weight: 45, bad: `${nBilling}${billing.data?.hasMore ? '+' : ''} facturas sin conciliar.`, ok: 'Facturas conciliadas.' }),
        make('usage', nUsage, { title: 'Consumo', tag: 'Discrepancia', tone: 'warn', cta: 'Ver consumo', to: ROUTES.usage, weight: 40, bad: `${nUsage} discrepancias en ${currentPeriod()}.`, ok: `Consumo conciliado (${currentPeriod()}).` }),
        make('sec', denied + failed, { title: 'Accesos denegados/fallidos', tag: 'Auditoría', tone: 'warn', cta: 'Ver auditoría', to: ROUTES.audit, weight: 35, bad: `${denied} denegados y ${failed} fallidos en los últimos ${aud.length} eventos.`, ok: 'Sin eventos denegados o fallidos.' }),
        make('susp', suspended, { title: 'Clientes suspendidos', tag: 'Suspendidos', tone: 'warn', cta: 'Ver clientes', to: ROUTES.orgs, weight: 30, bad: `${suspended}${more} clientes sin servicio activo.`, ok: 'Todos los clientes operan con normalidad.' }),
    ].sort((a, b) => b.weight - a.weight);

    const urgent = all.filter((a) => a.tone === 'brand').length;
    const flagged = all.filter((a) => a.weight > 0).slice(0, 8);
    const attention = flagged.length >= 4 ? flagged : [...flagged, ...all.filter((a) => a.weight === 0)].slice(0, 4);

    return (
        <>
            <PageHeader
                title="Dashboard"
                description="Estado de la plataforma en tiempo real."
                actions={r ? <Segmented label="Período" value={period} options={PERIODS} onChange={setPeriod} /> : undefined}
            />
            {!r ? (
                <Alert>Tu usuario no tiene roles de plataforma asignados.</Alert>
            ) : (
                <div className="mt-6 space-y-4">
                    {/* KPIs · plataforma */}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Kpi
                            label="Clientes"
                            value={v(orgs.loading, `${totalOrgs}${more}`)}
                            sub={orgs.error ?? `${suspended}${more} suspendidos`}
                            chip={!orgs.loading && <Pill tone="ok">{active}{more} activos</Pill>}
                            to={ROUTES.orgs}
                        />
                        <Kpi label="Aplicaciones" value={v(apps.loading, apps.data?.length)} sub={apps.error ?? 'Catálogo registrado'} to={ROUTES.apps} />
                        <Kpi
                            label="Incidentes abiertos"
                            value={v(incidents.loading, openInc.length)}
                            sub={incidents.error ?? `${sev12} críticos`}
                            chip={!incidents.loading && <Delta now={incScoped.length} prev={incPrev.length} inverse />}
                            aside={
                                <ul className="space-y-1 text-[11px] text-muted-foreground">
                                    {[['SEV1', sev[0], C1], ['SEV2', sev[1], C2], ['SEV3/4', sev[2] + sev[3], C3]].map(([l, n, c]) => (
                                        <li key={l as string} className="flex items-center gap-1.5">
                                            <span className="size-1.5 rounded-sm" style={{ background: c as string }} />
                                            <span className="tabular-nums">{n}</span> {l}
                                        </li>
                                    ))}
                                </ul>
                            }
                            to={ROUTES.incidents}
                        />
                        <Kpi
                            label="Aprobaciones pendientes"
                            value={v(approvals.loading, nApprovals)}
                            sub={approvals.error ?? 'Esperan una segunda persona'}
                            chip={nApprovals > 0 && <Pill tone="warn">Pendiente</Pill>}
                            to={ROUTES.approvals}
                        />
                    </div>

                    {/* KPIs · negocio */}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Kpi
                            label={`Ingresos · ${period}`}
                            value={v(payments.loading, money(revNow, cur))}
                            sub={payments.error ?? `${paidNow.length} cobros exitosos`}
                            chip={!payments.loading && <Delta now={revNow} prev={revPrev} percent />}
                            to={ROUTES.payments}
                        />
                        <Kpi
                            label="Cobros pendientes"
                            value={v(payments.loading, pending.length)}
                            sub={payments.error ?? 'Esperan confirmación del proveedor'}
                            chip={stalePay.length > 0 && <Pill tone="warn">{stalePay.length} &gt; 1 h</Pill>}
                            to={ROUTES.payments}
                        />
                        <Kpi
                            label="Planes"
                            value={v(plans.loading, `${plans.items.length}${plans.hasMore ? '+' : ''}`)}
                            sub={plans.error ?? `${plansPublic} públicos · ${plans.items.length - plansPublic} privados`}
                            to={ROUTES.plans}
                        />
                        <Kpi
                            label="Integraciones activas"
                            value={v(installs.loading, inst.ACTIVE ?? 0)}
                            sub={installs.error ?? `${integrations.data?.length ?? '—'} en catálogo · ${pendingInstalls} por pagar`}
                            chip={pendingInstalls > 0 && <Pill tone="warn">{pendingInstalls} por pagar</Pill>}
                            to={ROUTES.integrations}
                        />
                    </div>

                    {/* Requiere tu atención */}
                    <Panel
                        icon={<ListChecks className="size-4" />}
                        title="Requiere tu atención"
                        action={<Pill tone={urgent > 0 ? 'brand' : 'ok'}>{urgent > 0 ? `${urgent} urgentes` : 'Todo en orden'}</Pill>}
                    >
                        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(210px,1fr))]">
                            {attention.map((a, k) => (
                                <AttentionCard key={a.key} rank={k + 1} item={a} />
                            ))}
                        </div>
                    </Panel>

                    {/* Cobros + gauge de clientes */}
                    <div className="grid gap-4 lg:grid-cols-12">
                        <Panel
                            className="lg:col-span-8"
                            icon={<CreditCard className="size-4" />}
                            title="Cobros en el período"
                            action={<Legend items={[{ label: 'Exitosos', color: C1 }, { label: 'Otros', color: C3 }]} />}
                        >
                            {state(
                                payments.loading,
                                payments.error,
                                <>
                                    <div className="mb-4 flex flex-wrap items-center gap-3">
                                        <span className="text-5xl font-semibold tracking-tight tabular-nums">{money(revNow, cur)}</span>
                                        <Delta now={revNow} prev={revPrev} percent />
                                        <span className="text-sm text-muted-foreground">vs período anterior · {period}</span>
                                    </div>
                                    {revenue.length > 1 && (
                                        <p className="mb-3 text-xs text-muted-foreground">
                                            Otras monedas: {revenue.slice(1).map(([c, m]) => money(m, c)).join(' · ')}
                                        </p>
                                    )}
                                    <Timeline items={payments.items} at={(x) => ts(x.createdAt)} split={(x) => x.status === 'SUCCEEDED'} period={period} names={['Exitosos', 'Otros']} />
                                    <p className="mt-3 text-xs text-muted-foreground">{payments.hasMore ? `Últimos ${payments.items.length} cobros cargados` : 'Todos los cobros registrados'}</p>
                                </>,
                            )}
                        </Panel>

                        <div className="relative flex flex-col overflow-hidden rounded-3xl p-6 text-white lg:col-span-4" style={{ background: 'linear-gradient(150deg, oklch(0.47 0.12 38), oklch(0.6 0.12 58))' }}>
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-medium">Clientes activos</h3>
                                <Link to={ROUTES.orgs} aria-label="Ver clientes" className="grid size-9 place-items-center rounded-full bg-white/20 transition-colors hover:bg-white/30">
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                            <div className="relative mx-auto mt-4 w-full max-w-[320px]">
                                <RadialGauge value={activePct} />
                                <div className="absolute inset-x-0 bottom-1 text-center">
                                    <p className="text-5xl font-semibold tracking-tight tabular-nums">{orgs.loading ? '…' : `${activePct}%`}</p>
                                    <p className="mt-1 text-sm text-white/85">{totalOrgs ? `${active}${more} de ${totalOrgs}${more} clientes` : 'Sin clientes registrados'}</p>
                                </div>
                            </div>
                            <div className="mt-auto pt-6">
                                <div className="flex h-1.5 overflow-hidden rounded-full bg-white/25">
                                    <div className="bg-white transition-[width] duration-700" style={{ width: `${activePct}%` }} />
                                    <div className="bg-white/55 transition-[width] duration-700" style={{ width: `${totalOrgs ? (suspended / totalOrgs) * 100 : 0}%` }} />
                                </div>
                                <div className="mt-3 flex items-center gap-4 text-xs text-white/90">
                                    <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-white" />Activos {active}{more}</span>
                                    <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-white/55" />Suspendidos {suspended}{more}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Incidentes */}
                    <div className="grid gap-4 lg:grid-cols-12">
                        <Panel
                            className="lg:col-span-8"
                            icon={<Siren className="size-4" />}
                            title="Incidentes en el período"
                            action={<Legend items={[{ label: 'SEV1/SEV2', color: C1 }, { label: 'Otros', color: C3 }]} />}
                        >
                            {state(
                                incidents.loading,
                                incidents.error,
                                <>
                                    <div className="mb-4 flex flex-wrap items-center gap-3">
                                        <span className="text-5xl font-semibold tracking-tight tabular-nums">{incScoped.length}</span>
                                        <Delta now={incScoped.length} prev={incPrev.length} inverse />
                                        <span className="text-sm text-muted-foreground">vs período anterior · {period}</span>
                                    </div>
                                    <Timeline items={incidents.items} at={incAt} split={(i) => i.severity === 'SEV1' || i.severity === 'SEV2'} period={period} names={['SEV1/SEV2', 'Otros']} />
                                    <p className="mt-3 text-xs text-muted-foreground">{incSample}</p>
                                </>,
                            )}
                        </Panel>

                        <Panel className="lg:col-span-4" icon={<ShieldAlert className="size-4" />} title="Abiertos por severidad" action={<span>{openInc.length} abiertos</span>}>
                            {state(
                                incidents.loading,
                                incidents.error,
                                <StripeBars
                                    items={[
                                        { label: 'SEV1', value: sev[0], color: C1, caption: `${sev[0]} abiertos` },
                                        { label: 'SEV2', value: sev[1], color: C2, caption: `${sev[1]} abiertos` },
                                        { label: 'SEV3', value: sev[2], color: C3, caption: `${sev[2]} abiertos` },
                                        { label: 'SEV4', value: sev[3], color: C4, caption: `${sev[3]} abiertos` },
                                    ]}
                                    height={170}
                                />,
                            )}
                        </Panel>
                    </div>

                    {/* Cobros por estado/proveedor + actividad */}
                    <div className="grid gap-4 lg:grid-cols-12">
                        <Panel className="lg:col-span-7" icon={<Layers className="size-4" />} title="Cobros por estado y proveedor" action={<span>{period}</span>}>
                            {state(
                                payments.loading,
                                payments.error,
                                <div className="grid gap-6 md:grid-cols-2">
                                    <StripeBars
                                        items={[
                                            { label: 'Exitosos', value: payStatus.SUCCEEDED ?? 0, color: C1 },
                                            { label: 'Pendientes', value: payStatus.PENDING ?? 0, color: C2 },
                                            { label: 'Expirados', value: payStatus.EXPIRED ?? 0, color: C3 },
                                            { label: 'Cancelados', value: payStatus.CANCELLED ?? 0, color: C4 },
                                        ]}
                                        height={120}
                                    />
                                    <div className="flex flex-col justify-end">
                                        <p className="mb-3 text-xs uppercase tracking-wide text-muted-foreground">Ingresos por proveedor ({cur})</p>
                                        <HBars rows={byProvider.map((b, i) => ({ label: b.k, value: b.minor, color: i === 0 ? C1 : C3, hint: `${money(b.minor, cur)} · ${b.n}` }))} />
                                    </div>
                                </div>,
                            )}
                        </Panel>

                        <Panel className="lg:col-span-5" icon={<Activity className="size-4" />} title="Actividad de auditoría por hora" action={<span>{period}</span>}>
                            {state(audit.loading, audit.error, <ActivityLine times={audScoped.map((e) => ts(e.occurredAt))} />)}
                        </Panel>
                    </div>

                    {/* Seguridad + log */}
                    <div className="grid gap-4 lg:grid-cols-12">
                        <Panel className="lg:col-span-4" icon={<ShieldCheck className="size-4" />} title="Señales de seguridad" action={<span>últimos {aud.length}</span>}>
                            {state(
                                audit.loading,
                                audit.error,
                                <div className="space-y-5">
                                    <StripeBars
                                        items={[
                                            { label: 'Exitosos', value: outcome.SUCCESS ?? 0, color: C3 },
                                            { label: 'Denegados', value: outcome.DENIED ?? 0, color: C1 },
                                            { label: 'Fallidos', value: outcome.FAILURE ?? 0, color: C2 },
                                        ]}
                                        height={80}
                                    />
                                    <Metrics
                                        rows={[
                                            { label: 'Login fallido', value: loginFail },
                                            { label: 'Reuso de refresh token', value: reuse },
                                            { label: 'Auto-aprobaciones', value: selfApprove },
                                            { label: 'Impersonaciones', value: impersonations },
                                        ]}
                                    />
                                    <div>
                                        <p className="mb-3 text-xs uppercase tracking-wide text-muted-foreground">Por actor · {period}</p>
                                        <HBars rows={Object.entries(actors).map(([k, n]) => ({ label: k, value: n, color: C3 }))} />
                                    </div>
                                    {topActions.length > 0 && (
                                        <div>
                                            <p className="mb-3 text-xs uppercase tracking-wide text-muted-foreground">Top acciones · {period}</p>
                                            <HBars mono rows={topActions.map(([k, n]) => ({ label: k, value: n, color: C1 }))} />
                                        </div>
                                    )}
                                </div>,
                            )}
                        </Panel>

                        <Panel
                            className="lg:col-span-8"
                            icon={<ScrollText className="size-4" />}
                            title="Log de auditoría reciente"
                            action={
                                <Link to={ROUTES.audit} className="glass-inset inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-foreground/10">
                                    Ver todo
                                    <ArrowUpRight className="size-3" />
                                </Link>
                            }
                        >
                            {state(
                                audit.loading,
                                audit.error,
                                aud.length === 0 ? (
                                    <Empty>Sin eventos registrados.</Empty>
                                ) : (
                                    <div className="space-y-1.5">
                                        <div className="glass-inset hidden grid-cols-[6.5rem_1fr_1.2fr_6rem] gap-3 rounded-xl px-4 py-2 text-[11px] uppercase tracking-wide text-muted-foreground md:grid">
                                            <span>Cuándo</span>
                                            <span>Acción</span>
                                            <span>Actor → objetivo</span>
                                            <span>Resultado</span>
                                        </div>
                                        {aud.slice(0, 10).map((e) => (
                                            <div
                                                key={e.id}
                                                title={e.correlationId ? `correlación ${e.correlationId}` : undefined}
                                                className="glass-inset grid grid-cols-[1fr_auto] items-center gap-3 rounded-xl px-4 py-2.5 md:grid-cols-[6.5rem_1fr_1.2fr_6rem]"
                                            >
                                                <span className="hidden text-xs text-muted-foreground md:block">{ago(e.occurredAt)}</span>
                                                <span className="min-w-0">
                                                    <span className="block truncate font-mono text-xs">{e.action}</span>
                                                    <span className="block text-[11px] text-muted-foreground md:hidden">{ago(e.occurredAt)}</span>
                                                </span>
                                                <span className="hidden min-w-0 text-xs md:block">
                                                    <span className="block truncate">{e.actorType === 'PLATFORM_USER' ? short(e.actorId) : e.actorId}</span>
                                                    <span className="block truncate text-muted-foreground">→ {e.targetType}{e.targetId ? ` · ${short(e.targetId)}` : ''}</span>
                                                </span>
                                                <Pill tone={OUTCOME_TONE[e.outcome] ?? 'muted'}>{label(e.outcome)}</Pill>
                                            </div>
                                        ))}
                                    </div>
                                ),
                            )}
                        </Panel>
                    </div>

                    {/* Operación */}
                    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
                        <Panel icon={<UserCog className="size-4" />} title="Equipo admin" action={<Link to={ROUTES.admins} className="text-xs text-primary hover:underline">Ver</Link>}>
                            {state(
                                admins.loading,
                                admins.error,
                                <>
                                    <Coverage value={twoFaPct} />
                                    <Metrics
                                        rows={[
                                            { label: 'Cobertura 2FA', value: `${adminsOn.length - no2fa}/${adminsOn.length}` },
                                            { label: 'Activos / total', value: `${adminsOn.length}/${adminList.length}` },
                                            { label: 'Sin 2FA', value: no2fa },
                                            { label: 'Último acceso', value: lastLogin ? ago(lastLogin) : '—' },
                                        ]}
                                    />
                                </>,
                            )}
                        </Panel>

                        <Panel icon={<KeyRound className="size-4" />} title="Cuentas de servicio" action={<Link to={ROUTES.serviceAccounts} className="text-xs text-primary hover:underline">Ver</Link>}>
                            {state(
                                accounts.loading,
                                accounts.error,
                                <Metrics
                                    rows={[
                                        { label: 'Habilitadas', value: `${accOn.length}/${accList.length}` },
                                        { label: 'Sin uso > 30 d', value: accUnused },
                                        { label: 'Sin rotar > 90 d', value: accUnrotated },
                                        { label: 'Deshabilitadas', value: accList.length - accOn.length },
                                    ]}
                                />,
                            )}
                        </Panel>

                        <Panel icon={<Plug className="size-4" />} title="Integraciones" action={<Link to={ROUTES.integrations} className="text-xs text-primary hover:underline">Ver</Link>}>
                            {state(
                                installs.loading,
                                installs.error,
                                <Metrics
                                    rows={[
                                        { label: 'En catálogo', value: integrations.data?.length ?? '—' },
                                        { label: 'Instalaciones activas', value: inst.ACTIVE ?? 0 },
                                        { label: 'Pendientes de pago', value: pendingInstalls },
                                        { label: 'Solicitadas', value: inst.REQUESTED ?? 0 },
                                        { label: 'Deshabilitadas / rechazadas', value: `${inst.DISABLED ?? 0} / ${inst.REJECTED ?? 0}` },
                                    ]}
                                />,
                            )}
                        </Panel>

                        <Panel icon={<Scale className="size-4" />} title="Liquidaciones" action={<Link to={ROUTES.payments} className="text-xs text-primary hover:underline">Ver</Link>}>
                            {state(
                                settlements.loading,
                                settlements.error,
                                runs.length === 0 ? (
                                    <Empty>Sin corridas de conciliación.</Empty>
                                ) : (
                                    <ul className="space-y-2">
                                        {runs.slice(0, 5).map((x) => (
                                            <li key={x.id} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2 text-xs">
                                                <span className="font-medium">{label(x.provider)}</span>
                                                <span className="text-muted-foreground tabular-nums">{x.matchedCount}/{x.linesCount}</span>
                                                <span className="ml-auto text-muted-foreground">{ago(x.uploadedAt)}</span>
                                                <Pill tone={x.clean ? 'ok' : 'warn'}>{x.clean ? 'Limpia' : `${x.findings.length} hallazgos`}</Pill>
                                            </li>
                                        ))}
                                    </ul>
                                ),
                            )}
                        </Panel>

                        <Panel icon={<Layers className="size-4" />} title="Planes por aplicación" action={<Link to={ROUTES.plans} className="text-xs text-primary hover:underline">Ver</Link>}>
                            {state(
                                plans.loading,
                                plans.error,
                                plansByApp.length === 0 ? <Empty>Sin planes registrados.</Empty> : <HBars mono rows={plansByApp.map(([k, n]) => ({ label: k, value: n, color: C1 }))} />,
                            )}
                        </Panel>
                    </div>

                    {/* Incidentes recientes */}
                    <Panel
                        icon={<Siren className="size-4" />}
                        title="Incidentes recientes"
                        action={
                            <Link to={ROUTES.incidents} className="glass-inset inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-foreground/10">
                                Ver todos
                                <ArrowUpRight className="size-3" />
                            </Link>
                        }
                    >
                        {state(
                            incidents.loading,
                            incidents.error,
                            incidents.items.length === 0 ? (
                                <Empty>Sin incidentes registrados.</Empty>
                            ) : (
                                <div className="space-y-1.5">
                                    <div className="glass-inset hidden grid-cols-[2.5rem_7rem_1fr_9rem_11rem] gap-3 rounded-xl px-4 py-2 text-[11px] uppercase tracking-wide text-muted-foreground md:grid">
                                        <span>No</span>
                                        <span>Severidad</span>
                                        <span>Incidente</span>
                                        <span>Estado</span>
                                        <span>Creado</span>
                                    </div>
                                    {incidents.items.slice(0, 6).map((i, k) => (
                                        <Link
                                            key={i.id}
                                            to={`${ROUTES.incidents}/${i.id}`}
                                            className="glass-inset grid grid-cols-[1fr_auto] items-center gap-3 rounded-xl px-4 py-3 transition-colors hover:bg-foreground/10 md:grid-cols-[2.5rem_7rem_1fr_9rem_11rem]"
                                        >
                                            <span className="hidden text-sm text-muted-foreground tabular-nums md:block">{String(k + 1).padStart(2, '0')}</span>
                                            <span className="hidden md:block"><StatusBadge value={i.severity} /></span>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium">{i.title}</span>
                                                <span className="block text-xs text-muted-foreground md:hidden">{dateTime(i.createdAt)}</span>
                                            </span>
                                            <span className="flex items-center gap-2">
                                                <StatusBadge value={i.status} />
                                                <ChevronRight className="size-4 text-muted-foreground md:hidden" />
                                            </span>
                                            <span className="hidden text-sm text-muted-foreground md:block">{dateTime(i.createdAt)}</span>
                                        </Link>
                                    ))}
                                </div>
                            ),
                        )}
                    </Panel>
                </div>
            )}
        </>
    );
}