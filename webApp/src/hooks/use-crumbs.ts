import { useMatches } from 'react-router-dom';
import type { Crumb } from '@/components/app-sidebar-header';

/** Breadcrumbs of the current page: the `handle.crumbs` of the deepest route that declares them. */
export function useCrumbs(): Crumb[] {
    const match = [...useMatches()].reverse().find((m) => (m.handle as { crumbs?: Crumb[] } | undefined)?.crumbs);
    return (match?.handle as { crumbs: Crumb[] } | undefined)?.crumbs ?? [];
}
