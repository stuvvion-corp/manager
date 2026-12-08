import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { AuthForm, FormField } from '@/components/auth-parts';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { QueryState } from '@/components/shared/query-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import { session } from '@/lib/session';

type Overview = { id: string; email: string; displayName: string; roles: string[]; twoFactorEnabled: boolean; recoveryCodesRemaining: number };
type AuthSession = { id: string; ip?: string | null; userAgent?: string | null; lastUsedAt: string; current: boolean };

/** Self-service security for platform staff: password, TOTP (+ recovery codes) and active sessions. All served by Management itself. */
export default function Security() {
    const account = useApi<Overview>('/api/v1/me/account');
    const sessions = useApi<AuthSession[]>('/api/v1/me/account/sessions');
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    // TOTP enrolment state: password → (secret shown) → code → recovery codes.
    const [pwd, setPwd] = useState('');
    const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
    const [code, setCode] = useState('');
    const [codes, setCodes] = useState<string[] | null>(null);
    const [off, setOff] = useState(false);
    const [offPwd, setOffPwd] = useState('');

    const tf = account.data;
    return (
        <>
            <Card>
                <CardHeader><CardTitle>{t('changePassword')}</CardTitle><CardDescription>{t('securityHint')}</CardDescription></CardHeader>
                <CardContent>
                    <AuthForm submitLabel={t('changePassword')} canSubmit={current !== '' && next.length >= 12} onSubmit={async () => {
                        await api.post('/api/v1/me/account/password', { currentPassword: current, newPassword: next });
                        setCurrent(''); setNext('');
                        return t('passwordChanged');
                    }}>
                        <FormField label={t('currentPassword')} value={current} onChange={setCurrent} type="password" autoComplete="current-password" />
                        <FormField label={t('newPassword')} value={next} onChange={setNext} type="password" autoComplete="new-password" hint={t('passwordRules')} />
                    </AuthForm>
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>{t('twoFactor')}</CardTitle>
                    <CardDescription>{tf ? (tf.twoFactorEnabled ? t('twoFactorOn', { n: tf.recoveryCodesRemaining }) : t('twoFactorOff')) : t('loading')}</CardDescription></CardHeader>
                <CardContent className="space-y-4">
                    {codes && (
                        <Alert>
                            <p className="font-semibold">{t('recoveryCodesTitle')}</p><p className="mb-2 text-sm">{t('recoveryCodesBody')}</p>
                            <ul className="grid grid-cols-2 gap-1 font-mono text-sm">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
                        </Alert>
                    )}
                    {tf && !tf.twoFactorEnabled && !setup && (
                        <AuthForm submitLabel={t('continue')} canSubmit={pwd !== ''} onSubmit={async () => {
                            setSetup(await api.post<{ secret: string; otpauthUri: string }>('/api/v1/me/account/two-factor', { password: pwd }));
                            setPwd('');
                        }}>
                            <p className="text-sm text-muted-foreground">{t('twoFactorStart')}</p>
                            <FormField label={t('password')} value={pwd} onChange={setPwd} type="password" autoComplete="current-password" />
                        </AuthForm>
                    )}
                    {setup && (
                        <AuthForm submitLabel={t('confirm')} canSubmit={code.trim().length >= 6} onSubmit={async () => {
                            const r = await api.post<{ recoveryCodes: string[] }>('/api/v1/me/account/two-factor/confirm', { code: code.trim() });
                            setCodes(r.recoveryCodes); setSetup(null); setCode(''); account.reload();
                        }}>
                            <p className="text-sm text-muted-foreground">{t('twoFactorKey')}</p>
                            <code className="block break-all rounded-md bg-muted p-2 text-sm">{setup.secret}</code>
                            <FormField label={t('mfaCode')} value={code} onChange={setCode} autoComplete="one-time-code" />
                        </AuthForm>
                    )}
                    {tf?.twoFactorEnabled && (
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => setOff(true)}>{t('turnOff')}</Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>{t('sessionsTitle')}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                    <QueryState loading={sessions.loading} error={sessions.error} onRetry={sessions.reload}>
                        {(sessions.data ?? []).map((s) => (
                            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted pb-2 last:border-0">
                                <div className="min-w-0"><p className="truncate text-sm font-medium">{s.current ? t('thisDevice') : (s.userAgent ?? t('unknownDevice'))}</p>
                                    <p className="text-xs text-muted-foreground">{s.ip ?? ''} · {t('lastUsed')} {new Date(s.lastUsedAt).toLocaleString()}</p></div>
                                {!s.current && <Button size="sm" variant="outline" onClick={async () => { await api.del(`/api/v1/me/account/sessions/${s.id}`); sessions.reload(); }}>{t('revoke')}</Button>}
                            </div>
                        ))}
                    </QueryState>
                    <Button variant="outline" onClick={async () => { await api.post('/api/v1/me/account/logout-others'); sessions.reload(); }}>{t('signOutOthers')}</Button>
                </CardContent>
            </Card>

            <Card>
                <CardContent className="flex items-center justify-between gap-4 pt-6">
                    <p className="text-sm font-semibold">{t('signOut')}</p>
                    <Button variant="destructive" onClick={() => session.signOut()}><LogOut />{t('signOut')}</Button>
                </CardContent>
            </Card>

            <FormDialog open={off} onOpenChange={setOff} title={t('turnOff')} description={t('twoFactorStart')} submitLabel={t('turnOff')} canSubmit={offPwd !== ''}
                onSubmit={async () => { await api.post('/api/v1/me/account/two-factor/disable', { password: offPwd }); setOffPwd(''); account.reload(); }}>
                <Field label={t('password')}><Input type="password" value={offPwd} onChange={(e) => setOffPwd(e.target.value)} autoComplete="current-password" required /></Field>
            </FormDialog>
        </>
    );
}
