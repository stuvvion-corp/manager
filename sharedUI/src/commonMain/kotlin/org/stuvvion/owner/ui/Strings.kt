package org.stuvvion.manager.ui

/**
 * User-facing texts of the sign-in and customer-portal screens. English is the base language; add a locale by
 * providing another [AppStrings] and selecting it in [currentStrings]. (The earlier operator screens still carry
 * Spanish literals and are migrated module by module.)
 */
interface AppStrings {
    val brand: String
    val adminTitle: String
    val customerTitle: String
    val adminSubtitle: String
    val customerSubtitle: String
    val email: String
    val password: String
    val signIn: String
    val signingIn: String
    val forgotPassword: String
    val createAccount: String
    val haveAccount: String
    val backToSignIn: String
    val administrators: String
    val customers: String
    val forgotTitle: String
    val forgotHint: String
    val forgotSent: String
    val sendLink: String
    val resetTitle: String
    val resetToken: String
    val newPassword: String
    val resetDone: String
    val resetAction: String
    val registerTitle: String
    val organizationName: String
    val yourName: String
    val acceptTerms: String
    val registerAction: String
    val registerDone: String
    val verifyTitle: String
    val verifyHint: String
    val verifyAction: String
    val verifyDone: String
    val resend: String
    val resendDone: String
    val mfaTitle: String
    val mfaHint: String
    val mfaCode: String
    val mfaRecoveryCode: String
    val mfaUseRecovery: String
    val mfaUseApp: String
    val mfaVerify: String
    val signOut: String
    val retry: String
    val passwordRules: String
}

object EnglishStrings : AppStrings {
    override val brand = "STUVVION"
    override val adminTitle = "Platform console"
    override val customerTitle = "Your account"
    override val adminSubtitle = "Authorized platform staff only."
    override val customerSubtitle = "Manage your plans, apps and invoices."
    override val email = "Email"
    override val password = "Password"
    override val signIn = "Sign in"
    override val signingIn = "Signing in…"
    override val forgotPassword = "Forgot your password?"
    override val createAccount = "Create an account"
    override val haveAccount = "I already have an account"
    override val backToSignIn = "Back to sign in"
    override val administrators = "Staff"
    override val customers = "Customer"
    override val forgotTitle = "Reset your password"
    override val forgotHint = "Enter your email. If the account exists, we will send you a reset link."
    override val forgotSent = "If the account exists, a reset link is on its way. Paste the code from the email below."
    override val sendLink = "Send reset link"
    override val resetTitle = "Choose a new password"
    override val resetToken = "Code from the email"
    override val newPassword = "New password"
    override val resetDone = "Your password was changed. Sign in with the new one."
    override val resetAction = "Change password"
    override val registerTitle = "Create your account"
    override val organizationName = "Organization name"
    override val yourName = "Your name"
    override val acceptTerms = "I accept the terms and the privacy notice"
    override val registerAction = "Create account"
    override val registerDone = "Account created. Check your email to verify it, then sign in."
    override val verifyTitle = "Verify your email"
    override val verifyHint = "Paste the verification code we sent you."
    override val verifyAction = "Verify"
    override val verifyDone = "Email verified. You can sign in now."
    override val resend = "Resend the email"
    override val resendDone = "If the account needs verification, a new email is on its way."
    override val mfaTitle = "Two-step verification"
    override val mfaHint = "Enter the 6-digit code from your authenticator app."
    override val mfaCode = "Code"
    override val mfaRecoveryCode = "Recovery code"
    override val mfaUseRecovery = "Use a recovery code"
    override val mfaUseApp = "Use the authenticator app"
    override val mfaVerify = "Verify"
    override val signOut = "Sign out"
    override val retry = "Retry"
    override val passwordRules = "At least 12 characters; avoid common passwords."
}

/** Current language. Only English ships today; selection by system locale is added with the first translation. */
fun currentStrings(): AppStrings = EnglishStrings
