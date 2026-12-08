import SwiftUI
import SharedLogic

@MainActor
final class SessionModel: ObservableObject {
    @Published var snapshot: SessionSnapshot? = nil
    private let facade: SessionFacade
    private var stopObserving: (() -> KotlinUnit)?

    init() {
        func info(_ key: String) -> String {
            Bundle.main.object(forInfoDictionaryKey: key) as? String ?? ""
        }
        facade = IosSessionKt.createIosSession(
            apiBaseUrl: info("StuvvionApiBaseUrl"),
            environment: info("StuvvionEnvironment")
        )
        stopObserving = facade.observe { [weak self] snapshot in
            Task { @MainActor in self?.snapshot = snapshot }
            return KotlinUnit()
        }
        Api.gateway = IosApiGatewayKt.createIosGateway(session: facade)
        facade.start()
    }

    var organizations: OrganizationsFacade { facade.organizations }
    func signIn(portal: String, email: String, password: String) { facade.signIn(portal: portal, email: email, password: password) }
    func submitTwoFactor(code: String, recovery: Bool) { facade.submitTwoFactor(code: code, isRecoveryCode: recovery) }
    func cancelTwoFactor() { facade.cancelTwoFactor() }
    func signOut() { facade.signOut() }

    /// Public account calls: nil on success or a user-facing message.
    private func publicCall(_ start: (@escaping (String?) -> KotlinUnit) -> Void) async -> String? {
        await withCheckedContinuation { continuation in
            start { error in continuation.resume(returning: error); return KotlinUnit() }
        }
    }
    func forgotPassword(portal: String, email: String) async -> String? {
        await publicCall { done in facade.forgotPassword(portal: portal, email: email, done: done) }
    }
    func resetPassword(portal: String, token: String, newPassword: String) async -> String? {
        await publicCall { done in facade.resetPassword(portal: portal, token: token, newPassword: newPassword, done: done) }
    }
    func register(orgName: String, name: String, email: String, password: String, terms: Bool) async -> String? {
        await publicCall { done in
            facade.register(organizationName: orgName, displayName: name, email: email, password: password, acceptTerms: terms, done: done)
        }
    }
    func verifyEmail(token: String) async -> String? { await publicCall { done in facade.verifyEmail(token: token, done: done) } }
    func resendVerification(email: String) async -> String? { await publicCall { done in facade.resendVerification(email: email, done: done) } }
}

@MainActor
final class OrganizationsModel: ObservableObject {
    @Published var snapshot: OrganizationsSnapshot? = nil
    private let facade: OrganizationsFacade
    private var stopObserving: (() -> KotlinUnit)?

    init(facade: OrganizationsFacade) {
        self.facade = facade
        stopObserving = facade.observe { [weak self] snapshot in
            Task { @MainActor in self?.snapshot = snapshot }
            return KotlinUnit()
        }
    }

    var items: [OrganizationItem] {
        guard let s = snapshot else { return [] }
        return (0..<Int(s.items.size)).compactMap { s.items.get(index: Int32($0)) }
    }

    func refresh(_ filter: String) { facade.refresh(filter: filter) }
    func loadMore() { facade.loadMore() }
    func setSuspended(_ id: String, _ suspended: Bool) { facade.changeStatus(id: id, targetSuspended: suspended) }
    func create(_ slug: String, _ name: String) { facade.create(slug: slug, name: name) }
}

struct OrganizationsView: View {
    @StateObject private var model: OrganizationsModel
    let canWrite: Bool
    @State private var filter = "ALL"
    @State private var showCreate = false
    @State private var slug = ""
    @State private var name = ""
    @State private var pending: (id: String, name: String, suspend: Bool)? = nil

    init(facade: OrganizationsFacade, canWrite: Bool) {
        _model = StateObject(wrappedValue: OrganizationsModel(facade: facade))
        self.canWrite = canWrite
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Estado", selection: $filter) {
                Text("Todas").tag("ALL")
                Text("Activas").tag("ACTIVE")
                Text("Suspendidas").tag("SUSPENDED")
            }
            .pickerStyle(.segmented)
            .onChange(of: filter) { model.refresh($0) }

            if canWrite {
                Button("Nuevo cliente") { showCreate = true }
                .disabled(model.snapshot?.isBusy == true)
            }
            if let error = model.snapshot?.error {
                Text(error).foregroundColor(.red).font(.footnote)
                Button("Reintentar") { model.refresh(filter) }
            }

            if model.snapshot?.isLoading == true && model.items.isEmpty {
                ProgressView()
            } else if model.snapshot?.isEmpty == true {
                Text("No hay clientes para este filtro").font(.subheadline)
            } else {
                List {
                    ForEach(model.items, id: \.id) { org in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(org.name).font(.headline)
                            Text(org.slug).font(.caption)
                            Text(org.status == "ACTIVE" ? "Activa" : (org.status == "SUSPENDED" ? "Suspendida" : "Estado desconocido"))
                                .font(.caption2)
                                .foregroundColor(org.status == "SUSPENDED" ? .red : .accentColor)
                            if canWrite && org.status != "UNKNOWN" && model.snapshot?.isBusy != true {
                                Button(org.status == "ACTIVE" ? "Suspender" : "Reactivar") {
                                    pending = (org.id, org.name, org.status == "ACTIVE")
                                }
                                .buttonStyle(.bordered)
                            }
                        }
                    }
                    if model.snapshot?.canLoadMore == true {
                        Button("Cargar más") { model.loadMore() }
                    }
                }
                .listStyle(.plain)
            }
        }
        .onAppear { model.refresh(filter) }
        .alert("Nuevo cliente", isPresented: $showCreate) {
            TextField("Identificador (slug)", text: $slug)
            TextField("Nombre", text: $name)
            Button("Crear") { model.create(slug, name); slug = ""; name = "" }
            Button("Cancelar", role: .cancel) { slug = ""; name = "" }
        }
        .confirmationDialog(
            pending.map { ($0.suspend ? "Suspender" : "Reactivar") + " «" + $0.name + "»" } ?? "",
            isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } }),
            titleVisibility: .visible
        ) {
            Button(pending?.suspend == true ? "Suspender" : "Reactivar") {
                if let p = pending { model.setSuspended(p.id, p.suspend) }
                pending = nil
            }
            Button("Cancelar", role: .cancel) { pending = nil }
        } message: {
            Text("Esta acción queda registrada en auditoría.")
        }
    }
}

struct ContentView: View {
    @StateObject private var model = SessionModel()
    @AppStorage("appearance") private var appearance = "system"

    private var scheme: ColorScheme? { appearance == "dark" ? .dark : (appearance == "light" ? .light : nil) }

    var body: some View {
        ZStack {
            AmbientBackground()
            switch model.snapshot?.status {
            case "SIGNED_IN":
                if model.snapshot?.portal == "CUSTOMER" {
                    CustomerRootView(
                        organizationRole: model.snapshot?.organizationRole ?? "",
                        onSignOut: { model.signOut() }
                    )
                } else {
                    RootView(
                        username: model.snapshot?.username ?? "",
                        roles: model.snapshot?.roles ?? "",
                        organizations: model.organizations,
                        onSignOut: { model.signOut() }
                    )
                }
            case "MFA_REQUIRED":
                MfaView(model: model, message: model.snapshot?.message)
            case "SIGNED_OUT":
                AuthFlowView(model: model, initialMessage: model.snapshot?.message)
            default:
                ProgressView()
            }
        }
        .preferredColorScheme(scheme)
    }
}

struct ContentView_Previews: PreviewProvider {
    static var previews: some View {
        ContentView()
    }
}
