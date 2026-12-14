import { Badge } from '@/components/ui/badge';
import { usePermissions } from '@/hooks/use-permissions';
import { useSession } from '@/hooks/use-session';

/** Fila: etiqueta | valor, con separador punteado (mismo diseño que el perfil de StuvGraph Studio). */
function Row({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
    return (
        <div className="grid gap-3 border-b border-dotted border-border py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-x-6">
            <div className="min-w-0">
                <p className="text-sm font-semibold">{title}</p>
                {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
            </div>
            <div className="min-w-0 text-sm">{children}</div>
        </div>
    );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

export default function Profile() {
    const snap = useSession();
    const { roles } = usePermissions();
    const env = import.meta.env;
    const name = snap?.username ?? '';
    return (
        <div className="space-y-8">
            <header className="flex items-center gap-4">
                <span aria-hidden className="flex size-14 items-center justify-center rounded-xl border border-border bg-muted text-lg font-semibold text-muted-foreground">{initials(name)}</span>
                <div className="min-w-0">
                    <h1 className="truncate text-xl font-semibold tracking-tight">Perfil</h1>
                    <p className="text-sm text-muted-foreground">Datos de tu sesión.</p>
                </div>
            </header>

            <section className="mt-10">
                <h2 className="border-b border-dotted border-border pb-3 text-lg font-semibold">Detalles</h2>
                <Row title="Usuario" description="Tu identidad de acceso a STUVVION."><p className="truncate">{name}</p></Row>
                <Row title="Roles" description="Permisos de plataforma asignados.">
                    {roles.length ? <span className="flex flex-wrap gap-1">{roles.map((r) => <Badge key={r} variant="secondary">{r.replace('platform-', '')}</Badge>)}</span> : 'Sin roles de plataforma'}
                </Row>
                <Row title="Entorno"><p>{String(env.VITE_STUVVION_ENVIRONMENT ?? '')}</p></Row>
                <Row title="API"><p className="truncate font-mono text-xs">{String(env.VITE_STUVVION_API_BASE_URL ?? '')}</p></Row>
            </section>
        </div>
    );
}
