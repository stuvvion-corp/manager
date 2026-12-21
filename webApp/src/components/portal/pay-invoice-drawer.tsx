import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '@/lib/api';
import { tokenizeCard, type NuveiClientConfig } from '@/lib/paymentez';
import { money, type Invoice } from '@/lib/portal';

type Result = { paymentId: string; provider: string; status: 'SUCCEEDED' | 'DECLINED' | 'PENDING'; message: string | null };

const fmtNumber = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
const fmtExpiry = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`; };

/** Cobro directo con tarjeta (API Paymentez). El número se tokeniza en el navegador y nunca llega a nuestros servidores. */
export function PayInvoiceDrawer({ invoice, userId, email, onClose, onPaid }: {
    invoice: Invoice | null; userId: string; email: string; onClose: () => void; onPaid: () => void;
}) {
    const [cfg, setCfg] = useState<NuveiClientConfig | null>(null);
    const [number, setNumber] = useState(''); const [expiry, setExpiry] = useState(''); const [cvc, setCvc] = useState(''); const [holder, setHolder] = useState('');
    const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [done, setDone] = useState<Result | null>(null);

    useEffect(() => {
        if (!invoice) return;
        setNumber(''); setExpiry(''); setCvc(''); setHolder(''); setError(null); setDone(null);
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
        <Dialog open={invoice !== null} onOpenChange={(o) => !o && !busy && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Pagar factura {invoice?.period}</DialogTitle>
                    <DialogDescription>{invoice ? `Total: ${money(invoice.totalMinor, invoice.currency)}. Tus datos de tarjeta se envían cifrados directo al procesador de pagos.` : ''}</DialogDescription>
                </DialogHeader>
                {done ? (
                    <Alert role="status">{done.status === 'SUCCEEDED' ? 'Pago aprobado. Te enviamos el comprobante por correo.' : 'Tu pago está en revisión. Te avisaremos por correo cuando se confirme.'}</Alert>
                ) : (
                    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
                        <div className="space-y-1.5"><Label htmlFor="pi-holder">Titular</Label><Input id="pi-holder" autoComplete="cc-name" value={holder} onChange={(e) => setHolder(e.target.value)} /></div>
                        <div className="space-y-1.5"><Label htmlFor="pi-number">Número de tarjeta</Label><Input id="pi-number" inputMode="numeric" autoComplete="cc-number" value={number} onChange={(e) => setNumber(fmtNumber(e.target.value))} placeholder="0000 0000 0000 0000" /></div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5"><Label htmlFor="pi-exp">Vence (MM/AA)</Label><Input id="pi-exp" inputMode="numeric" autoComplete="cc-exp" value={expiry} onChange={(e) => setExpiry(fmtExpiry(e.target.value))} placeholder="MM/AA" /></div>
                            <div className="space-y-1.5"><Label htmlFor="pi-cvc">CVC</Label><Input id="pi-cvc" inputMode="numeric" autoComplete="cc-csc" maxLength={4} value={cvc} onChange={(e) => setCvc(e.target.value.replace(/\D/g, ''))} /></div>
                        </div>
                        {error && <Alert variant="destructive" role="alert">{error}</Alert>}
                        <DialogFooter>
                            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
                            <Button type="submit" disabled={!valid || !cfg || busy}>{busy ? 'Procesando…' : `Pagar ${invoice ? money(invoice.totalMinor, invoice.currency) : ''}`}</Button>
                        </DialogFooter>
                    </form>
                )}
                {done && <DialogFooter><Button onClick={onClose}>Cerrar</Button></DialogFooter>}
            </DialogContent>
        </Dialog>
    );
}
