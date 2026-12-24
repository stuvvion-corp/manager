import type { NuveiClientConfig } from '@/lib/paymentez';

/**
 * Formularios alojados por Nuvei (Paymentez): la tarjeta se escribe en un iframe suyo y nunca pasa por esta app.
 * - Checkout: pago único, con 3DS y OTP incluidos.
 * - Tokenización: guarda la tarjeta para la renovación automática y devuelve su token.
 */
export type ThreeDs = { step: 'METHOD' | 'CHALLENGE'; html: string };
export type PaymentResult = { paymentId: string; provider: string; status: 'SUCCEEDED' | 'DECLINED' | 'PENDING' | 'AUTHENTICATION_REQUIRED'; message: string | null; threeDs?: ThreeDs | null };
export type SavedCard = { token: string; brand?: string; last4?: string; expiry?: string };

type NuveiError = { type?: string; help?: string; description?: string };
type CheckoutResponse = { transaction?: { id?: string; status?: string; status_detail?: number }; error?: NuveiError };
type CheckoutModal = { open: (o: { reference: string }) => void; close: () => void; destroy: () => void };
type TokenizeResponse = {
    card?: { token?: string; status?: string; type?: string; number?: string; expiry_month?: string; expiry_year?: string; message?: string };
    error?: NuveiError;
};
type Tokenizer = {
    generate_tokenize: (data: unknown, container: string, onResponse: (r: TokenizeResponse) => void, onIncomplete: (message: unknown) => void) => void;
    tokenize: () => void;
};
declare global { interface Window { PaymentCheckout?: { modal: new (o: Record<string, unknown>) => CheckoutModal } } }
// El SDK la declara con `class` en un script clásico: es global, pero no está en `window`.
declare const PaymentGateway: (new (env: string, code: string, key: string) => Tokenizer) | undefined;

const SDK = 'https://cdn.paymentez.com/ccapi/sdk';
const scripts = new Map<string, Promise<void>>();
function loadScript(file: string): Promise<void> {
    let p = scripts.get(file);
    if (!p) {
        p = new Promise<void>((resolve, reject) => {
            const s = document.createElement('script');
            s.src = `${SDK}/${file}`; s.charset = 'UTF-8';
            s.onload = () => resolve();
            s.onerror = () => { scripts.delete(file); s.remove(); reject(new Error('No se pudo cargar el formulario de pago.')); };
            document.head.appendChild(s);
        });
        scripts.set(file, p);
    }
    return p;
}

/** Lo único del aspecto que Nuvei deja cambiar en su formulario. */
const ICON_COLOUR = '#18181b';

const locale = () => (navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en');

/** Abre el Checkout de Nuvei. Devuelve el id de la transacción, o null si el cliente lo cerró sin pagar. */
export async function openCheckout(env: string, reference: string): Promise<string | null> {
    await loadScript('payment_checkout_3.0.0.min.js');
    const sdk = window.PaymentCheckout;
    if (!sdk) throw new Error('El formulario de pago no está disponible.');
    return new Promise<string | null>((resolve, reject) => {
        const modal = new sdk.modal({
            env_mode: env, locale: locale(),
            closeMethods: ['button'], // un clic fuera no debe cortar un pago en curso
            cssClass: ['max-[540px]:pt-[60px]!'], // sin el cierre por clic fuera, su CSS deja la barra «Cerrar» encima del formulario en el móvil
            onResponse: (r: CheckoutResponse) => {
                if (r?.transaction?.id) resolve(r.transaction.id);
                else reject(new Error(r?.error?.description || r?.error?.type || 'No se pudo completar el pago.'));
            },
            // También se llama después de onResponse: la promesa ya está resuelta y no cambia.
            onClose: () => { resolve(null); modal.destroy(); },
        });
        modal.open({ reference });
    });
}

// Un solo objeto por credencial: cada instancia del SDK deja un oyente global que responde a todos los formularios.
const tokenizers = new Map<string, Tokenizer>();
async function tokenizer(cfg: NuveiClientConfig): Promise<Tokenizer> {
    await loadScript('payment_sdk_stable.min.js');
    if (typeof PaymentGateway === 'undefined') throw new Error('El formulario de pago no está disponible.');
    const id = `${cfg.env}:${cfg.code}`;
    let t = tokenizers.get(id);
    if (!t) { t = new PaymentGateway(cfg.env, cfg.code, cfg.key); tokenizers.set(id, t); }
    return t;
}

/** Muestra el formulario de tarjeta de Nuvei dentro de `container` (selector). La función devuelta lo envía. */
export async function showCardForm(cfg: NuveiClientConfig, container: string, user: { id: string; email: string },
    on: { card: (c: SavedCard) => void; error: (message: string) => void; incomplete: () => void }): Promise<() => void> {
    const sdk = await tokenizer(cfg);
    sdk.generate_tokenize(
        { locale: locale(), user, configuration: { default_country: 'ECU', icon_colour: ICON_COLOUR } }, container,
        (r) => { const c = savedCard(r); if (typeof c === 'string') on.error(c); else on.card(c); },
        () => on.incomplete(),
    );
    return () => sdk.tokenize();
}

/** La tarjeta guardada, o el motivo por el que no sirve. */
export function savedCard({ card, error }: TokenizeResponse): SavedCard | string {
    // Una tarjeta ya guardada por este cliente llega como error, con su token.
    const known = /already added:\s*(\d+)/i.exec(`${error?.type ?? ''} ${error?.description ?? ''}`)?.[1];
    if (known) return { token: known };
    if (card?.status === 'valid' && card.token) {
        return {
            token: card.token, brand: card.type,
            last4: /^\d{4}$/.test(card.number ?? '') ? card.number : undefined,
            expiry: card.expiry_month && card.expiry_year ? `${card.expiry_month}/${card.expiry_year}` : undefined,
        };
    }
    if (card?.status === 'review' || card?.status === 'pending') return 'Esta tarjeta requiere una verificación adicional. Usa otra tarjeta.';
    return card?.message || error?.help || error?.description || error?.type || 'No se pudo validar la tarjeta.';
}

/** Datos del navegador que el banco exige para autenticar con 3DS. */
export const browserInfo = () => ({
    language: navigator.language, javaEnabled: false, colorDepth: screen.colorDepth,
    screenHeight: screen.height, screenWidth: screen.width, timezoneOffset: new Date().getTimezoneOffset(),
});
