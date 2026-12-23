import SwiftUI
import SharedLogic

// MARK: - Contracts of the customer portal (`/api/v1/tenant/*`, `/api/v1/plans`, invoices)

struct CuProfile: Decodable {
    let userId: String; let email: String; let displayName: String; let role: String; let emailVerified: Bool
    let organizationId: String; let organizationSlug: String; let organizationName: String
}
struct CuSubscription: Decodable { let subscriptionId: String; let planVersionId: String; let status: String; let periodEnd: String?; let cancelAtPeriodEnd: Bool? }
struct CuApp: Decodable, Identifiable { let appKey: String; let name: String; let kind: String; let subscription: CuSubscription?; let launchable: Bool; var id: String { appKey } }
struct CuPlanPrice: Decodable { let currency: String; let amountMinor: Int; let chargeType: String; let period: String? }
struct CuGrant: Decodable { let key: String; let intValue: Int?; let boolValue: Bool? }
struct CuPlan: Decodable, Identifiable {
    let planId: String; let appKey: String; let name: String; let versionId: String; let price: CuPlanPrice; let grants: [CuGrant]?
    var id: String { versionId }
    var priceText: String {
        let base = price.amountMinor == 0 ? "Free" : money(price.amountMinor, price.currency)
        return price.chargeType == "RECURRING" ? "\(base) / \((price.period ?? "month").lowercased())" : base
    }
}
struct CuLaunch: Decodable { let launchUrl: String; let expiresInSeconds: Int }
struct CuMember: Decodable, Identifiable {
    let id: String; let email: String; let displayName: String; let role: String; let enabled: Bool; let invitationPending: Bool
}
struct CuInvoiceLine: Decodable { let description: String; let amountMinor: Int }
struct CuInvoice: Decodable, Identifiable { let id: String; let period: String; let status: String; let currency: String; let totalMinor: Int; let lines: [CuInvoiceLine] }
struct CuBillingProfile: Decodable { let idType: String; let idNumber: String; let legalName: String; let address: String; let email: String }
struct CuBillingState: Decodable { let required: Bool; let profile: CuBillingProfile? }
struct CuTaxDocument: Decodable {
    let invoiceId: String; let status: String; let needsProfile: Bool; let sentTo: String?
    var label: String {
        if needsProfile { return "Waiting for your billing details" }
        switch status {
        case "AUTHORIZED": return sentTo.map { "Sent to \($0)" } ?? "Issued"
        case "REJECTED": return "Under review"
        case "CANCELLED", "VOID_REQUIRED", "VOIDED": return "Cancelled"
        default: return "In progress"
        }
    }
}
struct CuCheckout: Decodable { let paymentId: String; let provider: String; let checkoutUrl: String }

/// Customer portal: contract plans, open the contracted apps (SSO issued by Management), pay invoices, manage the team.
struct CustomerRootView: View {
    let organizationRole: String
    let onSignOut: () -> Void
    @StateObject private var profile = Loader<CuProfile>()
    @State private var planApp: String?
    @State private var tab = 0

    private var canManage: Bool { organizationRole == "OWNER" || organizationRole == "ADMIN" }

    var body: some View {
        TabView(selection: $tab) {
            Tab("Apps", systemImage: "square.grid.2x2", value: 0) {
                NavigationStack { CustomerAppsView(onChoosePlan: { planApp = $0; tab = 1 }).containerBackground(for: .navigation) { AmbientBackground() } }
            }
            Tab("Plans", systemImage: "sparkles", value: 1) {
                NavigationStack { CustomerPlansView(preselected: planApp, canManage: canManage).containerBackground(for: .navigation) { AmbientBackground() } }
            }
            Tab("Billing", systemImage: "doc.text", value: 2) {
                NavigationStack { CustomerBillingView(orgId: profile.data?.organizationId, canManage: canManage).containerBackground(for: .navigation) { AmbientBackground() } }
            }
            Tab("Team", systemImage: "person.2", value: 3) {
                NavigationStack { CustomerTeamView(canManage: canManage).containerBackground(for: .navigation) { AmbientBackground() } }
            }
            Tab("Account", systemImage: "gearshape", value: 4) {
                NavigationStack { CustomerAccountView(profile: profile, onSignOut: onSignOut).containerBackground(for: .navigation) { AmbientBackground() } }
            }
        }
        .tabViewStyle(.sidebarAdaptable)
        .defaultAdaptableTabBarPlacement(.sidebar)
        .task { await profile.load("api/v1/tenant/me") }
    }
}

