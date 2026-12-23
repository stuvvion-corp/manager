import { Activity, AppWindow, ArrowRight, CircleCheck, ListChecks, Route } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Legend, num, Panel, Segmented, StackedArea, Stat } from '@/components/glass';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { LoadMore } from '@/components/table/load-more';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { ObservabilityPeriod, PlatformObservability, PlatformRequest, PlatformRequestPage, RequestCaller } from '@/lib/types';
import { cn } from '@/lib/utils';

const PERIODS = ['24h', '7d', '30d'] as const;
const PERIOD_LABEL: Record<ObservabilityPeriod, string> = { '24h': '24 horas', '7d': '7 días', '30d': '30 días' };
const VIEWS = ['overview', 'requests'] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { overview: 'Resumen', requests: 'Peticiones' };
const RESULTS = ['', '4xx', '5xx'] as const;
type Result = (typeof RESULTS)[number];
const RESULT_LABEL: Record<Result, string> = { '': 'Todas', '4xx': 'Rechazadas', '5xx': 'Error del servidor' };
const CALLER_LABEL: Record<RequestCaller, string> = { ADMIN: 'Equipo STUVVION', CUSTOMER: 'Clientes', SERVICE: 'Aplicación', ANONYMOUS: 'Sin sesión' };
const BASE = 'api/v1/platform/observability';

const callerName = (caller: RequestCaller, client: string | null) => (caller === 'SERVICE' && client ? client : CALLER_LABEL[caller]);

/** Cómo va la plataforma: lo que necesita a una persona, cobros, facturas electrónicas y uso de la API de Management. */
export default function Observability() {
    const [period, setPeriod] = useState<ObservabilityPeriod>('7d');
    const [view, setView] = useState<View>('overview');

    return (
        <>
            <PageHeader title="Observabilidad" description="Cobros, facturas electrónicas y uso de la API de la plataforma" />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Segmented label="Sección" value={view} options={VIEWS} onChange={setView} format={(v) => VIEW_LABEL[v]} />
                <Segmented label="Periodo" value={period} options={PERIODS} onChange={setPeriod} format={(p) => PERIOD_LABEL[p]} />
            </div>
            {view === 'overview' ? <Overview period={period} /> : <Requests period={period} />}
        </>
    );
}

function Overview({ period }: { period: ObservabilityPeriod }) {
    const { data, loading, error, reload } = useApi<PlatformObservability>(`${BASE}/overview`, { period });
    return <QueryState loading={loading && !data} error={error} onRetry={reload}>{data && <OverviewContent data={data} />}</QueryState>;
}

