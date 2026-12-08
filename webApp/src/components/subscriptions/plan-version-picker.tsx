import { useState } from 'react';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { usePagedList, useApi } from '@/hooks/use-api';
import { money } from '@/lib/format';
import type { Plan, PlanDetail } from '@/lib/types';

/** Elige una versión PUBLICADA: primero el plan, luego la versión. Devuelve el id de la versión. */
export function PlanVersionPicker({ value, onChange, appKey }: { value: string; onChange: (versionId: string) => void; appKey?: string }) {
  const [planId, setPlanId] = useState('');
  const plans = usePagedList<Plan>('api/v1/platform/plans', { app: appKey }, 200);
  const detail = useApi<PlanDetail>(planId ? `api/v1/platform/plans/${planId}` : null);
  const published = detail.data?.versions.filter((v) => v.status === 'PUBLISHED') ?? [];
  return (
    <div className="grid gap-2">
      <Select value={planId} onChange={(e) => { setPlanId(e.target.value); onChange(''); }} aria-label="Plan">
        <option value="">{plans.loading ? 'Cargando planes…' : 'Selecciona un plan'}</option>
        {plans.items.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.appKey}</option>)}
      </Select>
      <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={!planId || detail.loading} aria-label="Versión publicada">
        <option value="">{planId && !detail.loading && published.length === 0 ? 'Sin versiones publicadas' : 'Selecciona una versión'}</option>
        {published.map((v) => <option key={v.id} value={v.id}>v{v.number} · {money(v.price.amountMinor, v.price.currency)}</option>)}
      </Select>
    </div>
  );
}