# Matriz de integración (Fase A)

Estados: IMPLEMENTADO (API existe en código) · PARCIAL · PENDIENTE_BACKEND · PENDIENTE_FRONTEND · BLOQUEADO. Todo "API existe" = presente en código, **no verificado en ejecución**.

| # | Módulo Owner | Backend | Estado | Observación |
|---|---|---|---|---|
| 7.1 | Autenticación | `/api/v1/auth/*`, `/api/v1/tenant/auth/*` | IMPLEMENTADO_FRONTEND (sin validar) | Login, MFA, recuperación, registro, verificación |
| 7.1 | Sesiones/dispositivos, recuperación | `/api/v1/me/account*` | IMPLEMENTADO_FRONTEND (sin validar) | Contraseña, TOTP, códigos de recuperación, sesiones |
| 7.1 | Biometría / bloqueo app | Local | PENDIENTE_FRONTEND | Android Keystore/BiometricPrompt, iOS Keychain/LocalAuthentication; Web sin equivalente (WebAuthn aparte) |
| 7.2 | Dashboard ejecutivo | Sin endpoint agregado | PARCIAL | Posible: conteo orgs (`GET organizations`), apps (`applications`), reconciliaciones. Sin KPIs, ingresos, alertas, estado de servicios |
| 7.3 | Aplicaciones | `GET /applications`, plans?app= | PARCIAL | Solo catálogo; sin estado/versión/disponibilidad/incidentes |
| 7.3 | Clientes (organizaciones) | organizations GET/POST/PATCH status | IMPLEMENTADO | Listado cursor + filtro `status` |
| 7.4 | Planes | platform/plans* (+publish/retire 4-eyes) | IMPLEMENTADO | |
| 7.4 | Suscripciones | por organización, CRUD de ciclo de vida | PARCIAL | Sin listado global ni filtro por estado/vencimiento → N+1 por org |
| 7.4 | Consumo / excesos | `organizations/{id}/usage`, reconciliation | PARCIAL | Requiere `appKey`+`period`; sin vista global |
| 7.4 | Facturación | invoices por org, billing runs/issue/pay/void, reconciliation | PARCIAL | Sin listado global de facturas |
| 7.4 | Entitlements | GET effective entitlements | IMPLEMENTADO | |
| 7.5 | Monitoreo infra | `/actuator/health`, `/metrics`, `/prometheus`; Prometheus/Grafana en ops | PENDIENTE_BACKEND | Actuator = solo el servicio Management, no ecosistema; Owner no debe consultar Prometheus directo sin contrato |
| 7.6 | Incidentes y alertas | — | PENDIENTE_BACKEND | README: fuera de corte |
| 7.7 | Aprobaciones sensibles | solo four-eyes en plan publish/retire | PARCIAL | No hay bandeja/solicitudes genérica |
| 7.8 | Impersonación | — | PENDIENTE_BACKEND | |
| 7.9 | Auditoría | `GET /audit-events` | PARCIAL | Filtros: solo `organizationId`; faltan usuario, tipo, período, outcome |
| 7.10 | Integraciones | — | PENDIENTE_BACKEND | Cuentas de servicio por app: `/api/v1/platform/service-accounts` (Management) |
| 9.4 | Push | — | PENDIENTE_BACKEND | APNs/FCM pendiente |

**Desarrollables ya:** auth, organizaciones, planes, suscripciones por org, entitlements, uso por org, facturas por org, auditoría básica, catálogo de apps.
**Bloqueados por backend:** incidentes, impersonación, integraciones, push, monitoreo del ecosistema, KPIs agregados.