function duration(seconds: number | null): string {
    if (seconds === null) return '—';
    if (seconds < 60) return `${seconds} s`;
    return seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} h`;
}

function change(now: number, before: number): string {
    if (before === 0) return 'Sin datos del periodo anterior';
    const percent = Math.round(((now - before) / before) * 100);
    return percent === 0 ? 'Igual que el periodo anterior' : `${percent > 0 ? '+' : ''}${percent} % frente al periodo anterior`;
}

/** Pendientes de ahora mismo, sin importar el periodo; cada uno enlaza a donde se resuelve. */
function pending(a: PlatformObservability['attention']) {
    return [
        { label: 'Cobros terminados sin aplicar', hint: 'El resultado del pago no llegó al plan o la factura del cliente después de una hora', count: a.paymentsNotApplied, to: '/payments' },
        { label: 'Facturas electrónicas rechazadas', hint: 'Hay que corregir los datos y volver a emitirlas', count: a.taxDocumentsRejected, to: '/billing?sri=REJECTED' },
        { label: 'Facturas electrónicas atrasadas', hint: 'Más de una hora sin autorización, o esperando los datos fiscales del cliente', count: a.taxDocumentsDelayed, to: '/billing?sri=PENDING' },
        { label: 'Facturas electrónicas por anular', hint: 'El cobro se devolvió y la anulación en el SRI es manual', count: a.taxDocumentsToVoid, to: '/billing?sri=VOID_REQUIRED' },
        { label: 'Reembolsos por confirmar', hint: 'La pasarela no los devuelve sola', count: a.refundsManual, to: '/payments' },
        { label: 'Comprobantes de pago sin enviar', hint: 'El correo al cliente no ha salido después de una hora', count: a.receiptsNotSent, to: '/payments' },
        { label: 'Incidentes abiertos', hint: 'Sin resolver ni cerrar', count: a.openIncidents, to: '/incidents' },
    ].filter((i) => i.count > 0);
}

function OverviewContent({ data }: { data: PlatformObservability }) {
    const { payments: p, previousPayments: before, taxDocuments: t, api: a } = data;
    const label = (at: string) =>
        new Date(at).toLocaleString('es-EC', { timeZone: 'America/Guayaquil', ...(data.period === '24h' ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }) });
    const todo = pending(data.attention);

    return (
        <div className="grid gap-4">
            <Panel icon={<ListChecks className="size-4" />} title="Necesita atención">
                {todo.length === 0 ? <Empty icon={<CircleCheck className="size-5 text-success" />}>No hay nada pendiente.</Empty> : (
                    <ul className="divide-y">
                        {todo.map((i) => (
                            <li key={i.label}>
                                <Link to={i.to} className="group flex items-center justify-between gap-4 rounded-md py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring">
                                    <span className="grid min-w-0 gap-0.5"><span className="font-medium group-hover:underline">{i.label}</span><span className="text-xs text-muted-foreground">{i.hint}</span></span>
                                    <span className="flex shrink-0 items-center gap-3 text-base font-semibold tabular-nums">{num(i.count)}<ArrowRight className="size-4 text-muted-foreground" aria-hidden /></span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Cobros aprobados" value={num(p.succeeded)} hint={change(p.succeeded, before.succeeded)} />
                <Stat label="Cobros sin completar" value={num(p.notCompleted)} hint={`Vencidos o cancelados. En curso: ${num(p.pending)}`} />
                <Stat label="Facturas autorizadas por el SRI" value={num(t.authorized)} hint={`Rechazadas: ${num(t.rejected)}. En curso: ${num(t.pending)}`} />
                <Stat label="Tiempo hasta la autorización" value={duration(t.authorizationP50Seconds)} hint="Mediana desde el cobro" />
            </div>
            <Panel icon={<Activity className="size-4" />} title="Peticiones a la API"
                action={<Legend items={[{ label: 'Respondidas', color: 'var(--chart-3)' }, { label: 'Fallidas', color: 'var(--bad)' }]} />}>
                {a.requests === 0 ? <Empty>Sin peticiones en este periodo.</Empty> : (
                    <>
                        <StackedArea labels={a.series.map((s) => label(s.at))} series={[
                            { name: 'Fallidas', color: 'var(--bad)', values: a.series.map((s) => s.errors5xx) },
                            { name: 'Respondidas', color: 'var(--chart-3)', values: a.series.map((s) => s.requests - s.errors5xx) },
                        ]} />
                        <p className="mt-3 text-xs text-muted-foreground tabular-nums">
                            Total: {num(a.requests)}. Rechazadas: {num(a.errors4xx)}. Fallidas por el servidor: {num(a.errors5xx)}. La mitad responde en {num(a.p50Ms)} ms y el 95 % en menos de {num(a.p95Ms)} ms.
                        </p>
                    </>
                )}
            </Panel>
            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Panel icon={<Route className="size-4" />} title="Rutas más usadas">
                    {a.routes.length === 0 ? <Empty>Sin peticiones en este periodo.</Empty> : (
                        <ul className="divide-y">
                            {a.routes.map((r) => (
                                <Row key={r.method + r.route} count={r.requests} errors={r.errors} detail={`95 % en ${num(r.p95Ms)} ms`}><span className="break-all font-mono text-xs">{r.method} {r.route}</span></Row>
                            ))}
                        </ul>
                    )}
                </Panel>
                <Panel icon={<AppWindow className="size-4" />} title="Quién usa la API">
                    {a.callers.length === 0 ? <Empty>Sin peticiones en este periodo.</Empty> : (
                        <ul className="divide-y">
                            {a.callers.map((c) => (
                                <Row key={c.caller + (c.client ?? '')} count={c.requests} errors={c.errors} detail={c.caller === 'SERVICE' && c.client ? CALLER_LABEL.SERVICE : c.client ?? undefined}><span>{callerName(c.caller, c.client)}</span></Row>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </div>
    );
}

function Row({ children, count, errors, detail }: { children: ReactNode; count: number; errors: number; detail?: string }) {
    return (
        <li className="flex items-start justify-between gap-4 py-2.5 text-sm">
            <span className="grid min-w-0 gap-0.5">
                {children}
                <span className="text-xs text-muted-foreground">{detail}{errors > 0 && <span className="text-destructive">{detail && ' · '}Con error: {num(errors)}</span>}</span>
            </span>
            <span className="shrink-0 tabular-nums">{num(count)}</span>
        </li>
    );
}

function Requests({ period }: { period: ObservabilityPeriod }) {
    const [status, setStatus] = useState<Result>('');
    return (
        <div className="grid gap-3">
            <div className="justify-self-start"><Segmented label="Resultado" value={status} options={RESULTS} onChange={setStatus} format={(r) => RESULT_LABEL[r]} /></div>
            <RequestList key={`${period}-${status}`} period={period} status={status} />
        </div>
    );
}

/** Paginada hacia atrás por id: la primera página la trae `useApi` y las siguientes se añaden. */
function RequestList({ period, status }: { period: ObservabilityPeriod; status: Result }) {
    const query = { period, status };
    const first = useApi<PlatformRequestPage>(`${BASE}/requests`, query);
    const [more, setMore] = useState<PlatformRequestPage | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const items = [...(first.data?.items ?? []), ...(more?.items ?? [])];
    const next = more ? more.nextBefore : first.data?.nextBefore ?? null;

    const loadMore = async () => {
        setBusy(true); setError(null);
        try {
            const page = await api.get<PlatformRequestPage>(`${BASE}/requests`, { ...query, before: next });
            setMore({ items: [...(more?.items ?? []), ...page.items], nextBefore: page.nextBefore });
        } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <QueryState loading={first.loading} error={first.error} onRetry={first.reload}>
            {items.length === 0 ? <Empty>Sin peticiones con este filtro.</Empty> : <ul className="glass divide-y">{items.map((r) => <RequestRow key={r.id} request={r} />)}</ul>}
            {error && <Alert variant="destructive">{error}</Alert>}
            <LoadMore hasMore={next !== null} loading={busy} onClick={() => void loadMore()} />
        </QueryState>
    );
}

function RequestRow({ request: r }: { request: PlatformRequest }) {
    const tone = r.status >= 500 ? 'bg-destructive/10 text-destructive' : r.status >= 400 ? 'bg-warning/20 text-foreground' : 'bg-success/15 text-success';
    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
            <Badge variant="outline" className={cn('border-transparent tabular-nums', tone)}>{r.status}</Badge>
            <span className="grid min-w-0 flex-1 basis-60 gap-0.5">
                <span className="break-all font-mono text-xs">{r.method} {r.route}</span>
                <span className="break-all text-xs text-muted-foreground">{callerName(r.caller, r.client)} · ID {r.requestId}</span>
            </span>
            {r.error && <span className="text-xs text-destructive">{r.error}</span>}
            <span className="text-xs tabular-nums text-muted-foreground">{num(r.durationMs)} ms</span>
            <time className="text-xs text-muted-foreground" dateTime={r.createdAt}>{dateTime(r.createdAt)}</time>
        </li>
    );
}
