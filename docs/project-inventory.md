# Inventario KMP — STUVVION Owner (Fase A, solo lectura)

## Módulos (settings.gradle.kts)
| Módulo | Tipo | Targets | Contenido actual |
|---|---|---|---|
| `:androidApp` | com.android.application | Android | `MainActivity` → `App()` de sharedUI |
| `:sharedLogic` | KMP library (`androidMultiplatformLibrary`) | android, iosArm64, iosSimulatorArm64, **js(browser) library** | Plantilla: `Greeting`, `Platform` (expect/actual), `GreetingUtil` |
| `:sharedUI` | KMP library + Compose | **solo android** | `App.kt` plantilla, `compose-multiplatform.xml` |
| `iosApp/` (Xcode) | SwiftUI | iOS | `ContentView.swift` SwiftUI plantilla; importa framework `SharedLogic` |
| `webApp/` (Vite) | **React 18 + TypeScript** | Web | Plantilla; consume `sharedLogic` (Kotlin/JS) vía npm |

Paquete raíz: `org.stuvvion.manager` (sharedUI: `org.stuvvion.manager.sharedUI`, sharedLogic: `...sharedLogic`, Android appId `org.stuvvion.manager`).

## Versiones (libs.versions.toml)
Kotlin 2.4.21 · AGP 9.1.1 · Compose Multiplatform 1.12.2 · material3 1.12.0-alpha03 (**alpha**) · lifecycle 2.11.0 · compileSdk/targetSdk 37 · minSdk 24 · kotlin-wrappers 2026.10.4. Config cache y build cache activos.

## Dependencias existentes
Compose (runtime, foundation, material3, ui, resources, tooling), lifecycle viewmodel/runtime-compose, activity-compose, kotlin-wrappers-browser (jsMain). **Ausentes:** Ktor, kotlinx.serialization, coroutines explícitas, DI (Koin/otro), navegación, almacenamiento seguro, biometría, push, logging, config de ambientes.

## Modelo de UI por plataforma (diseño existente, se respeta tal cual)
1. `sharedUI` = Compose, **solo Android** (por diseño). No se añaden targets iOS/Web.
2. iOS = UI propia en SwiftUI (`iosApp`), consume `SharedLogic` (framework estático).
3. Web = UI propia en React/TS/Vite (`webApp`), consume `sharedLogic` (Kotlin/JS, `binaries.library()`).
4. Lo compartido entre las 3 plataformas es **solo `sharedLogic`**.
5. Sin target Desktop (alcance respetado).
6. `local.properties` viene en el zip: no versionar.
7. Sin recursos de marca (solo iconos por defecto); sin pruebas reales; sin ambientes dev/test/prod.
