import { useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { Input } from '@/components/ui/input';
import { api, errorMessage } from '@/lib/api';
import { currentPeriod } from '@/lib/format';
import type { Invoice, RunResult } from '@/lib/types';

export function RunDialog({ open, onOpenChange, onResult, orgId }: { open: boolean; onOpenChange: (o: boolean) => void; onResult: (r: RunResult) => void; orgId: string }) {
  const [period, setPeriod] = useState(currentPeriod());
  const [advance, setAdvance] = useState(false);
  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} title="Ejecutar facturación" submitLabel="Ejecutar" canSubmit={/^\d{4}-\d{2}$/.test(period) && (!advance || !!orgId)}
      description="Genera borradores de factura para el período. Es idempotente: las facturas existentes se omiten."
      onSubmit={async () => { onResult(await api.post<RunResult>('api/v1/platform/billing/runs', {}, advance ? { period, advance: 'true', organizationId: orgId } : { period })); }}
    >
      <Field label="Período"><Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={advance} onChange={(e) => setAdvance(e.target.checked)} />
        <span>
          Factura anticipada del período en curso (solo el cliente seleccionado arriba).
          <span className="block text-muted-foreground">Incluye solo la cuota del plan, sin consumo. Después de generarla, emítela para que el cliente vea «Pagar ahora».</span>
        </span>
      </label>
      {advance && !orgId && <p className="text-sm text-destructive">Selecciona un cliente en el selector de la página.</p>}
    </FormDialog>
  );
}

export function VoidDialog({ invoice, open, onOpenChange, onDone }: { invoice: Invoice | null; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} title="Anular factura" submitLabel="Anular" canSubmit={!!invoice && reason.trim().length > 0}
      description={invoice?.status === 'PAID'
        ? 'Anular no devuelve el dinero. Un cobro con tarjeta que aún se puede reembolsar (48 h) se anula desde Pagos; aquí se anulan los marcados a mano, ya reembolsados o fuera de ese plazo. Si la factura SRI ya se envió, anúlala también en el portal del SRI. El período queda libre para generarlo de nuevo.'
        : 'La anulación es definitiva y queda registrada en auditoría. El período queda libre para generarlo de nuevo.'}
      onSubmit={async () => {
        if (!invoice) return;
        try {
          await api.post(`api/v1/platform/billing/invoices/${invoice.id}/void`, { expectedVersion: invoice.version, reason: reason.trim() });
        } catch (e) {
          throw errorMessage(e).includes('refunding') ? new Error('Este cobro con tarjeta todavía se puede reembolsar: hazlo desde Pagos y la factura se anula sola.') : e;
        }
        setReason(''); onDone();
      }}
    >
      <Field label="Motivo"><Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>
    </FormDialog>
  );
}
