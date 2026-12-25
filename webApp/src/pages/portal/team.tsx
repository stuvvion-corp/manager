import type { ColumnDef } from '@tanstack/react-table';
import { Check, Minus, Plus, Search, UsersRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Empty, Glass, Segmented, Stat } from '@/components/glass';
import { RoleBadge, roleLabel } from '@/components/portal/role-badge';
import { FormDialog, Field } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Actions, Muted } from '@/components/table/cells';
import { DataTable } from '@/components/table/datatable';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/hooks/use-api';
import { t, type Key } from '@/i18n';
import { usePortal } from '@/layouts/portal-layout';
import { api } from '@/lib/api';
import { isOwner, shortDate, type TenantMember, type TenantRole } from '@/lib/portal';
import { cn } from '@/lib/utils';

type Status = 'active' | 'invited' | 'disabled';
const TABS = ['members', 'roles', 'groups'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, Key> = { members: 'tabMembers', roles: 'tabRoles', groups: 'tabGroups' };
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
    const tab = TABS.find((x) => x === params.get('tab')) ?? 'members';
    const setTab = (x: Tab) => setParams((p) => { const n = new URLSearchParams(p); if (x === 'members') n.delete('tab'); else n.set('tab', x); return n; }, { replace: true });

    const [invite, setInvite] = useState(false);
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const members = data ?? [];

    if (!profileLoading && profile && !owner) return <Alert role="alert">{t('ownerOnly')}</Alert>;

    return (
        <>
            <PageHeader title={t('usersTitle')} description={t('usersHint')}
                actions={<>
                    <Segmented label={t('usersTitle')} value={tab} options={TABS} onChange={setTab} format={(x) => t(TAB_LABEL[x])} />
                    <Button onClick={() => { setEmail(''); setName(''); setInvite(true); }} disabled={!owner}><Plus />{t('inviteShort')}</Button>
                </>} />

            {tab === 'members' && (
                <QueryState loading={loading || profileLoading} error={error} onRetry={reload}>
                    <MembersTab members={members} meId={profile?.userId} />
                </QueryState>
            )}
            {tab === 'roles' && <RolesTab members={members} />}
            {tab === 'groups' && (
                <Glass className="p-5">
                    <Empty icon={<UsersRound className="size-6" />}><span className="mb-1 block font-medium text-foreground">{t('groupsSoonTitle')}</span>{t('groupsSoonBody')}</Empty>
                </Glass>
            )}

            <FormDialog open={invite} onOpenChange={setInvite} title={t('invite')} submitLabel={t('inviteSend')} canSubmit={/^[^@\s]+@[^@\s]+$/.test(email.trim()) && name.trim() !== ''}
                onSubmit={async () => { await api.post('/api/v1/tenant/members', { email: email.trim(), displayName: name.trim() }); await reload(); }}>
                <Field label={t('name')}><Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} required /></Field>
                <Field label={t('email')}><Input type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} required /></Field>
            </FormDialog>
        </>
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

    const columns = useMemo<ColumnDef<TenantMember>[]>(() => [
        {
            id: 'user', header: t('name'),
            cell: ({ row: { original: m } }) => (
                <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar name={m.displayName || m.email} size="sm" className="max-sm:hidden" />
                    <div className="min-w-0">
                        <p className="flex items-center gap-2 font-medium">{m.displayName}{m.id === meId && <You />}</p>
                        <p className="text-xs text-muted-foreground max-sm:max-w-52 max-sm:truncate">{m.email}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 sm:hidden"><RoleBadge role={m.role} /><StatusPill status={statusOf(m)} /></div>
                    </div>
                </div>
            ),
        },
        { id: 'role', header: t('role'), cell: ({ row }) => <RoleBadge role={row.original.role} />, meta: { className: 'hidden sm:table-cell' } },
        { id: 'status', header: t('status'), cell: ({ row }) => <StatusPill status={statusOf(row.original)} />, meta: { className: 'hidden sm:table-cell' } },
        { id: 'since', header: t('memberSince'), cell: ({ row }) => <Muted>{shortDate(row.original.createdAt)}</Muted>, meta: { className: 'hidden lg:table-cell' } },
        {
            id: 'actions', header: '',
            cell: ({ row }) => (
                <Actions><Button size="sm" variant="outline" aria-label={`${t('userDetail')}: ${row.original.displayName}`} onClick={() => setSelected(row.original)}>{t('viewDetail')}</Button></Actions>
            ),
        },
    ], [meId]);

    return (
        <>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <Stat label={t('total')} value={members.length} />
                <Stat label={t('active')} value={counts.active} />
                <Stat label={t('invited')} value={counts.invited} />
                <Stat label={t('disabled')} value={counts.disabled} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <label className="relative block w-full sm:w-72">
                    <span className="sr-only">{t('searchUsers')}</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchUsers')} className="pl-9" />
                </label>
                <div className="flex w-full gap-2 sm:w-auto">
                    <NativeSelect className="sm:w-44" value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('role')}>
                        <option value="">{t('allRoles')}</option>
                        {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                    </NativeSelect>
                    <NativeSelect className="sm:w-44" value={status} onChange={(e) => setStatus(e.target.value as '' | Status)} aria-label={t('status')}>
                        <option value="">{t('allStatuses')}</option>
                        <option value="active">{t('active')}</option>
                        <option value="invited">{t('invited')}</option>
                        <option value="disabled">{t('disabled')}</option>
                    </NativeSelect>
                </div>
                {filtered && <Button variant="ghost" onClick={clear}><X />{t('clearFilters')}</Button>}
            </div>

            <DataTable columns={columns} data={rows} emptyState={filtered ? t('noResults') : t('teamEmpty')} />
            <MemberSheet member={selected} isMe={selected?.id === meId} onClose={() => setSelected(null)} />
        </>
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
        <>
            <div className="grid gap-4 md:grid-cols-2">
                {ROLES.map((r) => (
                    <Card key={r}>
                        <CardHeader>
                            <CardTitle className="text-base">{roleLabel(r)}</CardTitle>
                            <CardDescription>{t(`role${r}Hint`)}</CardDescription>
                        </CardHeader>
                        <CardContent className="text-sm font-medium">{peopleCount(members.filter((m) => m.role === r).length)}</CardContent>
                    </Card>
                ))}
            </div>
            <div className="glass-table">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="px-4">{t('colPermission')}</TableHead>
                            {ROLES.map((r) => <TableHead key={r} className="px-4 text-center">{roleLabel(r)}</TableHead>)}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {PERMISSIONS.map((p) => (
                            <TableRow key={p.key}>
                                <TableCell className="px-4 py-2.5 whitespace-normal">{t(p.key)}</TableCell>
                                {ROLES.map((r) => (
                                    <TableCell key={r} className="px-4 py-2.5 text-center">
                                        {p.roles.includes(r) ? <Check className="mx-auto size-4 text-success" aria-label={t('allowed')} /> : <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label={t('notAllowed')} />}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </>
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
