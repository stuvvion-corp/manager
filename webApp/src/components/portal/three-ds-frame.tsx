import { useEffect, useRef } from 'react';
import { t } from '@/i18n';
import type { ThreeDs } from '@/lib/nuvei';

const BASE = import.meta.env.VITE_STUVVION_API_BASE_URL || window.location.origin;
const API_ORIGIN = new URL(BASE, window.location.origin).origin;
/** Tiempo que Nuvei pide esperar a que el banco reconozca el navegador antes de continuar. */
const METHOD_WAIT_MS = 5000;

/**
 * Autenticación 3DS del banco. El HTML del banco se muestra en una página de la API, no aquí, para que ese código ajeno no alcance la sesión del cliente.
 * METHOD es invisible y sigue solo; CHALLENGE pide al cliente que se autentique y termina cuando el banco responde.
 */
export function ThreeDsFrame({ threeDs, onContinue }: { threeDs: ThreeDs; onContinue: (step: ThreeDs['step'], cres?: string) => void }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const next = useRef(onContinue);
    next.current = onContinue;

    useEffect(() => {
        let done = false;
        const finish = (cres?: string) => { if (!done) { done = true; next.current(threeDs.step, cres); } };
        const onMessage = (e: MessageEvent) => {
            if (e.origin !== API_ORIGIN) return;
            if (e.data?.type === 'stuvvion-3ds-ready' && e.source === frame.current?.contentWindow) {
                frame.current?.contentWindow?.postMessage({ type: 'stuvvion-3ds-html', html: threeDs.html }, API_ORIGIN);
            } else if (e.data?.type === 'stuvvion-3ds-cres' && threeDs.step === 'CHALLENGE') finish(String(e.data.cres ?? ''));
        };
        window.addEventListener('message', onMessage);
        const timer = threeDs.step === 'METHOD' ? window.setTimeout(() => finish(), METHOD_WAIT_MS) : undefined;
        return () => { done = true; window.removeEventListener('message', onMessage); window.clearTimeout(timer); };
    }, [threeDs]);

    const challenge = threeDs.step === 'CHALLENGE';
    return (
        <div className="space-y-3">
            <p role="status" className="text-sm text-muted-foreground">{challenge ? t('threeDsChallenge') : t('threeDsChecking')}</p>
            <iframe key={threeDs.html} ref={frame} src={`${BASE}/api/v1/payments/nuvei/3ds-frame`} title={t('threeDsTitle')} aria-hidden={!challenge} tabIndex={challenge ? 0 : -1}
                className={challenge ? 'h-[32rem] w-full rounded-lg border bg-white' : 'pointer-events-none absolute size-px opacity-0'} />
        </div>
    );
}
