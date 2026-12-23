# Inventario backend — STUVVION Management (Fase A)

Kotlin 2.3 · Spring Boot 4.1 **WebFlux + corrutinas** · R2DBC · PostgreSQL 17 · Redis 7 · JDK 25.
Estado declarado por el propio README: **código generado sin compilar; `./gradlew build` e `integrationTest` no verificados.** Nada de lo siguiente está comprobado en ejecución. Zip sin `docker-compose.*` ni `.env.example` (referenciados en README) → no reproducible localmente tal cual.

## Arquitectura hexagonal real
Contextos: `organizations, catalog, audit, plans, entitlements, usage, billing` + `shared`, `config`.
Estructura por contexto: `domain/{model,service}` · `application/{port/input,port/output,command,query,result,service}` · `api/model` · `adapter/input/web/{controller,dto/request,dto/response,mapper}` · `adapter/input/scheduler` · `adapter/output/{persistence,cache,access,payment}`. Un tipo por archivo, ArchUnit lo hace cumplir. Frontera de consumo para Owner = `adapter/input/web` (controllers + DTOs response).

## Autenticación
- JWT Bearer (emitidos por Management: admin `adminauth`, cliente `tenantauth`, servicio `serviceauth`; audiencia `stuvvion-management`). Scopes → `SCOPE_*`; roles `platform-admin|billing|support` → scopes (`PlatformRoleScopes`).
- Login/refresh/logout propios: `/api/v1/auth/*` (personal, con TOTP) y `/api/v1/tenant/auth/*` (clientes). Autoservicio de personal en `/api/v1/me/account*`; portal de clientes en `/api/v1/tenant/*`.
- Errores `application/problem+json`; `X-Correlation-Id` opcional; paginación por cursor (`limit` default 50, `cursor`); 409 por `expectedVersion`; 429 + `Retry-After`.
- CORS: orígenes por `CORS_ALLOWED_ORIGINS`; métodos GET/POST/PUT/PATCH/OPTIONS; headers Authorization, Content-Type, X-Correlation-Id (⚠ falta `If-None-Match` si Owner Web quiere usar ETag/304 de entitlements).
- OpenAPI: `/v3/api-docs` y `/swagger-ui.html` solo con `OPENAPI_ENABLED=true`.

## Endpoints (extraídos de los `@*Mapping` reales; estado = presentes en código, no verificados en runtime)
| Módulo | Método y ruta | Scope | Query / notas |
|---|---|---|---|
| catalog | GET `/api/v1/applications` | applications:read | — |
| organizations | POST `/api/v1/organizations` | organizations:write | crear |
| organizations | GET `/api/v1/organizations` | organizations:read | `status`, `cursor`, `limit` |
| organizations | GET `/api/v1/organizations/{id}` | organizations:read | |
| organizations | PATCH `/api/v1/organizations/{id}/status` | organizations:write | |
| plans | GET `/api/v1/entitlement-definitions` | entitlements:read(:platform)/plans:read | |
| plans | GET `/api/v1/plans`, `/{planId}` | plans:read:tenant | solo tokens de tenant (no Owner) |
| plans | GET `/api/v1/platform/plans`, `/{planId}`, `/{planId}/versions/{versionId}` | plans:read | `app`, `cursor`, `limit` |
| plans | POST `/api/v1/platform/plans`, POST `/{planId}/versions`, PATCH `/{planId}/versions/{versionId}` | plans:write | |
| plans | POST `.../versions/{v}/publish`, `/retire` | plans:publish | **cuatro ojos** (aprobador ≠ autor) |
| entitlements | GET `/api/v1/platform/organizations/{org}/subscriptions` | subscriptions:read | `cursor`, `limit` |
| entitlements | POST `.../subscriptions`, `/{id}/change-plan`, `/cancel`, `/suspend`, `/reactivate` | subscriptions:write | |
| entitlements | GET `/api/v1/organizations/{org}/entitlements?appKey=` | entitlements:read(:platform) | ETag/304 según docs (no verificado en código) |
| usage | GET `/api/v1/organizations/{id}/usage` | usage:read(:platform) | `appKey`, `period=YYYY-MM` |
| usage | GET `/api/v1/platform/usage/reconciliation` | usage:read:platform | `period` |
| usage | POST `/api/v1/usage/events` | usage:write | solo cuentas de servicio (no Owner) |
| billing | GET `/api/v1/organizations/{org}/invoices`, `/{invoiceId}` | invoices:read(:platform) | `limit`, `cursor` |
| billing | GET `/api/v1/platform/billing/reconciliation` | billing:read | `afterId`, `limit`(200) |
| billing | PUT `/platform/billing/rates`; POST `/runs`, `/invoices/{id}/issue|pay|void` | billing:write | `runs` requiere `period` |
| billing | GET `/api/v1/platform/billing/tax-documents`; POST `/{invoiceId}/reissue|voided` | billing:read / billing:write | `status`, `limit`; facturas electrónicas de los cobros |
| observability | GET `/api/v1/platform/observability/overview`, `/requests` | platform:operate | `period=24h|7d|30d`; `status`, `before`, `limit` |
| audit | GET `/api/v1/audit-events` | audit:read | **solo** `organizationId`, `cursor`, `limit` |
| ops | GET `/actuator/health/**` público; resto `/actuator/**` | platform:operate; `/prometheus` Basic (rol METRICS) | exposición: health,info,metrics,prometheus |

DTO auditoría: `AuditEventResponse(id UUID, occurredAt Instant, actorId String, actorType, action, targetType, targetId?, organizationId UUID?, outcome, correlationId?)`, página `{items, nextCursor?}`. IDs son **UUID**; fechas `Instant` (UTC ISO-8601); precio en `amountMinor` (entero, unidad menor).
Los DTOs completos se tomarán de `/v3/api-docs` o de los `*Response.kt` al implementar cada módulo (Fase D), no se copian aquí.

## No existe en el backend (verificado por ausencia en controllers y README "Pendiente")
Dashboard/KPIs agregados, listado global de suscripciones, listado global de facturas, incidentes/alertas, aprobaciones de operaciones sensibles (solo four-eyes en publish/retire de plan), impersonación, integraciones, push (APNs/FCM), SSE/WebSocket, gestión de sesiones/dispositivos,
