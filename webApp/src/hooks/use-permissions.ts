import { useSession } from './use-session';

/**
 * UI hints from the platform roles (PlatformRoleScopes in the backend). The backend is the authority:
 * hiding a button never replaces server-side authorization. `platform-superadmin` carries every admin scope plus self-approval.
 */
export function usePermissions() {
  const roles = (useSession()?.roles ?? '').split(',').filter(Boolean);
  const superAdmin = roles.includes('platform-superadmin');
  const admin = roles.includes('platform-admin') || superAdmin;
  const billing = roles.includes('platform-billing');
  const support = roles.includes('platform-support');
  return {
    roles,
    superAdmin,                            // approvals:self-approve
    canWrite: admin,                       // organizations, plans, subscriptions
    canPublishPlans: admin,
    canBilling: admin || billing,          // billing:read / billing:write
    canAudit: admin || support,            // audit:read
    canReadPlatform: admin || billing || support,
    canDecide: admin,                      // approvals:decide
    canRequestApproval: admin || billing,  // approvals:request
    canImpersonate: admin,                 // impersonation:start / revoke
    canReadImpersonation: admin || support,
    canRefund: admin,                      // payments:refund
    canOperate: admin,                     // platform:operate (observability)
    canManageUsers: admin,                 // users:security
    canReadCredentials: admin,             // credentials:read (masked values and history)
    canWriteCredentials: superAdmin,       // credentials:write (change keys, test email)
  };
}
