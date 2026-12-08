package org.stuvvion.manager.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.stuvvion.manager.core.auth.AuthException
import org.stuvvion.manager.core.auth.Portal
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.currentStrings

private enum class Mode { LOGIN, FORGOT, RESET, REGISTER, VERIFY }

/**
 * Sign-in flow against Management's own identity endpoints (the only identity service).
 * Staff and customers use the same app; the toggle selects the realm. Passwords are never logged or stored.
 */
@Composable
fun AuthFlow(container: AppContainer, initialMessage: String?) {
    val t = currentStrings()
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf(Mode.LOGIN) }
    var portal by remember { mutableStateOf(Portal.CUSTOMER) }
    var info by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf(initialMessage) }
    var busy by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var token by remember { mutableStateOf("") }
    var orgName by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var terms by remember { mutableStateOf(false) }

    fun go(next: Mode) { mode = next; error = null; info = null; password = ""; token = "" }

    /** Runs a public account call; the backend answers generically, so only transport/validation errors are shown. */
    fun call(onOk: () -> Unit, block: suspend () -> Unit) {
        if (busy) return
        busy = true; error = null; info = null
        scope.launch {
            try { block(); onOk() }
            catch (e: CancellationException) { throw e }
            catch (e: AuthException) { error = when { e.status == 0 -> "Cannot reach the server. Check your connection."; e.isRateLimited -> "Too many attempts. Wait a moment and try again."; else -> e.message } }
            catch (e: Exception) { error = "Something went wrong. Try again." }
            busy = false
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(8.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        GlassCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(t.brand, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                when (mode) {
                    Mode.LOGIN -> {
                        Text(if (portal == Portal.ADMIN) t.adminTitle else t.customerTitle, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
                        Text(if (portal == Portal.ADMIN) t.adminSubtitle else t.customerSubtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = portal == Portal.CUSTOMER, onClick = { portal = Portal.CUSTOMER }, label = { Text(t.customers) })
                            FilterChip(selected = portal == Portal.ADMIN, onClick = { portal = Portal.ADMIN }, label = { Text(t.administrators) })
                        }
                    }
                    Mode.FORGOT -> Text(t.forgotTitle, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
                    Mode.RESET -> Text(t.resetTitle, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
                    Mode.REGISTER -> Text(t.registerTitle, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
                    Mode.VERIFY -> Text(t.verifyTitle, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
                }
                info?.let { Text(it, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyMedium) }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }

                when (mode) {
                    Mode.LOGIN -> {
                        Field(t.email, email, { email = it }, KeyboardType.Email)
                        Field(t.password, password, { password = it }, KeyboardType.Password, secret = true)
                        Spacer(Modifier.height(4.dp))
                        Button(
                            onClick = { error = null; scope.launch { container.session.signIn(portal, email, password); password = "" } },
                            enabled = email.isNotBlank() && password.isNotEmpty(),
                            modifier = Modifier.fillMaxWidth().height(52.dp), shape = CircleShape,
                        ) { Text(t.signIn) }
                        TextButton(onClick = { go(Mode.FORGOT) }) { Text(t.forgotPassword) }
                        if (portal == Portal.CUSTOMER) {
                            TextButton(onClick = { go(Mode.REGISTER) }) { Text(t.createAccount) }
                        }
                    }
                    Mode.FORGOT -> {
                        Text(t.forgotHint, style = MaterialTheme.typography.bodyMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = portal == Portal.CUSTOMER, onClick = { portal = Portal.CUSTOMER }, label = { Text(t.customers) })
                            FilterChip(selected = portal == Portal.ADMIN, onClick = { portal = Portal.ADMIN }, label = { Text(t.administrators) })
                        }
                        Field(t.email, email, { email = it }, KeyboardType.Email)
                        Button(
                            onClick = { call({ info = t.forgotSent; mode = Mode.RESET }) { container.auth.forgotPassword(portal, email) } },
                            enabled = email.isNotBlank() && !busy, modifier = Modifier.fillMaxWidth().height(48.dp), shape = CircleShape,
                        ) { Text(t.sendLink) }
                        TextButton(onClick = { go(Mode.RESET) }) { Text(t.resetAction) }
                        TextButton(onClick = { go(Mode.LOGIN) }) { Text(t.backToSignIn) }
                    }
                    Mode.RESET -> {
                        Field(t.resetToken, token, { token = it }, KeyboardType.Text)
                        Field(t.newPassword, password, { password = it }, KeyboardType.Password, secret = true)
                        Text(t.passwordRules, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Button(
                            onClick = { call({ go(Mode.LOGIN); info = t.resetDone }) { container.auth.resetPassword(portal, token, password) } },
                            enabled = token.isNotBlank() && password.length >= 12 && !busy, modifier = Modifier.fillMaxWidth().height(48.dp), shape = CircleShape,
                        ) { Text(t.resetAction) }
                        TextButton(onClick = { go(Mode.LOGIN) }) { Text(t.backToSignIn) }
                    }
                    Mode.REGISTER -> {
                        Field(t.organizationName, orgName, { orgName = it }, KeyboardType.Text)
                        Field(t.yourName, name, { name = it }, KeyboardType.Text)
                        Field(t.email, email, { email = it }, KeyboardType.Email)
                        Field(t.password, password, { password = it }, KeyboardType.Password, secret = true)
                        Text(t.passwordRules, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = terms, onCheckedChange = { terms = it })
                            Text(t.acceptTerms, style = MaterialTheme.typography.bodySmall)
                        }
                        Button(
                            onClick = { call({ go(Mode.VERIFY); info = t.registerDone }) { container.auth.register(orgName, name, email, password, terms) } },
                            enabled = orgName.isNotBlank() && name.isNotBlank() && email.isNotBlank() && password.length >= 12 && terms && !busy,
                            modifier = Modifier.fillMaxWidth().height(48.dp), shape = CircleShape,
                        ) { Text(t.registerAction) }
                        TextButton(onClick = { go(Mode.LOGIN) }) { Text(t.haveAccount) }
                    }
                    Mode.VERIFY -> {
                        Text(t.verifyHint, style = MaterialTheme.typography.bodyMedium)
                        Field(t.verifyTitle, token, { token = it }, KeyboardType.Text)
                        Button(
                            onClick = { call({ go(Mode.LOGIN); info = t.verifyDone }) { container.auth.verifyEmail(token) } },
                            enabled = token.isNotBlank() && !busy, modifier = Modifier.fillMaxWidth().height(48.dp), shape = CircleShape,
                        ) { Text(t.verifyAction) }
                        Field(t.email, email, { email = it }, KeyboardType.Email)
                        TextButton(
                            onClick = { call({ info = t.resendDone }) { container.auth.resendVerification(email) } },
                            enabled = email.isNotBlank() && !busy,
                        ) { Text(t.resend) }
                        TextButton(onClick = { go(Mode.LOGIN) }) { Text(t.backToSignIn) }
                    }
                }
            }
        }
    }
}

/** Second step for administrators with TOTP enabled. */
@Composable
fun MfaScreen(container: AppContainer, message: String?) {
    val t = currentStrings()
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf("") }
    var recovery by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().padding(8.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        GlassCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(t.mfaTitle, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
                Text(if (recovery) t.mfaRecoveryCode else t.mfaHint, style = MaterialTheme.typography.bodyMedium)
                message?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
                Field(if (recovery) t.mfaRecoveryCode else t.mfaCode, code, { code = it.take(20) }, if (recovery) KeyboardType.Text else KeyboardType.NumberPassword)
                Button(
                    onClick = { scope.launch { container.session.submitTwoFactor(code, recovery); code = "" } },
                    enabled = code.isNotBlank(), modifier = Modifier.fillMaxWidth().height(52.dp), shape = CircleShape,
                ) { Text(t.mfaVerify) }
                TextButton(onClick = { recovery = !recovery; code = "" }) { Text(if (recovery) t.mfaUseApp else t.mfaUseRecovery) }
                TextButton(onClick = { container.session.cancelTwoFactor() }) { Text(t.backToSignIn) }
            }
        }
    }
}

@Composable
private fun Field(label: String, value: String, onChange: (String) -> Unit, type: KeyboardType, secret: Boolean = false) {
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) }, singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = type),
        visualTransformation = if (secret) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        modifier = Modifier.fillMaxWidth(),
    )
}

