import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { usePermissions } from '@/hooks/use-permissions';
import { useSession } from '@/hooks/use-session';
import { t } from '@/i18n';
import AppLayout from '@/layouts/app-layout';
import PortalLayout from '@/layouts/portal-layout';

export function Splash() {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>;
}

/** Protección de rutas: sin sesión → /login; con sesión renderiza el layout y la ruta hija. */
export function RequireAuth() {
    const snap = useSession();
    if (!snap || snap.status === 'UNKNOWN' || snap.status === 'SIGNING_IN') return <Splash />;
    if (snap.status === 'MFA_REQUIRED') return <Navigate to="/two-factor-challenge" replace />;
    if (snap.status !== 'SIGNED_IN') return <Navigate to="/login" replace />;
    if (snap.portal === 'CUSTOMER') return <Navigate to="/portal" replace />; // customers never see the staff console
    return <AppLayout />;
}

/** Customer portal guard (separate route tree under /portal). Staff are sent back to the console. */
export function RequireCustomer() {
    const snap = useSession();
    if (!snap || snap.status === 'UNKNOWN' || snap.status === 'SIGNING_IN') return <Splash />;
    if (snap.status !== 'SIGNED_IN') return <Navigate to="/login" replace />;
    if (snap.portal !== 'CUSTOMER') return <Navigate to="/" replace />;
    return <PortalLayout />;
}

/** Oculta páginas según rol (pista de UI; el backend responde 403 igualmente). */
export function Gate({ allow, children }: { allow: (p: ReturnType<typeof usePermissions>) => boolean; children: ReactNode }) {
    const p = usePermissions();
    if (!allow(p)) return <Alert variant="destructive">No tienes permisos para ver esta sección.</Alert>;
    return <>{children}</>;
}