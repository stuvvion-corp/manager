import { useState } from 'react';
import { Field } from '@/components/shared/form-dialog';
import { NativeSelect as Select } from '@/components/shared/native-select';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import type { Organization } from '@/lib/types';

type Member = { id: string; email: string; displayName: string; role: 'OWNER' | 'MEMBER'; enabled: boolean; emailVerified: boolean; invitationPending: boolean };
const EMAIL = /^[^@\s]+@[^@\s]+$/;

/** Who can sign in for a customer (portal and apps), and inviting them. The person defines the password from the e-mailed link. */
export function MembersDialog({ org, canWrite, onOpenChange }: { org: Organization | null; canWrite: boolean; onOpenChange: (o: boolean) => void }) {
  const list = useApi<Member[]>(org ? `api/v1/platform/organizations/${org.id}/members` : null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'OWNER' | 'MEMBER'>('OWNER');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const newEmailOk = EMAIL.test(newEmail.trim()) && newEmail.trim().toLowerCase() !== editing?.email;
  const ok = EMAIL.test(email.trim()) && name.trim() !== '';

  const invite = async () => {
    if (!org || !ok || busy) return;
    setBusy(true); setError(null);
    try {
      await api.post(`api/v1/platform/organizations/${org.id}/members`, { email: email.trim(), displayName: name.trim(), role });
      setEmail(''); setName(''); await list.reload();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const changeEmail = async () => {
    if (!org || !editing || !newEmailOk || busy) return;
    setBusy(true); setError(null);
    try {
      await api.put(`api/v1/platform/organizations/${org.id}/members/${editing.id}/email`, { email: newEmail.trim() });
      setEditing(null); setNewEmail(''); await list.reload();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={org !== null} onOpenChange={(o) => { if (!busy) { setError(null); setEditing(null); onOpenChange(o); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Accesos de {org?.name}</DialogTitle>
          <DialogDescription>Cuentas que entran al portal del cliente y abren sus aplicaciones.</DialogDescription>
        </DialogHeader>
        <QueryState loading={list.loading} error={list.error} onRetry={list.reload}>
          {(list.data ?? []).length === 0
            ? <p className="text-sm text-muted-foreground">Este cliente aún no tiene cuentas.</p>
            : (
              <ul className="grid max-h-[50dvh] gap-2 overflow-y-auto">
                {(list.data ?? []).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{m.displayName} · <span className="text-muted-foreground">{m.email}</span></span>
                    <span className="flex shrink-0 gap-1">
                      <StatusBadge value={m.role} />
                      {m.invitationPending && <StatusBadge value="PENDING" />}
                      {canWrite && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(m); setNewEmail(''); setError(null); }}>Cambiar correo</Button>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
        </QueryState>
        {canWrite && editing && (
          <form className="grid gap-3 border-t pt-3" onSubmit={(e) => { e.preventDefault(); void changeEmail(); }}>
            <Field label={`Nuevo correo de ${editing.displayName}`}><Input type="email" autoFocus placeholder="correo@empresa.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} maxLength={254} /></Field>
            <p className="text-sm text-muted-foreground">{editing.email} dejará de entrar. Enviaremos un enlace al correo nuevo para crear la contraseña.</p>
            {error && <Alert variant="destructive">{error}</Alert>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditing(null); setError(null); }}>Cancelar</Button>
              <Button type="submit" disabled={!newEmailOk || busy}>{busy ? 'Cambiando…' : 'Cambiar correo'}</Button>
            </div>
          </form>
        )}
        {canWrite && !editing && (
          <form className="grid gap-3 border-t pt-3" onSubmit={(e) => { e.preventDefault(); void invite(); }}>
            <Field label="Invitar"><Input type="email" placeholder="correo@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} /></Field>
            <Input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            <Select value={role} onChange={(e) => setRole(e.target.value as 'OWNER' | 'MEMBER')} aria-label="Rol">
              <option value="OWNER">Propietario (contrata, invita, abre apps)</option>
              <option value="MEMBER">Miembro (abre apps)</option>
            </Select>
            {error && <Alert variant="destructive">{error}</Alert>}
            <Button type="submit" disabled={!ok || busy}>{busy ? 'Enviando…' : 'Enviar invitación'}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
