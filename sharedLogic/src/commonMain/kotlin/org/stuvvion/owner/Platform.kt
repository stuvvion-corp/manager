package org.stuvvion.manager

interface Platform {
    val name: String
}

expect fun getPlatform(): Platform