import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { usePermissions } from '@/hooks/use-permissions';
import { useSession } from '@/hooks/use-session';

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-4 border-b border-dotted py-3 last:border-0"><span className="text-sm text-muted-foreground">{k}</span><span className="text-right text-sm font-medium">{children}</span></div>
);

export default function Profile() {
    const snap = useSession();
    const { roles } = usePermissions();
    const env = import.meta.env;
    return (
        <Card>
            <CardHeader><CardTitle>Perfil</CardTitle><CardDescription>Datos de tu sesión.</CardDescription></CardHeader>
            <CardContent>
                <div className="mb-4 flex items-center gap-4">
                    <div className="grid size-16 place-items-center rounded-full bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),#f472b6_55%)] text-xl font-semibold uppercase text-primary-foreground">{(snap?.username ?? '').slice(0, 2)}</div>
                    <div><p className="text-lg font-semibold">{snap?.username}</p><p className="text-sm text-muted-foreground">Propietario de plataforma</p></div>
                </div>
                <Row k="Usuario">{snap?.username}</Row>
                <Row k="Roles">{roles.length ? <span className="flex flex-wrap justify-end gap-1">{roles.map((r) => <Badge key={r} variant="secondary">{r.replace('platform-', '')}</Badge>)}</span> : 'Sin roles de plataforma'}</Row>
                <Row k="Entorno">{String(env.VITE_STUVVION_ENVIRONMENT ?? '')}</Row>
                <Row k="API"><span className="font-mono text-xs">{String(env.VITE_STUVVION_API_BASE_URL ?? '')}</span></Row>
            </CardContent>
        </Card>
    );
}
