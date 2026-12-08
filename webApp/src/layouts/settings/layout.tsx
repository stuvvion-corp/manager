import { Fingerprint, MonitorSmartphone, Palette, UserRound } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { cn } from '@/lib/utils';

const nav = [
    { to: '/settings/profile', title: 'Perfil', icon: UserRound },
    { to: '/settings/security', title: 'Seguridad', icon: Fingerprint },
    { to: '/settings/appearance', title: 'Apariencia', icon: Palette },
    { to: '/settings/devices', title: 'Dispositivos', icon: MonitorSmartphone },
];

export default function SettingsLayout() {
    return (
        <>
            <PageHeader title="Ajustes" description="Administra tu cuenta, seguridad y preferencias." />
            <div className="flex flex-col gap-6 lg:flex-row">
                <nav className="glass flex h-fit shrink-0 gap-1 p-2 lg:w-56 lg:flex-col" aria-label="Ajustes">
                    {nav.map(({ to, title, icon: Icon }) => (
                        <NavLink key={to} to={to} className={({ isActive }) => cn('flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors', isActive ? 'bg-[var(--glass-fill-strong)] font-semibold text-accent-foreground shadow-[inset_0_1px_0_var(--glass-stroke)]' : 'text-muted-foreground hover:text-foreground')}>
                            <Icon className="size-4" />{title}
                        </NavLink>
                    ))}
                </nav>
                <div className="min-w-0 flex-1 space-y-6"><Outlet /></div>
            </div>
        </>
    );
}
