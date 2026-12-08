# Ambientes (DEV / QA / PROD)

No hay redirecciones de login: el cliente habla directamente con la API de Management. Web en dev: `http://localhost:8081/` (Vite fijado a 8081; 8080 es el backend; añadir el origen a `CORS_ALLOWED_ORIGINS`).

| Plataforma | Mecanismo | Selección |
|---|---|---|
| Android | `productFlavors` dev/qa/prod → `BuildConfig` | `./gradlew :androidApp:assembleDevDebug` · `assembleQaDebug` · `assembleProdRelease` |
| iOS | `Configuration/Environments/{Dev,Qa,Prod}.xcconfig` → `Info.plist` | cambiar el `#include` final de `Config.xcconfig` |
| Web | `.env.development` / `.env.qa` / `.env.production` (+ `*.local` ignorados) | `npm start` · `npm run start:qa` · `npm run build` / `build:qa` |

- DEV tiene valores por defecto locales (Android emulador: `10.0.2.2`). QA/PROD no tienen defaults: vacío ⇒ falla al arrancar (`EnvironmentConfig`). PROD exige HTTPS.
- Android QA/PROD: `-Pstuvvion.<env>.apiBaseUrl=…` o `~/.gradle/gradle.properties`.
- Limitación iOS: no se editó `project.pbxproj`; los ambientes se cambian por include en xcconfig. Crear Build Configurations/Schemes dedicados en Xcode (Debug-Test, etc.) queda como paso manual opcional.

`QA` es alias de `TEST` en `AppEnvironment.parse`.