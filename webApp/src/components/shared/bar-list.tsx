/** Barras horizontales ordenadas, con la parte de cada fila sobre el total. */
export function BarList({ rows, format = String, onSelect }: {
    rows: { key: string; label: string; value: number }[]; format?: (n: number) => string; onSelect?: (key: string) => void;
}) {
    const total = rows.reduce((s, r) => s + r.value, 0) || 1;
    const max = Math.max(...rows.map((r) => r.value), 1);
    return (
        <ul className="grid max-h-72 gap-2 overflow-y-auto pe-1">
            {[...rows].sort((a, b) => b.value - a.value).map((r) => (
                <li key={r.key}>
                    <button type="button" disabled={!onSelect} onClick={() => onSelect?.(r.key)} className="grid w-full gap-1 text-left text-sm">
                        <span className="flex justify-between gap-3">
                            <span className="truncate">{r.label}</span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">{format(r.value)} · {Math.round((r.value / total) * 100)}%</span>
                        </span>
                        <span className="glass-track block h-2 overflow-hidden rounded-full">
                            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: 'var(--chart-1)' }} />
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}
