import { ChevronsUpDown, LogOut, Moon, Settings, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar';
import { useAppearance } from '@/hooks/use-appearance';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePermissions } from '@/hooks/use-permissions';
import { useSession } from '@/hooks/use-session';
import { signOutEverywhere } from '@/lib/sso';
import { initials } from '@/components/shared/user-avatar';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Nombre visible: displayName > name > given+family > email (parte local) > username (solo si no es un UUID). */
function resolveDisplayName(snap: unknown): string {
    const s = (snap ?? {}) as Record<string, unknown>;
    const str = (k: string) => (typeof s[k] === 'string' && (s[k] as string).trim() ? (s[k] as string).trim() : '');
    const full = [str('givenName') || str('firstName'), str('familyName') || str('lastName')].filter(Boolean).join(' ');
    const email = str('email');
    const username = str('username');
    return (
        str('displayName') ||
        str('fullName') ||
        str('name') ||
        full ||
        (email ? email.split('@')[0] : '') ||
        (username && !UUID_RE.test(username) ? username : '') ||
        ''
    );
}

export function NavUser() {
    const snap = useSession();
    const { roles } = usePermissions();
    const roleLabels = roles.map((r) => r.replace('platform-', ''));
    return (
        <UserMenu
            name={resolveDisplayName(snap) || 'Usuario'}
            subtitle={roleLabels.join(', ') || 'Sin roles'}
            details={
                <div className="flex flex-wrap gap-1">
                    {roleLabels.length === 0
                        ? <span className="text-xs text-muted-foreground">Sin roles de plataforma</span>
                        : roleLabels.map((r) => <Badge key={r} variant="secondary">{r}</Badge>)}
                </div>
            }
            labels={{ light: 'Tema claro', dark: 'Tema oscuro', signOut: 'Cerrar sesión' }}
        >
            <DropdownMenuItem asChild><Link to="/settings/profile"><Settings />Ajustes</Link></DropdownMenuItem>
        </UserMenu>
    );
}

/** Account menu at the foot of the sidebar, shared by the staff console and the customer portal. `children` are its own links. */
export function UserMenu({ name, subtitle, details, labels, children }: {
    name: string; subtitle: string; details?: ReactNode; labels: { light: string; dark: string; signOut: string }; children: ReactNode;
}) {
    const { state } = useSidebar();
    const isMobile = useIsMobile();
    const { theme, toggle } = useAppearance();
    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <SidebarMenuButton asChild size="lg" className="data-[state=open]:bg-sidebar-accent">
                        <DropdownMenuTrigger>
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold uppercase text-primary-foreground">{initials(name)}</div>
                            <div className="grid flex-1 text-left text-sm leading-tight">
                                <span className="truncate font-medium">{name}</span>
                                <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
                            </div>
                            <ChevronsUpDown className="ml-auto size-4" />
                        </DropdownMenuTrigger>
                    </SidebarMenuButton>
                    <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg" align="end" side={isMobile ? 'bottom' : state === 'collapsed' ? 'left' : 'bottom'}>
                        <DropdownMenuGroup>
                            <DropdownMenuLabel className="space-y-1">
                                <div className="truncate text-sm font-medium">{name}</div>
                                {details}
                            </DropdownMenuLabel>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        {children}
                        <DropdownMenuItem onClick={toggle}>{theme === 'dark' ? <Sun /> : <Moon />}{theme === 'dark' ? labels.light : labels.dark}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void signOutEverywhere()}><LogOut />{labels.signOut}</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
