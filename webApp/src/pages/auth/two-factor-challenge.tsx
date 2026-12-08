import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthForm, FormField } from '@/components/auth-parts';
import { Splash } from '@/components/route-guards';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { t } from '@/i18n';
import AuthLayout from '@/layouts/auth-layout';
import { session } from '@/lib/session';

/** Second step for administrators with TOTP enabled. The challenge lives in memory only. */
export default function TwoFactorChallenge() {
    const snap = useSession();
    const [code, setCode] = useState('');
    const [recovery, setRecovery] = useState(false);
    if (!snap || snap.status === 'UNKNOWN') return <Splash />;
    if (snap.status === 'SIGNED_IN') return <Navigate to="/" replace />;
    if (snap.status !== 'MFA_REQUIRED' && snap.status !== 'SIGNING_IN') return <Navigate to="/login" replace />;
    return (
        <AuthLayout title={t('mfaTitle')} description={recovery ? t('mfaHintRecovery') : t('mfaHintApp')}>
            {snap.message && <Alert variant="destructive" role="alert">{snap.message}</Alert>}
            <AuthForm
                submitLabel={t('mfaVerify')}
                canSubmit={snap.status === 'MFA_REQUIRED' && code.trim() !== ''}
                onSubmit={async () => { session.submitTwoFactor(code, recovery); setCode(''); }}
            >
                <FormField label={recovery ? t('mfaRecoveryCode') : t('mfaCode')} value={code} onChange={(v) => setCode(v.slice(0, 20))} autoComplete="one-time-code" />
            </AuthForm>
            <div className="flex flex-col gap-1 text-center">
                <Button variant="link" onClick={() => { setRecovery(!recovery); setCode(''); }}>{recovery ? t('mfaUseApp') : t('mfaUseRecovery')}</Button>
                <Button variant="link" onClick={() => session.cancelTwoFactor()}>{t('backToSignIn')}</Button>
            </div>
        </AuthLayout>
    );
}
