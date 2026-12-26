import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useApi, usePagedList } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api, errorMessage } from '@/lib/api';
import { money } from '@/lib/format';
import type { Application, Approval, EntitlementDefinition, Payment } from '@/lib/types';
import { label } from '@/lib/labels';

export type AdminUser = { id: string; email: string; displayName: string; roles: string[]; enabled: boolean; twoFactorEnabled: boolean; lastLoginAt: string | null; createdAt: string };

/** Applications from the catalogue. `none` adds an empty first option. */
export function AppSelect({ value, onChange, none }: { value: string; onChange: (key: string) => void; none?: string }) {
  const apps = useApi<Application[]>('api/v1/applications');
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={apps.loading} aria-label="Aplicación">
      <option value="">{apps.loading ? 'Cargando…' : none ?? 'Selecciona una aplicación'}</option>
      {(apps.data ?? []).map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
    </Select>
  );
}

/** Multi-choice of applications (replaces comma-separated text). */
export function AppChecklist({ value, onChange }: { value: string[]; onChange: (keys: string[]) => void }) {
  const apps = useApi<Application[]>('api/v1/applications');
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(apps.data ?? []).map((a) => (
        <label key={a.key} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
          <Checkbox checked={value.includes(a.key)} onCheckedChange={() => toggle(a.key)} />{a.name}
        </label>
      ))}
    </div>
  );
}

export function EntitlementSelect({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const defs = useApi<EntitlementDefinition[]>('api/v1/entitlement-definitions');
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={defs.loading} aria-label="Entitlement">
      <option value="">{defs.loading ? 'Cargando…' : 'Ninguno'}</option>
      {(defs.data ?? []).map((d) => <option key={d.key} value={d.key}>{d.key}{d.unit ? ` · ${d.unit}` : ''}</option>)}
    </Select>
  );
}

export function AdminSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const admins = useApi<AdminUser[]>('api/v1/platform/admins', { limit: 200 });
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={admins.loading} aria-label="Administrador">
      <option value="">{admins.loading ? 'Cargando…' : 'Selecciona un usuario'}</option>
      {(admins.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.displayName} · {a.email}</option>)}
    </Select>
  );
}

export function PaymentSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const pays = usePagedList<Payment>('api/v1/platform/payments', undefined, 100);
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={pays.loading} aria-label="Pago">
      <option value="">{pays.loading ? 'Cargando…' : 'Selecciona un pago'}</option>
      {pays.items.map((p) => <option key={p.id} value={p.id}>{money(p.amountMinor, p.currency)} · {label(p.status)} · {p.id.slice(0, 8)}</option>)}
    </Select>
  );
}

type ApprovalProps = {
  value: string; onChange: (id: string) => void;
  /** Exact operation the approval must authorise (it is single use and bound to these). */
  action: string; targetType: string; targetId: string; organizationId?: string | null; reason?: string;
};

/**
 * Picks an approved four-eyes request for this exact operation. A super admin gets "Autoaprobar": it files the request
 * already approved (audited as approval.self_approve) and selects it, so no second administrator is needed.
 */
export function ApprovalPicker({ value, onChange, action, targetType, targetId, organizationId, reason }: ApprovalProps) {
  const { superAdmin } = usePermissions();
  const list = usePagedList<Approval>('api/v1/platform/approvals', { status: 'APPROVED' }, 100);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const matches = list.items.filter((a) => a.action === action && a.targetType === targetType && a.targetId === targetId);
  const canSelf = superAdmin && !!targetId && (reason ?? '').trim().length >= 10;

  const selfApprove = async () => {
    setBusy(true); setErr(null);
    try {
      const a = await api.post<Approval>('api/v1/platform/approvals', { action, targetType, targetId, organizationId: organizationId || null, reason: reason!.trim(), ttlMinutes: 30, selfApprove: true });
      await list.reload(); onChange(a.id);
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-2">
      <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={list.loading} aria-label="Aprobación">
        <option value="">{list.loading ? 'Cargando…' : matches.length ? 'Selecciona una aprobación' : 'Sin aprobaciones vigentes para esta operación'}</option>
        {matches.map((a) => <option key={a.id} value={a.id}>{a.id.slice(0, 8)} · {a.requestedBy.slice(0, 8)} · vence {new Date(a.expiresAt).toLocaleTimeString()}</option>)}
      </Select>
      {superAdmin && (
        <Button type="button" variant="outline" size="sm" disabled={busy || !canSelf} onClick={selfApprove} className="justify-self-start">
          <ShieldCheck />{busy ? 'Aprobando…' : 'Autoaprobar'}
        </Button>
      )}
      {superAdmin && !canSelf && <p className="text-xs text-muted-foreground">Completa el objetivo y un motivo de al menos 10 caracteres para autoaprobar.</p>}
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}
