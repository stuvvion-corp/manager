import { cn } from '@/lib/utils';

/** Two-letter initials from a display name or e-mail ("Allan Vélez" → "AV", "ana@x.com" → "AN"). */
export function initials(name: string): string {
    const parts = name.split('@')[0].split(/[\s._-]+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const SIZE = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-16 text-xl' } as const;

/** Round avatar with initials on a solid surface (no picture upload exists in Management). */
export function UserAvatar({ name, size = 'md', className }: { name: string; size?: keyof typeof SIZE; className?: string }) {
    return (
        <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full border border-border bg-muted font-semibold uppercase text-foreground', SIZE[size], className)}>
            {initials(name)}
        </span>
    );
}
