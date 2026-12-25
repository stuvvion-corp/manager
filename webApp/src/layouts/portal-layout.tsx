import { Outlet, useOutletContext } from 'react-router-dom';
import { PortalSidebar } from '@/components/portal/portal-sidebar';
import { useCrumbs } from '@/hooks/use-crumbs';
import { useProfile } from '@/hooks/use-profile';
import AppSidebarLayout from '@/layouts/app/app-sidebar-layout';
import type { TenantProfile } from '@/lib/portal';

export type PortalContext = { profile: TenantProfile | null; profileLoading: boolean; profileError: string | null; reloadProfile: () => void };
/** Profile of the signed-in customer, loaded once by the shell (pages must not fetch `/tenant/me` again). */
export const usePortal = () => useOutletContext<PortalContext>();

/** Customer portal shell: the same sidebar, sticky header and content frame as the staff console, with the customer's own menu. */
export default function PortalLayout() {
    const { data, loading, error, reload } = useProfile();
    const ctx: PortalContext = { profile: data, profileLoading: loading, profileError: error, reloadProfile: () => void reload() };
    return (
        <AppSidebarLayout breadcrumbs={useCrumbs()} sidebar={<PortalSidebar profile={data} />}>
            <Outlet context={ctx} />
        </AppSidebarLayout>
    );
}
