import { useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { OrgSelect } from '@/components/shared/org-select';
import { Input } from '@/components/ui/input';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import type { Application, Plan } from '@/lib/types';

export function CreatePlanDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const apps = useApi<Application[]>('api/v1/applications');
  const [appKey, setAppKey] = useState('');
  const [planKey, setPlanKey] = useState('');
  const [name, setName] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [orgId, setOrgId] = useState('');
  const priv = visibility === 'PRIVATE';

  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} title="Nuevo plan" submitLabel="Crear plan"
      description="El plan se crea sin versiones; luego añade una versión en borrador."
      canSubmit={!!appKey && !!planKey.trim() && !!name.trim() && (!priv || !!orgId)}
      onSubmit={async () => {
        await api.post<Plan>('api/v1/platform/plans', { appKey, planKey: planKey.trim(), name: name.trim(), visibility, organizationId: priv ? orgId : null });
        setPlanKey(''); setName(''); onDone();
      }}
    >
      <Field label="Aplicación">
        <Select value={appKey} onChange={(e) => setAppKey(e.target.value)}>
          <option value="">Selecciona…</option>{apps.data?.map((a) => <option key={a.id} value={a.key}>{a.name}</option>)}
        </Select>
      </Field>
      <Field label="Clave del plan"><Input value={planKey} onChange={(e) => setPlanKey(e.target.value)} maxLength={40} /></Field>
      <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} /></Field>
      <Field label="Visibilidad">
        <Select value={visibility} onChange={(e) => setVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}>
          <option value="PUBLIC">Pública</option><option value="PRIVATE">Privada (un cliente)</option>
        </Select>
      </Field>
      {priv && <Field label="Cliente dueño del plan"><OrgSelect value={orgId} onChange={setOrgId} /></Field>}
    </FormDialog>
  );
}