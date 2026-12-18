import { LogOut } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import AppLogo from '@/components/app-logo';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { t } from '@/i18n';
import { signOutEverywhere } from '@/lib/sso';
import { cn } from '@/lib/utils';

const tabs = [
    { to: '/portal', end: true, label: () => t('portalApps') },
    { to: '/portal/plans', end: false, label: () => t('portalPlans') },
    { to: '/portal/billing', end: false, label: () => t('portalBilling') },
    { to: '/portal/team', end: false, label: () => t('portalTeam') },
    { to: '/portal/account', end: false, label: () => t('portalAccount') },
];

/** Customer portal shell: top navigation, no staff sidebar. */
export default function PortalLayout() {
    const snap = useSession();
    return (
        <div className="mx-auto min-h-dvh max-w-6xl space-y-6 p-3 sm:p-6 lg:p-8">
            <header className="glass-float sticky top-3 z-30 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl px-3 py-2.5 sm:px-5 md:grid-cols-[auto_1fr_auto]">
                <AppLogo />
                <div className="flex items-center gap-3 md:order-3">
                    <span className="hidden max-w-48 truncate text-sm text-muted-foreground lg:inline">{snap?.username}</span>
                    <Button variant="outline" size="sm" onClick={() => void signOutEverywhere()}><LogOut /><span className="hidden sm:inline">{t('signOut')}</span></Button>
                </div>
                <nav className="no-scrollbar col-span-2 -mx-1 flex gap-1 overflow-x-auto px-1 md:order-2 md:col-span-1 md:justify-center" aria-label="Portal">
                    {tabs.map((x) => (
                        <NavLink key={x.to} to={x.to} end={x.end} className={({ isActive }) => cn('shrink-0 rounded-full px-4 py-2 text-sm whitespace-nowrap transition-colors', isActive ? 'bg-primary font-semibold text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>{x.label()}</NavLink>
                    ))}
                </nav>
            </header>
            <main className="min-w-0 space-y-6"><Outlet /></main>
        </div>
    );
}
