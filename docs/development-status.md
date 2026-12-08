# Estado de desarrollo

| Funcionalidad | Estado |
|---|---|
| Ambientes por plataforma | IMPLEMENTADO (sin validar) |
| Cliente HTTP Ktor (serialización, errores problem+json, Bearer+refresh, correlation id, logging seguro) | IMPLEMENTADO (sin validar) |
| Auth propia compartida (`SessionManager`, `AuthApi`, `TokenStore`; admin + cliente + MFA) | IMPLEMENTADO (sin validar) |
| Almacenamiento seguro: Android Keystore AES-GCM · iOS Keychain · Web memoria | IMPLEMENTADO (sin validar) |
| Login/MFA/recuperación/registro/verificación en Android (Compose), iOS (SwiftUI), Web (React) | IMPLEMENTADO (sin validar; web: `tsc` OK con stub) |
| Portal de clientes (apps+SSO, planes, facturas+pago alojado, equipo, cuenta) en las tres UIs | IMPLEMENTADO (sin validar) |
| Seguridad del personal (contraseña, TOTP, códigos, sesiones) en las tres UIs | IMPLEMENTADO (sin validar) |
| Biometría / bloqueo de app | DEFINIDO (Fase D-Auth) |
| Design System, navegación, módulos 7.2–7.10 | DEFINIDO |
| Incidentes, impersonación, integraciones, monitoreo, push, KPIs | PENDIENTE_BACKEND |

## Validaciones
**Ninguna ejecutada.** El entorno de trabajo no puede alcanzar Google Maven / Gradle Plugin Portal / Maven Central, por lo que no se compiló ni se corrieron tests. Primer paso obligatorio local:
`./gradlew :sharedLogic:allTests :androidApp:assembleDevDebug :sharedLogic:linkDebugFrameworkIosSimulatorArm64 :sharedLogic:jsBrowserDevelopmentLibraryDistribution`

## Puntos con mayor probabilidad de ajuste al compilar
- Versiones añadidas en `libs.versions.toml` (ktor 3.3.1, coroutines 1.10.2, serialization 1.9.0) con Kotlin 2.4.21.
- iOS cinterop: `KeychainSecureStorage`, `Crypto.ios.kt` (firmas de CoreFoundation/AuthenticationServices).
- JS: `@JsExport` de funciones tipadas (`observe`/`SessionSnapshot`) y `js()` en `Crypto.js.kt`.
- AGP 9: `productFlavors` + `buildConfig` en `:androidApp`.
- Management: verificar CORS para `http://localhost:8081` y que `POST /api/v1/auth/logout` responde 204 con el refresh token.
## Limitaciones conocidas
- Web: sin persistencia segura; recargar exige iniciar sesión.
- `id_token`/nonce no se validan (no se usa para decisiones); permisos siempre los decide el backend.

## Fase D — Organizaciones (clientes)
- sharedLogic: DTOs (contrato `OrganizationResponse`/`PageResponse`), `OrganizationsRepository` (list con `status`/`cursor`/`limit`, get, create, PATCH status con `expectedVersion`), `OrganizationsStateHolder` (filtro, cursor, crear, cambiar estado con anti-doble-envío, recarga ante 409, `reset()` al cerrar sesión), `OrganizationsFacade` (tipos planos; la versión no sale de Kotlin).
- UIs: Android (Compose), iOS (SwiftUI, `ContentView.swift`), Web (React, `OrganizationsView.tsx`): listado, filtro, paginación, crear, suspender/reactivar con confirmación. Acciones visibles solo con rol `platform-admin` (pista visual; el backend valida el scope).
- Tests de sharedLogic con MockEngine (sin ejecutar).
- **Estado: IMPLEMENTADO en las tres UIs, sin VALIDAR** (no compilado ni probado contra backend). Pasa a VALIDADO tras compilar los 3 targets y probar contra backend.
- Detalle a verificar: Swift recibe `items` como `KotlinArray` (`size`/`get(index:)`).

