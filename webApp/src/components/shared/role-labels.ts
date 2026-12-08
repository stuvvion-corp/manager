/** Friendly names for platform roles (the id is what the backend stores). */
export const ROLE_LABEL: Record<string, string> = {
  'platform-superadmin': 'Superadministrador',
  'platform-admin': 'Administrador',
  'platform-billing': 'Facturación',
  'platform-support': 'Soporte',
};
export type RoleInfo = { role: string; description: string; scopes: string[] };
