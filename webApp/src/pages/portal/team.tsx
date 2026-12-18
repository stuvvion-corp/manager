import { Check, ChevronRight, Minus, Search, ShieldCheck, UserPlus, Users, UsersRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RoleBadge, roleLabel } from '@/components/portal/role-badge';
import { FormDialog, Field } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { QueryState } from '@/components/shared/query-state';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useApi } from '@/hooks/use-api';
import { t, type Key } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api } from '@/lib/api';
import { isOwner, type TenantMember, type TenantRole } from '@/lib/portal';
import { cn } from '@/lib/utils';

type Status = 'active' | 'invited' | 'disabled';
type Tab = 'members' | 'roles' | 'groups';
const statusOf = (m: TenantMember): Status => (m.invitationPending ? 'invited' : m.enabled ? 'active' : 'disabled');
const STATUS_TONE: Record<Status, string> = {
    active: 'bg-success/15 text-success',
    invited: 'bg-warning/20 text-foreground',
    disabled: 'bg-muted text-muted-foreground',
};

/** What each role can do. Mirrors management `TenantScopes` (VERIFIED_MEMBER / VERIFIED_OWNER); keep both in sync. */
const PERMISSIONS: Array<{ key: Key; roles: TenantRole[] }> = [
    { key: 'permOpenApps', roles: ['OWNER', 'MEMBER'] },
    { key: 'permSeeUsage', roles: ['OWNER', 'MEMBER'] },
    { key: 'permSubscribe', roles: ['OWNER'] },
    { key: 'permPay', roles: ['OWNER'] },
    { key: 'permMembers', roles: ['OWNER'] },
];
const ROLES: TenantRole[] = ['OWNER', 'MEMBER'];
const peopleCount = (n: number) => (n === 1 ? t('peopleCountOne') : t('peopleCount', { n }));

/** User management of a customer organization: users (search, filters, detail), roles and groups. Owner only. */
export default function PortalTeam() {
    const { profile, profileLoading } = usePortal();
    const owner = isOwner(profile);
    const { data, loading, error, reload } = useApi<TenantMember[]>(owner ? '/api/v1/tenant/members' : null);
    const [params, setParams] = useSearchParams();
    const tab = (['members', 'roles', 'groups'].includes(params.get('tab') ?? '') ? params.get('tab') : 'members') as Tab;
    const setTab = (x: Tab) => setParams((p) => { const n = new URLSearchParams(p); if (x === 'members') n.delete('tab'); else n.set('tab', x); return n; }, { replace: true });

    const [invite, setInvite] = useState(false);
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const members = data ?? [];

    if (!profileLoading && profile && !owner) return <Alert role="alert">{t('ownerOnly')}</Alert>;

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-2xl font-bold tracking-tight">{t('usersTitle')}</h1>
                    <p className="text-sm text-muted-foreground">{t('usersHint')}</p>
                </div>
                <Button onClick={() => { setEmail(''); setName(''); setInvite(true); }} disabled={!owner}><UserPlus />{t('invite')}</Button>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3" role="tablist" aria-label={t('usersTitle')}>
                <HubCard active={tab === 'members'} onClick={() => setTab('members')} icon={Users} title="tabMembers" hint="usersCardHint" count={data ? members.length : undefined} />
                <HubCard active={tab === 'roles'} onClick={() => setTab('roles')} icon={ShieldCheck} title="tabRoles" hint="rolesCardHint" count={ROLES.length} />
                <HubCard active={tab === 'groups'} onClick={() => setTab('groups')} icon={UsersRound} title="tabGroups" hint="groupsCardHint" soon />
            </div>

            {tab === 'members' && (
                <QueryState loading={loading || profileLoading} error={error} onRetry={reload}>
                    <MembersTab members={members} meId={profile?.userId} />
                </QueryState>
            )}
            {tab === 'roles' && <RolesTab members={members} />}
            {tab === 'groups' && (
                <section className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
                    <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground"><UsersRound className="size-6" /></span>
                    <h2 className="text-lg font-semibold">{t('groupsSoonTitle')}</h2>
                    <p className="max-w-md text-sm text-muted-foreground">{t('groupsSoonBody')}</p>
                </section>
            )}

            <FormDialog open={invite} onOpenChange={setInvite} title={t('invite')} submitLabel={t('inviteSend')} canSubmit={/^[^@\s]+@[^@\s]+$/.test(email.trim()) && name.trim() !== ''}
                onSubmit={async () => { await api.post('/api/v1/tenant/members', { email: email.trim(), displayName: name.trim() }); await reload(); }}>
                <Field label={t('name')}><Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} required /></Field>
                <Field label={t('email')}><Input type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} required /></Field>
            </FormDialog>
        </>
    );
}

