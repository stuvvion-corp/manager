import { useEffect, useRef, useState } from 'react';
import { Lock, ReceiptText, RefreshCw } from 'lucide-react';
import { BillingProfileForm } from '@/components/portal/billing-profile-form';
import { OWN_CARD_FORM, OwnCardForm } from '@/components/portal/own-card-form';
import { SecureCard } from '@/components/portal/secure-card';
import { ThreeDsFrame } from '@/components/portal/three-ds-frame';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Label } from '@/components/ui/label';
import { useIsMobile } from '@/hooks/use-mobile';
import { t } from '@/i18n';
import { ApiError, api, errorMessage } from '@/lib/api';
import { browserInfo, openCheckout, showCardForm, type PaymentResult, type SavedCard, type ThreeDs } from '@/lib/nuvei';
import type { NuveiClientConfig } from '@/lib/paymentez';
import { RENEWAL_TERMS_VERSION, money, periodLabel, type BillingProfileState, type Invoice, type RenewalOffer } from '@/lib/portal';
import { cn } from '@/lib/utils';

const CARD_FORM = 'nuvei-card-form';
type Mode = 'renew' | 'once';

/**
 * Pago de una factura con los formularios de Nuvei; la tarjeta nunca se escribe en esta app.
 * - Cuota de una suscripción: se guarda la tarjeta, se paga con 3DS y se aceptan las renovaciones automáticas.
 * - Pago único: Checkout de Nuvei; la tarjeta no se guarda.
 */
