import { useRef, useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { PlanVersionPicker } from '@/components/subscriptions/plan-version-picker';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import type { Application, Organization } from '@/lib/types';

const EMAIL = /^[^@\s]+@[^@\s]+$/;

/**
 * Alta manual de un cliente en un solo paso: la organización, los productos que se le asignan (plan publicado por aplicación)
 * y, opcionalmente, la persona que entrará como propietaria (recibe un correo para definir su contraseña).
 * Cada paso es una llamada auditada a Management. Si uno falla, lo ya hecho se conserva y "Reintentar" continúa desde ahí.
 * Los planes privados de un cliente solo existen después de crearlo: se asignan luego en Suscripciones.
 */
export function CreateOrganizationDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const apps = useApi<Application[]>('api/v1/applications');
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [plans, setPlans] = useState<Record<string, string | undefined>>({}); // appKey → planVersionId ('' = elegido, sin versión aún)
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const done = useRef<{ org?: Organization; apps: Set<string>; owner: boolean }>({ apps: new Set(), owner: false });
  const [, rerender] = useState(0); // the ref records finished steps; re-render so the form shows them after a failure

  const selected = Object.entries(plans).filter((e): e is [string, string] => e[1] !== undefined);
  const ownerOk = ownerEmail.trim() === '' || (EMAIL.test(ownerEmail.trim()) && ownerName.trim() !== '');
  const reset = () => { setSlug(''); setName(''); setPlans({}); setOwnerEmail(''); setOwnerName(''); done.current = { apps: new Set(), owner: false }; };

  const run = async () => {
    const d = done.current;
    if (!d.org) d.org = await api.post<Organization>('api/v1/organizations', { slug: slug.trim(), name: name.trim() });
    const orgId = d.org.id;
    for (const [appKey, planVersionId] of selected) {
      if (d.apps.has(appKey)) continue;
      try { await api.post(`api/v1/platform/organizations/${orgId}/subscriptions`, { planVersionId, trialDays: 0 }); d.apps.add(appKey); }
      catch (e) { throw new Error(`Cliente creado, pero no se pudo asignar ${appKey}: ${errorMessage(e)}`); }
    }
    if (ownerEmail.trim() !== '' && !d.owner) {
      try { await api.post(`api/v1/platform/organizations/${orgId}/members`, { email: ownerEmail.trim(), displayName: ownerName.trim(), role: 'OWNER' }); d.owner = true; }
      catch (e) { throw new Error(`Cliente y productos listos, pero no se pudo invitar al propietario: ${errorMessage(e)}`); }
    }
    reset(); onDone();
  };

  return (
    <FormDialog
      open={open} onOpenChange={(o) => { if (!o && done.current.org) { reset(); onDone(); } onOpenChange(o); }}
      title="Nuevo cliente" submitLabel={done.current.org ? 'Reintentar' : 'Crear'}
      canSubmit={slug.trim() !== '' && name.trim() !== '' && ownerOk && selected.every(([, v]) => v !== '')}
      onSubmit={async () => {
        try { await run(); } finally { rerender((n) => n + 1); }
      }}
    >
      <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} disabled={!!done.current.org} /></Field>
      <Field label="Identificador (slug)"><Input value={slug} onChange={(e) => setSlug(e.target.value)} maxLength={63} disabled={!!done.current.org} /></Field>

      <Field label="Productos (opcional)">
        <div className="grid max-h-64 gap-3 overflow-y-auto pe-1">
          {apps.loading && <span className="text-sm text-muted-foreground">Cargando aplicaciones…</span>}
          {(apps.data ?? []).filter((a) => a.status === 'ACTIVE').map((a) => {
            const on = plans[a.key] !== undefined;
            return (
              <div key={a.key} className="grid gap-2 rounded-md border p-2">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={on} disabled={done.current.apps.has(a.key)}
                    onCheckedChange={(c) => setPlans((p) => ({ ...p, [a.key]: c ? '' : undefined }))} />
                  {a.name}{done.current.apps.has(a.key) && <span className="text-xs text-muted-foreground">· asignado</span>}
                </label>
                {on && !done.current.apps.has(a.key) && (
                  <PlanVersionPicker appKey={a.key} orgId={null} value={plans[a.key] ?? ''} onChange={(v) => setPlans((p) => ({ ...p, [a.key]: v }))} />
                )}
              </div>
            );
          })}
        </div>
        <span className="text-xs text-muted-foreground">Solo planes públicos publicados. Para un plan privado (por ejemplo interno sin costo), créalo en Planes después del alta y asígnalo en Suscripciones.</span>
      </Field>

      <Field label="Propietario que podrá entrar (opcional)">
        <Input type="email" placeholder="correo@empresa.com" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} maxLength={254} disabled={done.current.owner} />
        {ownerEmail.trim() !== '' && <Input placeholder="Nombre de la persona" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} maxLength={120} disabled={done.current.owner} />}
        <span className="text-xs text-muted-foreground">Recibe un correo para definir su contraseña. Usa un correo distinto al de tu cuenta de administrador.</span>
      </Field>
    </FormDialog>
  );
}
