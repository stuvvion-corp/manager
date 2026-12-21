/**
 * Tokenización de tarjetas con el SDK JS de Paymentez (Nuvei Ecuador). El número de tarjeta viaja directo del navegador a Paymentez
 * y nuestros servidores solo reciben el `token`. Credenciales CLIENT (públicas) que entrega Management en /payments/nuvei/client-config.
 */
export type NuveiClientConfig = { env: 'stg' | 'prod'; code: string; key: string };
export type CardInput = { number: string; holder: string; expiryMonth: number; expiryYear: number; cvc: string };

type PaymentSdk = {
    init: (env: string, code: string, key: string) => void;
    addCard: (uid: string, email: string, card: unknown, ok: (r: { card?: { status?: string; token?: string; message?: string } }) => void,
        fail: (e: { error?: { description?: string; type?: string } }) => void) => void;
};
declare global { interface Window { Payment?: PaymentSdk; jQuery?: unknown; $?: unknown } }

const SDK_URL = 'https://cdn.paymentez.com/ccapi/sdk/payment_stable.min.js';
let sdkPromise: Promise<PaymentSdk> | null = null;
let initializedWith: string | null = null;

/** El SDK exige jQuery global: se empaqueta con la app (no se carga de un CDN externo). */
function loadSdk(): Promise<PaymentSdk> {
    sdkPromise ??= (async () => {
        if (!window.jQuery) { const jq = (await import('jquery')).default; window.jQuery = jq; window.$ = jq; }
        await new Promise<void>((resolve, reject) => {
            const s = document.createElement('script');
            s.src = SDK_URL; s.charset = 'UTF-8';
            s.onload = () => resolve();
            s.onerror = () => { sdkPromise = null; reject(new Error('No se pudo cargar el formulario de pago.')); };
            document.head.appendChild(s);
        });
        if (!window.Payment) { sdkPromise = null; throw new Error('El formulario de pago no está disponible.'); }
        return window.Payment;
    })();
    return sdkPromise;
}

/** Devuelve el token de la tarjeta. Solo se aceptan tarjetas `valid`; las `review` requieren verificación adicional (aún no soportada). */
export async function tokenizeCard(cfg: NuveiClientConfig, userId: string, email: string, c: CardInput): Promise<string> {
    const sdk = await loadSdk();
    const id = `${cfg.env}:${cfg.code}`;
    if (initializedWith !== id) { sdk.init(cfg.env, cfg.code, cfg.key); initializedWith = id; }
    return new Promise<string>((resolve, reject) => {
        sdk.addCard(userId, email,
            { card: { number: c.number.replace(/\s/g, ''), holder_name: c.holder, expiry_month: c.expiryMonth, expiry_year: c.expiryYear, cvc: c.cvc } },
            (res) => {
                const card = res?.card;
                if (card?.status === 'valid' && card.token) return resolve(card.token);
                reject(new Error(card?.status === 'review' ? 'Esta tarjeta requiere una verificación adicional. Usa otra tarjeta.' : (card?.message ?? 'No se pudo validar la tarjeta.')));
            },
            (e) => reject(new Error(e?.error?.description ?? e?.error?.type ?? 'No se pudo validar la tarjeta.')),
        );
    });
}
