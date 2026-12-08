import { useState } from 'react';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import type { Organization } from '@/lib/types';

export function CreateOrganizationDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} title="Nuevo cliente" submitLabel="Crear"
      canSubmit={slug.trim() !== '' && name.trim() !== ''}
      onSubmit={async () => {
        await api.post<Organization>('api/v1/organizations', { slug: slug.trim(), name: name.trim() });
        setSlug(''); setName(''); onDone();
      }}
    >
      <Field label="Identificador (slug)"><Input value={slug} onChange={(e) => setSlug(e.target.value)} maxLength={63} /></Field>
      <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} /></Field>
    </FormDialog>
  );
}
