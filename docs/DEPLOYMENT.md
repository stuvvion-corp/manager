# Despliegue — Web, Android e iOS

Todos los clientes hablan **directamente** con la API de Management (`https://<API_HOST>`); no hay backend propio ni redirecciones de login. PROD exige HTTPS en tiempo de ejecución (falla al arrancar si la URL está vacía o es HTTP).

## 0. Verificación previa (una sola vez, en tu máquina)
```bash
./gradlew :sharedLogic:allTests :sharedUI:testAndroidHostTest
./gradlew :androidApp:assembleDevDebug
./gradlew :sharedLogic:linkDebugFrameworkIosSimulatorArm64     # macOS
npm run build:shared && npm install && npm run build -w webApp
```
Si algo no compila, ese error es la entrada del siguiente arreglo; no se continúa con los pasos de publicación. Puntos más probables de ajuste: versiones en `gradle/libs.versions.toml`, cinterop de Keychain/Crypto (iOS) y `@JsExport` (JS).

## 1. Configuración por ambiente
| Plataforma | Dónde se pone la URL de la API |
|---|---|
| Web | `webApp/.env.production` (`VITE_STUVVION_ENVIRONMENT=PROD`, `VITE_STUVVION_API_BASE_URL=https://api.<dominio>`) o `.env.production.local` (ignorado por git) |
| Android | `-Pstuvvion.prod.apiBaseUrl=https://api.<dominio>` o `~/.gradle/gradle.properties` |
| iOS | `iosApp/Configuration/Environments/Prod.xcconfig` (`STUVVION_API_BASE_URL`, `STUVVION_ENVIRONMENT`) y `#include` en `Config.xcconfig` |
Sin secretos: son URLs públicas. Ninguna credencial va en el cliente.

**Management debe tener** `CORS_ALLOWED_ORIGINS=https://app.<dominio>` (origen exacto de la web). Los móviles no usan CORS.

## 2. Web
```bash
npm run build:shared && npm install && npm run build -w webApp        # salida: webApp/dist
```
Hosting estático (Caddy, nginx, S3+CloudFront, Cloudflare Pages…). Requisitos:
- **Fallback SPA**: toda ruta desconocida devuelve `index.html` (rutas como `/portal/billing`).
- Cabeceras: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, y una CSP que limite `connect-src` a `https://api.<dominio>`; `script-src 'self'`.
- Cache: `assets/*` inmutables (hash en el nombre); `index.html` sin caché.
Ejemplo Caddy:
```
app.example.com {
  root * /srv/owner
  encode zstd gzip
  header { Strict-Transport-Security "max-age=31536000; includeSubDomains"; X-Content-Type-Options nosniff; Referrer-Policy no-referrer; X-Frame-Options DENY
           Content-Security-Policy "default-src 'self'; connect-src 'self' https://api.example.com; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" }
  @assets path /assets/*
  header @assets Cache-Control "public, max-age=31536000, immutable"
  try_files {path} /index.html
  file_server
}
```
Los tokens viven solo en memoria: recargar la página exige iniciar sesión (decisión de seguridad).

## 3. Android
1. **Identificador y versión**: `applicationId = org.stuvvion.manager`; en cada release sube `-Pstuvvion.versionCode=N -Pstuvvion.versionName=X.Y.Z`.
2. **Clave de subida** (una vez): `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 9125`. Guárdala fuera del repositorio y con copia segura. Usa **Play App Signing**.
3. **Compilar el AAB**:
```bash
./gradlew :androidApp:bundleProdRelease \
  -Pstuvvion.prod.apiBaseUrl=https://api.example.com \
  -Pstuvvion.release.storeFile=/secure/upload.jks \
  -Pstuvvion.release.storePassword="$STORE_PASS" -Pstuvvion.release.keyAlias=upload -Pstuvvion.release.keyPassword="$KEY_PASS" \
  -Pstuvvion.versionCode=1 -Pstuvvion.versionName=1.0.0
# → androidApp/build/outputs/bundle/prodRelease/androidApp-prod-release.aab
```
4. **Play Console**: crear la app, subir el AAB a *Internal testing*, completar *Data safety* (datos de cuenta y correo; sin tarjetas: el pago es página alojada del proveedor), política de privacidad, clasificación, y promover a producción tras probar.
5. `allowBackup=false` ya está configurado; el flavor `dev` es el único con HTTP en claro. Antes de publicar verifica que el APK/AAB `prod` no contiene `10.0.2.2` (`strings`).
6. Recomendado (aún no activado): `isMinifyEnabled = true` con reglas R8 tras una vuelta de pruebas; hoy está en `false` para no introducir fallos de reflexión sin poder probarlos.

## 4. iOS
1. Xcode ▸ `iosApp.xcodeproj` ▸ Signing & Capabilities: tu **Team**; en `Config.xcconfig` fija `TEAM_ID` (el *bundle id* es `org.stuvvion.manager.owner<TEAM_ID>`; cámbialo por el definitivo antes de la primera subida).
2. Cambia el `#include` de `Config.xcconfig` a `Environments/Prod.xcconfig` y completa `STUVVION_API_BASE_URL` (HTTPS).
3. Versión: `MARKETING_VERSION` y `CURRENT_PROJECT_VERSION` (aumentar en cada subida).
4. Crear en Xcode los *Schemes* Dev/Qa/Prod (paso manual; no se editó `project.pbxproj`).
5. **Archivar**: Product ▸ Archive (esquema Prod, destino *Any iOS Device*) ▸ Distribute App ▸ App Store Connect ▸ Upload. Alternativa CI: `xcodebuild archive … && xcodebuild -exportArchive`.
6. **TestFlight** → pruebas internas → revisión. Ficha: política de privacidad, *App Privacy* (correo, identificador de usuario), sin cuentas de terceros ni compras dentro de la app (las facturas se pagan en la página alojada del navegador; confirma con la guía vigente de la App Store si tu modelo B2B requiere aviso adicional).
7. Notificaciones push (APNs) requieren la capacidad *Push Notifications* y un certificado/clave APNs en Management/FCM; hoy el registro del token está pendiente (ver `development-status.md`).

## 5. CI sugerido (GitHub Actions)
- `web`: Node 20 → `npm run build:shared && npm ci && npm run build -w webApp` → publicar `webApp/dist`.
- `android`: JDK + Android SDK → `./gradlew :sharedLogic:allTests :androidApp:bundleProdRelease` con los secretos de firma en *Secrets*; subida a Play con `r0adkll/upload-google-play`.
- `ios`: `macos-latest` → `xcodebuild test/archive` con certificados vía `fastlane match` o secretos cifrados.
- Escaneo de secretos (`gitleaks`) en todos.

## 6. Checklist de salida
- [ ] Sección 0 ejecutada sin errores en las 3 plataformas.
- [ ] URL de API HTTPS en cada ambiente; CORS de Management con el origen exacto de la web.
- [ ] Web servida con HSTS, CSP y fallback SPA; sin `.env.*.local` en el repositorio.
- [ ] Android: AAB firmado, `versionCode` incrementado, sin `10.0.2.2`.
- [ ] iOS: *bundle id* definitivo, `Prod.xcconfig` activo, build subido a TestFlight.
- [ ] Flujos probados contra Management de staging: login admin + TOTP, login cliente, abrir StuvGraph por SSO, pagar una factura sandbox, cerrar sesión (token revocado).
- [ ] Política de privacidad publicada y enlazada en las fichas de las tiendas.
