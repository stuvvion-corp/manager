import SwiftUI
import SharedLogic

private enum MainTab: Hashable {
    case home, customers, incidents, more
    case applications, plans, subscriptions, usage
    case billing, payments
    case observability, approvals, integrations, impersonations, audit
    case settings

    /// Secciones que en el teléfono se abren desde "Más".
    var isSidebarOnly: Bool {
        switch self {
        case .home, .customers, .incidents, .more: return false
        default: return true
        }
    }
}

/// Navegación. iPhone: barra con Inicio, Clientes, Incidentes y Más. iPad y Mac: barra lateral con todas las secciones.
struct RootView: View {
    let username: String
    let roles: String
    let organizations: OrganizationsFacade
    let onSignOut: () -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var tab = MainTab.home

    /// Una ventana estrecha de iPad usa la misma barra que el teléfono.
    private var wide: Bool { UIDevice.current.userInterfaceIdiom == .pad && sizeClass == .regular }

    var body: some View {
        let perms = Perms(roles: roles)
        TabView(selection: $tab) {
            Tab("Inicio", systemImage: "square.grid.2x2", value: MainTab.home) { page { DashboardView(perms: perms) } }
            if perms.canReadPlatform {
                Tab("Clientes", systemImage: "building.2", value: MainTab.customers) {
                    page { OrganizationsView(facade: organizations, canWrite: perms.canWrite).padding().navigationTitle("Clientes") }
                }
                Tab("Incidentes", systemImage: "exclamationmark.triangle", value: MainTab.incidents) { page { IncidentsView(perms: perms) } }

                TabSection("Gestión") {
                    Tab("Aplicaciones", systemImage: "app.badge", value: MainTab.applications) { page { ApplicationsView() } }
                    Tab("Planes", systemImage: "square.stack.3d.up", value: MainTab.plans) { page { PlansView(perms: perms) } }
                    Tab("Suscripciones", systemImage: "arrow.triangle.2.circlepath", value: MainTab.subscriptions) { page { SubscriptionsView(perms: perms) } }
                    Tab("Consumo", systemImage: "chart.bar", value: MainTab.usage) { page { UsageView() } }
                }
                .hidden(!wide)

                TabSection("Finanzas") {
                    if perms.billing {
                        Tab("Facturación", systemImage: "doc.text", value: MainTab.billing) { page { BillingView(perms: perms) } }
                    }
                    Tab("Pagos", systemImage: "creditcard", value: MainTab.payments) { page { PaymentsView(perms: perms) } }
                }
                .hidden(!wide)

                TabSection("Operaciones") {
                    if perms.canOperate {
                        Tab("Observabilidad", systemImage: "waveform.path.ecg", value: MainTab.observability) { page { ObservabilityView(perms: perms) } }
                    }
                    Tab("Aprobaciones", systemImage: "checkmark.seal", value: MainTab.approvals) { page { ApprovalsView(perms: perms, me: username) } }
                    Tab("Integraciones", systemImage: "link", value: MainTab.integrations) { page { IntegrationsView(perms: perms) } }
                    if perms.canReadImpersonation {
                        Tab("Impersonación", systemImage: "person.badge.key", value: MainTab.impersonations) { page { ImpersonationsView(perms: perms) } }
                    }
                    if perms.audit {
                        Tab("Auditoría", systemImage: "list.bullet.rectangle", value: MainTab.audit) { page { AuditView() } }
                    }
                }
                .hidden(!wide)
            }
            Tab("Ajustes", systemImage: "gearshape", value: MainTab.settings) {
                page { SettingsView(username: username, roles: roles, onSignOut: onSignOut) }
            }
            .hidden(!wide)
            Tab("Más", systemImage: "ellipsis", value: MainTab.more) {
                page { MoreView(perms: perms, username: username, roles: roles, onSignOut: onSignOut) }
            }
            .hidden(wide)
        }
        .tabViewStyle(.sidebarAdaptable)
        .defaultAdaptableTabBarPlacement(.sidebar)
        // Al cambiar el tamaño de la ventana, la sección elegida puede dejar de estar en la barra.
        .onChange(of: wide) { _, isWide in
            if isWide, tab == .more { tab = .home }
            if !isWide, tab.isSidebarOnly { tab = .more }
        }
    }

    private func page<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        NavigationStack { content().containerBackground(for: .navigation) { AmbientBackground() } }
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
