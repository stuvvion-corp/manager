import { NativeSelect as Select } from '@/components/shared/native-select';
import { usePagedList } from '@/hooks/use-api';
import type { Organization } from '@/lib/types';

type Props = { value: string; onChange: (id: string) => void; allowAll?: boolean; className?: string };

/** Selector de cliente (hasta 200 organizaciones; ver pendiente de búsqueda remota). */
export function OrgSelect({ value, onChange, allowAll, className }: Props) {
  const { items, loading, error } = usePagedList<Organization>('api/v1/organizations', undefined, 200);
  return (
    <Select className={className} value={value} onChange={(e) => onChange(e.target.value)} disabled={loading} aria-label="Cliente">
      <option value="">{loading ? 'Cargando clientes…' : error ? 'Error al cargar clientes' : allowAll ? 'Todos los clientes' : 'Selecciona un cliente'}</option>
      {items.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.slug})</option>)}
    </Select>
  );
}