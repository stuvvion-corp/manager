# Matriz de vistas (2026-11-30)

Leyenda: ✔ existe en código · rol = quién la ve (la UI solo oculta; **Management autoriza**).

## Operación (personal de plataforma)
| Vista | Web (`webApp/src/pages`) | Android (`sharedUI/features`) | iOS (`iosApp/iosApp`) | Rol |
|---|---|---|---|---|
| Dashboard | `dashboard.tsx` ✔ | `dashboard/DashboardScreen` ✔ | `DashboardView` ✔ | todos |
| Clientes (organizaciones) | `organizations` ✔ | `organizations/OrganizationsScreen` ✔ | `ContentView` ✔ | lectura plataforma; escritura `platform-admin` |
| Aplicaciones | `applications` ✔ | `applications/ApplicationsScreen` ✔ | `ApplicationsAuditViews` ✔ | lectura plataforma |
| Planes y versiones | `plans` (+`show`) ✔ | `plans/PlansScreen` ✔ | `PlansViews` ✔ | lectura plataforma; escritura `platform-admin` |
| Suscripciones | `subscriptions` ✔ | `subscriptions/SubscriptionsScreen` ✔ | `SubscriptionsView` ✔ | lectura plataforma |
| Consumo | `usage` ✔ | `usage/UsageScreen` ✔ | `UsageView` ✔ | lectura plataforma |
| Facturación (en web, también facturas electrónicas: volver a emitir y registrar anulación) | `billing` ✔ | `billing/BillingScreen` ✔ | `BillingView` ✔ | `platform-billing` |
| Pagos, reembolsos, conciliación | `payments` ✔ | `payments/PaymentsScreen` ✔ | `OpsViews` ✔ | lectura plataforma; reembolso con doble aprobación |
| Auditoría | `audit` ✔ | `audit/AuditScreen` ✔ | `ApplicationsAuditViews` ✔ | auditoría |
| Aprobaciones | `approvals` ✔ | `approvals/ApprovalsScreen` ✔ | `OpsViews` ✔ | lectura plataforma |
| Incidentes (+detalle) | `incidents` (+`show`) ✔ | `incidents/IncidentsScreen` ✔ | `OpsViews` ✔ | lectura plataforma |
| Observabilidad (pendientes, cobros, facturas electrónicas, API) | `observability` ✔ | `observability/ObservabilityScreen` ✔ | `ObservabilityView` (sin compilar en Xcode) | `platform-admin` |
| Impersonación | `impersonations` ✔ | `impersonations/ImpersonationsScreen` ✔ | `OpsViews` ✔ | lectura impersonación |
| Integraciones | `integrations` ✔ | `integrations/IntegrationsScreen` ✔ | `OpsViews` ✔ | lectura plataforma |
| Ajustes: perfil, seguridad (contraseña, TOTP, códigos, sesiones), apariencia, dispositivos | `settings/*` ✔ | `settings/SettingsScreen`, `AdminSecurity` ✔ | `SettingsView`, `AdminSecurityView` ✔ | todos |

## Autenticación (ambos portales)
Login, MFA, recuperación y restablecimiento de contraseña, registro y verificación de correo: Web `pages/auth/*` · Android `auth/AuthScreens.kt` · iOS `AuthViews.swift`.

## Portal de cliente
| Vista | Web `pages/portal` | Android `customer/CustomerScreens` | iOS `CustomerViews` |
|---|---|---|---|
| Inicio: perfil, organización y mis apps (abrir con SSO) | `apps` ✔ | ✔ (sin rediseño) | ✔ (sin rediseño) |
| Planes | `plans` ✔ | ✔ | ✔ |
| Facturas y pago alojado | `billing` ✔ | ✔ | ✔ |
| Gestión de usuarios (solo OWNER): usuarios con búsqueda/filtros/detalle, roles; grupos *próximamente* | `team` ✔ | ✔ (lista simple) | ✔ (lista simple) |
| Cuenta | `account` ✔ | ✔ | ✔ |

Web: el portal usa un shell tipo centro de administración (riel de iconos ≥ md, barra inferior en móvil, menú de persona).
Capturas en `docs/screenshots/portal-users/`.

**Pendiente en Management para completar Gestión de usuarios:** cambiar rol, deshabilitar/reactivar, quitar miembro y
reenviar invitación (`/api/v1/tenant/members/{id}`), y el dominio de grupos. Hoy solo existen `GET` y `POST /api/v1/tenant/members`.

## Fuera de alcance (backend sin UI todavía)
Tarifas (`PUT billing/rates`), detalle de factura, edición de entitlements, planes privados Enterprise, panel de StuvCommerce (se hará en un módulo propio; no forma parte de esta entrega).

## Verificación
"✔" significa que el archivo existe y sus símbolos resuelven contra `sharedLogic` (comprobación estática). **No** implica que haya sido compilado: ver `development-status.md`.
