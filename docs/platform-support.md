# Soporte de plataformas (Fase A, corregido)

Alcance: Android, iPhone, iPad, Mac con Apple silicon (app de iPad) y Web. Sin instalador de Windows: se usa la web. Estructura del repo se mantiene sin cambios.

| Capa | Android | iOS | Web |
|---|---|---|---|
| UI | Compose en `:sharedUI` | SwiftUI en `iosApp` | React/TS en `webApp` |
| Lógica | `:sharedLogic` (android) | `SharedLogic` framework | `sharedLogic` npm (Kotlin/JS) |
| Login propio (email+contraseña, TOTP) | Compose (`AuthScreens`) | SwiftUI (`AuthViews`) | React (`pages/auth`) |
| Almacenamiento seguro | Keystore (actual androidMain) | Keychain (Swift) | sin equivalente seguro; token en memoria, no localStorage |
| Biometría | BiometricPrompt | LocalAuthentication (Swift) | NO_APLICA |
| Push | FCM | APNs | opcional |
| Ktor engine | OkHttp | Darwin | Js |

## Reparto de responsabilidades
- `sharedLogic/commonMain`: Ktor client, DTOs @Serializable, repositorios, casos de uso del cliente, estado (StateFlow), manejo de errores, config de ambiente.
- Capacidades nativas (auth flow, secure storage, biometría): interfaces en commonMain con `expect/actual` o inyectadas desde cada UI (Swift/React/Android).
- Sin ViewModel de androidx en sharedLogic (no exportable a iOS/JS); ViewModels Compose solo en `:sharedUI` como adaptadores.

## Restricciones de interop (riesgo técnico)
- **JS:** `@JsExport` no admite `suspend`, `Flow`, genéricos ni `List` nativos; exponer fachadas con `Promise` (`CoroutineScope.promise`) y callbacks/DTOs planos.
- **iOS/Swift:** `suspend` y `Flow` llegan degradados (completion handlers / sin tipos genéricos); evaluar SKIE o fachadas con callbacks.
- Requiere decidir fachada pública común (API de `sharedLogic`) antes de Fase D.
