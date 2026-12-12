import SwiftUI
import SharedLogic

/// Sign-in against Management's own identity endpoints (the only identity service).
/// Staff ("ADMIN") and customers ("CUSTOMER") share the app; the picker selects the realm.
private enum AuthMode { case login, forgot, reset, register, verify }

struct AuthFlowView: View {
    @ObservedObject var model: SessionModel
    let initialMessage: String?

    @State private var mode: AuthMode = .login
    @State private var portal = "CUSTOMER"
    @State private var email = ""
    @State private var password = ""
    @State private var token = ""
    @State private var orgName = ""
    @State private var name = ""
    @State private var terms = false
    @State private var busy = false
    @State private var error: String?
    @State private var info: String?

    private var admin: Bool { portal == "ADMIN" }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                Image(StuvvionBrandAssets.shared.FULL_LOGO_ASSET_NAME)
                    .resizable().scaledToFit().frame(height: 48)
                    .accessibilityLabel("Stuvvion")
                switch mode {
                case .login:
                    Text(admin ? "Platform console" : "Your account").font(.largeTitle.bold())
                    Text(admin ? "Authorized platform staff only." : "Manage your plans, apps and invoices.")
                        .font(.subheadline).foregroundColor(.secondary)
                    realmPicker
                case .forgot: Text("Reset your password").font(.title2.bold())
                case .reset: Text("Choose a new password").font(.title2.bold())
                case .register: Text("Create your account").font(.title2.bold())
                case .verify: Text("Verify your email").font(.title2.bold())
                }
                if let info { Text(info).foregroundColor(.accentColor).font(.footnote) }
                if let shownError { Text(shownError).foregroundColor(.red).font(.footnote) }
                form
            }
            .padding(24).frame(maxWidth: 420).glassSurface(cornerRadius: 36).padding(20)
        }
    }

    private var shownError: String? { error ?? (mode == .login ? initialMessage : nil) }

    private var realmPicker: some View {
        Picker("Account type", selection: $portal) {
            Text("Customer").tag("CUSTOMER"); Text("Staff").tag("ADMIN")
        }.pickerStyle(.segmented)
    }

    @ViewBuilder private var form: some View {
        switch mode {
        case .login:
            field("Email", $email, kind: .email)
            secure("Password", $password)
            Button { model.signIn(portal: portal, email: email, password: password); password = "" } label: {
                Text("Sign in").frame(maxWidth: .infinity).padding(.vertical, 6)
            }.glassButton(prominent: true).disabled(email.trimmingCharacters(in: .whitespaces).isEmpty || password.isEmpty)
            Button("Forgot your password?") { go(.forgot) }
            if !admin { Button("Create an account") { go(.register) } }
        case .forgot:
            Text("Enter your email. If the account exists, we will send you a reset link.").font(.footnote).foregroundColor(.secondary)
            realmPicker
            field("Email", $email, kind: .email)
            action("Send reset link", enabled: !email.isEmpty) { await model.forgotPassword(portal: portal, email: email) } onDone: {
                go(.reset); info = "If the account exists, a reset link is on its way. Paste the code from the email below."
            }
            Button("I have a code") { go(.reset) }
            Button("Back to sign in") { go(.login) }
        case .reset:
            field("Code from the email", $token, kind: .text)
            secure("New password (12+ characters)", $password)
            action("Change password", enabled: !token.isEmpty && password.count >= 12) {
                await model.resetPassword(portal: portal, token: token, newPassword: password)
            } onDone: { go(.login); info = "Your password was changed. Sign in with the new one." }
            Button("Back to sign in") { go(.login) }
        case .register:
            field("Organization name", $orgName, kind: .text)
            field("Your name", $name, kind: .text)
            field("Email", $email, kind: .email)
            secure("Password (12+ characters)", $password)
            Toggle("I accept the terms and the privacy notice", isOn: $terms).font(.footnote)
            action("Create account", enabled: !orgName.isEmpty && !name.isEmpty && !email.isEmpty && password.count >= 12 && terms) {
                await model.register(orgName: orgName, name: name, email: email, password: password, terms: terms)
            } onDone: { go(.verify); info = "Account created. Check your email to verify it, then sign in." }
            Button("I already have an account") { go(.login) }
        case .verify:
            Text("Paste the verification code we sent you.").font(.footnote).foregroundColor(.secondary)
            field("Verification code", $token, kind: .text)
            action("Verify", enabled: !token.isEmpty) { await model.verifyEmail(token: token) } onDone: {
                go(.login); info = "Email verified. You can sign in now."
            }
            field("Email", $email, kind: .email)
            Button("Resend the email") {
                Task { busy = true; error = await model.resendVerification(email: email); if error == nil { info = "If the account needs verification, a new email is on its way." }; busy = false }
            }.disabled(email.isEmpty || busy)
            Button("Back to sign in") { go(.login) }
        }
    }

    private func go(_ next: AuthMode) { mode = next; error = nil; info = nil; password = ""; token = "" }

    private func action(_ title: String, enabled: Bool, run: @escaping () async -> String?, onDone: @escaping () -> Void) -> some View {
        Button {
            guard !busy else { return }
            busy = true; error = nil; info = nil
            Task { let e = await run(); busy = false; if let e { error = e } else { onDone() } }
        } label: { Text(busy ? "Please wait…" : title).frame(maxWidth: .infinity).padding(.vertical, 6) }
        .glassButton(prominent: true).disabled(!enabled || busy)
    }

    private func field(_ title: String, _ text: Binding<String>, kind: UIKeyboardType) -> some View {
        TextField(title, text: text).keyboardType(kind).textInputAutocapitalization(.never).autocorrectionDisabled()
            .textContentType(kind == .emailAddress ? .username : nil).padding(12).background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
    }

    private func field(_ title: String, _ text: Binding<String>, kind: FieldKind) -> some View {
        field(title, text, kind: kind == .email ? UIKeyboardType.emailAddress : UIKeyboardType.default)
    }

    private func secure(_ title: String, _ text: Binding<String>) -> some View {
        SecureField(title, text: text).textContentType(.password).padding(12).background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
    }

    private enum FieldKind { case email, text }
}

/// Second step for administrators with TOTP enabled.
struct MfaView: View {
    @ObservedObject var model: SessionModel
    let message: String?
    @State private var code = ""
    @State private var recovery = false

    var body: some View {
        VStack(spacing: 12) {
            Text("Two-step verification").font(.title2.bold())
            Text(recovery ? "Enter one of your recovery codes." : "Enter the 6-digit code from your authenticator app.")
                .font(.subheadline).foregroundColor(.secondary)
            if let message { Text(message).foregroundColor(.red).font(.footnote) }
            TextField(recovery ? "Recovery code" : "Code", text: $code)
                .keyboardType(recovery ? .default : .numberPad).textContentType(.oneTimeCode)
                .textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(12).background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
            Button { model.submitTwoFactor(code: code, recovery: recovery); code = "" } label: {
                Text("Verify").frame(maxWidth: .infinity).padding(.vertical, 6)
            }.glassButton(prominent: true).disabled(code.isEmpty)
            Button(recovery ? "Use the authenticator app" : "Use a recovery code") { recovery.toggle(); code = "" }
            Button("Back to sign in") { model.cancelTwoFactor() }
        }
        .padding(24).frame(maxWidth: 420).glassSurface(cornerRadius: 36).padding(20)
    }
}
