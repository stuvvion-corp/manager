import { CreditCard, Home, LayoutGrid, LogOut, Moon, Receipt, Sun, UserRound, Users } from 'lucide-react';
import type { AnchorHTMLAttributes, ComponentType } from 'react';
import { forwardRef } from 'react';
import { Link, NavLink, Outlet, useMatch, useOutletContext } from 'react-router-dom';
import { UserAvatar } from '@/components/shared/user-avatar';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppearance } from '@/hooks/use-appearance';
import { useProfile } from '@/hooks/use-profile';
import { t, type Key } from '@/i18n';
import { isOwner, type TenantProfile } from '@/lib/portal';
import { signOutEverywhere } from '@/lib/sso';
import { cn } from '@/lib/utils';

type Item = { to: string; end: boolean; label: Key; icon: ComponentType<{ className?: string }>; ownerOnly?: boolean };
const items: Item[] = [
    { to: '/portal', end: true, label: 'portalHome', icon: Home },
    { to: '/portal/team', end: false, label: 'portalUsers', icon: Users, ownerOnly: true },
    { to: '/portal/plans', end: false, label: 'portalPlans', icon: LayoutGrid },
    { to: '/portal/billing', end: false, label: 'portalBilling', icon: Receipt },
    { to: '/portal/account', end: false, label: 'portalAccount', icon: UserRound },
];

export type PortalContext = { profile: TenantProfile | null; profileLoading: boolean; profileError: string | null; reloadProfile: () => void };
/** Profile of the signed-in customer, loaded once by the shell (pages must not fetch `/tenant/me` again). */
export const usePortal = () => useOutletContext<PortalContext>();

/**
 * Customer portal shell, modelled on an admin center: icon rail on the left (≥ md), bottom tab bar on phones,
 * top bar with the person's menu. Solid surfaces (bg-card + border), no glass.
 */
export default function PortalLayout() {
    const { data, loading, error, reload } = useProfile();
    const { theme, toggle } = useAppearance();
    // Members (role MEMBER) lack `tenant:members:manage`: hide the entry instead of showing a 403. Until the profile
    // arrives the entry stays hidden too.
    const visible = items.filter((i) => !i.ownerOnly || isOwner(data));
    const name = data?.displayName || data?.email || '';
    const ctx: PortalContext = { profile: data, profileLoading: loading, profileError: error, reloadProfile: () => void reload() };

    return (
        <TooltipProvider delayDuration={150}>
            <div className="flex min-h-dvh bg-background">
                <aside className="sticky top-0 hidden h-dvh w-[4.25rem] shrink-0 flex-col items-center gap-2 border-r border-border bg-sidebar py-3 md:flex" aria-label="Portal">
                    <Link to="/portal" className="mb-3 grid size-10 place-items-center" aria-label="STUVVION">
                        <img src="/brand/stuvvion_icon.svg" alt="" className="size-8 dark:hidden" />
                        <img src="/brand/stuvvion_icon_dark.svg" alt="" className="hidden size-8 dark:block" />
                    </Link>
                    <nav className="flex flex-col gap-1.5">
                        {visible.map((i) => (
                            <Tooltip key={i.to}>
                                <TooltipTrigger asChild><RailLink item={i} /></TooltipTrigger>
                                <TooltipContent side="right">{t(i.label)}</TooltipContent>
                            </Tooltip>
                        ))}
                    </nav>
                </aside>

                <div className="flex min-w-0 flex-1 flex-col">
                    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 sm:px-6">
                        <Link to="/portal" className="md:hidden" aria-label="STUVVION">
                            <img src="/brand/stuvvion_icon.svg" alt="" className="size-7 dark:hidden" />
                            <img src="/brand/stuvvion_icon_dark.svg" alt="" className="hidden size-7 dark:block" />
                        </Link>
                        <p className="truncate text-sm font-semibold sm:text-base">{t('adminCenter')}</p>
                        {data && <span className="hidden truncate text-sm text-muted-foreground lg:inline">· {data.organizationName}</span>}
                        <DropdownMenu>
                            <DropdownMenuTrigger className="ml-auto rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('portalAccount')}>
                                <UserAvatar name={name || '?'} size="sm" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuLabel className="space-y-0.5">
                                    <div className="truncate text-sm font-medium">{data?.displayName ?? '…'}</div>
                                    <div className="truncate text-xs font-normal text-muted-foreground">{data?.email}</div>
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild><Link to="/portal/account"><UserRound />{t('editProfile')}</Link></DropdownMenuItem>
                                <DropdownMenuItem asChild><Link to="/portal/billing"><CreditCard />{t('portalBilling')}</Link></DropdownMenuItem>
                                <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggle(); }}>{theme === 'dark' ? <Sun /> : <Moon />}{theme === 'dark' ? t('themeLight') : t('themeDark')}</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => void signOutEverywhere()}><LogOut />{t('signOut')}</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </header>

                    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 pb-24 sm:p-6 sm:pb-24 md:pb-8">
                        <Outlet context={ctx} />
                    </main>
                </div>

                <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] md:hidden"
                    style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }} aria-label="Portal">
                    {visible.map((i) => (
                        <NavLink key={i.to} to={i.to} end={i.end}
                            className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2 text-[11px] text-muted-foreground', isActive && 'text-primary')}>
                            <i.icon className="size-5" />
                            <span className="max-w-full truncate px-1">{t(i.label)}</span>
                        </NavLink>
                    ))}
                </nav>
            </div>
        </TooltipProvider>
    );
}

/**
 * Rail entry. The class is resolved here (not with NavLink's className function) because the tooltip trigger merges
 * classes as strings and would turn a function into garbage classes.
 */
const RailLink = forwardRef<HTMLAnchorElement, { item: Item } & AnchorHTMLAttributes<HTMLAnchorElement>>(({ item, className, ...rest }, ref) => {
    const active = useMatch({ path: item.to, end: item.end }) !== null;
    return (
        <Link ref={ref} to={item.to} aria-label={t(item.label)} aria-current={active ? 'page' : undefined} {...rest}
            className={cn('grid size-10 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                active && 'bg-primary/15 text-primary ring-1 ring-primary/40 hover:bg-primary/20 hover:text-primary', className)}>
            <item.icon className="size-5" />
        </Link>
    );
});
RailLink.displayName = 'RailLink';
