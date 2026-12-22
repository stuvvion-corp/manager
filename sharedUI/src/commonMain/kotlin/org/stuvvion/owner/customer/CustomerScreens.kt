package org.stuvvion.manager.customer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.stuvvion.manager.core.auth.SessionUser
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.customer.BillingProfile
import org.stuvvion.manager.features.customer.Invoice
import org.stuvvion.manager.features.customer.PublishedPlan
import org.stuvvion.manager.features.customer.TaxDocument
import org.stuvvion.manager.features.customer.TenantApp
import org.stuvvion.manager.features.organizations.userMessage
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.GlassRow
import org.stuvvion.manager.ui.GlassTabBar
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.Screen
import org.stuvvion.manager.ui.SectionTitle
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.StatusChip
import org.stuvvion.manager.ui.TabItem
import org.stuvvion.manager.ui.day
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.money
import org.stuvvion.manager.ui.rememberLoader

private enum class Tab(val title: String, val glyph: String) {
    APPS("Apps", "▦"), PLANS("Plans", "✦"), BILLING("Billing", "▤"), TEAM("Team", "☺"), ACCOUNT("Account", "⚙"),
}

/** Customer portal: contract plans, open the contracted apps (SSO), pay invoices, manage the team. */
@Composable
fun CustomerNavigation(user: SessionUser, container: AppContainer, appearance: String, onAppearance: (String) -> Unit, onSignOut: () -> Unit) {
    var tab by remember { mutableStateOf(Tab.APPS) }
    var planApp by remember { mutableStateOf<String?>(null) }
    val orgId = user.organizationId.orEmpty()
    val canManage = user.organizationRole in setOf("OWNER", "ADMIN")

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
                when (tab) {
                    Tab.APPS -> AppsScreen(container, onChoosePlan = { planApp = it; tab = Tab.PLANS })
                    Tab.PLANS -> PlansScreen(container, planApp, canManage)
                    Tab.BILLING -> BillingScreen(container, orgId, canManage)
                    Tab.TEAM -> TeamScreen(container, canManage)
                    Tab.ACCOUNT -> AccountScreen(user, container, appearance, onAppearance, onSignOut)
                }
            }
            Box(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
                GlassTabBar(Tab.entries.map { TabItem(it.name, it.title, it.glyph) }, tab.name, { tab = Tab.valueOf(it) }, Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
private fun AppsScreen(container: AppContainer, onChoosePlan: (String) -> Unit) {
    val uri = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    val apps = rememberLoader("apps") { container.customer.apps() }
    var message by remember { mutableStateOf<String?>(null) }
    var opening by remember { mutableStateOf<String?>(null) }

    Screen("Your apps", "Open what you have contracted. Signing in to each app is handled for you.") {
        message?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        StateBox(apps.loading, apps.error, apps.data?.isEmpty() == true, "No apps are available yet.", { apps.reload() }) {
            apps.data?.forEach { app ->
                GlassCard(Modifier.fillMaxWidth()) {
                    GlassRow(
                        app.name, app.subscription?.let { "Renews/ends ${day(it.periodEnd)}" } ?: "Not contracted",
                        {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                app.subscription?.let { StatusChip(it.status, statusText(it.status)) }
                                if (app.launchable) {
                                    Button(enabled = opening == null, onClick = {
                                        opening = app.appKey; message = null
                                        scope.launch {
                                            when (val r = container.customer.launch(app.appKey)) {
                                                is ApiResult.Success -> uri.openUri(r.value.launchUrl)
                                                is ApiResult.Failure -> message = r.error.userMessage()
                                            }
                                            opening = null
                                        }
                                    }) { Text(if (opening == app.appKey) "Opening…" else "Open") }
                                } else {
                                    OutlinedButton(onClick = { onChoosePlan(app.appKey) }) { Text("Choose a plan") }
                                }
                            }
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun PlansScreen(container: AppContainer, preselected: String?, canManage: Boolean) {
    val apps = rememberLoader("plan-apps") { container.customer.apps() }
    var appKey by remember(preselected) { mutableStateOf(preselected) }
    val selected = appKey ?: apps.data?.firstOrNull()?.appKey
    val plans = rememberLoader(selected) { selected?.let { container.customer.plans(it) } }
    var choosing by remember { mutableStateOf<PublishedPlan?>(null) }
    var done by remember { mutableStateOf<String?>(null) }

    Screen("Plans", "Pick the plan for each app. Prices exclude taxes.") {
        done?.let { Text(it, color = MaterialTheme.colorScheme.primary) }
        StateBox(apps.loading, apps.error, apps.data?.isEmpty() == true, "No apps are available yet.", { apps.reload() }) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                apps.data?.forEach { a: TenantApp ->
                    if (a.appKey == selected) Button(onClick = { appKey = a.appKey }) { Text(a.name) } else OutlinedButton(onClick = { appKey = a.appKey }) { Text(a.name) }
                }
            }
        }
        StateBox(plans.loading, plans.error, plans.data?.items?.isEmpty() == true, "No published plans for this app.", { plans.reload() }) {
            plans.data?.items?.forEach { p ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(p.name, style = MaterialTheme.typography.titleMedium)
                        Text(priceText(p), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary)
                        p.grants?.forEach { g -> Text("• ${g.key}: ${g.intValue ?: g.boolValue ?: "—"}", style = MaterialTheme.typography.bodySmall) }
                        if (canManage) Button(onClick = { choosing = p }) { Text("Choose this plan") }
                    }
                }
            }
        }
    }

    choosing?.let { p ->
        ConfirmDialog("Confirm plan", "Contract “${p.name}” at ${priceText(p)}? It will appear on your next invoice.", "Contract", { choosing = null }) {
            container.customer.subscribe(p.appKey, p.versionId).also { if (it is ApiResult.Success) done = "Plan “${p.name}” contracted." }.errorOrNull()
        }
    }
}

@Composable
private fun BillingScreen(container: AppContainer, orgId: String, canManage: Boolean) {
    val uri = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    val invoices = rememberLoader(orgId) { container.customer.invoices(orgId) }
    val details = rememberLoader("profile-$orgId") { container.customer.billingProfile(orgId) }
    val documents = rememberLoader("tax-$orgId") { container.customer.taxDocuments(orgId) }
    var paying by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf(false) }
    var payAfterSaving by remember { mutableStateOf<Invoice?>(null) }

    fun pay(inv: Invoice) {
        paying = inv.id; message = null
        scope.launch {
            when (val r = container.customer.payInvoice(orgId, inv.id)) {
                is ApiResult.Success -> uri.openUri(r.value.checkoutUrl)
                is ApiResult.Failure -> message = r.error.userMessage()
            }
            paying = null
        }
    }

    Screen("Billing", "Pay securely on the payment provider’s page. Card data never touches this app.") {
        OutlinedButton(onClick = { invoices.reload(); documents.reload() }) { Text("Refresh") }
        message?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        details.data?.let { state ->
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Billing details", style = MaterialTheme.typography.titleSmall)
                    val p = state.profile
                    if (p == null) Text("We need them to issue your electronic invoice.", style = MaterialTheme.typography.bodySmall)
                    else { InfoRow("Name", p.legalName); InfoRow(idTypeLabel(p.idType), p.idNumber); InfoRow("Invoices to", p.email) }
                    if (canManage) OutlinedButton(onClick = { payAfterSaving = null; editing = true }) { Text(if (p == null) "Add details" else "Edit") }
                }
            }
        }
        StateBox(invoices.loading, invoices.error, invoices.data?.items?.isEmpty() == true, "No invoices yet.", { invoices.reload() }) {
            invoices.data?.items?.forEach { inv: Invoice ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        GlassRow(inv.period, money(inv.totalMinor, inv.currency), { StatusChip(inv.status, invoiceStatus(inv.status)) })
                        inv.lines.forEach { l -> InfoRow(l.description, money(l.amountMinor, inv.currency)) }
                        documents.data?.firstOrNull { it.invoiceId == inv.id }?.let { InfoRow("Electronic invoice", taxDocumentStatus(it)) }
                        if (canManage && inv.status == "ISSUED") {
                            Button(enabled = paying == null, onClick = {
                                val state = details.data
                                if (state != null && state.required && state.profile == null) { payAfterSaving = inv; editing = true } else pay(inv)
                            }) { Text(if (paying == inv.id) "Preparing…" else "Pay now") }
                        }
                    }
                }
            }
        }
    }
    if (editing) BillingDetailsDialog(details.data?.profile, { editing = false }) { profile ->
        when (val r = container.customer.saveBillingProfile(orgId, profile)) {
            is ApiResult.Success -> { details.reload(); documents.reload(); payAfterSaving?.let { pay(it) }; payAfterSaving = null; null }
            is ApiResult.Failure -> billingDetailsError(r.error.message) ?: r.error.userMessage()
        }
    }
}

