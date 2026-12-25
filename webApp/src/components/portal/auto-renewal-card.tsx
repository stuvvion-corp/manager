import { useState } from 'react';
import { splitAppName } from '@/components/portal/app-cell';
import { PortalStatus } from '@/components/portal/portal-status';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApi } from '@/hooks/use-api';
import { t } from '@/i18n';
import { api, errorMessage } from '@/lib/api';
import { money, periodLabel, type AutoRenewal } from '@/lib/portal';

const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');
const describe = (r: AutoRenewal) => {
    switch (r.status) {
        case 'ACTIVE': return t('renewalActive', { price: money(r.amountMinor, r.currency), period: periodLabel(r.period), date: date(r.nextChargeAt) });
        case 'PENDING': return t('renewalPending');
        case 'FAILED': return r.reason === 'consent_required' ? t('renewalConsentAgain') : t('renewalFailed');
        default: return t('renewalCancelled');
    }
};

/** Renovación automática de una suscripción: qué se cobrará, con qué tarjeta y cómo desactivarla. No se muestra si nunca se aceptó. */
export function AutoRenewalCard({ organizationId, appKey, appName, periodEnd }: { organizationId: string; appKey: string; appName?: string; periodEnd: string | null }) {
    const path = `/api/v1/organizations/${organizationId}/apps/${appKey}/auto-renewal`;
    const renewal = useApi<AutoRenewal>(path);
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const r = renewal.data;
    if (!r) return null;

    const turnOff = async () => {
        if (busy) return;
        setBusy(true); setError(null);
        try { await api.post(`${path}/cancel`); setAsking(false); await renewal.reload(); }
        catch (e) { setError(errorMessage(e)); }
        finally { setBusy(false); }
    };

    return (
        <section className="glass flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0 space-y-1">
                <p className="flex items-center gap-2 font-semibold">{t('renewalTitle')}{appName && ` · ${splitAppName(appName).title}`} <PortalStatus value={r.status} /></p>
                <p className="text-sm text-muted-foreground">{describe(r)}</p>
                {r.status !== 'CANCELLED' && <p className="text-sm text-muted-foreground">{r.cardLast4 ? t('renewalCard', { last4: r.cardLast4 }) : t('renewalCardSaved')}</p>}
            </div>
            {r.status !== 'CANCELLED' && <Button variant="outline" onClick={() => { setError(null); setAsking(true); }}>{t('renewalTurnOff')}</Button>}
            {asking && (
                <Dialog open onOpenChange={(o) => !o && !busy && setAsking(false)}>
                    <DialogContent>
                        <DialogHeader><DialogTitle>{t('renewalTurnOffTitle')}</DialogTitle><DialogDescription>{t('renewalTurnOffBody', { date: date(periodEnd) })}</DialogDescription></DialogHeader>
                        {error && <Alert variant="destructive">{error}</Alert>}
                        <DialogFooter>
                            <Button variant="outline" disabled={busy} onClick={() => setAsking(false)}>{t('cancel')}</Button>
                            <Button disabled={busy} onClick={() => void turnOff()}>{busy ? t('processing') : t('renewalTurnOff')}</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </section>
    );
}
