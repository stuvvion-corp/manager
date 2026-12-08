import { ArrowRight, ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export const TONE = { ok: 'var(--ok)', warn: 'var(--warn)', brand: 'var(--primary)', muted: 'var(--muted-foreground)' } as const;
export type Tone = keyof typeof TONE;

export function Pill({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) {
    return (
        <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
            style={{
                background: `color-mix(in oklab, ${TONE[tone]} 18%, transparent)`,
                boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${TONE[tone]} 35%, transparent)`,
            }}
        >
            {children}
        </span>
    );
}

export function Delta({ now, prev, inverse, percent }: { now: number; prev: number; inverse?: boolean; percent?: boolean }) {
    let label: string;
    let d: number;

    if (percent) {
        if (prev === 0) return now === 0 ? <Pill>Sin cambios</Pill> : <Pill tone="ok">Nuevo</Pill>;
        d = Math.round(((now - prev) / prev) * 100);
        label = `${d > 0 ? '+' : ''}${d}%`;
    } else {
        d = now - prev;
        label = `${d > 0 ? '+' : ''}${d}`;
    }

    if (d === 0) return <Pill>Sin cambios</Pill>;
    const good = inverse ? d < 0 : d > 0;

    return (
        <Pill tone={good ? 'ok' : 'brand'}>
            {d > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
            {label}
        </Pill>
    );
}

export function Kpi({ label, value, sub, to, chip, aside }: { label: string; value: string | number; sub?: string; to: string; chip?: ReactNode; aside?: ReactNode }) {
    return (
        <Link to={to} className="group block rounded-3xl focus-visible:outline-2 focus-visible:outline-ring">
            <div className="glass flex h-full flex-col justify-between gap-4 p-5 transition-transform duration-200 group-hover:-translate-y-0.5">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-sm text-muted-foreground">{label}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span className="text-3xl font-semibold tracking-tight tabular-nums xl:text-4xl">{value}</span>
                            {chip}
                        </div>
                    </div>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
                <div className="flex items-end justify-between gap-3">
                    <p className="text-xs text-muted-foreground">{sub}</p>
                    {aside}
                </div>
            </div>
        </Link>
    );
}

export type Attention = { key: string; tone: Tone; tag: string; title: string; body: string; cta: string; to: string; weight: number };

export function AttentionCard({ rank, item }: { rank: number; item: Attention }) {
    return (
        <div className="glass-inset flex flex-col gap-2 rounded-2xl p-4">
            <div className="flex items-center gap-2">
                <span className="grid size-5 place-items-center rounded-md bg-foreground/10 text-[11px] font-semibold">{rank}</span>
                <Pill tone={item.tone}>{item.tag}</Pill>
            </div>
            <p className="text-sm font-medium">{item.title}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{item.body}</p>
            <Link to={item.to} className="mt-auto inline-flex items-center gap-1 pt-2 text-xs font-medium text-primary hover:underline">
                {item.cta}
                <ArrowRight className="size-3" />
            </Link>
        </div>
    );
}

export function Metrics({ rows }: { rows: { label: string; value: ReactNode }[] }) {
    return (
        <ul className="divide-y divide-border/60">
            {rows.map((r) => (
                <li key={r.label} className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0">
                    <span className="text-muted-foreground">{r.label}</span>
                    <span className="font-medium tabular-nums">{r.value}</span>
                </li>
            ))}
        </ul>
    );
}

export function Coverage({ value, color = 'var(--chart-3)' }: { value: number; color?: string }) {
    return (
        <div className="mb-4">
            <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-3xl font-semibold tracking-tight tabular-nums">{value}%</span>
            </div>
            <div className="glass-track h-2 overflow-hidden">
                <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${value}%`, background: color, boxShadow: `0 0 12px ${color}` }} />
            </div>
        </div>
    );
}