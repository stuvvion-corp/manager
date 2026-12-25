import { t } from '@/i18n';

// Contracts of the customer-portal endpoints (mirror of sharedLogic CustomerModels). Amounts are in minor units.
export type TenantProfile = { userId: string; email: string; displayName: string; role: string; emailVerified: boolean; organizationId: string; organizationSlug: string; organizationName: string; lastLoginAt?: string | null };
export type TenantSubscription = { subscriptionId: string; planVersionId: string; status: string; periodEnd?: string | null; cancelAtPeriodEnd?: boolean; pendingPlanVersionId?: string | null };
export type TenantApp = { appKey: string; name: string; kind: string; subscription?: TenantSubscription | null; launchable: boolean };
export type PlanPrice = { currency: string; amountMinor: number; chargeType: string; period?: string | null };
export type PlanGrant = { key: string; type: string; intValue?: number | null; boolValue?: boolean | null };
export type PublishedPlan = { planId: string; appKey: string; planKey: string; name: string; versionId: string; price: PlanPrice; grants?: PlanGrant[] | null };
export type TenantMember = { id: string; email: string; displayName: string; role: string; enabled: boolean; emailVerified?: boolean; invitationPending: boolean; createdAt?: string };
/** Roles of a customer organization (management `TenantRole`). */
export type TenantRole = 'OWNER' | 'MEMBER';
export const isOwner = (p: { role: string } | null | undefined) => p?.role === 'OWNER';
export type Invoice = { id: string; organizationId: string; period: string; status: string; currency: string; totalMinor: number };

/** Automatic renewal of a subscription: what the customer accepts when paying an invoice, and its state afterwards. */
export type RenewalOffer = { amountMinor: number; currency: string; period: string };
export type AutoRenewal = RenewalOffer & {
  status: 'PENDING' | 'ACTIVE' | 'FAILED' | 'CANCELLED'; nextChargeAt?: string | null;
  cardBrand?: string | null; cardLast4?: string | null; cardExpiry?: string | null; reason?: string | null;
};
/** Version of the text the customer accepts (`renewalConsent`): change it whenever that text changes. */
export const RENEWAL_TERMS_VERSION = '2026-12-24';
export const periodLabel = (period: string) => (period === 'YEAR' ? t('everyYear') : t('everyMonth'));

/** Who the electronic invoice is issued to. `required`: Management does not take payments without it. */
export type TaxIdType = 'RUC' | 'CEDULA' | 'PASSPORT' | 'FOREIGN_ID';
export type BillingProfile = { idType: TaxIdType; idNumber: string; legalName: string; address: string; email: string };
export type BillingProfileState = { required: boolean; profile: BillingProfile | null };
/** Electronic invoice (SRI) of a paid invoice. */
export type TaxDocument = { invoiceId: string; status: string; needsProfile: boolean; authorizationNumber?: string | null; sentTo?: string | null };

export function money(minor: number, currency: string): string {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100); }
  catch { return `${(minor / 100).toFixed(2)} ${currency}`; }
}

/** Statuses that let people use the app (mirror of `TenantSubscriptionView.grantsAccess` in Management). */
export const grantsAccess = (s: { status: string } | null | undefined) => s?.status === 'ACTIVE' || s?.status === 'TRIAL';
export const shortDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');
/** "$12.00 · €5.00": amounts of different currencies are never added together. */
export function totalsByCurrency(invoices: Invoice[]): string {
  const sums = new Map<string, number>();
  invoices.forEach((i) => sums.set(i.currency, (sums.get(i.currency) ?? 0) + i.totalMinor));
  return [...sums].map(([currency, minor]) => money(minor, currency)).join(' · ');
}

/** Only follows https URLs (or http on localhost for DEV) returned by the API; anything else is ignored. */
export function safeNavigate(url: string, newTab: boolean) {
  let u: URL;
  try { u = new URL(url); } catch { return; }
  const ok = u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
  if (!ok) return;
  if (newTab) window.open(u.toString(), '_blank', 'noopener,noreferrer');
  else window.location.assign(u.toString());
}

/** Where a customer goes after signing in when an app sent them to `/apps/:appKey/open` (only that path shape is honoured). */
const RETURN_KEY = 'stuvvion.portal.returnTo';
const RETURN_PATH = /^\/apps\/[a-z][a-z0-9-]{1,39}\/open(\?[A-Za-z0-9=&_.~%-]{0,300})?$/;
export function rememberReturnTo(path: string) { if (RETURN_PATH.test(path)) sessionStorage.setItem(RETURN_KEY, path); }
export function pendingReturnTo(): string | null { const p = sessionStorage.getItem(RETURN_KEY); return p && RETURN_PATH.test(p) ? p : null; }
export function clearReturnTo() { sessionStorage.removeItem(RETURN_KEY); }

/** Plan chosen on the public site (`/register?plan=&app=`): kept until the customer signs in, then the portal opens that plan's contract step. */
const INTENT_KEY = 'stuvvion.portal.intent';
export type PlanIntent = { plan: string; app: string | null };
const PLAN_RE = /^[a-z0-9][a-z0-9_-]{0,59}$/i;
const APP_RE = /^[a-z][a-z0-9-]{1,39}$/;
export function rememberIntent(plan: string | null, app: string | null) {
  if (plan && PLAN_RE.test(plan)) localStorage.setItem(INTENT_KEY, JSON.stringify({ plan, app: app && APP_RE.test(app) ? app : null }));
}
export function pendingIntent(): PlanIntent | null {
  try {
    const v = JSON.parse(localStorage.getItem(INTENT_KEY) ?? 'null') as PlanIntent | null;
    return v && PLAN_RE.test(v.plan) && (v.app === null || APP_RE.test(v.app)) ? v : null;
  } catch { return null; }
}
export function clearIntent() { localStorage.removeItem(INTENT_KEY); }
export const intentPath = (i: PlanIntent) => (i.app ? `/portal/plans?app=${encodeURIComponent(i.app)}&plan=${encodeURIComponent(i.plan)}` : '/portal/plans');
