package org.stuvvion.manager.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import org.stuvvion.manager.core.auth.Portal
import org.stuvvion.manager.core.auth.b64url
import org.stuvvion.manager.core.auth.parseSessionUser

class JwtClaimsTest {
    private fun jwt(payload: String) = "h.${b64url(payload.encodeToByteArray())}.s"

    @Test
    fun parsesAdministratorClaims() {
        val user = parseSessionUser(jwt("""{"sub":"u1","scope":"orgs:read plans:read","realm_access":{"roles":["platform-admin"]},"actor_type":"PLATFORM_USER"}"""))
        assertNotNull(user)
        assertEquals("u1", user.username)
        assertEquals(listOf("platform-admin"), user.roles)
        assertEquals(listOf("orgs:read", "plans:read"), user.scopes)
        assertEquals(Portal.ADMIN, user.portal)
        assertNull(user.organizationId)
    }

    @Test
    fun parsesCustomerClaims() {
        val user = parseSessionUser(jwt("""{"sub":"c1","actor_type":"TENANT_USER","org_id":"o1","role":"OWNER","scope":"tenant:profile"}"""), Portal.CUSTOMER)
        assertNotNull(user)
        assertEquals(Portal.CUSTOMER, user.portal)
        assertEquals("o1", user.organizationId)
        assertEquals("OWNER", user.organizationRole)
        assertEquals(emptyList(), user.roles)
    }

    @Test
    fun customerActorTypeWinsEvenIfPortalHintIsMissing() {
        val user = parseSessionUser(jwt("""{"sub":"c1","actor_type":"TENANT_USER","org_id":"o1","role":"MEMBER"}"""))
        assertEquals(Portal.CUSTOMER, user?.portal)
    }

    @Test
    fun malformedTokenYieldsNull() {
        assertNull(parseSessionUser("not-a-jwt"))
    }
}