function HubCard({ active, onClick, icon: Icon, title, hint, count, soon }: {
    active: boolean; onClick: () => void; icon: ComponentType<{ className?: string }>; title: Key; hint: Key; count?: number; soon?: boolean;
}) {
    return (
        <button type="button" role="tab" aria-selected={active} onClick={onClick}
            className={cn('flex flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-accent/40 sm:flex-row sm:gap-3 sm:p-4',
                active ? 'border-primary/60 ring-1 ring-primary/40' : 'border-border')}>
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground')}><Icon className="size-[18px]" /></span>
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium sm:text-base">
                    {t(title)}
                    {count !== undefined && <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{count}</span>}
                    {soon && <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{t('soon')}</span>}
                </span>
                <span className="hidden text-sm text-muted-foreground lg:block">{t(hint)}</span>
            </span>
        </button>
    );
}

function MembersTab({ members, meId }: { members: TenantMember[]; meId?: string }) {
    const [q, setQ] = useState('');
    const [role, setRole] = useState('');
    const [status, setStatus] = useState<'' | Status>('');
    const [selected, setSelected] = useState<TenantMember | null>(null);

    const counts = useMemo(() => {
        const c: Record<Status, number> = { active: 0, invited: 0, disabled: 0 };
        members.forEach((m) => { c[statusOf(m)] += 1; });
        return c;
    }, [members]);

    const rows = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return members
            .filter((m) => !needle || m.displayName.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle))
            .filter((m) => !role || m.role === role)
            .filter((m) => !status || statusOf(m) === status)
            .sort((a, b) => Number(b.role === 'OWNER') - Number(a.role === 'OWNER') || a.displayName.localeCompare(b.displayName));
    }, [members, q, role, status]);

    const filtered = q !== '' || role !== '' || status !== '';
    const clear = () => { setQ(''); setRole(''); setStatus(''); };

    return (
        <section className="rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap gap-2 border-b border-border p-4">
                <StatChip label={t('total')} value={members.length} active={status === ''} onClick={() => setStatus('')} />
                <StatChip label={t('active')} value={counts.active} active={status === 'active'} onClick={() => setStatus('active')} tone="active" />
                <StatChip label={t('invited')} value={counts.invited} active={status === 'invited'} onClick={() => setStatus('invited')} tone="invited" />
                <StatChip label={t('disabled')} value={counts.disabled} active={status === 'disabled'} onClick={() => setStatus('disabled')} tone="disabled" />
            </div>

            <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]">
                <label className="relative block sm:col-span-2 lg:col-span-1">
                    <span className="sr-only">{t('searchUsers')}</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchUsers')} className="pl-9" />
                </label>
                <NativeSelect value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('role')}>
                    <option value="">{t('allRoles')}</option>
                    {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                </NativeSelect>
                <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as '' | Status)} aria-label={t('status')}>
                    <option value="">{t('allStatuses')}</option>
                    <option value="active">{t('active')}</option>
                    <option value="invited">{t('invited')}</option>
                    <option value="disabled">{t('disabled')}</option>
                </NativeSelect>
                <Button variant="ghost" onClick={clear} disabled={!filtered} className={cn(!filtered && 'max-lg:hidden lg:invisible')}><X />{t('clearFilters')}</Button>
            </div>

            {members.length <= 1 && !filtered && <p className="px-4 pb-2 text-sm text-muted-foreground">{t('teamEmpty')}</p>}
            {rows.length === 0 && filtered && <p className="px-4 pb-6 text-sm text-muted-foreground">{t('noResults')}</p>}

            {rows.length > 0 && (
                <>
                    {/* md+: table */}
                    <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-sm">
                            <thead className="border-y border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-2.5 font-medium">{t('name')}</th>
                                    <th className="px-4 py-2.5 font-medium">{t('role')}</th>
                                    <th className="px-4 py-2.5 font-medium">{t('status')}</th>
                                    <th className="hidden px-4 py-2.5 font-medium lg:table-cell">{t('memberSince')}</th>
                                    <th className="w-10 px-4 py-2.5"><span className="sr-only">{t('userDetail')}</span></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {rows.map((m) => (
                                    <tr key={m.id} onClick={() => setSelected(m)} className="cursor-pointer transition-colors hover:bg-accent/40">
                                        <td className="px-4 py-3">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <UserAvatar name={m.displayName || m.email} size="sm" />
                                                <div className="min-w-0">
                                                    <p className="flex items-center gap-2 truncate font-medium">{m.displayName}{m.id === meId && <You />}</p>
                                                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3"><RoleBadge role={m.role} /></td>
                                        <td className="px-4 py-3"><StatusPill status={statusOf(m)} /></td>
                                        <td className="hidden px-4 py-3 text-muted-foreground lg:table-cell">{m.createdAt ? new Date(m.createdAt).toLocaleDateString() : '—'}</td>
                                        <td className="px-4 py-3 text-right">
                                            <button type="button" aria-label={`${t('userDetail')}: ${m.displayName}`} onClick={(e) => { e.stopPropagation(); setSelected(m); }} className="rounded-md p-1 text-muted-foreground hover:text-foreground">
                                                <ChevronRight className="size-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {/* phones: list */}
                    <ul className="divide-y divide-border border-t border-border md:hidden">
                        {rows.map((m) => (
                            <li key={m.id}>
                                <button type="button" onClick={() => setSelected(m)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent/40">
                                    <UserAvatar name={m.displayName || m.email} size="sm" />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-2 truncate font-medium">{m.displayName}{m.id === meId && <You />}</span>
                                        <span className="block truncate text-xs text-muted-foreground">{m.email}</span>
                                        <span className="mt-1.5 flex flex-wrap gap-1.5"><RoleBadge role={m.role} /><StatusPill status={statusOf(m)} /></span>
                                    </span>
                                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            <MemberSheet member={selected} isMe={selected?.id === meId} onClose={() => setSelected(null)} />
        </section>
    );
}

function MemberSheet({ member, isMe, onClose }: { member: TenantMember | null; isMe: boolean; onClose: () => void }) {
    return (
        <Sheet open={member !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
                {member && (
                    <>
                        <SheetHeader className="border-b border-border">
                            <SheetTitle className="sr-only">{t('userDetail')}</SheetTitle>
                            <div className="flex items-center gap-4 pt-2">
                                <UserAvatar name={member.displayName || member.email} size="lg" />
                                <div className="min-w-0 space-y-1">
                                    <p className="flex items-center gap-2 truncate text-lg font-semibold text-foreground">{member.displayName}{isMe && <You />}</p>
                                    <SheetDescription className="truncate">{member.email}</SheetDescription>
                                    <div className="flex flex-wrap gap-1.5"><RoleBadge role={member.role} /><StatusPill status={statusOf(member)} /></div>
                                </div>
                            </div>
                        </SheetHeader>
                        <dl className="grid gap-4 px-4 text-sm">
                            <Row label={t('role')}>{roleLabel(member.role)}</Row>
                            <Row label={t('status')}>{t(statusOf(member))}</Row>
                            <Row label={t('emailVerified')}>{member.emailVerified === undefined ? '—' : member.emailVerified ? t('yes') : t('no')}</Row>
                            <Row label={t('memberSince')}>{member.createdAt ? new Date(member.createdAt).toLocaleString() : '—'}</Row>
                        </dl>
                        <div className="space-y-2 px-4 pb-6">
                            <h3 className="text-sm font-semibold">{t('permissions')}</h3>
                            <PermissionList role={member.role} />
                        </div>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}

function RolesTab({ members }: { members: TenantMember[] }) {
    return (
        <div className="grid gap-4 md:grid-cols-2">
            {ROLES.map((r) => (
                <section key={r} className="space-y-4 rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                            <RoleBadge role={r} />
                            <p className="text-sm text-muted-foreground">{t(`role${r}Hint` as Key)}</p>
                        </div>
                        <span className="shrink-0 text-sm text-muted-foreground">{peopleCount(members.filter((m) => m.role === r).length)}</span>
                    </div>
                    <PermissionList role={r} />
                </section>
            ))}
        </div>
    );
}

function PermissionList({ role }: { role: string }) {
    return (
        <ul className="space-y-2 text-sm">
            {PERMISSIONS.map((p) => {
                const ok = p.roles.includes(role as TenantRole);
                return (
                    <li key={p.key} className={cn('flex items-center gap-2', !ok && 'text-muted-foreground')}>
                        {ok ? <Check className="size-4 text-success" /> : <Minus className="size-4" />}{t(p.key)}
                    </li>
                );
            })}
        </ul>
    );
}

function StatChip({ label, value, active, onClick, tone }: { label: string; value: number; active: boolean; onClick: () => void; tone?: Status }) {
    return (
        <button type="button" onClick={onClick} aria-pressed={active}
            className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors', active ? 'border-primary/60 bg-primary/10' : 'border-border hover:bg-accent/40')}>
            {tone && <span className={cn('size-2 rounded-full', tone === 'active' ? 'bg-success' : tone === 'invited' ? 'bg-warning' : 'bg-muted-foreground')} />}
            <span className="text-muted-foreground">{label}</span>
            <span className="font-semibold tabular-nums">{value}</span>
        </button>
    );
}

function StatusPill({ status }: { status: Status }) {
    return <Badge variant="outline" className={cn('border-transparent', STATUS_TONE[status])}>{t(status)}</Badge>;
}

function You() {
    return <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t('you')}</span>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{children}</dd>
        </div>
    );
}
