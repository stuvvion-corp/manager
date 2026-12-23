import { Activity, Building2, KeyRound, LockKeyhole, ShieldCheck, Users as UsersIcon, Bot, CreditCard, FileText, Gauge, Layers, LayoutDashboard, Package, Plug, ScrollText, Siren, UserCog, UserRoundCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import AppLogo from '@/components/app-logo';
import { NavMain, type NavItem } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { usePermissions } from '@/hooks/use-permissions';

export function AppSidebar() {
    const p = usePermissions();
    const general: NavItem[] = [{ title: 'Dashboard', to: '/', icon: LayoutDashboard }];
    const management: NavItem[] = p.canReadPlatform ? [
        { title: 'Clientes', to: '/organizations', icon: Building2 },
        { title: 'Aplicaciones', to: '/applications', icon: Package },
        { title: 'Planes', to: '/plans', icon: Layers },
        { title: 'Suscripciones', to: '/subscriptions', icon: CreditCard },
        { title: 'Consumo', to: '/usage', icon: Gauge },
    ] : [];
    const finance: NavItem[] = [
        ...(p.canBilling ? [{ title: 'Facturación', to: '/billing', icon: FileText }] : []),
        ...(p.canReadPlatform ? [{ title: 'Pagos', to: '/payments', icon: Wallet }] : []),
    ];
    const ops: NavItem[] = p.canReadPlatform ? [
        ...(p.canOperate ? [{ title: 'Observabilidad', to: '/observability', icon: Activity }] : []),
        { title: 'Incidentes', to: '/incidents', icon: Siren },
        { title: 'Aprobaciones', to: '/approvals', icon: UserRoundCheck },
        { title: 'Integraciones', to: '/integrations', icon: Plug },
        ...(p.canReadImpersonation ? [{ title: 'Impersonación', to: '/impersonations', icon: UserCog }] : []),
        ...(p.canAudit ? [{ title: 'Auditoría', to: '/audit', icon: ScrollText }] : []),
    ] : [];
    const access: NavItem[] = [
        ...(p.canManageUsers ? [{ title: 'Usuarios', to: '/users', icon: UsersIcon }] : []),
        ...(p.canReadPlatform ? [{ title: 'Roles y permisos', to: '/roles', icon: KeyRound }] : []),
        ...(p.canManageUsers ? [{ title: 'Cuentas de servicio', to: '/service-accounts', icon: Bot }] : []),
        ...(p.canReadCredentials ? [{ title: 'Credenciales', to: '/credentials', icon: LockKeyhole }] : []),
        ...(p.canReadPlatform ? [{ title: 'Privacidad', to: '/privacy', icon: ShieldCheck }] : []),
    ];
    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link to="/">
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>
            <SidebarContent>
                <NavMain label="General" items={general} />
                <NavMain label="Gestión" items={management} />
                <NavMain label="Finanzas" items={finance} />
                <NavMain label="Operaciones" items={ops} />
                <NavMain label="Acceso y cumplimiento" items={access} />
            </SidebarContent>
            <SidebarFooter><NavUser /></SidebarFooter>
        </Sidebar>
    );
}
