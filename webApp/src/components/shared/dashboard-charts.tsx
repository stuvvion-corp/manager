import { useId, useMemo } from 'react';
import { StackedArea } from '@/components/glass';

export const PERIODS = ['1h', '24h', '7d', '14d', '30d'] as const;
export type Period = (typeof PERIODS)[number];

export const C1 = 'var(--chart-1)';
export const C2 = 'var(--chart-2)';
export const C3 = 'var(--chart-3)';
export const C4 = 'var(--chart-4)';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const hm = (d: Date) => d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
const md = (d: Date) => d.toLocaleDateString('es-EC', { month: 'short', day: 'numeric' });

const SPEC: Record<Period, { span: number; step: number; fmt: (d: Date) => string }> = {
    '1h': { span: HOUR, step: 5 * MIN, fmt: hm },
    '24h': { span: DAY, step: HOUR, fmt: hm },
    '7d': { span: 7 * DAY, step: DAY, fmt: md },
    '14d': { span: 14 * DAY, step: DAY, fmt: md },
    '30d': { span: 30 * DAY, step: DAY, fmt: md },
};

/** back=0 → período actual; back=1 → inmediatamente anterior (para deltas). */
export function inRange<T>(items: T[], at: (t: T) => number, period: Period, back = 0) {
    const to = Date.now() - back * SPEC[period].span;
    const from = to - SPEC[period].span;
    return items.filter((i) => {
        const t = at(i);
        return t >= from && t <= to;
    });
}

/* ───────── Línea de tiempo apilada genérica (2 series) ───────── */

export function Timeline<T>({
    items,
    at,
    split,
    period,
    names,
    colors = [C1, C3],
    height = 240,
}: {
    items: T[];
    at: (t: T) => number;
    /** true → serie A (la de abajo, p. ej. críticos / exitosos). */
    split: (t: T) => boolean;
    period: Period;
    names: [string, string];
    colors?: [string, string];
    height?: number;
}) {
    const { span, step, fmt } = SPEC[period];
    const now = Date.now();
    const start = now - span;
    const n = Math.round(span / step);
    const a = Array<number>(n).fill(0);
    const b = Array<number>(n).fill(0);

    for (const i of items) {
        const t = at(i);
        if (t < start || t > now) continue;
        const k = Math.min(n - 1, Math.floor((t - start) / step));
        if (split(i)) a[k]++;
        else b[k]++;
    }

    return (
        <StackedArea
            height={height}
            labels={a.map((_, k) => fmt(new Date(start + (k + 1) * step)))}
            series={[
                { name: names[0], color: colors[0], values: a },
                { name: names[1], color: colors[1], values: b },
            ]}
        />
    );
}

/* ───────── Barras rayadas (estilo "Revenue by Plan") ───────── */

export function StripeBars({ items, height = 128 }: { items: { label: string; value: number; color: string; caption?: string }[]; height?: number }) {
    const max = Math.max(...items.map((i) => i.value), 1);

    return (
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map((s) => (
                <div key={s.label} className="min-w-0">
                    <div className="flex items-end" style={{ height }}>
                        <div
                            className="w-full rounded-md transition-[height] duration-700"
                            style={{
                                height: `${s.value ? Math.max(14, (s.value / max) * 100) : 8}%`,
                                opacity: s.value ? 1 : 0.35,
                                background: `repeating-linear-gradient(90deg, ${s.color} 0 3px, transparent 3px 7px)`,
                            }}
                        />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-sm font-medium">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} />
                        <span className="truncate">{s.label}</span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground tabular-nums">{s.caption ?? s.value}</p>
                </div>
            ))}
        </div>
    );
}

/* ───────── Barras horizontales (top acciones, actores, planes) ───────── */

export function HBars({ rows, mono = false }: { rows: { label: string; value: number; color?: string; hint?: string }[]; mono?: boolean }) {
    const max = Math.max(...rows.map((r) => r.value), 1);

    return (
        <ul className="space-y-3">
            {rows.map((r) => (
                <li key={r.label}>
                    <div className="mb-1 flex justify-between gap-3 text-xs">
                        <span className={`truncate ${mono ? 'font-mono' : ''}`}>{r.label}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{r.hint ?? r.value}</span>
                    </div>
                    <div className="glass-track h-1.5 overflow-hidden">
                        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? C1 }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}

/* ───────── Línea suave de actividad por hora del día ───────── */

type Pt = [number, number];

function smooth(p: Pt[]) {
    let d = `M${p[0][0]},${p[0][1]}`;
    for (let i = 0; i < p.length - 1; i++) {
        const p0 = p[i - 1] ?? p[i];
        const p1 = p[i];
        const p2 = p[i + 1];
        const p3 = p[i + 2] ?? p2;
        const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
        const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
    }
    return d;
}

/** `times`: timestamps (ms). Agrupa en 12 franjas de 2 h. */
export function ActivityLine({ times }: { times: number[] }) {
    const gid = useId().replace(/:/g, '');
    const data = useMemo(() => {
        const out = Array<number>(12).fill(0);
        for (const t of times) out[Math.floor(new Date(t).getHours() / 2)]++;
        return out;
    }, [times]);
    const max = Math.max(...data, 1);
    const peak = data.some(Boolean) ? data.indexOf(Math.max(...data)) : -1;
    const W = 300;
    const H = 120;
    const pad = 12;
    const pts: Pt[] = data.map((v, i) => [(i / 11) * W, H - pad - (v / max) * (H - pad * 2)]);
    const line = smooth(pts);
    const peakPct = peak >= 0 ? (peak / 11) * 100 : 0;

    return (
        <div>
            <div className="relative h-44">
                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                    <defs>
                        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={C1} stopOpacity="0.28" />
                            <stop offset="100%" stopColor={C1} stopOpacity="0" />
                        </linearGradient>
                    </defs>
                    <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${gid})`} />
                    <path d={line} fill="none" stroke={C1} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
                {peak >= 0 && (
                    <>
                        <div className="absolute inset-y-6 w-px bg-foreground/15" style={{ left: `${peakPct}%` }} />
                        <span
                            className="glass-inset absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px]"
                            style={{ left: `clamp(14%, ${peakPct}%, 86%)` }}
                        >
                            Pico · {String(peak * 2).padStart(2, '0')}h
                        </span>
                    </>
                )}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                {['00h', '04h', '08h', '12h', '16h', '20h'].map((h) => (
                    <span key={h}>{h}</span>
                ))}
            </div>
        </div>
    );
}

/* ───────── Medidor radial de ticks (estilo "Monthly Revenue Goal") ───────── */

export function RadialGauge({ value, ticks = 40 }: { value: number; ticks?: number }) {
    const cx = 150;
    const cy = 150;
    const r1 = 98;
    const r2 = 140;
    const filled = Math.round((Math.min(100, Math.max(0, value)) / 100) * ticks);

    return (
        <svg viewBox="0 0 300 165" className="w-full" role="img" aria-label={`${Math.round(value)}%`}>
            {Array.from({ length: ticks }, (_, i) => {
                const a = Math.PI + (i / (ticks - 1)) * Math.PI;
                const cos = Math.cos(a);
                const sin = Math.sin(a);
                return (
                    <line
                        key={i}
                        x1={cx + r1 * cos}
                        y1={cy + r1 * sin}
                        x2={cx + r2 * cos}
                        y2={cy + r2 * sin}
                        stroke="white"
                        strokeOpacity={i < filled ? 0.95 : 0.28}
                        strokeWidth="5"
                        strokeLinecap="round"
                    />
                );
            })}
        </svg>
    );
}