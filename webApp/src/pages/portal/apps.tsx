import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { api, errorMessage } from '@/lib/api';
import { safeNavigate, type TenantApp } from '@/lib/portal';

export default function PortalApps() {
    const { data, loading, error, reload } = useApi<TenantApp[]>('/api/v1/tenant/apps');
    const [busy, setBusy] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);

    const launch = async (appKey: string) => {
        if (busy) return;
        setBusy(appKey); setFailure(null);
        try { const r = await api.post<{ launchUrl: string }>(`/api/v1/tenant/apps/${appKey}/launch`, {}); safeNavigate(r.launchUrl, true); }
        catch (e) { setFailure(errorMessage(e)); }
        finally { setBusy(null); }
    };

    return (
        <>
            <PageHeader title={t('appsTitle')} description={t('appsHint')} />
            {failure && <Alert variant="destructive" role="alert">{failure}</Alert>}
            <QueryState loading={loading} error={error} onRetry={reload}>
                {data && data.length === 0 && <p className="text-sm text-muted-foreground">{t('appsEmpty')}</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                    {(data ?? []).map((app) => (
                        <Card key={app.appKey}>
                            <CardContent className="flex flex-col gap-3 pt-6">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="font-semibold">{app.name}</p>
                                    {app.subscription ? <StatusBadge value={app.subscription.status} /> : <span className="text-xs text-muted-foreground">{t('notContracted')}</span>}
                                </div>
                                {app.subscription?.periodEnd && <p className="text-xs text-muted-foreground">{t('periodEnd')}: {new Date(app.subscription.periodEnd).toLocaleDateString()}</p>}
                                {app.launchable
                                    ? <Button disabled={busy !== null} onClick={() => launch(app.appKey)}>{busy === app.appKey ? t('opening') : t('open')}</Button>
                                    : <Button asChild variant="outline"><Link to={`/portal/plans?app=${app.appKey}`}>{t('choosePlan')}</Link></Button>}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </QueryState>
        </>
    );
}
