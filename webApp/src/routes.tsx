import type { ReactNode } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { Gate, RequireAuth, RequireCustomer } from '@/components/route-guards';
import type { usePermissions } from '@/hooks/use-permissions';
import { t } from '@/i18n';
import Applications from '@/pages/applications';
import Audit from '@/pages/audit';
import Login from '@/pages/auth/login';
import Approvals from '@/pages/approvals';
import Billing from '@/pages/billing';
import Credentials from '@/pages/credentials';
import ForgotPassword from '@/pages/auth/forgot-password';
import Register from '@/pages/auth/register';
import ResetPassword from '@/pages/auth/reset-password';
import TwoFactorChallenge from '@/pages/auth/two-factor-challenge';
import VerifyEmail from '@/pages/auth/verify-email';
import Impersonations from '@/pages/impersonations';
import Incidents from '@/pages/incidents';
import IncidentShow from '@/pages/incidents/show';
import Integrations from '@/pages/integrations';
import Users from '@/pages/users';
import Roles from '@/pages/roles';
import ServiceAccounts from '@/pages/service-accounts';
import Privacy from '@/pages/privacy';
import Payments from '@/pages/payments';
import SettingsLayout from '@/layouts/settings/layout';
import AppearancePage from '@/pages/settings/appearance';
import Devices from '@/pages/settings/devices';
import Profile from '@/pages/settings/profile';
import Security from '@/pages/settings/security';
import Dashboard from '@/pages/dashboard';
import Organizations from '@/pages/organizations';
import Plans from '@/pages/plans';
import PlanShow from '@/pages/plans/show';
import Subscriptions from '@/pages/subscriptions';
import Usage from '@/pages/usage';
import PortalAccount from '@/pages/portal/account';
import PortalApps from '@/pages/portal/apps';
import PortalBilling from '@/pages/portal/billing';
import PortalOpenApp from '@/pages/portal/open-app';
import PortalPlans from '@/pages/portal/plans';
import PortalTeam from '@/pages/portal/team';

type Perms = ReturnType<typeof usePermissions>;
const crumbs = (...c: Array<[string, string]>) => ({ crumbs: c.map(([title, href]) => ({ title, href })) });
const gated = (allow: (p: Perms) => boolean, el: ReactNode) => <Gate allow={allow}>{el}</Gate>;

export const router = createBrowserRouter(
    [
        { path: '/login', element: <Login /> },
        { path: '/register', element: <Register /> },
        { path: '/forgot-password', element: <ForgotPassword /> },
        { path: '/reset-password', element: <ResetPassword /> },
        { path: '/verify-email', element: <VerifyEmail /> },
        { path: '/two-factor-challenge', element: <TwoFactorChallenge /> },
        { path: '/apps/:appKey/open', element: <PortalOpenApp /> },
        {
            path: '/portal', element: <RequireCustomer />,
            children: [
                { index: true, element: <PortalApps />, handle: crumbs([t('portalHome'), '/portal']) },
                { path: 'plans', element: <PortalPlans />, handle: crumbs([t('portalHome'), '/portal'], [t('portalPlans'), '/portal/plans']) },
                { path: 'billing', element: <PortalBilling />, handle: crumbs([t('portalHome'), '/portal'], [t('portalBilling'), '/portal/billing']) },
                { path: 'team', element: <PortalTeam />, handle: crumbs([t('portalHome'), '/portal'], [t('portalUsers'), '/portal/team']) },
                { path: 'account', element: <PortalAccount />, handle: crumbs([t('portalHome'), '/portal'], [t('portalAccount'), '/portal/account']) },
            ],
        },
        {
            element: <RequireAuth />,
            children: [
                { path: '/', element: <Dashboard />, handle: crumbs(['Dashboard', '/']) },
                { path: '/organizations', element: gated((p) => p.canReadPlatform, <Organizations />), handle: crumbs(['Clientes', '/organizations']) },
                { path: '/applications', element: gated((p) => p.canReadPlatform, <Applications />), handle: crumbs(['Aplicaciones', '/applications']) },
                { path: '/plans', element: gated((p) => p.canReadPlatform, <Plans />), handle: crumbs(['Planes', '/plans']) },
                { path: '/plans/:planId', element: gated((p) => p.canReadPlatform, <PlanShow />), handle: crumbs(['Planes', '/plans'], ['Versiones', '#']) },
                { path: '/subscriptions', element: gated((p) => p.canReadPlatform, <Subscriptions />), handle: crumbs(['Suscripciones', '/subscriptions']) },
                { path: '/usage', element: gated((p) => p.canReadPlatform, <Usage />), handle: crumbs(['Consumo', '/usage']) },
                { path: '/billing', element: gated((p) => p.canBilling, <Billing />), handle: crumbs(['Facturación', '/billing']) },
                { path: '/audit', element: gated((p) => p.canAudit, <Audit />), handle: crumbs(['Auditoría', '/audit']) },
                { path: '/approvals', element: gated((p) => p.canReadPlatform, <Approvals />), handle: crumbs(['Aprobaciones', '/approvals']) },
                { path: '/incidents', element: gated((p) => p.canReadPlatform, <Incidents />), handle: crumbs(['Incidentes', '/incidents']) },
                { path: '/incidents/:id', element: gated((p) => p.canReadPlatform, <IncidentShow />), handle: crumbs(['Incidentes', '/incidents'], ['Detalle', '#']) },
                { path: '/impersonations', element: gated((p) => p.canReadImpersonation, <Impersonations />), handle: crumbs(['Impersonación', '/impersonations']) },
                { path: '/integrations', element: gated((p) => p.canReadPlatform, <Integrations />), handle: crumbs(['Integraciones', '/integrations']) },
                { path: '/payments', element: gated((p) => p.canReadPlatform, <Payments />), handle: crumbs(['Pagos', '/payments']) },
                { path: '/users', element: gated((p) => p.canManageUsers, <Users />), handle: crumbs(['Usuarios', '/users']) },
                { path: '/roles', element: gated((p) => p.canReadPlatform, <Roles />), handle: crumbs(['Roles y permisos', '/roles']) },
                { path: '/service-accounts', element: gated((p) => p.canManageUsers, <ServiceAccounts />), handle: crumbs(['Cuentas de servicio', '/service-accounts']) },
                { path: '/credentials', element: gated((p) => p.canReadCredentials, <Credentials />), handle: crumbs(['Credenciales', '/credentials']) },
                { path: '/privacy', element: gated((p) => p.canReadPlatform, <Privacy />), handle: crumbs(['Privacidad', '/privacy']) },
                {
                    path: '/settings', element: <SettingsLayout />, handle: crumbs(['Ajustes', '/settings/profile']),
                    children: [
                        { index: true, element: <Navigate to="profile" replace /> },
                        { path: 'profile', element: <Profile /> },
                        { path: 'security', element: <Security /> },
                        { path: 'appearance', element: <AppearancePage /> },
                        { path: 'devices', element: <Devices /> },
                    ],
                },
                { path: '*', element: <p className="text-sm text-muted-foreground">Página no encontrada</p> },
            ],
        },
    ],
    { future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true } },
);