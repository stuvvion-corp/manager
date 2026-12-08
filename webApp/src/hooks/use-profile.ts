import { useApi } from '@/hooks/use-api';
import type { TenantProfile } from '@/lib/portal';

export const useProfile = () => useApi<TenantProfile>('/api/v1/tenant/me');
