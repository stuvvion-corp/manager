package org.stuvvion.manager.features.organizations

import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import org.stuvvion.manager.core.http.ApiResult
import org.stuvvion.manager.core.http.callApi
import org.stuvvion.manager.features.platform.Page

/**
 * Endpoints (OrganizationController): GET/POST /api/v1/organizations, GET /{id}, PATCH /{id}/status.
 * Scopes: organizations:read / organizations:write (los valida el backend).
 */
class OrganizationsRepository(private val client: HttpClient) {

    suspend fun list(status: OrganizationStatus? = null, cursor: String? = null, limit: Int = 50): ApiResult<Page<Organization>> =
        client.callApi {
            get("api/v1/organizations") {
                if (status != null && status != OrganizationStatus.UNKNOWN) parameter("status", status.name)
                if (cursor != null) parameter("cursor", cursor)
                parameter("limit", limit)
            }
        }

    suspend fun get(id: String): ApiResult<Organization> = client.callApi { get("api/v1/organizations/$id") }

    suspend fun create(slug: String, name: String): ApiResult<Organization> = client.callApi {
        post("api/v1/organizations") {
            contentType(ContentType.Application.Json)
            setBody(CreateOrganizationRequest(slug.trim(), name.trim()))
        }
    }

    suspend fun changeStatus(id: String, status: OrganizationStatus, expectedVersion: Long): ApiResult<Organization> =
        client.callApi {
            patch("api/v1/organizations/$id/status") {
                contentType(ContentType.Application.Json)
                setBody(ChangeStatusRequest(status, expectedVersion))
            }
        }
}
