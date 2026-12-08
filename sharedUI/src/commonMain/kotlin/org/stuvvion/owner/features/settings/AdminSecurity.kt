package org.stuvvion.manager.features.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.features.account.RecoveryCodes
import org.stuvvion.manager.features.account.TwoFactorSetup
import org.stuvvion.manager.ui.ConfirmDialog
import org.stuvvion.manager.ui.FormDialog
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.GlassRow
import org.stuvvion.manager.ui.InfoRow
import org.stuvvion.manager.ui.SectionTitle
import org.stuvvion.manager.ui.StateBox
import org.stuvvion.manager.ui.dateTime
import org.stuvvion.manager.ui.errorOrNull
import org.stuvvion.manager.ui.rememberLoader

/** Administrator self-service: password, TOTP two-step verification, recovery codes and active sessions. */
@Composable
fun AdminSecuritySection(container: AppContainer) {
    val account = rememberLoader("account") { container.account.overview() }
    val sessions = rememberLoader("sessions") { container.account.sessions() }
    var dialog by remember { mutableStateOf<String?>(null) }
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    var setup by remember { mutableStateOf<TwoFactorSetup?>(null) }
    var code by remember { mutableStateOf("") }
    var codes by remember { mutableStateOf<RecoveryCodes?>(null) }
    var revoking by remember { mutableStateOf<String?>(null) }
    var logoutOthers by remember { mutableStateOf(false) }

    fun close() { dialog = null; current = ""; next = ""; code = ""; setup = null }

    SectionTitle("Account")
    StateBox(account.loading, account.error, false, "", { account.reload() }) {
        account.data?.let { a ->
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    InfoRow("Name", a.displayName); InfoRow("Email", a.email)
                    InfoRow("Roles", a.roles.joinToString(", ") { it.removePrefix("platform-") }.ifEmpty { "None" })
                }
            }
        }
    }

    SectionTitle("Security")
    GlassCard(Modifier.fillMaxWidth()) {
        GlassRow("Password", "At least 12 characters.", { OutlinedButton(onClick = { dialog = "password" }) { Text("Change") } })
        val on = account.data?.twoFactorEnabled == true
        GlassRow(
            "Two-step verification", if (on) "On · ${account.data?.recoveryCodesRemaining ?: 0} recovery codes left" else "Off. Recommended for every administrator.",
            {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (on) {
                        OutlinedButton(onClick = { dialog = "codes" }) { Text("New codes") }
                        OutlinedButton(onClick = { dialog = "disable" }) { Text("Turn off") }
                    } else Button(onClick = { dialog = "enable" }) { Text("Turn on") }
                }
            },
        )
    }

    SectionTitle("Active sessions")
    OutlinedButton(onClick = { logoutOthers = true }) { Text("Sign out everywhere else") }
    StateBox(sessions.loading, sessions.error, sessions.data?.isEmpty() == true, "No sessions.", { sessions.reload() }) {
        sessions.data?.forEach { s ->
            GlassCard(Modifier.fillMaxWidth()) {
                GlassRow(
                    if (s.current) "This device" else (s.userAgent?.take(40) ?: "Unknown device"), "${s.ip ?: "—"} · last used ${dateTime(s.lastUsedAt)}",
                    { if (!s.current) OutlinedButton(onClick = { revoking = s.id }) { Text("Revoke") } },
                )
            }
        }
    }

    when (dialog) {
        "password" -> FormDialog("Change password", "Change", current.isNotEmpty() && next.length >= 12, { close() },
            { container.account.changePassword(current, next).errorOrNull() }) {
            PasswordField("Current password", current) { current = it }
            PasswordField("New password (12+ characters)", next) { next = it }
        }
        "enable" -> if (setup == null) {
            FormDialog("Turn on two-step verification", "Continue", current.isNotEmpty(), { close() },
                { when (val r = container.account.beginTwoFactor(current)) { is ApiResult.Success -> { setup = r.value; null }; is ApiResult.Failure -> r.errorOrNull() } }) {
                Text("Confirm your password to start.")
                PasswordField("Password", current) { current = it }
            }
        } else {
            FormDialog("Scan or copy the key", "Confirm", code.length >= 6, { close(); account.reload() },
                { when (val r = container.account.confirmTwoFactor(code)) { is ApiResult.Success -> { codes = r.value; account.reload(); null }; is ApiResult.Failure -> r.errorOrNull() } }) {
                Text("Add this key to your authenticator app, then enter the 6-digit code.")
                Text(setup?.secret.orEmpty(), style = MaterialTheme.typography.titleMedium)
                Text(setup?.otpauthUri.orEmpty(), style = MaterialTheme.typography.labelSmall)
                OutlinedTextField(code, { code = it.filter(Char::isDigit).take(6) }, label = { Text("Code") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        }
        "disable" -> FormDialog("Turn off two-step verification", "Turn off", current.isNotEmpty(), { close() },
            { container.account.disableTwoFactor(current).also { if (it is ApiResult.Success) account.reload() }.errorOrNull() }) {
            Text("Confirm your password.")
            PasswordField("Password", current) { current = it }
        }
        "codes" -> FormDialog("Generate new recovery codes", "Generate", current.isNotEmpty(), { close() },
            { when (val r = container.account.regenerateRecoveryCodes(current)) { is ApiResult.Success -> { codes = r.value; account.reload(); null }; is ApiResult.Failure -> r.errorOrNull() } }) {
            Text("The old codes stop working. Confirm your password.")
            PasswordField("Password", current) { current = it }
        }
    }

    codes?.let { c ->
        ConfirmDialog("Save your recovery codes", c.recoveryCodes.joinToString("\n") + "\n\nThey are shown only once. Store them somewhere safe.", "I saved them", { codes = null; close() }) { null }
    }
    revoking?.let { id -> ConfirmDialog("Revoke session", "That device will be signed out.", "Revoke", { revoking = null }, { container.account.revokeSession(id).also { if (it is ApiResult.Success) sessions.reload() }.errorOrNull() }) }
    if (logoutOthers) ConfirmDialog("Sign out everywhere else", "All other devices will be signed out.", "Sign out", { logoutOthers = false }, { container.account.logoutOthers().also { if (it is ApiResult.Success) sessions.reload() }.errorOrNull() })
}

@Composable
private fun PasswordField(label: String, value: String, onChange: (String) -> Unit) {
    OutlinedTextField(value, onChange, label = { Text(label) }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
}
