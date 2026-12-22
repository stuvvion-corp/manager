import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { CreditCard, Lock, Wallet } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '@/lib/api';
import { tokenizeCard, type NuveiClientConfig } from '@/lib/paymentez';
import { BillingProfileForm } from '@/components/portal/billing-profile-form';
import { t } from '@/i18n';
import { money, type BillingProfileState, type Invoice } from '@/lib/portal';

type Result = { paymentId: string; provider: string; status: 'SUCCEEDED' | 'DECLINED' | 'PENDING'; message: string | null };

const fmtNumber = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
const fmtExpiry = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`; };

type Brand = 'visa' | 'mastercard' | 'amex' | 'other';
const brandOf = (n: string): Brand => { const d = n.replace(/\s/g, ''); if (/^4/.test(d)) return 'visa'; if (/^(5[1-5]|2[2-7])/.test(d)) return 'mastercard'; if (/^3[47]/.test(d)) return 'amex'; return 'other'; };
const brandLabel: Record<Brand, string> = { visa: 'VISA', mastercard: 'Mastercard', amex: 'AMEX', other: '' };

const METHODS = [
    { id: 'card', label: 'Tarjeta', icon: CreditCard, enabled: true },
    { id: 'paypal', label: 'PayPal', icon: Wallet, enabled: false },
    { id: 'apple', label: 'Apple Pay', icon: Wallet, enabled: false },
    { id: 'google', label: 'Google Pay', icon: Wallet, enabled: false },
] as const;

/** Vista previa plana de la tarjeta (sin degradados). */
function CardPreview({ number, holder, expiry, brand }: { number: string; holder: string; expiry: string; brand: Brand }) {
    const digits = number.replace(/\s/g, '');
    const shown = (digits + '•'.repeat(16)).slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
    return (
        <div className="rounded-xl border bg-primary p-5 text-primary-foreground" aria-hidden="true">
            <div className="flex items-center justify-between text-xs opacity-80"><span>Tarjeta de crédito / débito</span><span className="font-semibold">{brandLabel[brand]}</span></div>
            <div className="mt-6 font-mono text-lg tracking-widest">{shown}</div>
            <div className="mt-5 flex items-end justify-between text-xs">
                <div><div className="opacity-70">Titular</div><div className="max-w-[12rem] truncate font-medium uppercase">{holder || 'Nombre apellido'}</div></div>
                <div className="text-right"><div className="opacity-70">Vence</div><div className="font-mono font-medium">{expiry || 'MM/AA'}</div></div>
            </div>
        </div>
    );
}

/** Cobro directo con tarjeta (API Paymentez). El número se tokeniza en el navegador y nunca llega a nuestros servidores. */
export function PayInvoiceDrawer({ invoice, userId, email, onClose, onPaid }: {
    invoice: Invoice | null; userId: string; email: string; onClose: () => void; onPaid: () => void;
}) {
    const isMobile = useIsMobile();
    const [method, setMethod] = useState<(typeof METHODS)[number]['id']>('card');
    const [cfg, setCfg] = useState<NuveiClientConfig | null>(null);
    const [number, setNumber] = useState(''); const [expiry, setExpiry] = useState(''); const [cvc, setCvc] = useState(''); const [holder, setHolder] = useState('');
    const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [done, setDone] = useState<Result | null>(null);
    // Datos fiscales: undefined mientras se consultan; null si no se pudo (Management decide al pagar).
    const [billing, setBilling] = useState<BillingProfileState | null | undefined>(undefined);
    const needsBilling = !!billing && billing.required && !billing.profile;

    useEffect(() => {
        if (!invoice) return;
        setNumber(''); setExpiry(''); setCvc(''); setHolder(''); setError(null); setDone(null); setBilling(undefined);
        api.get<BillingProfileState>(`/api/v1/organizations/${invoice.organizationId}/billing-profile`).then(setBilling).catch(() => setBilling(null));
        api.get<NuveiClientConfig>('/api/v1/payments/nuvei/client-config').then(setCfg).catch(() => setError('El pago con tarjeta no está disponible por ahora.'));
    }, [invoice]);

    const [mm, yy] = expiry.split('/').map(Number);
    const valid = number.replace(/\s/g, '').length >= 13 && mm >= 1 && mm <= 12 && yy >= 0 && cvc.length >= 3 && holder.trim().length >= 3;

    const submit = async () => {
        if (!invoice || !cfg || busy || !valid) return;
        setBusy(true); setError(null);
        try {
            const token = await tokenizeCard(cfg, userId, email, { number, holder: holder.trim(), expiryMonth: mm, expiryYear: 2000 + yy, cvc });
            setNumber(''); setCvc(''); // el número ya no se conserva en memoria
            const r = await api.post<Result>(`/api/v1/organizations/${invoice.organizationId}/invoices/${invoice.id}/pay-card`, { cardToken: token, payerEmail: email });
            if (r.status === 'DECLINED') setError(r.message ?? 'La tarjeta fue rechazada. Prueba con otra.');
            else { setDone(r); if (r.status === 'SUCCEEDED') onPaid(); }
        } catch (e) { setError(errorMessage(e)); }
        finally { setBusy(false); }
    };

    return (
        <Drawer open={invoice !== null} direction={isMobile ? 'bottom' : 'right'} onOpenChange={(o) => !o && !busy && onClose()}>
            <DrawerContent className="sm:max-w-md">
                <DrawerHeader>
                    <DrawerTitle>Pagar factura {invoice?.period}</DrawerTitle>
                    <DrawerDescription>{invoice ? `Total: ${money(invoice.totalMinor, invoice.currency)}` : ''}</DrawerDescription>
                </DrawerHeader>
                <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-2">
                    {done ? (
                        <Alert role="status">{done.status === 'SUCCEEDED' ? `Pago aprobado. Te enviamos el comprobante por correo.${billing?.required ? ' La factura electrónica llegará en unos minutos.' : ''}` : 'Tu pago está en revisión. Te avisaremos por correo cuando se confirme.'}</Alert>
                    ) : needsBilling && invoice ? (
                        <>
                            <div><p className="text-sm font-medium">{t('billingDetails')}</p><p className="text-sm text-muted-foreground">{t('billingDetailsHint')}</p></div>
                            <BillingProfileForm formId="billing-profile-form" organizationId={invoice.organizationId} initial={null} defaultEmail={email} onBusy={setBusy} onSaved={setBilling} />
                        </>
                    ) : (
                        <>
                            <div role="tablist" aria-label="Método de pago" className="grid grid-cols-2 gap-2">
                                {METHODS.map((m) => (
                                    <button key={m.id} type="button" role="tab" aria-selected={method === m.id} disabled={!m.enabled}
                                        onClick={() => m.enabled && setMethod(m.id)}
                                        className={cn('flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors', method === m.id ? 'border-primary bg-accent font-medium' : 'text-muted-foreground', !m.enabled && 'cursor-not-allowed opacity-50')}>
                                        <m.icon className="size-4" /><span>{m.label}</span>
                                        {!m.enabled && <span className="ml-auto text-[10px] uppercase">Pronto</span>}
                                    </button>
                                ))}
                            </div>
                            <CardPreview number={number} holder={holder} expiry={expiry} brand={brandOf(number)} />
                            <form id="pay-card-form" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
                                <div className="space-y-1.5"><Label htmlFor="pi-holder">Titular</Label><Input id="pi-holder" autoComplete="cc-name" value={holder} onChange={(e) => setHolder(e.target.value)} /></div>
                                <div className="space-y-1.5"><Label htmlFor="pi-number">Número de tarjeta</Label><Input id="pi-number" inputMode="numeric" autoComplete="cc-number" value={number} onChange={(e) => setNumber(fmtNumber(e.target.value))} placeholder="0000 0000 0000 0000" /></div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5"><Label htmlFor="pi-exp">Vence (MM/AA)</Label><Input id="pi-exp" inputMode="numeric" autoComplete="cc-exp" value={expiry} onChange={(e) => setExpiry(fmtExpiry(e.target.value))} placeholder="MM/AA" /></div>
                                    <div className="space-y-1.5"><Label htmlFor="pi-cvc">CVC</Label><Input id="pi-cvc" inputMode="numeric" autoComplete="cc-csc" maxLength={4} value={cvc} onChange={(e) => setCvc(e.target.value.replace(/\D/g, ''))} /></div>
                                </div>
                                {error && <Alert variant="destructive" role="alert">{error}</Alert>}
                            </form>
                        </>
                    )}
                </div>
                <DrawerFooter>
                    {done ? <Button onClick={onClose}>Cerrar</Button> : (
                        <>
                            {needsBilling
                                ? <Button key="billing" type="submit" form="billing-profile-form" disabled={busy}>{t('billingDetailsContinue')}</Button>
                                : <Button key="pay" type="submit" form="pay-card-form" disabled={!valid || !cfg || busy || billing === undefined}>{busy ? 'Procesando…' : `Pagar ${invoice ? money(invoice.totalMinor, invoice.currency) : ''}`}</Button>}
                            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
                            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" />Cifrado y procesado de forma segura</p>
                        </>
                    )}
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}