@Composable
private fun BillingDetailsDialog(current: BillingProfile?, onDismiss: () -> Unit, save: suspend (BillingProfile) -> String?) {
    var idType by remember { mutableStateOf(current?.idType ?: "RUC") }
    var idNumber by remember { mutableStateOf(current?.idNumber.orEmpty()) }
    var name by remember { mutableStateOf(current?.legalName.orEmpty()) }
    var address by remember { mutableStateOf(current?.address.orEmpty()) }
    var email by remember { mutableStateOf(current?.email.orEmpty()) }
    FormDialog("Billing details", "Save", idNumber.isNotBlank() && name.isNotBlank() && address.isNotBlank() && email.contains('@'), onDismiss,
        { save(BillingProfile(idType, idNumber.trim(), name.trim(), address.trim(), email.trim())) }) {
        ID_TYPES.forEach { type ->
            Row(Modifier.fillMaxWidth().selectable(idType == type, role = Role.RadioButton) { idType = type }, verticalAlignment = Alignment.CenterVertically) {
                RadioButton(idType == type, onClick = null)
                Text(idTypeLabel(type), Modifier.padding(8.dp))
            }
        }
        OutlinedTextField(idNumber, { idNumber = it }, label = { Text("ID number") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(name, { name = it }, label = { Text("Name or company") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(address, { address = it }, label = { Text("Address") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(email, { email = it }, label = { Text("Email for invoices") }, singleLine = true, modifier = Modifier.fillMaxWidth())
    }
}

private val ID_TYPES = listOf("RUC", "CEDULA", "PASSPORT", "FOREIGN_ID")

private fun idTypeLabel(type: String) = when (type) { "RUC" -> "RUC"; "CEDULA" -> "Cédula"; "PASSPORT" -> "Passport"; else -> "Foreign ID" }

private fun billingDetailsError(code: String): String? = when (code) {
    "tax_id_invalid" -> "Check the ID number: it does not match the selected type."
    "legal_name_invalid" -> "Check the name."
    "address_invalid" -> "Check the address."
    "email_invalid" -> "Check the email."
    else -> null
}

private fun taxDocumentStatus(d: TaxDocument) = when {
    d.needsProfile -> "Waiting for your billing details"
    d.status == "AUTHORIZED" -> d.sentTo?.let { "Sent to $it" } ?: "Issued"
    d.status == "REJECTED" -> "Under review"
    d.status == "CANCELLED" || d.status == "VOID_REQUIRED" || d.status == "VOIDED" -> "Cancelled"
    else -> "In progress"
}

@Composable
private fun TeamScreen(container: AppContainer, canManage: Boolean) {
    val members = rememberLoader("members") { container.customer.members() }
    var inviting by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }

    Screen("Team", "People who can sign in to your organization.") {
        if (canManage) Button(onClick = { email = ""; name = ""; inviting = true }) { Text("Invite a member") }
        StateBox(members.loading, members.error, members.data?.isEmpty() == true, "Just you for now.", { members.reload() }) {
            members.data?.forEach { m ->
                GlassCard(Modifier.fillMaxWidth()) {
                    GlassRow(m.displayName, "${m.email} · ${m.role.lowercase()}", {
                        StatusChip(if (m.invitationPending) "PENDING" else if (m.enabled) "ACTIVE" else "SUSPENDED", if (m.invitationPending) "Invited" else if (m.enabled) "Active" else "Disabled")
                    })
                }
            }
        }
    }

    if (inviting) {
        FormDialog("Invite a member", "Send invitation", email.contains('@') && name.isNotBlank(), { inviting = false },
            { container.customer.invite(email, name).also { if (it is ApiResult.Success) members.reload() }.errorOrNull() }) {
            OutlinedTextField(name, { name = it }, label = { Text("Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun AccountScreen(user: SessionUser, container: AppContainer, appearance: String, onAppearance: (String) -> Unit, onSignOut: () -> Unit) {
    val profile = rememberLoader("me") { container.customer.me() }
    var changing by remember { mutableStateOf(false) }
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }

    Screen("Account", "Your profile and security.") {
        StateBox(profile.loading, profile.error, false, "", { profile.reload() }) {
            profile.data?.let { p ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        InfoRow("Name", p.displayName); InfoRow("Email", p.email); InfoRow("Organization", p.organizationName); InfoRow("Role", p.role.lowercase())
                        InfoRow("Email verified", if (p.emailVerified) "Yes" else "No")
                    }
                }
            }
        }
        SectionTitle("Security")
        GlassCard(Modifier.fillMaxWidth()) {
            GlassRow("Password", "Use at least 12 characters.", { OutlinedButton(onClick = { current = ""; next = ""; changing = true }) { Text("Change") } })
        }
        SectionTitle("Appearance")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("system" to "System", "light" to "Light", "dark" to "Dark").forEach { (v, label) ->
                if (appearance == v) Button(onClick = { onAppearance(v) }) { Text(label) } else OutlinedButton(onClick = { onAppearance(v) }) { Text(label) }
            }
        }
        SectionTitle("Session")
        OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) { Text("Sign out", color = MaterialTheme.colorScheme.error) }
        Text(user.username, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }

    if (changing) {
        FormDialog("Change password", "Change", current.isNotEmpty() && next.length >= 12, { changing = false },
            { container.customer.changePassword(current, next).errorOrNull() }) {
            OutlinedTextField(current, { current = it }, label = { Text("Current password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(next, { next = it }, label = { Text("New password (12+ characters)") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
        }
    }
}

private fun priceText(p: PublishedPlan): String {
    val base = if (p.price.amountMinor == 0L) "Free" else money(p.price.amountMinor, p.price.currency)
    return when (p.price.chargeType) {
        "RECURRING" -> "$base / ${(p.price.period ?: "month").lowercase()}"
        else -> base
    }
}

private fun statusText(s: String) = when (s) {
    "ACTIVE" -> "Active"; "TRIAL" -> "Trial"; "SUSPENDED" -> "Suspended"; "PAST_DUE" -> "Past due"; "CANCELED" -> "Canceled"; else -> s
}

private fun invoiceStatus(s: String) = when (s) {
    "ISSUED" -> "Due"; "PAID" -> "Paid"; "VOID" -> "Void"; "DRAFT" -> "Draft"; else -> s
}
