import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AuthForm, BackToLogin, FormField } from '@/components/auth-parts';
import { t } from '@/i18n';
import AuthLayout from '@/layouts/auth-layout';
import { publicCall, session } from '@/lib/session';

/** The email link carries `?token=…`. The token is consumed once. */
export default function VerifyEmail() {
    const [params] = useSearchParams();
    const [token, setToken] = useState(params.get('token') ?? '');
    const [email, setEmail] = useState('');
    return (
        <AuthLayout title={t('verifyTitle')} description={t('verifyHint')}>
            <AuthForm submitLabel={t('verifyAction')} canSubmit={token.trim() !== ''} onSubmit={async () => {
                await publicCall((done) => session.verifyEmail(token, done));
                return t('verifyDone');
            }}>
                <FormField label={t('verifyCode')} value={token} onChange={setToken} autoComplete="off" />
            </AuthForm>
            <AuthForm submitLabel={t('resend')} canSubmit={email.trim() !== ''} onSubmit={async () => {
                await publicCall((done) => session.resendVerification(email, done));
                return t('resendDone');
            }}>
                <FormField label={t('email')} value={email} onChange={setEmail} type="email" autoComplete="username" />
            </AuthForm>
            <BackToLogin />
        </AuthLayout>
    );
}
