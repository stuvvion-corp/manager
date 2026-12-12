import { useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { PlanVersionPicker } from '@/components/subscriptions/plan-version-picker';
import { api } from '@/lib/api';
import type { Subscription } from '@/lib/types';

type Base = { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void };

export function AssignDialog({ orgId, ...b }: Base & { orgId: string }) {
  const [versionId, setVersionId] = useState('');
  const [trial, setTrial] = useState('0');
  const trialOk = /^\d+$/.test(trial) && Number(trial) <= 90;
  return (
    <FormDialog
      open={b.open} onOpenChange={b.onOpenChange} title="Asignar plan" submitLabel="Asignar" canSubmit={!!versionId && trialOk}
      onSubmit={async () => { await api.post(`api/v1/platform/organizations/${orgId}/subscriptions`, { planVersionId: versionId, trialDays: Number(trial) }); setVersionId(''); b.onDone(); }}
    >
      <Field label="Plan y versión"><PlanVersionPicker value={versionId} onChange={setVersionId} orgId={orgId} /></Field>
      <Field label="Días de prueba (0–90)"><Input inputMode="numeric" value={trial} onChange={(e) => setTrial(e.target.value)} /></Field>
    </FormDialog>
  );
}

export function ChangePlanDialog({ sub, ...b }: Base & { sub: Subscription | null }) {
  const [versionId, setVersionId] = useState('');
  const [timing, setTiming] = useState<'NOW' | 'PERIOD_END'>('PERIOD_END');
  return (
    <FormDialog
      open={b.open} onOpenChange={b.onOpenChange} title="Cambiar plan" submitLabel="Cambiar" canSubmit={!!versionId && !!sub}
      onSubmit={async () => {
        if (!sub) return;
        await api.post(`api/v1/platform/organizations/${sub.organizationId}/subscriptions/${sub.id}/change-plan`, { planVersionId: versionId, timing, expectedVersion: sub.version });
        setVersionId(''); b.onDone();
      }}
    >
      <Field label="Nuevo plan y versión"><PlanVersionPicker value={versionId} onChange={setVersionId} appKey={sub?.appKey} orgId={sub?.organizationId ?? null} /></Field>
      <Field label="Aplicar">
        <Select value={timing} onChange={(e) => setTiming(e.target.value as 'NOW' | 'PERIOD_END')}>
          <option value="PERIOD_END">Al final del período</option><option value="NOW">Inmediatamente</option>
        </Select>
      </Field>
    </FormDialog>
  );
}

export function SuspendDialog({ sub, ...b }: Base & { sub: Subscription | null }) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      open={b.open} onOpenChange={b.onOpenChange} title="Suspender suscripción" submitLabel="Suspender" canSubmit={!!reason.trim() && !!sub}
      description="El motivo es obligatorio y queda registrado en auditoría."
      onSubmit={async () => {
        if (!sub) return;
        await api.post(`api/v1/platform/organizations/${sub.organizationId}/subscriptions/${sub.id}/suspend`, { reason: reason.trim(), expectedVersion: sub.version });
        setReason(''); b.onDone();
      }}
    >
      <Field label="Motivo"><Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>
    </FormDialog>
  );
}