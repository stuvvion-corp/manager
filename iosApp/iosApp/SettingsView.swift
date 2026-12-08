import SwiftUI

/// Settings: profile, security (password, TOTP, sessions), appearance and push devices.
struct SettingsView: View {
    let username: String
    let roles: String
    let onSignOut: () -> Void
    @AppStorage("appearance") private var appearance = "system"
    @StateObject private var devices = Loader<[Device]>()
    @State private var confirm: ConfirmRequest?

    private func info(_ key: String) -> String { Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Perfil").font(.headline)
                VStack(alignment: .leading, spacing: 6) {
                    Row(label: "Usuario", value: username)
                    Row(label: "Roles", value: roles.isEmpty ? "Sin roles" : roles.replacingOccurrences(of: "platform-", with: "").replacingOccurrences(of: ",", with: ", "))
                    Row(label: "Entorno", value: info("StuvvionEnvironment"))
                    Row(label: "API", value: info("StuvvionApiBaseUrl"))
                }.card()

                NavigationLink("Security: password, two-step verification, sessions") { AdminSecurityView() }.glassButton()

                Text("Apariencia").font(.headline)
                Picker("Apariencia", selection: $appearance) {
                    Text("Sistema").tag("system"); Text("Claro").tag("light"); Text("Oscuro").tag("dark")
                }.pickerStyle(.segmented)

                Text("Dispositivos con notificaciones").font(.headline)
                StateBox(loading: devices.loading, error: devices.error, empty: devices.data?.isEmpty == true, emptyText: "Sin dispositivos registrados.", retry: { Task { await devices.load("api/v1/me/devices") } }) {
                    ForEach(devices.data ?? []) { d in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(d.label ?? d.platform).font(.subheadline.bold())
                                Text("…\(d.tokenSuffix) · SEV\(d.minSeverity) · \(dateTime(d.lastSeenAt))").font(.caption).foregroundColor(.secondary)
                            }
                            Spacer()
                            StatusChip(value: d.enabled ? "ACTIVE" : "DISABLED", label: d.enabled ? "Activo" : "Inactivo")
                            Button("Quitar") {
                                confirm = ConfirmRequest(title: "Quitar dispositivo", message: "Dejará de recibir alertas push.", confirmLabel: "Quitar", destructive: true) {
                                    let err = await attempt { try await Api.delete("api/v1/me/devices/\(d.id)") }
                                    if err == nil { await devices.load("api/v1/me/devices") }
                                    return err
                                }
                            }.glassButton()
                        }.card()
                    }
                }

                Button("Cerrar sesión", role: .destructive, action: onSignOut).glassButton().frame(maxWidth: .infinity)
            }.padding()
        }
        .navigationTitle("Ajustes")
        .task { await devices.load("api/v1/me/devices") }
        .sheet(item: $confirm) { ConfirmSheet(request: $0) }
    }

}
