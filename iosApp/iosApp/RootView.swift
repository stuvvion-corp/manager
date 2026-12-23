import SwiftUI
import SharedLogic

/// Navegación: TabView (barra de cristal en iOS 26+) con Inicio, Clientes, Incidentes y Más.
struct RootView: View {
    let username: String
    let roles: String
    let organizations: OrganizationsFacade
    let onSignOut: () -> Void

    var body: some View {
        let perms = Perms(roles: roles)
        TabView {
            NavigationStack { DashboardView(perms: perms).containerBackground(for: .navigation) { AmbientBackground() } }
                .tabItem { Label("Inicio", systemImage: "square.grid.2x2") }
            if perms.canReadPlatform {
                NavigationStack {
                    OrganizationsView(facade: organizations, canWrite: perms.canWrite).padding().navigationTitle("Clientes")
                        .containerBackground(for: .navigation) { AmbientBackground() }
                }.tabItem { Label("Clientes", systemImage: "building.2") }
                NavigationStack { IncidentsView(perms: perms).containerBackground(for: .navigation) { AmbientBackground() } }
                    .tabItem { Label("Incidentes", systemImage: "exclamationmark.triangle") }
            }
            NavigationStack { MoreView(perms: perms, username: username, roles: roles, onSignOut: onSignOut).containerBackground(for: .navigation) { AmbientBackground() } }
                .tabItem { Label("Más", systemImage: "ellipsis") }
        }
    }
}

private struct MoreView: View {
    let perms: Perms
    let username: String
    let roles: String
    let onSignOut: () -> Void

    var body: some View {
        List {
            if perms.canReadPlatform {
                Section("Gestión") {
                    NavigationLink("Aplicaciones") { ApplicationsView() }
                    NavigationLink("Planes") { PlansView(perms: perms) }
                    NavigationLink("Suscripciones") { SubscriptionsView(perms: perms) }
                    NavigationLink("Consumo") { UsageView() }
                }
                Section("Finanzas") {
                    if perms.billing { NavigationLink("Facturación") { BillingView(perms: perms) } }
                    NavigationLink("Pagos") { PaymentsView(perms: perms) }
                }
                Section("Operaciones") {
                    if perms.canOperate { NavigationLink("Observabilidad") { ObservabilityView(perms: perms) } }
                    NavigationLink("Aprobaciones") { ApprovalsView(perms: perms, me: username) }
                    NavigationLink("Integraciones") { IntegrationsView(perms: perms) }
                    if perms.canReadImpersonation { NavigationLink("Impersonación") { ImpersonationsView(perms: perms) } }
                    if perms.audit { NavigationLink("Auditoría") { AuditView() } }
                }
            }
            Section {
                NavigationLink("Ajustes") { SettingsView(username: username, roles: roles, onSignOut: onSignOut) }
                Button("Cerrar sesión", role: .destructive, action: onSignOut)
            }
        }
        .scrollContentBackground(.hidden)
        .navigationTitle("Más")
    }
}
