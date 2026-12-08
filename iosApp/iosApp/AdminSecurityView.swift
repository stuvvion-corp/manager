import SwiftUI

// MARK: - Administrator self-service (`/api/v1/me/account*`): password, TOTP, recovery codes, sessions

struct AccountInfo: Decodable { let id: String; let email: String; let displayName: String; let roles: [String]; let twoFactorEnabled: Bool; let recoveryCodesRemaining: Int }
struct TwoFactorSetupInfo: Decodable { let secret: String; let otpauthUri: String }
struct RecoveryCodesInfo: Decodable { let recoveryCodes: [String] }
struct AuthSessionInfo: Decodable, Identifiable { let id: String; let ip: String?; let userAgent: String?; let lastUsedAt: String; let current: Bool }

struct AdminSecurityView: View {
    @StateObject private var account = Loader<AccountInfo>()
    @StateObject private var sessions = Loader<[AuthSessionInfo]>()
    @State private var sheet: String?
    @State private var password = ""
    @State private var newPassword = ""
    @State private var code = ""
    @State private var setup: TwoFactorSetupInfo?
    @State private var codes: [String]?
    @State private var confirm: ConfirmRequest?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Account").font(.headline)
                StateBox(loading: account.loading, error: account.error, retry: { Task { await account.load("api/v1/me/account") } }) {
                    if let a = account.data {
                        VStack(alignment: .leading, spacing: 6) {
                            Row(label: "Name", value: a.displayName); Row(label: "Email", value: a.email)
                            Row(label: "Roles", value: a.roles.map { $0.replacingOccurrences(of: "platform-", with: "") }.joined(separator: ", "))
                        }.card()
                    }
                }
                Text("Security").font(.headline)
                VStack(alignment: .leading, spacing: 14) {
                    HStack { VStack(alignment: .leading) { Text("Password").font(.subheadline.bold()); Text("At least 12 characters.").font(.caption).foregroundColor(.secondary) }
                        Spacer(); Button("Change") { reset(); sheet = "password" }.glassButton() }
                    if account.data?.twoFactorEnabled == true {
                        HStack { VStack(alignment: .leading) { Text("Two-step verification").font(.subheadline.bold()); Text("On · \(account.data?.recoveryCodesRemaining ?? 0) recovery codes left").font(.caption).foregroundColor(.secondary) }
                            Spacer(); Button("New codes") { reset(); sheet = "codes" }.glassButton(); Button("Turn off") { reset(); sheet = "disable" }.glassButton() }
                    } else {
                        HStack { VStack(alignment: .leading) { Text("Two-step verification").font(.subheadline.bold()); Text("Off. Recommended for every administrator.").font(.caption).foregroundColor(.secondary) }
                            Spacer(); Button("Turn on") { reset(); sheet = "enable" }.glassButton(prominent: true) }
                    }
                }.card()
                Text("Active sessions").font(.headline)
                Button("Sign out everywhere else") {
                    confirm = ConfirmRequest(title: "Sign out everywhere else", message: "All other devices will be signed out.", confirmLabel: "Sign out", destructive: true) {
                        let e = await attempt { _ = try await Api.send("POST", "api/v1/me/account/logout-others", body: [:]) }
                        if e == nil { await sessions.load("api/v1/me/account/sessions") }
                        return e
                    }
                }.glassButton()
                StateBox(loading: sessions.loading, error: sessions.error, empty: sessions.data?.isEmpty == true, emptyText: "No sessions.", retry: { Task { await sessions.load("api/v1/me/account/sessions") } }) {
                    ForEach(sessions.data ?? []) { s in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.current ? "This device" : String((s.userAgent ?? "Unknown device").prefix(40))).font(.subheadline.bold())
                                Text("\(s.ip ?? "—") · last used \(dateTime(s.lastUsedAt))").font(.caption).foregroundColor(.secondary)
                            }
                            Spacer()
                            if !s.current {
                                Button("Revoke") {
                                    confirm = ConfirmRequest(title: "Revoke session", message: "That device will be signed out.", confirmLabel: "Revoke", destructive: true) {
                                        let e = await attempt { try await Api.delete("api/v1/me/account/sessions/\(s.id)") }
                                        if e == nil { await sessions.load("api/v1/me/account/sessions") }
                                        return e
                                    }
                                }.glassButton()
                            }
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle("Security")
        .task { await account.load("api/v1/me/account"); await sessions.load("api/v1/me/account/sessions") }
        .sheet(item: $confirm) { ConfirmSheet(request: $0) }
        .sheet(isPresented: Binding(get: { sheet != nil }, set: { if !$0 { sheet = nil } })) { sheetBody }
        .sheet(isPresented: Binding(get: { codes != nil }, set: { if !$0 { codes = nil } })) {
            NavigationStack {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Save your recovery codes").font(.headline)
                    Text("They are shown only once. Store them somewhere safe.").font(.footnote).foregroundColor(.secondary)
                    ForEach(codes ?? [], id: \.self) { Text($0).font(.system(.body, design: .monospaced)) }
                    Spacer()
                }.padding().textSelection(.enabled)
            }
        }
    }

    private func reset() { password = ""; newPassword = ""; code = ""; setup = nil }

    @ViewBuilder private var sheetBody: some View {
        switch sheet {
        case "password":
            FormSheet(title: "Change password", submitLabel: "Change", canSubmit: !password.isEmpty && newPassword.count >= 12, submit: {
                await attempt { _ = try await Api.send("POST", "api/v1/me/account/password", body: ["currentPassword": password, "newPassword": newPassword]) }
            }) { SecureField("Current password", text: $password); SecureField("New password (12+ characters)", text: $newPassword) }
        case "enable":
            if let setup {
                FormSheet(title: "Confirm the code", submitLabel: "Confirm", canSubmit: code.count >= 6, submit: {
                    do {
                        let r: RecoveryCodesInfo = try await Api.post("api/v1/me/account/two-factor/confirm", body: ["code": code])
                        codes = r.recoveryCodes; await account.load("api/v1/me/account"); return nil
                    } catch { return error.localizedDescription }
                }) {
                    Text("Add this key to your authenticator app, then enter the 6-digit code.").font(.footnote)
                    Text(setup.secret).font(.system(.body, design: .monospaced)).textSelection(.enabled)
                    TextField("Code", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode)
                }
            } else {
                FormSheet(title: "Turn on two-step verification", submitLabel: "Continue", canSubmit: !password.isEmpty, submit: {
                    do {
                        setup = try await Api.post("api/v1/me/account/two-factor", body: ["password": password])
                        Task { try? await Task.sleep(nanoseconds: 400_000_000); sheet = "enable" } // re-open on the confirm step
                        return nil
                    } catch { return error.localizedDescription }
                }) { Text("Confirm your password to start.").font(.footnote); SecureField("Password", text: $password) }
            }
        case "disable":
            FormSheet(title: "Turn off two-step verification", submitLabel: "Turn off", canSubmit: !password.isEmpty, submit: {
                let e = await attempt { _ = try await Api.send("POST", "api/v1/me/account/two-factor/disable", body: ["password": password]) }
                if e == nil { await account.load("api/v1/me/account") }
                return e
            }) { Text("Confirm your password.").font(.footnote); SecureField("Password", text: $password) }
        case "codes":
            FormSheet(title: "New recovery codes", submitLabel: "Generate", canSubmit: !password.isEmpty, submit: {
                do {
                    let r: RecoveryCodesInfo = try await Api.post("api/v1/me/account/two-factor/recovery-codes", body: ["password": password])
                    codes = r.recoveryCodes; await account.load("api/v1/me/account"); return nil
                } catch { return error.localizedDescription }
            }) { Text("The old codes stop working. Confirm your password.").font(.footnote); SecureField("Password", text: $password) }
        default:
            EmptyView()
        }
    }
}
