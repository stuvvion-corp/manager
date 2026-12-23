package org.stuvvion.manager.ui

import org.stuvvion.manager.core.auth.SessionUser

/** Pistas de UI según roles (PlatformRoleScopes). El backend sigue siendo la autoridad. */
class Perms(user: SessionUser) {
    val roles = user.roles
    val admin = "platform-admin" in roles
    val canWrite = admin
    val canBilling = admin || "platform-billing" in user.roles
    val canAudit = admin || "platform-support" in user.roles
    val canReadPlatform = admin || canBilling || canAudit
    val canDecide = admin
    val canRequestApproval = admin || "platform-billing" in roles
    val canImpersonate = admin
    val canReadImpersonation = admin || "platform-support" in roles
    val canRefund = admin
    val canOperate = admin
}
