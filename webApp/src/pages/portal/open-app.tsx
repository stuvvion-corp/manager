import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { Splash } from '@/components/route-guards';
import { Alert } from '@/components/ui/alert';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { clearReturnTo, rememberReturnTo, safeNavigate } from '@/lib/portal';

/**
 * Entry point the apps use for "Sign in" (`MANAGEMENT_PORTAL_URL/apps/<appKey>/open?state=…`, e.g. StuvGraph CMS /login):
 * signs the customer in if needed, asks Management for a one-time launch code bound to that app and the app's `state`,
 * and continues to the app in the same tab. Staff accounts are sent to the console: apps are opened as a customer.
 */
export default function OpenApp() {
    const snap = useSession();
    const { appKey = '' } = useParams();
    const [params] = useSearchParams();
    const location = useLocation();
    const [failure, setFailure] = useState<string | null>(null);
    const started = useRef(false);
    const signedInCustomer = snap?.status === 'SIGNED_IN' && snap.portal === 'CUSTOMER';

    useEffect(() => {
        if (!signedInCustomer || started.current) return;
        started.current = true;
        clearReturnTo();
        const state = params.get('state');
        api.post<{ launchUrl: string }>(`/api/v1/tenant/apps/${encodeURIComponent(appKey)}/launch`, state ? { state } : {})
            .then((r) => safeNavigate(r.launchUrl, false))
            .catch((e) => setFailure(errorMessage(e)));
    }, [signedInCustomer, appKey, params]);

    if (!snap || snap.status === 'UNKNOWN' || snap.status === 'SIGNING_IN') return <Splash />;
    if (snap.status !== 'SIGNED_IN') { rememberReturnTo(location.pathname + location.search); return <Navigate to="/login" replace />; }
    if (snap.portal !== 'CUSTOMER') return <Navigate to="/" replace />;
    if (failure) {
        return (
            <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
                <Alert variant="destructive" role="alert">{failure}</Alert>
                <Link to="/portal" className="text-sm underline underline-offset-4">Ir a mis aplicaciones</Link>
            </div>
        );
    }
    return <Splash />;
}
