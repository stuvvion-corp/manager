package org.stuvvion.manager

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeContentPadding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.TextButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import org.stuvvion.manager.ui.AmbientBackground
import org.stuvvion.manager.ui.GlassCard
import org.stuvvion.manager.ui.GlassTheme
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.stuvvion.manager.auth.AuthFlow
import org.stuvvion.manager.auth.MfaScreen
import org.stuvvion.manager.core.auth.Portal
import org.stuvvion.manager.core.auth.SessionState
import org.stuvvion.manager.customer.CustomerNavigation
import org.stuvvion.manager.core.auth.SessionUser
import org.stuvvion.manager.di.AppContainer
import org.stuvvion.manager.navigation.AppNavigation

/** Compose UI (Android) with Liquid Glass. Session and rules live in sharedLogic; people sign in against Management itself. */
@Composable
fun App(container: AppContainer) {
    val session = container.session
    val scope = rememberCoroutineScope()
    val state by session.state.collectAsState()
    var appearance by remember { mutableStateOf("system") }

    LaunchedEffect(Unit) { session.start() }

    GlassTheme(appearance) {
        AmbientBackground {
            Surface(Modifier.fillMaxSize().safeContentPadding(), color = Color.Transparent, contentColor = MaterialTheme.colorScheme.onSurface) {
                when (val s = state) {
                    SessionState.Unknown, SessionState.SigningIn -> Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator()
                    }
                    is SessionState.SignedOut -> AuthFlow(container, s.message)
                    is SessionState.MfaRequired -> MfaScreen(container, s.message)
                    is SessionState.SignedIn ->
                        if (s.user.portal == Portal.CUSTOMER) CustomerNavigation(s.user, container, appearance, { appearance = it }) { scope.launch { container.signOut() } }
                        else AppNavigation(s.user, container, currentPeriod(), appearance, { appearance = it }) { scope.launch { container.signOut() } }
                }
            }
        }
    }
}

private fun currentPeriod(): String {
    val now = kotlin.time.Clock.System.now().toString() // 2026-11-18T...
    return now.take(7)
}