## Web — vistas (estructura tipo `cys`: components / hooks / layouts / lib / pages / css, con shadcn/ui)
- Stack: React 18 + Vite + Tailwind v4 + componentes estilo shadcn (copiados en `src/components/ui`, sin CLI) + react-router.
- Estructura: `src/css`, `src/lib` (api, session, types, format, utils), `src/hooks` (use-api, use-session, use-permissions, use-appearance), `src/layouts` (app/, auth/), `src/components` (ui, shared, table, organizations, plans, subscriptions, billing, sidebar/nav), `src/pages/<módulo>`.
- Páginas: login, Dashboard (parcial), Clientes, Aplicaciones, Planes (+detalle de versiones: crear/editar borrador, publicar, retirar), Suscripciones (asignar, cambiar plan, suspender, reactivar, cancelar), Consumo (+conciliación), Facturación (emitir, pagar, anular, ejecutar corrida, conciliación), Auditoría.
- Decisión: la Web consume el backend mediante `WebApiGateway` (sharedLogic, Kotlin/JS): reutiliza auth/refresh/errores/correlation id. Los contratos tipados de las vistas están en `src/lib/types.ts` (no hay DTOs Kotlin por módulo para Web). Android/iOS siguen usando repositorios Kotlin (solo Clientes por ahora).
- Roles → visibilidad: `platform-admin` (escritura), `platform-billing` (facturación), `platform-support` (lectura/auditoría), según `PlatformRoleScopes`. Es pista de UI; el backend autoriza.
- Validación ejecutada: `tsc --noEmit` y `vite build` OK en un entorno aislado con un **stub** de `sharedLogic`. NO validado: integración real con `sharedLogic` compilado ni backend.
- Pendiente Web: tarifas (PUT billing/rates), detalle de factura/entitlements, búsqueda remota de clientes (selector limitado a 200), filtros de auditoría (backend solo filtra por organización), valores válidos de `chargeType`/`period` (confirmar con OpenAPI), componente Sidebar oficial de shadcn (se usó un sidebar propio), pruebas de componentes.
- Mobile (Android/iOS): sin pantallas de Planes, Suscripciones, Consumo, Facturación, Auditoría ni Aplicaciones.

## Mobile (Android y iOS) — todas las vistas
- Módulos en ambas plataformas: Dashboard (parcial), Clientes, Aplicaciones, Planes (listado, crear, versiones: crear/editar borrador, publicar, retirar), Suscripciones (asignar, cambiar plan al fin de período, suspender, reactivar, cancelar), Consumo (+conciliación), Facturación (emitir, pagar, anular, ejecutar corrida, conciliación), Auditoría. Navegación: drawer (Android) / lista de módulos (iOS), filtrada por rol.
- Android: `sharedLogic/features/platform` (DTOs `@Serializable` + `PlatformApi` tipada) y pantallas Compose en `sharedUI/features/*`, `sharedUI/ui/*`, `sharedUI/navigation`.
- iOS: `IosApiGateway` (Kotlin, núcleo común `ApiGatewayCore`) + contratos `Codable` en `Api.swift`; pantallas SwiftUI en `iosApp/iosApp/*.swift`. Mismos criterios que Web: contratos tipados en el cliente, auth/refresh/errores compartidos.
- Estado: IMPLEMENTADO, **sin validar** (no compilado en Kotlin Android/iOS ni Swift). Web sí compila (`tsc`/`vite build` con stub) y el build de `sharedLogic` JS fue confirmado por el propietario.
- Pendiente móvil: tarifas, selector de cliente con búsqueda remota (límite 200), filtros de auditoría (backend), valores válidos de `chargeType`/`period`, pruebas de ViewModels/pantallas.

## Web — alineación con las vistas de referencia (vistas.zip)
- UI base: set shadcn completo copiado de la referencia (`components/ui/*`, incl. `sidebar`, `breadcrumb`, `dropdown-menu`, `sonner`), `DataTable` (tanstack v8), `page-header-slot`/`HeaderActions`, header fijo con breadcrumbs y layout `AppShell + AppSidebar + AppContent`.
- Adaptación Inertia → SPA: `react-router` con `createBrowserRouter`; breadcrumbs por `handle.crumbs` (equivale a `Page.layout = { breadcrumbs }`); `RequireAuth`/`Gate` como protección de rutas.
- Tablas de todos los módulos con `DataTable` + `ColumnDef`; selects nativos con estilo shadcn (`NativeSelect`) para permitir valores vacíos; estados con `QueryState`.
- Ambiente `qa` unificado (Android flavor `qa`, `.env.qa`, `Qa.xcconfig`); `AppEnvironment.parse("QA")` ⇒ TEST (antes el flavor `qa` fallaba al arrancar).
- Integración verificada estáticamente: las 35 rutas `api/v1/**` usadas por Web, Android e iOS existen en los controladores del backend (rutas del backend sin UI: tarifas, detalle de factura, entitlements, planes de tenant, ingesta de eventos).
- Validación: `tsc --noEmit` y `vite build` OK con stub de `sharedLogic`; el build `jsBrowserDevelopmentLibraryDistribution` fue confirmado por el propietario antes de las vistas nuevas. Kotlin Android/iOS y Swift siguen sin compilar.