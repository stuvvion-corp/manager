import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthForm, BackToLogin, FormField } from '@/components/auth-parts';
import { t } from '@/i18n';
import AuthLayout from '@/layouts/auth-layout';
import { publicCall, session } from '@/lib/session';

/** Customer self-registration (creates the organization and its first owner). Staff accounts are created by an administrator. */
export default function Register() {
    const [org, setOrg] = useState('');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [terms, setTerms] = useState(false);
    return (
        <AuthLayout tab="register" title={t('registerTitle')} description={t('registerHint')}>
            <AuthForm
                submitLabel={t('registerAction')}
                canSubmit={org.trim() !== '' && name.trim() !== '' && email.trim() !== '' && password.length >= 12 && terms}
                onSubmit={async () => {
                    await publicCall((done) => session.register(org, name, email, password, terms, done));
                    setPassword('');
                    return t('registerDone');
                }}
            >
                <FormField label={t('organizationName')} value={org} onChange={setOrg} autoComplete="organization" />
                <FormField label={t('yourName')} value={name} onChange={setName} autoComplete="name" />
                <FormField label={t('email')} value={email} onChange={setEmail} type="email" autoComplete="username" />
                <FormField label={t('password')} value={password} onChange={setPassword} type="password" autoComplete="new-password" hint={t('passwordRules')} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />{t('acceptTerms')}</label>
            </AuthForm>
            <p className="text-center text-sm text-muted-foreground"><Link to="/verify-email" className="underline underline-offset-4">{t('verifyTitle')}</Link></p>
            <BackToLogin />
        </AuthLayout>
    );
}
