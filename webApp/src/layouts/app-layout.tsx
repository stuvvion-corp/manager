import { Outlet } from 'react-router-dom';
import { useCrumbs } from '@/hooks/use-crumbs';
import AppSidebarLayout from '@/layouts/app/app-sidebar-layout';

/** Los breadcrumbs viven en `handle.crumbs` de cada ruta (equivalente a `Page.layout = { breadcrumbs }`). */
export default function AppLayout() {
    return <AppSidebarLayout breadcrumbs={useCrumbs()}><Outlet /></AppSidebarLayout>;
}
