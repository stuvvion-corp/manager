# Arquitectura propuesta, riesgos y decisiones a autorizar

## Cliente KMP (estructura existente intacta)
`:sharedLogic` (commonMain) concentra todo lo compartido: `data/` (Ktor, DTOs @Serializable, repositorios), `domain/` (casos de uso del cliente solo si aportan), `core/` (ambiente, errores, sesión) + fachada pública exportable a Swift y JS. UIs independientes: `:sharedUI` (Compose, Android), `iosApp` (SwiftUI), `webApp` (React). No se replica hexagonal; no hay reglas de negocio en el cliente.

## Decisiones tomadas (aprobadas por el propietario)
1. Auth y almacenamiento seguro **compartidos** en `sharedLogic`: cliente de login propio y sesión en commonMain (`AuthApi`, `SessionManager`); solo primitivas por plataforma (`SecureStorage`, `secureRandomBytes`).
2. DI manual (`AppContainer`) en lugar de Koin: exportable a Swift/JS, sin dependencia extra.
3. Interop: `SessionFacade` con callbacks (`observe/start/signIn/signOut`) para SwiftUI y React; Compose usa `SessionManager` directo.
4. Dependencias: ktor (core, auth, logging, content-negotiation, okhttp/darwin/js), kotlinx-serialization, kotlinx-coroutines.
5. Ambientes: ver environments.md.

## Riesgos
- **Backend no compilado/verificado** (README) → contratos pueden cambiar; validar con `/v3/api-docs` real antes de DTOs.
- Interop Swift/JS limitado (ver platform-support.md).
- Backend sin compose/env en el zip → no hay entorno local reproducible aún; ver el `README` de Management para las variables requeridas.
- Token de acceso 5 min: refresh obligatorio y manejo de revocación; en Web no almacenar refresh token en localStorage.
- Web: producción requiere el origen en `CORS_ALLOWED_ORIGINS` de Management.
- CORS: sin `If-None-Match`; sin DELETE (no hay endpoints DELETE).
- Falta de endpoints agregados → dashboard con N+1 y alto costo; proponer al backend: `GET /platform/subscriptions`, `/platform/invoices`, `/platform/overview`, filtros de auditoría, incidentes, aprobaciones, impersonación (contratos a documentar, no implementar).
- Operaciones sensibles (plan publish/retire, billing runs/void) necesitan confirmación explícita e idempotencia (`expectedVersion`; verificar header de idempotencia en billing runs).
- Roles: support/billing/admin → UI debe ocultar según scopes del token, pero el backend sigue autoritativo.
- `local.properties` en zip: excluir del repositorio.

## Contratos propuestos al backend (PENDIENTE_BACKEND, solo documentación)
Overview agregado; listado global suscripciones/facturas con filtros; auditoría con filtros actor/acción/período/outcome; incidentes; solicitudes de aprobación; impersonación con motivo y TTL; integraciones; registro de dispositivos push.
