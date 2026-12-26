import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { PaymentContext } from '@/lib/types';

/** Cliente, contacto y app de los pagos cargados; pide solo los que faltan, en lotes. */
export function usePaymentContexts(ids: string[]) {
    const [byId, setById] = useState<Record<string, PaymentContext>>({});
    const asked = useRef(new Set<string>());
    const key = ids.join(',');
    useEffect(() => {
        const missing = ids.filter((id) => !asked.current.has(id));
        for (let i = 0; i < missing.length; i += 50) {
            const batch = missing.slice(i, i + 50);
            batch.forEach((id) => asked.current.add(id));
            api.get<PaymentContext[]>('api/v1/platform/metrics/payment-contexts', { ids: batch.join(',') })
                .then((found) => setById((m) => ({ ...m, ...Object.fromEntries(found.map((c) => [c.paymentId, c])) })))
                // Si falla se muestra el pago sin estos datos y se reintenta en la próxima recarga.
                .catch(() => batch.forEach((id) => asked.current.delete(id)));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return byId;
}
