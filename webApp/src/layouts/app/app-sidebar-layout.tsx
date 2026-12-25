import type { ReactNode } from 'react';
import { AppContent } from '@/components/app-content';
import { AppShell } from '@/components/app-shell';
import { AppSidebar } from '@/components/app-sidebar';
import { AppSidebarHeader, type Crumb } from '@/components/app-sidebar-header';
import { Ambient } from '@/components/ambient';
import { PageHeaderSlotProvider } from '@/components/page-header-slot';

export default function AppSidebarLayout({ children, breadcrumbs = [], sidebar = <AppSidebar /> }: { children: ReactNode; breadcrumbs?: Crumb[]; sidebar?: ReactNode }) {
    return (
        <AppShell>
            <Ambient />
            {sidebar}
            {/* isolate: The orbs (-z-10) are positioned at the bottom of the container, beneath all the other contents. */}
            <AppContent variant="sidebar" className="no-scrollbar relative isolate overflow-x-clip bg-transparent!">
                <PageHeaderSlotProvider>
                    <AppSidebarHeader breadcrumbs={breadcrumbs} />
                    <div className="flex w-full flex-1 flex-col gap-6 p-4 sm:p-6">{children}</div>
                </PageHeaderSlotProvider>
            </AppContent>
        </AppShell>
    );
}