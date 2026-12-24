import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '@/lib/api';
import type { PaymentResult } from '@/lib/nuvei';
import { tokenizeCard, type NuveiClientConfig } from '@/lib/paymentez';
import type { Invoice } from '@/lib/portal';

/**
 * EN PAUSA hasta tener la certificación PCI DSS: Nuvei no permite pedir la tarjeta en un formulario propio sin ella.
 * Para retomarlo hay que activar a la vez VITE_NUVEI_OWN_CARD_FORM=true aquí y NUVEI_PCI_DIRECT_CARD_ENABLED=true en Management.
 */
export const OWN_CARD_FORM = import.meta.env.VITE_NUVEI_OWN_CARD_FORM === 'true';

const fmtNumber = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
const fmtExpiry = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`; };

type Brand = 'visa' | 'mastercard' | 'amex' | 'other';
const brandOf = (n: string): Brand => { const d = n.replace(/\s/g, ''); if (/^4/.test(d)) return 'visa'; if (/^(5[1-5]|2[2-7])/.test(d)) return 'mastercard'; if (/^3[47]/.test(d)) return 'amex'; return 'other'; };
const brandLabel: Record<Brand, string> = { visa: 'VISA', mastercard: 'Mastercard', amex: 'AMEX', other: '' };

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
export function OwnCardForm({ formId, invoice, userId, email, onBusy, onValid, onError, onResult }: {
    formId: string; invoice: Invoice; userId: string; email: string;
    onBusy: (b: boolean) => void; onValid: (v: boolean) => void; onError: (m: string | null) => void; onResult: (r: PaymentResult) => void;
}) {
    const [cfg, setCfg] = useState<NuveiClientConfig | null>(null);
    const [number, setNumber] = useState(''); const [expiry, setExpiry] = useState(''); const [cvc, setCvc] = useState(''); const [holder, setHolder] = useState('');
    useEffect(() => {
        api.get<NuveiClientConfig>('/api/v1/payments/nuvei/client-config').then(setCfg).catch(() => onError('El pago con tarjeta no está disponible por ahora.'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const [mm, yy] = expiry.split('/').map(Number);
    const valid = !!cfg && number.replace(/\s/g, '').length >= 13 && mm >= 1 && mm <= 12 && yy >= 0 && cvc.length >= 3 && holder.trim().length >= 3;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => onValid(valid), [valid]);

    const submit = async () => {
        if (!cfg || !valid) return;
        onBusy(true); onError(null);
        try {
            const token = await tokenizeCard(cfg, userId, email, { number, holder: holder.trim(), expiryMonth: mm, expiryYear: 2000 + yy, cvc });
            setNumber(''); setCvc(''); // el número ya no se conserva en memoria
            onResult(await api.post<PaymentResult>(`/api/v1/organizations/${invoice.organizationId}/invoices/${invoice.id}/pay-card`, { cardToken: token, payerEmail: email }));
        } catch (e) { onError(errorMessage(e)); }
        finally { onBusy(false); }
    };

    return (
        <div className="space-y-4">
            <CardPreview number={number} holder={holder} expiry={expiry} brand={brandOf(number)} />
            <form id={formId} className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
                <div className="space-y-1.5"><Label htmlFor="pi-holder">Titular</Label><Input id="pi-holder" autoComplete="cc-name" value={holder} onChange={(e) => setHolder(e.target.value)} /></div>
                <div className="space-y-1.5"><Label htmlFor="pi-number">Número de tarjeta</Label><Input id="pi-number" inputMode="numeric" autoComplete="cc-number" value={number} onChange={(e) => setNumber(fmtNumber(e.target.value))} placeholder="0000 0000 0000 0000" /></div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label htmlFor="pi-exp">Vence (MM/AA)</Label><Input id="pi-exp" inputMode="numeric" autoComplete="cc-exp" value={expiry} onChange={(e) => setExpiry(fmtExpiry(e.target.value))} placeholder="MM/AA" /></div>
                    <div className="space-y-1.5"><Label htmlFor="pi-cvc">CVC</Label><Input id="pi-cvc" inputMode="numeric" autoComplete="cc-csc" maxLength={4} value={cvc} onChange={(e) => setCvc(e.target.value.replace(/\D/g, ''))} /></div>
                </div>
            </form>
        </div>
    );
}