struct CustomerAppsView: View {
    let onChoosePlan: (String) -> Void
    @StateObject private var apps = Loader<[CuApp]>()
    @State private var opening: String?
    @State private var message: String?
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Open what you have contracted. Signing in to each app is handled for you.").font(.subheadline).foregroundColor(.secondary)
                if let message { Text(message).foregroundColor(.red).font(.footnote) }
                StateBox(loading: apps.loading, error: apps.error, empty: apps.data?.isEmpty == true, emptyText: "No apps are available yet.", retry: { Task { await apps.load("api/v1/tenant/apps") } }) {
                    ForEach(apps.data ?? []) { app in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(app.name).font(.headline)
                                Text(app.subscription.map { "Ends/renews \(day($0.periodEnd))" } ?? "Not contracted").font(.caption).foregroundColor(.secondary)
                            }
                            Spacer()
                            if let sub = app.subscription { StatusChip(value: sub.status, label: sub.status.capitalized) }
                            if app.launchable {
                                Button(opening == app.appKey ? "Opening…" : "Open") { launch(app) }.glassButton(prominent: true).disabled(opening != nil)
                            } else {
                                Button("Choose a plan") { onChoosePlan(app.appKey) }.glassButton()
                            }
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle("Your apps")
        .task { await apps.load("api/v1/tenant/apps") }
    }

    private func launch(_ app: CuApp) {
        opening = app.appKey; message = nil
        Task {
            do {
                let r: CuLaunch = try await Api.post("api/v1/tenant/apps/\(app.appKey)/launch")
                if let url = URL(string: r.launchUrl), url.scheme == "https" || url.scheme == "http" { openURL(url) }
                else { message = "The app returned an invalid link." }
            } catch { message = error.localizedDescription }
            opening = nil
        }
    }
}

struct CustomerPlansView: View {
    let preselected: String?
    let canManage: Bool
    @StateObject private var apps = Loader<[CuApp]>()
    @StateObject private var plans = PagedLoader<CuPlan>()
    @State private var selected: String?
    @State private var confirm: ConfirmRequest?
    @State private var done: String?