export function PayInvoiceDrawer({ invoice, userId, email, onClose, onPaid }: {
    invoice: Invoice | null; userId: string; email: string; onClose: () => void; onPaid: () => void;
}) {
    const isMobile = useIsMobile();
    // undefined mientras se consulta; null si la factura no se puede renovar sola (o no se pudo saber: queda el pago único).
    const [offer, setOffer] = useState<RenewalOffer | null | undefined>(undefined);
    // Datos fiscales: undefined mientras se consultan; null si no se pudo (Management decide al pagar).
    const [billing, setBilling] = useState<BillingProfileState | null | undefined>(undefined);
    const [mode, setMode] = useState<Mode>('renew');
    const [accepted, setAccepted] = useState(false);
    const [ownValid, setOwnValid] = useState(false);
    const [busy, setBusy] = useState(false);
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [threeDs, setThreeDs] = useState<{ paymentId: string; action: ThreeDs } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<PaymentResult | null>(null);
    // El SDK de Nuvei retira su formulario al responder: cambiar este número lo vuelve a mostrar.
    const [cardForm, setCardForm] = useState(0);
    const [card, setCard] = useState<SavedCard | null>(null);
    const sendCard = useRef<(() => void) | null>(null);
    /** Hay un alta en curso: si la tarjeta llega dos veces, no se envía otra. */
    const enrolling = useRef(false);
    const [cardReady, setCardReady] = useState(false);

    const needsBilling = !!billing && billing.required && !billing.profile;
    const loading = offer === undefined || billing === undefined;
    const renewing = !!offer && mode === 'renew';
    const base = invoice ? `/api/v1/organizations/${invoice.organizationId}` : '';

    useEffect(() => {
        if (!invoice) return;
        let live = true;
        setOffer(undefined); setBilling(undefined); setMode('renew'); setAccepted(false); setBusy(false); setThreeDs(null); setError(null); setDone(null);
        api.get<BillingProfileState>(`${base}/billing-profile`).then((b) => live && setBilling(b), () => live && setBilling(null));
        api.get<RenewalOffer>(`${base}/invoices/${invoice.id}/auto-renewal`).then((o) => live && setOffer(o), () => live && setOffer(null));
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoice]);

    const finish = (r: PaymentResult) => {
        if (r.status === 'AUTHENTICATION_REQUIRED' && r.threeDs) { setThreeDs({ paymentId: r.paymentId, action: r.threeDs }); return; }
        setThreeDs(null); setBusy(false);
        if (r.status === 'DECLINED') { setError(r.message ?? t('payDeclined')); setCardForm((n) => n + 1); return; }
        setDone(r);
        if (r.status === 'SUCCEEDED') onPaid();
    };
    // Tras salir hacia el banco, un fallo de red no dice si se cobró: se trata como pago en revisión y nunca se invita a pagar otra vez.
    const unknown = (paymentId: string) => finish({ paymentId, provider: 'nuvei', status: 'PENDING', message: null });

    const enroll = async (card: SavedCard) => {
        if (!invoice || !offer || enrolling.current) return;
        enrolling.current = true;
        setCard(card);
        try {
            finish(await api.post<PaymentResult>(`${base}/invoices/${invoice.id}/auto-renewal`, {
                cardToken: card.token, cardBrand: card.brand, cardLast4: card.last4, cardExpiry: card.expiry, payerEmail: email,
                accepted: true, amountMinor: offer.amountMinor, period: offer.period, termsVersion: RENEWAL_TERMS_VERSION, browser: browserInfo(),
            }));
        } catch (e) {
            // Chocó con otra petición igual, que es la que cobra: no es un rechazo ni hay que ofrecer pagar otra vez.
            if (e instanceof ApiError && e.status === 409 && e.message.includes('modified concurrently')) {
                setBusy(false);
                setDone((current) => current ?? { paymentId: '', provider: 'nuvei', status: 'PENDING', message: null });
                return;
            }
            // 4xx: se rechazó antes de cobrar; 503: no salió hacia el procesador. En el resto pudo cobrarse.
            if (!(e instanceof ApiError) || (e.status !== 503 && (e.status < 400 || e.status >= 500))) { unknown(''); return; }
            setError(e.status === 503 ? t('payNotSent') : e.message); setBusy(false); setCardForm((n) => n + 1);
        } finally {
            enrolling.current = false;
        }
    };
    const enrollRef = useRef(enroll);
    enrollRef.current = enroll;

    const showForm = !!invoice && !loading && !needsBilling && renewing && !done && !threeDs;
    useEffect(() => {
        if (!showForm) return;
        let live = true;
        setCardReady(false); setCard(null);
        (async () => {
            const cfg = await api.get<NuveiClientConfig>('/api/v1/payments/nuvei/client-config');
            if (!live) return;
            const send = await showCardForm(cfg, `#${CARD_FORM}`, { id: userId, email }, {
                card: (c) => void enrollRef.current(c),
                error: (m) => { setError(m); setBusy(false); setCardForm((n) => n + 1); },
                incomplete: () => { setError(t('cardIncomplete')); setBusy(false); },
            });
            if (live) { sendCard.current = send; setCardReady(true); }
        })().catch((e) => { if (live) setError(errorMessage(e)); });
        return () => { live = false; sendCard.current = null; };
    }, [showForm, cardForm, userId, email]);

    const payOnce = async () => {
        if (!invoice || busy) return;
        setBusy(true); setError(null);
        let paymentId: string | null = null;
        try {
            const order = await api.post<{ paymentId: string; reference: string; environment: string }>(`${base}/invoices/${invoice.id}/checkout-modal`, { payerEmail: email });
            setCheckoutOpen(true);
            const transactionId = await openCheckout(order.environment, order.reference).finally(() => setCheckoutOpen(false));
            if (!transactionId) { setError(t('checkoutClosed')); setBusy(false); return; }
            paymentId = order.paymentId;
            finish(await api.post<PaymentResult>(`${base}/payments/${order.paymentId}/confirm`, { transactionId }));
        } catch (e) {
            if (paymentId) unknown(paymentId);
            else { setError(errorMessage(e)); setBusy(false); }
        }
    };

    const payAndRenew = () => {
        if (busy || !accepted || !sendCard.current) return;
        setBusy(true); setError(null);
        try { sendCard.current(); } catch { setBusy(false); setError(t('cardIncomplete')); }
    };

    const continue3ds = async (step: ThreeDs['step'], cres?: string) => {
        if (!threeDs) return;
        try { finish(await api.post<PaymentResult>(`${base}/payments/${threeDs.paymentId}/3ds`, { step, cres })); }
        catch { unknown(threeDs.paymentId); }
    };

    const total = invoice ? money(invoice.totalMinor, invoice.currency) : '';
    const price = offer ? money(offer.amountMinor, offer.currency) : '';

    return (
        // Un drawer modal bloquea los clics de toda la página, también en la ventana de Nuvei: se oculta mientras está abierta.
        <Drawer open={invoice !== null && !checkoutOpen} direction={isMobile ? 'bottom' : 'right'} onOpenChange={(o) => !o && !busy && onClose()}>
            <DrawerContent className="sm:max-w-md">
                <DrawerHeader>
                    <DrawerTitle>{t('payInvoiceTitle', { period: invoice?.period ?? '' })}</DrawerTitle>
                    <DrawerDescription>{t('payInvoiceTotal', { total })}</DrawerDescription>
                </DrawerHeader>
                <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-2">
                    {done ? (
                        <Alert role="status">{done.status === 'SUCCEEDED'
                            ? [t('payApproved'), renewing && t('renewalOn'), billing?.required && t('payTaxDocSoon')].filter(Boolean).join(' ')
                            : t('payInReview')}</Alert>
                    ) : threeDs ? (
                        <ThreeDsFrame threeDs={threeDs.action} onContinue={(step, cres) => void continue3ds(step, cres)} />
                    ) : loading ? (
                        <p role="status" className="text-sm text-muted-foreground">{t('preparing')}</p>
                    ) : needsBilling && invoice ? (
                        <>
                            <div><p className="text-sm font-medium">{t('billingDetails')}</p><p className="text-sm text-muted-foreground">{t('billingDetailsHint')}</p></div>
                            <BillingProfileForm formId="billing-profile-form" organizationId={invoice.organizationId} initial={null} defaultEmail={email} onBusy={setBusy} onSaved={setBilling} />
                        </>
                    ) : (
                        <>
                            {offer && (
                                <div role="radiogroup" aria-label={t('payHow')} className="space-y-2">
                                    {([['renew', RefreshCw, t('payRenew'), t('payRenewHint', { price, period: periodLabel(offer.period) })], ['once', ReceiptText, t('payOnce'), t('payOnceHint')]] as const).map(([id, Icon, label, hint]) => (
                                        <button key={id} type="button" role="radio" aria-checked={mode === id} disabled={busy} onClick={() => { setMode(id); setError(null); }}
                                            className={cn('flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors', mode === id ? 'border-primary bg-accent' : 'text-muted-foreground')}>
                                            <Icon className="mt-0.5 size-4 shrink-0" /><span><span className="block font-medium">{label}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {renewing && offer ? (
                                <>
                                    <SecureCard formId={CARD_FORM} formKey={cardForm} card={card} caption={`${price} ${periodLabel(offer.period)}`} />
                                    <div className="flex items-start gap-3">
                                        <Checkbox id="accept-renewal" className="mt-0.5" checked={accepted} disabled={busy} onCheckedChange={(v) => setAccepted(v === true)} />
                                        <Label htmlFor="accept-renewal" className="block text-sm leading-snug font-normal">{t('renewalConsent', { price, period: periodLabel(offer.period) })}</Label>
                                    </div>
                                </>
                            ) : OWN_CARD_FORM && invoice ? (
                                <OwnCardForm formId="pay-card-form" invoice={invoice} userId={userId} email={email} onBusy={setBusy} onValid={setOwnValid} onError={setError} onResult={finish} />
                            ) : (
                                <p className="text-sm text-muted-foreground">{t('checkoutHint')}</p>
                            )}
                            {error && <Alert variant="destructive" role="alert">{error}</Alert>}
                        </>
                    )}
                </div>
                <DrawerFooter>
                    {done ? <Button onClick={onClose}>{t('close')}</Button> : (
                        <>
                            {threeDs ? null : needsBilling
                                ? <Button key="billing" type="submit" form="billing-profile-form" disabled={busy}>{t('billingDetailsContinue')}</Button>
                                : renewing
                                    ? <Button key="renew" disabled={busy || !accepted || !cardReady} onClick={payAndRenew}>{busy ? t('processing') : t('payAmount', { total })}</Button>
                                    : OWN_CARD_FORM
                                        ? <Button key="own" type="submit" form="pay-card-form" disabled={busy || loading || !ownValid}>{busy ? t('processing') : t('payAmount', { total })}</Button>
                                        : <Button key="once" disabled={busy || loading} onClick={() => void payOnce()}>{busy ? t('processing') : t('payAmount', { total })}</Button>}
                            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t('cancel')}</Button>
                            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" />{t('paySecure')}</p>
                        </>
                    )}
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}
