import { MessageSquare, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/hooks/use-api';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { IncidentDetail } from '@/lib/types';
import { INCIDENT_STATUSES } from './index';
import { label } from '@/lib/labels';

type Dlg = 'assign' | 'transition' | 'comment' | null;

export default function IncidentShow() {
    const { id } = useParams();
    const { canWrite } = usePermissions();
    const d = useApi<IncidentDetail>(`api/v1/platform/incidents/${id}`);
    const [dlg, setDlg] = useState<Dlg>(null);
    const [v, setV] = useState({ assignee: '', status: '', note: '', body: '' });
    const inc = d.data?.incident;
    const base = `api/v1/platform/incidents/${id}`;
    const run = (fn: () => Promise<unknown>) => async () => { await fn(); await d.reload(); };

    return (
        <>
            <PageHeader title={inc?.title ?? 'Incidente'} description={inc?.description ?? undefined}
                actions={canWrite && inc && <>
                    <Button variant="outline" onClick={() => setDlg('assign')}><UserCheck />Asignar</Button>
                    <Button variant="outline" onClick={() => { setV({ ...v, status: inc.status }); setDlg('transition'); }}>Cambiar estado</Button>
                    <Button onClick={() => setDlg('comment')}><MessageSquare />Comentar</Button>
                </>} />
            <QueryState loading={d.loading} error={d.error} onRetry={d.reload}>
                {inc && (
                    <div className="grid gap-4 lg:grid-cols-3">
                        <Card className="lg:col-span-1"><CardHeader><CardTitle>Detalle</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
                            <div className="flex gap-2"><StatusBadge value={inc.severity} /><StatusBadge value={inc.status} /></div>
                            <p><span className="text-muted-foreground">Asignado: </span>{inc.assignedTo ?? '—'}</p>
                            <p><span className="text-muted-foreground">Origen: </span>{inc.source}{inc.appKey ? ` · ${inc.appKey}` : ''}</p>
                            <p><span className="text-muted-foreground">Creado: </span>{dateTime(inc.createdAt)} por {inc.createdBy}</p>
                            <p><span className="text-muted-foreground">Reconocido: </span>{dateTime(inc.acknowledgedAt)}</p>
                            <p><span className="text-muted-foreground">Resuelto: </span>{dateTime(inc.resolvedAt)}</p>
                        </CardContent></Card>
                        <Card className="lg:col-span-2"><CardHeader><CardTitle>Línea de tiempo</CardTitle></CardHeader><CardContent>
                            <ol className="relative space-y-4 border-s ps-5">
                                {d.data!.events.map((e) => (
                                    <li key={e.id} className="relative">
                                        <span className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-full bg-primary" />
                                        <p className="text-sm font-medium">{label(e.type)}{e.fromStatus && e.toStatus ? ` · ${label(e.fromStatus)} → ${label(e.toStatus)}` : ''}</p>
                                        {e.body && <p className="text-sm text-muted-foreground">{e.body}</p>}
                                        <p className="text-xs text-muted-foreground">{e.author} · {dateTime(e.createdAt)}</p>
                                    </li>
                                ))}
                            </ol>
                        </CardContent></Card>
                    </div>
                )}
            </QueryState>

            <FormDialog open={dlg === 'assign'} onOpenChange={(o) => !o && setDlg(null)} title="Asignar incidente" submitLabel="Asignar" canSubmit={!!v.assignee}
                onSubmit={run(() => api.post(`${base}/assign`, { assignee: v.assignee, expectedVersion: inc!.version }))}>
                <Field label="Usuario (subject)"><Input value={v.assignee} onChange={(e) => setV({ ...v, assignee: e.target.value })} /></Field>
            </FormDialog>
            <FormDialog open={dlg === 'transition'} onOpenChange={(o) => !o && setDlg(null)} title="Cambiar estado" submitLabel="Aplicar" canSubmit={!!v.status && v.status !== inc?.status}
                onSubmit={run(() => api.post(`${base}/transition`, { status: v.status, note: v.note || null, expectedVersion: inc!.version }))}>
                <Field label="Nuevo estado"><NativeSelect value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>{INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</NativeSelect></Field>
                <Field label="Nota (opcional)"><Textarea value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
            </FormDialog>
            <FormDialog open={dlg === 'comment'} onOpenChange={(o) => !o && setDlg(null)} title="Comentar" submitLabel="Publicar" canSubmit={!!v.body.trim()}
                onSubmit={run(async () => { await api.post(`${base}/comments`, { body: v.body }); setV((s) => ({ ...s, body: '' })); })}>
                <Field label="Comentario"><Textarea value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} maxLength={2000} /></Field>
            </FormDialog>
        </>
    );
}
