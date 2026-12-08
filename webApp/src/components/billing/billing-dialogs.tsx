import { useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { currentPeriod } from '@/lib/format';
import type { Invoice, RunResult } from '@/lib/types';

export function RunDialog({ open, onOpenChange, onResult }: { open: boolean; onOpenChange: (o: boolean) => void; onResult: (r: RunResult) => void }) {
  const [period, setPeriod] = useState(currentPeriod());
  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} title="Ejecutar facturación" submitLabel="Ejecutar" canSubmit={/^\d{4}-\d{2}$/.test(period)}
      description="Genera borradores de factura para el período. Es idempotente: las facturas existentes se omiten."
      onSubmit={async () => { onResult(await api.post<RunResult>('api/v1/platform/billing/runs', {}, { period })); }}
    >
      <Field label="Período"><Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></Field>
    </FormDialog>
  );
}

export function VoidDialog({ invoice, open, onOpenChange, onDone }: { invoice: Invoice | null; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} title="Anular factura" submitLabel="Anular" canSubmit={!!invoice}
      description="La anulación es definitiva y queda registrada en auditoría."
      onSubmit={async () => {
        if (!invoice) return;
        await api.post(`api/v1/platform/billing/invoices/${invoice.id}/void`, { expectedVersion: invoice.version, reason: reason.trim() || null });
        setReason(''); onDone();
      }}
    >
      <Field label="Motivo (opcional)"><Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>
    </FormDialog>
  );
}
