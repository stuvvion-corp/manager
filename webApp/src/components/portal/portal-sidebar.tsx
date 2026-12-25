import { CreditCard, LayoutDashboard, Layers, Receipt, UserRound, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { UserMenu } from '@/components/nav-user';
import { RoleBadge } from '@/components/portal/role-badge';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { t } from '@/i18n';
import { isOwner, type TenantProfile } from '@/lib/portal';

/** Customer menu. Members lack `tenant:members:manage`, so "Users" is only listed for owners (and never before the profile arrives). */
export function PortalSidebar({ profile }: { profile: TenantProfile | null }) {
    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild><Link to="/portal"><AppLogo /></Link></SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>
            <SidebarContent>
                <NavMain label={t('navGeneral')} items={[{ title: t('portalHome'), to: '/portal', icon: LayoutDashboard, exact: true }]} />
                <NavMain label={t('organization')} items={[
                    ...(isOwner(profile) ? [{ title: t('portalUsers'), to: '/portal/team', icon: Users }] : []),
                    { title: t('portalPlans'), to: '/portal/plans', icon: Layers },
                ]} />
                <NavMain label={t('navFinance')} items={[{ title: t('portalBilling'), to: '/portal/billing', icon: Receipt }]} />
                <NavMain label={t('navSettings')} items={[{ title: t('portalAccount'), to: '/portal/account', icon: UserRound }]} />
            </SidebarContent>
            <SidebarFooter>
                <UserMenu
                    name={profile?.displayName || profile?.email || '…'}
                    subtitle={profile?.organizationName ?? ''}
                    details={profile && <><div className="truncate text-xs font-normal text-muted-foreground">{profile.email}</div><RoleBadge role={profile.role} /></>}
                    labels={{ light: t('themeLight'), dark: t('themeDark'), signOut: t('signOut') }}
                >
                    <DropdownMenuItem asChild><Link to="/portal/account"><UserRound />{t('portalAccount')}</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/portal/billing"><CreditCard />{t('portalBilling')}</Link></DropdownMenuItem>
                </UserMenu>
            </SidebarFooter>
        </Sidebar>
    );
}
