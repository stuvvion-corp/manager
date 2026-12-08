import { Check, Minus } from 'lucide-react';
import { useMemo } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { ROLE_LABEL, type RoleInfo } from '@/components/shared/role-labels';
import { type AdminUser } from '@/components/shared/pickers';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';

const AREA: Record<string, string> = {
    organizations: 'Clientes', applications: 'Aplicaciones', plans: 'Planes', subscriptions: 'Suscripciones', entitlements: 'Entitlements', usage: 'Consumo',
    invoices: 'Facturas', billing: 'Facturación', audit: 'Auditoría', approvals: 'Aprobaciones', impersonation: 'Impersonación', incidents: 'Incidentes',
    integrations: 'Integraciones', devices: 'Dispositivos', payments: 'Pagos', account: 'Cuenta propia', privacy: 'Privacidad', platform: 'Plataforma', users: 'Usuarios',
};

/** Read-only matrix of what each platform role can do. The source of truth is the backend (PlatformRoleScopes). */
export default function Roles() {
    const roles = useApi<RoleInfo[]>('api/v1/platform/admin-roles');
    const { canManageUsers } = usePermissions();
    const users = useApi<AdminUser[]>(canManageUsers ? 'api/v1/platform/admins' : null, { limit: 200 });
    const scopes = useMemo(() => [...new Set((roles.data ?? []).flatMap((r) => r.scopes))].sort(), [roles.data]);
    const groups = useMemo(() => {
        const m = new Map<string, string[]>();
        scopes.forEach((s) => { const a = s.split(':')[0]; m.set(a, [...(m.get(a) ?? []), s]); });
        return [...m.entries()];
    }, [scopes]);
    const count = (role: string) => (users.data ?? []).filter((u) => u.roles.includes(role)).length;

    return (
        <>
            <PageHeader title="Roles y permisos" description="Qué puede hacer cada rol. Los roles se asignan desde Usuarios." />
            <QueryState loading={roles.loading} error={roles.error} onRetry={roles.reload}>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {(roles.data ?? []).map((r) => (
                        <Card key={r.role}>
                            <CardHeader>
                                <CardTitle className="text-base">{ROLE_LABEL[r.role] ?? r.role}</CardTitle>
                                <CardDescription>{r.description}</CardDescription>
                            </CardHeader>
                            <CardContent className="flex items-baseline justify-between text-sm">
                                <span className="text-muted-foreground">{r.scopes.length} permisos</span>
                                {canManageUsers && <span className="font-medium">{count(r.role)} usuarios</span>}
                            </CardContent>
                        </Card>
                    ))}
                </div>
                <div className="glass-table overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="min-w-56">Permiso</TableHead>
                                {(roles.data ?? []).map((r) => <TableHead key={r.role} className="text-center">{ROLE_LABEL[r.role] ?? r.role}</TableHead>)}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {groups.map(([area, list]) => (
                                <>
                                    <TableRow key={area} className="bg-muted/50"><TableCell colSpan={(roles.data?.length ?? 0) + 1} className="text-xs font-semibold tracking-wide uppercase">{AREA[area] ?? area}</TableCell></TableRow>
                                    {list.map((s) => (
                                        <TableRow key={s}>
                                            <TableCell className="font-mono text-xs">{s}</TableCell>
                                            {(roles.data ?? []).map((r) => (
                                                <TableCell key={r.role} className="text-center">
                                                    {r.scopes.includes(s) ? <Check className="mx-auto size-4 text-success" aria-label="Permitido" /> : <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label="No permitido" />}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    ))}
                                </>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </QueryState>
        </>
    );
}
