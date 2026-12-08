# Seguridad
- Auth: login propio contra Management (sin proveedor externo). Contraseña + TOTP opcional/obligatorio por rol; el cliente nunca guarda la contraseña y la borra del estado tras enviarla. Biometría = protección local del token almacenado.
- No usar preferencias sin cifrar; limpiar credenciales en logout (el logout revoca además la sesión en el servidor, best effort).
- Web: sin almacenamiento seguro nativo; los tokens viven solo en memoria (nunca localStorage/sessionStorage). Recargar exige iniciar sesión.
- Logs: nunca tokens/Authorization/contraseñas.
- UI oculta acciones por scope; el servidor autoriza. Operaciones destructivas/sensibles: confirmación explícita.
- Pagos: el cliente nunca maneja datos de tarjeta; abre solo URLs https devueltas por la API (checkout alojado del proveedor).
- Mensajes de error de autenticación genéricos (no revelan si la cuenta existe); recuperación y verificación responden igual exista o no la cuenta.

## Implementado
- Tokens: Keystore AES-256-GCM (Android), Keychain `WhenUnlockedThisDeviceOnly` (iOS), solo memoria (Web). `AuthTokens.toString()` redactado; logging HTTP sin cuerpos ni Authorization y desactivado en PROD.
- Refresh serializado con Mutex (una renovación ante 401 concurrentes); un rechazo definitivo (400/401/403) ⇒ limpieza y SignedOut; un fallo transitorio de red conserva la sesión.
- PROD exige HTTPS; HTTP en claro solo en flavor Android `dev` (10.0.2.2/localhost) y ATS `NSAllowsLocalNetworking` en iOS.
- `allowBackup=false` en Android.
