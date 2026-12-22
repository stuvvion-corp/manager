import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { t } from '@/i18n';
import { api, errorMessage } from '@/lib/api';
import type { BillingProfile, BillingProfileState, TaxIdType } from '@/lib/portal';

const ID_TYPES: TaxIdType[] = ['RUC', 'CEDULA', 'PASSPORT', 'FOREIGN_ID'];
const DIGITS: Partial<Record<TaxIdType, number>> = { RUC: 13, CEDULA: 10 };
const ERRORS: Record<string, string> = {
    tax_id_invalid: t('taxIdInvalid'), legal_name_invalid: t('legalNameInvalid'), address_invalid: t('addressInvalid'), email_invalid: t('emailInvalid'),
};

export const idTypeLabel = (type: TaxIdType) => t(`idType${type}`);

/** Datos a los que se emite la factura electrónica. El botón de envío va fuera, con `form={formId}`. */
export function BillingProfileForm({ formId, organizationId, initial, defaultEmail, onBusy, onSaved }: {
    formId: string; organizationId: string; initial: BillingProfile | null; defaultEmail: string; onBusy: (busy: boolean) => void; onSaved: (state: BillingProfileState) => void;
}) {
    const [form, setForm] = useState<BillingProfile>(initial ?? { idType: 'RUC', idNumber: '', legalName: '', address: '', email: defaultEmail });
    const [error, setError] = useState<string | null>(null);
    const set = (patch: Partial<BillingProfile>) => setForm((f) => ({ ...f, ...patch }));
    const digits = DIGITS[form.idType];

    const submit = async () => {
        onBusy(true); setError(null);
        try { onSaved(await api.put<BillingProfileState>(`/api/v1/organizations/${organizationId}/billing-profile`, form)); }
        catch (e) { const m = errorMessage(e); setError(ERRORS[m] ?? m); }
        finally { onBusy(false); }
    };

    return (
        <form id={formId} className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <div className="space-y-1.5">
                <Label htmlFor="bp-type">{t('idTypeLabel')}</Label>
                <Select value={form.idType} onValueChange={(v) => set({ idType: v as TaxIdType, idNumber: '' })}>
                    <SelectTrigger id="bp-type" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{ID_TYPES.map((x) => <SelectItem key={x} value={x}>{idTypeLabel(x)}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="bp-id">{t('idNumberLabel')}</Label>
                <Input id="bp-id" required inputMode={digits ? 'numeric' : 'text'} minLength={digits ?? 3} maxLength={digits ? undefined : 20} value={form.idNumber}
                    onChange={(e) => set({ idNumber: digits ? e.target.value.replace(/\D/g, '').slice(0, digits) : e.target.value })} />
            </div>
            <div className="space-y-1.5"><Label htmlFor="bp-name">{t('legalNameLabel')}</Label><Input id="bp-name" required maxLength={300} autoComplete="organization" value={form.legalName} onChange={(e) => set({ legalName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bp-address">{t('addressLabel')}</Label><Input id="bp-address" required maxLength={300} autoComplete="street-address" value={form.address} onChange={(e) => set({ address: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bp-email">{t('invoiceEmailLabel')}</Label><Input id="bp-email" type="email" required maxLength={250} autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} /></div>
            {error && <Alert variant="destructive" role="alert">{error}</Alert>}
        </form>
    );
}
