import { useState } from 'react';
import { AuthForm, BackToLogin, FormField } from '@/components/auth-parts';
import { t } from '@/i18n';
import AuthLayout from '@/layouts/auth-layout';
import { publicCall, session } from '@/lib/session';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    return (
        <AuthLayout title={t('forgotTitle')} description={t('forgotHint')}>
            <AuthForm submitLabel={t('sendLink')} canSubmit={email.trim() !== ''} onSubmit={async () => {
                // The account type is resolved server-side: ask both realms; the answer is generic either way.
                await Promise.allSettled([
                    publicCall((done) => session.forgotPassword('ADMIN', email, done)),
                    publicCall((done) => session.forgotPassword('CUSTOMER', email, done)),
                ]);
                return t('forgotSent'); // generic on purpose: never reveals whether the account exists
            }}>
                <FormField label={t('email')} value={email} onChange={setEmail} type="email" autoComplete="username" />
            </AuthForm>
            <BackToLogin />
        </AuthLayout>
    );
}
