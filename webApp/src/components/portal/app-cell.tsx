import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Catalog names come as "StuvGraph – The Integrated Content Platform.": product name and tagline. */
export function splitAppName(name: string): { title: string; tagline: string } {
    const [title, ...rest] = name.split(/\s+[–—-]\s+/);
    return { title, tagline: rest.join(' – ').replace(/\.$/, '') };
}

/** App of the catalog in a list: initial, product name and tagline. `extra` goes under the name on phones. */
export function AppCell({ name, active, extra }: { name: string; active: boolean; extra?: ReactNode }) {
    const { title, tagline } = splitAppName(name);
    return (
        <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold uppercase', active ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground')}>{title.slice(0, 1)}</span>
            <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={name}>{title}</p>
                {tagline && <p className="hidden truncate text-xs text-muted-foreground sm:block">{tagline}</p>}
                {extra && <div className="mt-1 md:hidden">{extra}</div>}
            </div>
        </div>
    );
}
