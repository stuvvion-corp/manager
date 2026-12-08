import { useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { AuthForm, FormField } from '@/components/auth-parts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useProfile } from '@/hooks/use-profile';
import { t } from '@/i18n';
import { api } from '@/lib/api';

export default function PortalAccount() {
    const { data, loading, error, reload } = useProfile();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    return (
        <>
            <PageHeader title={t('accountTitle')} description={t('accountHint')} />
            <QueryState loading={loading} error={error} onRetry={reload}>
                {data && (
                    <Card><CardContent className="grid gap-2 pt-6 text-sm">
                        <p><span className="text-muted-foreground">{t('organization')}: </span>{data.organizationName}</p>
                        <p><span className="text-muted-foreground">{t('name')}: </span>{data.displayName}</p>
                        <p><span className="text-muted-foreground">{t('email')}: </span>{data.email}</p>
                        <p><span className="text-muted-foreground">{t('role')}: </span>{data.role}</p>
                        <p><span className="text-muted-foreground">{t('emailVerified')}: </span>{data.emailVerified ? t('yes') : t('no')}</p>
                    </CardContent></Card>
                )}
            </QueryState>
            <Card>
                <CardHeader><CardTitle>{t('changePassword')}</CardTitle></CardHeader>
                <CardContent>
                    <AuthForm submitLabel={t('changePassword')} canSubmit={current !== '' && next.length >= 12} onSubmit={async () => {
                        await api.put('/api/v1/tenant/me/password', { currentPassword: current, newPassword: next });
                        setCurrent(''); setNext('');
                        return t('passwordChanged');
                    }}>
                        <FormField label={t('currentPassword')} value={current} onChange={setCurrent} type="password" autoComplete="current-password" />
                        <FormField label={t('newPassword')} value={next} onChange={setNext} type="password" autoComplete="new-password" hint={t('passwordRules')} />
                    </AuthForm>
                </CardContent>
            </Card>
        </>
    );
}
