import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { QueryState } from '@/components/shared/query-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import { money, type PublishedPlan, type TenantApp } from '@/lib/portal';

export default function PortalPlans() {
    const [params, setParams] = useSearchParams();
    const apps = useApi<TenantApp[]>('/api/v1/tenant/apps');
    const appKey = params.get('app') ?? apps.data?.[0]?.appKey ?? null;
    const plans = useApi<{ items: PublishedPlan[] }>(appKey ? '/api/v1/plans' : null, { app: appKey, limit: 50 });
    const [pick, setPick] = useState<PublishedPlan | null>(null);
    const [done, setDone] = useState(false);

    return (
        <>
            <PageHeader title={t('plansTitle')} description={t('plansHint')} />
            {done && <Alert>{t('planContracted')}</Alert>}
            <QueryState loading={apps.loading || plans.loading} error={apps.error ?? plans.error} onRetry={() => { apps.reload(); plans.reload(); }}>
                <div className="flex flex-wrap gap-2">
                    {(apps.data ?? []).map((a) => (
                        <Button key={a.appKey} variant={a.appKey === appKey ? 'default' : 'outline'} size="sm" onClick={() => setParams({ app: a.appKey })}>{a.name}</Button>
                    ))}
                </div>
                {plans.data && plans.data.items.length === 0 && <p className="text-sm text-muted-foreground">{t('plansEmpty')}</p>}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {(plans.data?.items ?? []).map((p) => (
                        <Card key={p.versionId}>
                            <CardContent className="flex flex-col gap-3 pt-6">
                                <p className="font-semibold">{p.name}</p>
                                <p className="text-2xl font-semibold">{p.price.amountMinor === 0 ? t('free') : money(p.price.amountMinor, p.price.currency)}<span className="text-sm font-normal text-muted-foreground">{p.price.period ? ` / ${p.price.period.toLowerCase()}` : ''}</span></p>
                                <Button onClick={() => { setDone(false); setPick(p); }}>{t('chooseThisPlan')}</Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </QueryState>
            {pick && (
                <ConfirmDialog
                    open onOpenChange={(o) => { if (!o) setPick(null); }}
                    title={t('confirmPlan')}
                    description={t('confirmPlanBody', { name: pick.name, price: pick.price.amountMinor === 0 ? t('free') : money(pick.price.amountMinor, pick.price.currency) })}
                    confirmLabel={t('contract')}
                    onConfirm={async () => { await api.post(`/api/v1/tenant/apps/${pick.appKey}/subscribe`, { planVersionId: pick.versionId }); setDone(true); apps.reload(); }}
                />
            )}
        </>
    );
}
