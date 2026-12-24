import { t } from '@/i18n';
import type { SavedCard } from '@/lib/nuvei';

const BRANDS: Record<string, string> = { vi: 'VISA', mc: 'Mastercard', ax: 'AMEX', di: 'Diners', dc: 'Discover', ms: 'Maestro' };

/**
 * Nuestra tarjeta con el formulario del procesador dentro. Los campos van en un iframe suyo (exigencia de PCI DSS): no se pueden leer ni cambiar de
 * estilo desde aquí, así que el marco usa su mismo fondo (#f5f5f7) y recorta su borde para que se vean como parte del portal.
 */
export function SecureCard({ formId, formKey, card, caption }: { formId: string; formKey: number; card: SavedCard | null; caption: string }) {
    return (
        <div className="mx-auto max-w-[440px] overflow-hidden rounded-xl border bg-[#f5f5f7]">
            <div className="m-3 mb-0 rounded-xl bg-[#18181b] p-5 text-white" aria-hidden="true">
                <div className="flex items-center justify-between text-xs"><img src="/brand/stuvvion_logo_dark.svg" alt="" className="h-5" /><span className="font-semibold">{BRANDS[card?.brand ?? ''] ?? ''}</span></div>
                <div className="mt-6 font-mono text-lg tracking-widest">•••• •••• •••• {card?.last4 ?? '••••'}</div>
                <div className="mt-4 flex items-end justify-between gap-3 text-xs"><span className="opacity-70">{t('cardTitle')}</span><span className="font-medium">{caption}</span></div>
            </div>
            {/* El SDK pinta aquí su formulario; React no debe tocar su contenido. */}
            <div className="overflow-hidden">
                <div id={formId} key={formKey} className="-mx-1 -mt-1 -mb-7 min-h-[200px] [&_iframe]:block" />
            </div>
        </div>
    );
}
