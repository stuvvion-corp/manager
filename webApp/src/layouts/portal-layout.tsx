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
        <div className="mx-auto min-h-dvh max-w-5xl space-y-6 p-4 sm:p-8">
            <header className="glass flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <AppLogo />
                <nav className="flex flex-wrap gap-1" aria-label="Portal">
                    {tabs.map((x) => (
                        <NavLink key={x.to} to={x.to} end={x.end} className={({ isActive }) => cn('rounded-full px-4 py-2 text-sm transition-colors', isActive ? 'bg-[var(--glass-fill-strong)] font-semibold' : 'text-muted-foreground hover:text-foreground')}>{x.label()}</NavLink>
                    ))}
                </nav>
                <div className="flex items-center gap-3">
                    <span className="hidden text-sm text-muted-foreground sm:inline">{snap?.username}</span>
                    <Button variant="outline" size="sm" onClick={() => void signOutEverywhere()}><LogOut />{t('signOut')}</Button>
                </div>
            </header>
            <main className="space-y-6"><Outlet /></main>
        </div>
    );
}