    private var current: String? { selected ?? preselected ?? apps.data?.first?.appKey }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let done { Text(done).foregroundColor(.accentColor).font(.footnote) }
                Picker("App", selection: Binding(get: { current ?? "" }, set: { selected = $0; Task { await reload() } })) {
                    ForEach(apps.data ?? []) { Text($0.name).tag($0.appKey) }
                }.pickerStyle(.segmented)
                StateBox(loading: plans.loading, error: plans.error, empty: plans.items.isEmpty, emptyText: "No published plans for this app.", retry: { Task { await reload() } }) {
                    ForEach(plans.items) { p in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(p.name).font(.headline)
                            Text(p.priceText).font(.subheadline.bold()).foregroundColor(.accentColor)
                            ForEach(p.grants ?? [], id: \.key) { g in
                                Text("• \(g.key): \(g.intValue.map(String.init) ?? g.boolValue.map { $0 ? "yes" : "no" } ?? "—")").font(.caption)
                            }
                            if canManage {
                                Button("Choose this plan") {
                                    confirm = ConfirmRequest(title: "Confirm plan", message: "Contract “\(p.name)” at \(p.priceText)? It will appear on your next invoice.", confirmLabel: "Contract") {
                                        let err = await attempt { let _: CuApp = try await Api.post("api/v1/tenant/apps/\(p.appKey)/subscribe", body: ["planVersionId": p.versionId]) }
                                        if err == nil { done = "Plan “\(p.name)” contracted." }
                                        return err
                                    }
                                }.glassButton(prominent: true)
                            }
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle("Plans")
        .task { await apps.load("api/v1/tenant/apps"); await reload() }
        .sheet(item: $confirm) { ConfirmSheet(request: $0) }
    }

    private func reload() async { await plans.reload(current.map { _ in "api/v1/plans" }, query: ["app": current]) }
}

struct CustomerBillingView: View {
    let orgId: String?
    let canManage: Bool
    @StateObject private var invoices = PagedLoader<CuInvoice>()
    @StateObject private var details = Loader<CuBillingState>()
    @StateObject private var documents = Loader<[CuTaxDocument]>()
    @State private var editing = false
    @State private var payAfterSaving: CuInvoice?
    @State private var paying: String?
    @State private var message: String?
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Pay securely on the payment provider’s page. Card data never touches this app.").font(.subheadline).foregroundColor(.secondary)
                Button("Refresh") { Task { await reload() } }.glassButton()
                if let message { Text(message).foregroundColor(.red).font(.footnote) }
                if let state = details.data {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Billing details").font(.headline)
                        if let p = state.profile {
                            Row(label: "Name", value: p.legalName); Row(label: BillingDetailsSheet.label(p.idType), value: p.idNumber); Row(label: "Invoices to", value: p.email)
                        } else { Text("We need them to issue your electronic invoice.").font(.caption).foregroundColor(.secondary) }
                        if canManage { Button(state.profile == nil ? "Add details" : "Edit") { payAfterSaving = nil; editing = true }.glassButton() }
                    }.card()
                }
                StateBox(loading: invoices.loading, error: invoices.error, empty: invoices.items.isEmpty, emptyText: "No invoices yet.", retry: { Task { await reload() } }) {
                    ForEach(invoices.items) { inv in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(inv.period).font(.headline); Spacer()
                                Text(money(inv.totalMinor, inv.currency)).font(.subheadline.bold())
                                StatusChip(value: inv.status, label: inv.status == "ISSUED" ? "Due" : inv.status.capitalized)
                            }
                            ForEach(inv.lines.indices, id: \.self) { i in Row(label: inv.lines[i].description, value: money(inv.lines[i].amountMinor, inv.currency)) }
                            if let doc = documents.data?.first(where: { $0.invoiceId == inv.id }) { Row(label: "Electronic invoice", value: doc.label) }
                            if canManage && inv.status == "ISSUED" {
                                Button(paying == inv.id ? "Preparing…" : "Pay now") {
                                    if let state = details.data, state.required, state.profile == nil { payAfterSaving = inv; editing = true } else { pay(inv) }
                                }.glassButton(prominent: true).disabled(paying != nil)
                            }
                        }.card()
                    }
                    LoadMoreButton(loader: invoices)
                }
            }.padding()
        }
        .navigationTitle("Billing")
        .task(id: orgId) { await reload() }
        .sheet(isPresented: $editing) {
            BillingDetailsSheet(orgId: orgId ?? "", current: details.data?.profile) {
                await reload()
                if let inv = payAfterSaving { payAfterSaving = nil; pay(inv) }
            }
        }
    }

    private func reload() async {
        await invoices.reload(orgId.map { "api/v1/organizations/\($0)/invoices" })
        await details.load(orgId.map { "api/v1/organizations/\($0)/billing-profile" })
        await documents.load(orgId.map { "api/v1/organizations/\($0)/tax-documents" })
    }

    private func pay(_ inv: CuInvoice) {
        guard let orgId else { return }
        paying = inv.id; message = nil
        Task {
            do {
                let c: CuCheckout = try await Api.post("api/v1/organizations/\(orgId)/invoices/\(inv.id)/checkout")
                if let url = URL(string: c.checkoutUrl), url.scheme == "https" || url.scheme == "http" { openURL(url) }
                else { message = "The payment provider returned an invalid link." }
            } catch { message = error.localizedDescription }
            paying = nil
        }
    }
}

/// Who the electronic invoice is issued to.
struct BillingDetailsSheet: View {
    let orgId: String
    let current: CuBillingProfile?
    let onSaved: () async -> Void
    @State private var idType = "RUC"
    @State private var idNumber = ""
    @State private var legalName = ""
    @State private var address = ""
    @State private var email = ""

    private var canSubmit: Bool {
        email.contains("@") && ![idNumber, legalName, address].contains { $0.trimmingCharacters(in: .whitespaces).isEmpty }
    }

