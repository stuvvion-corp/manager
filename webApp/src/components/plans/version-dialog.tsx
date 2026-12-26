import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import type { EntitlementDefinition, Grant, PlanVersion } from '@/lib/types';
import { label } from '@/lib/labels';

type Row = { key: string; intValue: string; boolValue: boolean };
type Props = { open: boolean; onOpenChange: (o: boolean) => void; planId: string; editing?: PlanVersion | null; onDone: () => void };

// Valores definidos por el backend (ChargeType / BillingPeriod). Un cargo único no lleva período.
const CHARGE_TYPES = ['RECURRING', 'ONE_TIME', 'USAGE'];
const PERIODS = ['MONTH', 'YEAR'];

const isBool = (defs: EntitlementDefinition[] | null, key: string) => (defs?.find((d) => d.key === key)?.type ?? '').toUpperCase().includes('BOOL');

/** Crea una versión en borrador o edita una existente (PATCH con expectedVersion). */
export function VersionDialog({ open, onOpenChange, planId, editing, onDone }: Props) {
  const defs = useApi<EntitlementDefinition[]>(open ? 'api/v1/entitlement-definitions' : null);
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('0');
  const [chargeType, setChargeType] = useState('RECURRING');
  const [period, setPeriod] = useState('MONTH');
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    if (!open) return;
    setCurrency(editing?.price.currency ?? 'USD');
    setAmount(String(editing?.price.amountMinor ?? 0));
    setChargeType(editing?.price.chargeType ?? 'RECURRING');
    setPeriod(editing?.price.period ?? 'MONTH');
    setRows((editing?.grants ?? []).map((g: Grant) => ({ key: g.key, intValue: String(g.intValue ?? ''), boolValue: g.boolValue ?? false })));
  }, [open, editing]);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const amountOk = /^\d+$/.test(amount);

  const submit = async () => {
    const content = {
      price: { currency: currency.trim().toUpperCase(), amountMinor: Number(amount), chargeType, period: chargeType === 'ONE_TIME' ? null : period },
      grants: rows.filter((r) => r.key).map((r) => (isBool(defs.data, r.key)
        ? { key: r.key, boolValue: r.boolValue } : { key: r.key, intValue: r.intValue === '' ? null : Number(r.intValue) })),
    };
    if (editing) await api.patch(`api/v1/platform/plans/${planId}/versions/${editing.id}`, { content, expectedVersion: editing.version });
    else await api.post(`api/v1/platform/plans/${planId}/versions`, content);
    onDone();
  };

  return (
    <FormDialog
      wide
      open={open} onOpenChange={onOpenChange} title={editing ? `Editar versión ${editing.number}` : 'Nueva versión (borrador)'}
      submitLabel={editing ? 'Guardar' : 'Crear borrador'} canSubmit={amountOk && currency.trim().length === 3 && !!chargeType} onSubmit={submit}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Moneda (ISO)"><Input value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value)} /></Field>
        <Field label="Importe (unidades menores)"><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Tipo de cargo">
          <Select value={chargeType} onChange={(e) => setChargeType(e.target.value)}>
            {CHARGE_TYPES.map((v) => <option key={v} value={v}>{label(v)}</option>)}
          </Select>
        </Field>
        {chargeType !== 'ONE_TIME' && (
          <Field label="Período">
            <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {PERIODS.map((v) => <option key={v} value={v}>{label(v)}</option>)}
            </Select>
          </Field>
        )}
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between"><span className="text-sm font-medium">Límites y capacidades</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setRows((r) => [...r, { key: '', intValue: '', boolValue: false }])}><Plus />Añadir</Button></div>
        <div className="grid max-h-[40dvh] gap-2 overflow-y-auto pe-1 sm:grid-cols-2">
        {rows.map((r, i) => (
          <div key={i} className="flex min-w-0 items-center gap-2">
            <Select value={r.key} onChange={(e) => update(i, { key: e.target.value })} className="min-w-0 flex-1">
              <option value="">Capacidad…</option>{defs.data?.map((d) => <option key={d.key} value={d.key}>{d.key}</option>)}
            </Select>
            {isBool(defs.data, r.key)
              ? <label className="flex w-28 items-center gap-2 text-sm"><input type="checkbox" checked={r.boolValue} onChange={(e) => update(i, { boolValue: e.target.checked })} />Habilitada</label>
              : <Input className="w-28" inputMode="numeric" placeholder="Límite" value={r.intValue} onChange={(e) => update(i, { intValue: e.target.value })} />}
            <Button type="button" variant="ghost" size="icon" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} aria-label="Quitar"><Trash2 /></Button>
          </div>
        ))}
        </div>
      </div>
    </FormDialog>
  );
}