import { KeyRound, UserRound } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { AuthForm, FormField } from '@/components/auth-parts';
import { Panel } from '@/components/glass';
import { RoleBadge } from '@/components/portal/role-badge';
import { Metrics, Pill } from '@/components/shared/dashboard-parts';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { UserAvatar } from '@/components/shared/user-avatar';
import { t } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api } from '@/lib/api';

export default function PortalAccount() {
    const { profile, profileLoading, profileError, reloadProfile } = usePortal();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    return (
        <>
            <PageHeader title={t('accountTitle')} description={t('accountHint')} />
            <div className="grid items-start gap-4 lg:grid-cols-2">
                <Panel icon={<UserRound className="size-4" />} title={t('profile')}>
                    <QueryState loading={profileLoading} error={profileError} onRetry={reloadProfile}>
                        {profile && (
                            <div className="space-y-5">
                                <div className="flex items-center gap-4">
                                    <UserAvatar name={profile.displayName || profile.email} size="lg" />
                                    <div className="min-w-0 space-y-1">
                                        <p className="truncate text-lg font-semibold">{profile.displayName}</p>
                                        <RoleBadge role={profile.role} />
                                    </div>
                                </div>
                                <Metrics rows={[
                                    { label: t('email'), value: <Value>{profile.email}</Value> },
                                    { label: t('emailVerified'), value: <Pill tone={profile.emailVerified ? 'ok' : 'warn'}>{profile.emailVerified ? t('yes') : t('no')}</Pill> },
                                    { label: t('organization'), value: <Value>{profile.organizationName}</Value> },
                                    { label: t('workspaceId'), value: <Value><span className="font-mono text-xs">{profile.organizationSlug}</span></Value> },
                                ]} />
                            </div>
                        )}
                    </QueryState>
                </Panel>
                <Panel icon={<KeyRound className="size-4" />} title={t('changePassword')}>
                    <AuthForm submitLabel={t('changePassword')} canSubmit={current !== '' && next.length >= 12} onSubmit={async () => {
                        await api.put('/api/v1/tenant/me/password', { currentPassword: current, newPassword: next });
                        setCurrent(''); setNext('');
                        return t('passwordChanged');
                    }}>
                        <FormField label={t('currentPassword')} value={current} onChange={setCurrent} type="password" autoComplete="current-password" />
                        <FormField label={t('newPassword')} value={next} onChange={setNext} type="password" autoComplete="new-password" hint={t('passwordRules')} />
                    </AuthForm>
                </Panel>
            </div>
        </>
    );
}

function Value({ children }: { children: ReactNode }) {
    return <span className="block min-w-0 break-words text-right">{children}</span>;
}
