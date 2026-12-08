import type { PaymentRow } from '@/lib/dashboard-types';

export const ts = (iso: string) => new Date(iso).getTime();

export const short = (s: string | null | undefined) => (s ? s.slice(0, 8) : '—');

export function money(minor: number, currency: string) {
    try {
        return new Intl.NumberFormat('es-EC', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100);
    } catch {
        return `${(minor / 100).toFixed(2)} ${currency}`;
    }
}

export function ago(iso: string) {
    const s = Math.max(0, (Date.now() - ts(iso)) / 1000);
    if (s < 60) return 'ahora';
    const m = s / 60;
    if (m < 60) return `hace ${Math.floor(m)} min`;
    const h = m / 60;
    if (h < 24) return `hace ${Math.floor(h)} h`;
    return `hace ${Math.floor(h / 24)} d`;
}

export const isStale = (iso: string | null, days: number) => !iso || Date.now() - ts(iso) > days * 86_400_000;

export const settledAt = (p: PaymentRow) => ts(p.settledAt ?? p.createdAt);

export function sumByCurrency(payments: PaymentRow[]): [string, number][] {
    const m = new Map<string, number>();
    for (const p of payments) m.set(p.currency, (m.get(p.currency) ?? 0) + p.amountMinor);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function countBy<T>(items: T[], key: (t: T) => string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const i of items) {
        const k = key(i);
        out[k] = (out[k] ?? 0) + 1;
    }
    return out;
}

export const top = (rec: Record<string, number>, n: number) =>
    Object.entries(rec)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n);