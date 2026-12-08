# Plan incremental

0. **Aprobación** de decisiones 1–6 de architecture.md.
B. Preparación en `sharedLogic`: ambientes, Ktor+serialization, errores (problem+json), sesión/refresh, fachada JS/Swift. Login propio + storage seguro en cada UI. Navegación base por plataforma.
C. Design System por UI (Compose / SwiftUI / React) con tokens comunes de marca; hoy no hay assets.
D. Orden: Auth → Organizaciones/Clientes → Planes → Suscripciones (por org) → Consumo/Facturas → Auditoría básica → Dashboard parcial (datos disponibles, el resto "no disponible") → Aplicaciones (catálogo). Después, cuando exista backend: Incidentes, Aprobaciones, Impersonación, Integraciones, Monitoreo, Push.
E: UI de cada módulo en Android, iOS y Web; validar en los 3. F: pruebas (ViewModels, repositorios con MockEngine, contratos vs OpenAPI).
Validación: Gradle build no ejecutado en Fase A (sin cambios).
