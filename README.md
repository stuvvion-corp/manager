# STUVVION Manager — cliente de Management (Web · Android · iPhone · iPad · Mac)

Aplicación única para operar STUVVION Management desde tres plataformas con la lógica compartida en Kotlin Multiplatform:

| Persona | Qué ve |
|---|---|
| **Personal de plataforma** (`platform-admin`, `platform-billing`, `platform-support`) | Panel de operación: clientes, aplicaciones, planes y versiones, suscripciones, consumo, facturación, pagos/reembolsos/conciliación, auditoría, aprobaciones, incidentes, impersonación, integraciones, ajustes y seguridad de la cuenta. |
| **Cliente (tenant)** | Portal: sus apps con acceso SSO (StuvGraph, StuvCommerce), planes, facturas con pago alojado, equipo, cuenta. |

El login es **el de Management** (cuenta propia, TOTP, recuperación); esta app no usa proveedores de identidad de terceros ni redirecciones. Pagos, planes y autenticación viven en Management; esta app solo los consume por `/api/v1`.

## Módulos

| Módulo | Contenido |
|---|---|
| `sharedLogic` | Kotlin Multiplatform (Android, iOS, JS): cliente Ktor, DTOs, repositorios, sesión (`SessionManager`, `AuthApi`, refresh serializado), almacenamiento seguro por plataforma, configuración por ambiente. |
| `sharedUI` | Compose (Android): tema *Liquid Glass*, navegación y pantallas. |
| `androidApp` | Aplicación Android (flavors `dev` / `qa` / `prod`). |
| `iosApp` | Aplicación para iPhone y iPad en SwiftUI sobre el framework `SharedLogic`. En iPad, menú lateral con todas las secciones. En Mac con Apple silicon se instala como app de iPad. |
| `webApp` | SPA React 18 + Vite + Tailwind 4 + shadcn/ui sobre la librería Kotlin/JS de `sharedLogic`. |

## Vistas por plataforma
Matriz completa en [docs/VIEWS.md](docs/VIEWS.md). Resumen: las **13 vistas de operación** (Dashboard, Clientes, Aplicaciones, Planes, Suscripciones, Consumo, Facturación, Pagos, Auditoría, Aprobaciones, Incidentes, Impersonación, Integraciones), **Ajustes/Seguridad** y el **portal de cliente** (5 vistas) existen en Web, Android e iOS.

## Primeros pasos (desarrollo)
Requisitos: JDK 17+ (el proyecto compila con el JDK que indique `gradle/gradle-daemon-jvm.properties`), Node 20+, Android Studio (SDK según `libs.versions.toml`), Xcode 16+ (macOS) para iOS.

```bash
# Backend: Management en http://localhost:8080 con CORS_ALLOWED_ORIGINS=http://localhost:8081
npm run build:shared && npm install && npm run start      # Web  → http://localhost:8081
./gradlew :androidApp:assembleDevDebug                     # Android (emulador usa 10.0.2.2:8080)
open iosApp/iosApp.xcodeproj                                # iOS (esquema por defecto: Dev)
./gradlew :sharedLogic:allTests :sharedUI:testAndroidHostTest   # pruebas
```
Usuario de desarrollo: el que cree `ops/seed/seed-dev.sh` de Management (nunca usar sus credenciales fuera de local).

## iPhone, iPad, Mac y Windows
- **iPhone:** barra inferior con Inicio, Clientes, Incidentes y Más.
- **iPad y Mac:** menú lateral con todas las secciones. En Mac (Apple silicon) elige el destino *My Mac (Designed for iPad)* en Xcode, o instálala desde el App Store.
- **Windows:** usa la versión web; no hay instalador.
- Para instalar en un equipo o publicar, pon tu `TEAM_ID` en `iosApp/Configuration/Config.xcconfig` (cuenta de Apple Developer).

## Documentación
| Documento | Contenido |
|---|---|
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | **Despliegue**: Web (build, hosting, cabeceras, CORS), Android (firma, AAB, Play), iOS (xcconfig, archivo, TestFlight, App Store), CI, checklist |
| [docs/VIEWS.md](docs/VIEWS.md) | Matriz de vistas por plataforma y rol |
| [docs/environments.md](docs/environments.md) | Ambientes DEV/QA/PROD por plataforma |
| [docs/architecture.md](docs/architecture.md) · [docs/platform-support.md](docs/platform-support.md) | Arquitectura e interop |
| [docs/security.md](docs/security.md) | Modelo de seguridad del cliente |
| [docs/backend-api-inventory.md](docs/backend-api-inventory.md) · [docs/api-integration-matrix.md](docs/api-integration-matrix.md) | Endpoints consumidos |
| [docs/development-status.md](docs/development-status.md) | Estado de validación (honesto) |

## Estado de validación
Web: `tsc --noEmit` y `vite build` pasaron en un entorno aislado con un stub de `sharedLogic`; el build real de `sharedLogic` JS lo confirmó el propietario. **Android y iOS no se han compilado ni ejecutado** (sin acceso a Google Maven ni Xcode). Primer paso obligatorio: la lista de comandos de `docs/DEPLOYMENT.md §0`.