    var body: some View {
        FormSheet(title: "Billing details", submitLabel: "Save", canSubmit: canSubmit, submit: {
            let err = await attempt {
                _ = try await Api.send("PUT", "api/v1/organizations/\(orgId)/billing-profile",
                                       body: ["idType": idType, "idNumber": idNumber, "legalName": legalName, "address": address, "email": email])
            }
            if let err { return Self.message(err) }
            await onSaved()
            return nil
        }) {
            Picker("ID type", selection: $idType) { ForEach(["RUC", "CEDULA", "PASSPORT", "FOREIGN_ID"], id: \.self) { Text(Self.label($0)).tag($0) } }
            TextField("ID number", text: $idNumber).autocorrectionDisabled()
            TextField("Name or company", text: $legalName)
            TextField("Address", text: $address)
            TextField("Email for invoices", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        }
        .onAppear {
            guard let current else { return }
            idType = current.idType; idNumber = current.idNumber; legalName = current.legalName; address = current.address; email = current.email
        }
    }

    static func label(_ type: String) -> String {
        switch type { case "RUC": return "RUC"; case "CEDULA": return "Cédula"; case "PASSPORT": return "Passport"; default: return "Foreign ID" }
    }

    private static func message(_ code: String) -> String {
        switch code {
        case "tax_id_invalid": return "Check the ID number: it does not match the selected type."
        case "legal_name_invalid": return "Check the name."
        case "address_invalid": return "Check the address."
        case "email_invalid": return "Check the email."
        default: return code
        }
    }
}

struct CustomerTeamView: View {
    let canManage: Bool
    @StateObject private var members = Loader<[CuMember]>()
    @State private var inviting = false
    @State private var email = ""
    @State private var name = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if canManage { Button("Invite a member") { email = ""; name = ""; inviting = true }.glassButton(prominent: true) }
                StateBox(loading: members.loading, error: members.error, empty: members.data?.isEmpty == true, emptyText: "Just you for now.", retry: { Task { await members.load("api/v1/tenant/members") } }) {
                    ForEach(members.data ?? []) { m in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(m.displayName).font(.subheadline.bold())
                                Text("\(m.email) · \(m.role.lowercased())").font(.caption).foregroundColor(.secondary)
                            }
                            Spacer()
                            StatusChip(value: m.invitationPending ? "PENDING" : (m.enabled ? "ACTIVE" : "SUSPENDED"), label: m.invitationPending ? "Invited" : (m.enabled ? "Active" : "Disabled"))
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle("Team")
        .task { await members.load("api/v1/tenant/members") }
        .sheet(isPresented: $inviting) {
            FormSheet(title: "Invite a member", submitLabel: "Send invitation", canSubmit: email.contains("@") && !name.trimmingCharacters(in: .whitespaces).isEmpty, submit: {
                let err = await attempt { _ = try await Api.send("POST", "api/v1/tenant/members", body: ["email": email, "displayName": name]) }
                if err == nil { await members.load("api/v1/tenant/members") }
                return err
            }) {
                TextField("Name", text: $name)
                TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
        }
    }
}

struct CustomerAccountView: View {
    @ObservedObject var profile: Loader<CuProfile>
    let onSignOut: () -> Void
    @AppStorage("appearance") private var appearance = "system"
    @State private var changing = false
    @State private var current = ""
    @State private var next = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                StateBox(loading: profile.loading, error: profile.error, retry: { Task { await profile.load("api/v1/tenant/me") } }) {
                    if let p = profile.data {
                        VStack(alignment: .leading, spacing: 6) {
                            Row(label: "Name", value: p.displayName); Row(label: "Email", value: p.email)
                            Row(label: "Organization", value: p.organizationName); Row(label: "Role", value: p.role.lowercased())
                            Row(label: "Email verified", value: p.emailVerified ? "Yes" : "No")
                        }.card()
                    }
                }
                Text("Security").font(.headline)
                HStack { VStack(alignment: .leading) { Text("Password").font(.subheadline.bold()); Text("Use at least 12 characters.").font(.caption).foregroundColor(.secondary) }
                    Spacer(); Button("Change") { current = ""; next = ""; changing = true }.glassButton() }.card()
                Text("Appearance").font(.headline)
                Picker("Appearance", selection: $appearance) { Text("System").tag("system"); Text("Light").tag("light"); Text("Dark").tag("dark") }.pickerStyle(.segmented)
                Button("Sign out", role: .destructive, action: onSignOut).glassButton().frame(maxWidth: .infinity)
            }.padding()
        }
        .navigationTitle("Account")
        .sheet(isPresented: $changing) {
            FormSheet(title: "Change password", submitLabel: "Change", canSubmit: !current.isEmpty && next.count >= 12, submit: {
                await attempt { _ = try await Api.send("PUT", "api/v1/tenant/me/password", body: ["currentPassword": current, "newPassword": next]) }
            }) {
                SecureField("Current password", text: $current)
                SecureField("New password (12+ characters)", text: $next)
            }
        }
    }
}
