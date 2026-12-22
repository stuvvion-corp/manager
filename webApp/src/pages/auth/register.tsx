import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthForm, FormField } from '@/components/auth-parts';
import { t } from '@/i18n';
import AuthLayout from '@/layouts/auth-layout';
import { rememberIntent } from '@/lib/portal';
import { publicCall, session } from '@/lib/session';

const labelOf = (key: string) => { const s = key.replace(/[._-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

/** Customer self-registration (creates the organization and its first owner). Staff accounts are created by an administrator. */
export default function Register() {
    const [org, setOrg] = useState('');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [terms, setTerms] = useState(false);
    const [qs] = useSearchParams();
    const plan = qs.get('plan');
    const app = qs.get('app');
    useEffect(() => { rememberIntent(plan, app); }, [plan, app]);
    return (
        <AuthLayout tab="register" title={t('registerTitle')} description={t('registerHint')}>
            {plan && (
                <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-center text-sm">
                    <span className="text-muted-foreground">{t('chosenPlan')}: </span><strong>{labelOf(plan)}</strong>{app ? <span className="text-muted-foreground"> · {labelOf(app)}</span> : null}
                    <p className="mt-1 text-xs text-muted-foreground">{t('chosenPlanHint')}</p>
                </div>
            )}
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
        </AuthLayout>
    );
}
