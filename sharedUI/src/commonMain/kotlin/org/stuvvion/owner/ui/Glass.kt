package org.stuvvion.manager.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Liquid Glass (guía iOS/iPadOS 27) en Compose: superficies translúcidas con degradado, borde de luz especular
 * y radios grandes sobre un fondo con orbes. Compose no ofrece blur de fondo multiplataforma; el efecto se logra
 * con capas translúcidas sobre el fondo ambiente.
 */
val LocalGlassDark = compositionLocalOf { false }


private val Violet = Color(0xFF7C6CF0)
private val VioletDark = Color(0xFFA99BFF)

private fun light(): ColorScheme = lightColorScheme(
    primary = Violet, onPrimary = Color.White, primaryContainer = Color(0x1F7C6CF0), onPrimaryContainer = Color(0xFF3B2FA0),
    secondary = Color(0xFF5B5675), background = Color(0xFFF4F1FB), onBackground = Color(0xFF1C1830),
    surface = Color.Transparent, onSurface = Color(0xFF1C1830), surfaceVariant = Color(0x14000000), onSurfaceVariant = Color(0xFF5B5675),
    error = Color(0xFFD83A3A), outline = Color(0x22000000), outlineVariant = Color(0x14000000),
    surfaceContainer = Color(0xF2FFFFFF), surfaceContainerHigh = Color(0xF7FFFFFF), surfaceContainerHighest = Color(0xFFFFFFFF),
)

private fun dark(): ColorScheme = darkColorScheme(
    primary = VioletDark, onPrimary = Color(0xFF1B1550), primaryContainer = Color(0x33A99BFF), onPrimaryContainer = Color(0xFFE4DFFF),
    secondary = Color(0xFFB9B3D6), background = Color(0xFF14111F), onBackground = Color(0xFFF3F0FF),
    surface = Color.Transparent, onSurface = Color(0xFFF3F0FF), surfaceVariant = Color(0x1AFFFFFF), onSurfaceVariant = Color(0xFFB9B3D6),
    error = Color(0xFFFF8A8A), outline = Color(0x33FFFFFF), outlineVariant = Color(0x1FFFFFFF),
    surfaceContainer = Color(0xF21F1B30), surfaceContainerHigh = Color(0xF72A2540), surfaceContainerHighest = Color(0xFF2F2A4A),
)

/** `appearance`: "system" | "light" | "dark". */
@Composable
fun GlassTheme(appearance: String = "system", content: @Composable () -> Unit) {
    val dark = when (appearance) { "dark" -> true; "light" -> false; else -> isSystemInDarkTheme() }
    val shapes = Shapes(
        extraSmall = RoundedCornerShape(10.dp), small = RoundedCornerShape(14.dp), medium = RoundedCornerShape(20.dp),
        large = RoundedCornerShape(28.dp), extraLarge = RoundedCornerShape(36.dp),
    )
    CompositionLocalProvider(LocalGlassDark provides dark) {
        MaterialTheme(colorScheme = if (dark) dark() else light(), shapes = shapes, content = content)
    }
}

/** Fondo ambiente: son las orbes que el cristal "refracta". */
@Composable
fun AmbientBackground(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val dark = LocalGlassDark.current
    val base = MaterialTheme.colorScheme.background
    val o1 = if (dark) Color(0x80632FD0) else Color(0xB3C9B2FF)
    val o2 = if (dark) Color(0x70C23A5A) else Color(0xA6FFB8B0)
    val o3 = if (dark) Color(0x6020808A) else Color(0x99A6F0E4)
    Box(
        modifier.fillMaxSize().background(base).drawBehind {
            val w = size.width; val h = size.height
            drawCircle(Brush.radialGradient(listOf(o1, Color.Transparent), Offset(w * 0.1f, h * 0.05f), w * 0.9f), w * 0.9f, Offset(w * 0.1f, h * 0.05f))
            drawCircle(Brush.radialGradient(listOf(o2, Color.Transparent), Offset(w * 0.95f, h * 0.45f), w * 0.8f), w * 0.8f, Offset(w * 0.95f, h * 0.45f))
            drawCircle(Brush.radialGradient(listOf(o3, Color.Transparent), Offset(w * 0.4f, h * 0.98f), w * 0.9f), w * 0.9f, Offset(w * 0.4f, h * 0.98f))
        },
    ) { content() }
}

private fun glassFill(dark: Boolean) = Brush.linearGradient(
    if (dark) listOf(Color(0x24FFFFFF), Color(0x0DFFFFFF)) else listOf(Color(0xB8FFFFFF), Color(0x73FFFFFF)),
)
private fun glassStroke(dark: Boolean) = Brush.linearGradient(
    if (dark) listOf(Color(0x47FFFFFF), Color(0x0FFFFFFF), Color(0x33FFFFFF)) else listOf(Color(0xF2FFFFFF), Color(0x40FFFFFF), Color(0xE6FFFFFF)),
)

/** Superficie de cristal. Sustituye a `Card`: el contenido aporta su propio padding. */
@Composable
fun GlassCard(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(28.dp), content: @Composable ColumnScope.() -> Unit) {
    val dark = LocalGlassDark.current
    Column(
        modifier.clip(shape).background(glassFill(dark)).border(1.dp, glassStroke(dark), shape),
        content = content,
    )
}

@Composable
fun GlassPill(modifier: Modifier = Modifier, selected: Boolean = false, onClick: (() -> Unit)? = null, content: @Composable () -> Unit) {
    val dark = LocalGlassDark.current
    val shape = CircleShape
    val bg = if (selected) Modifier.background(if (dark) Color(0x40FFFFFF) else Color(0xE6FFFFFF), shape) else Modifier
    val click = if (onClick != null) Modifier.clickable(remember { MutableInteractionSource() }, null) { onClick() } else Modifier
    Box(modifier.clip(shape).then(bg).then(click), contentAlignment = Alignment.Center) { content() }
}

class TabItem(val key: String, val label: String, val glyph: String)

/** Barra flotante inferior de cristal con selector "gota" (como en las capturas de referencia). */
@Composable
fun GlassTabBar(items: List<TabItem>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    val dark = LocalGlassDark.current
    val shape = RoundedCornerShape(36.dp)
    Row(
        modifier.clip(shape).background(if (dark) Color(0xCC1F1B30) else Color(0xD9FFFFFF)).background(glassFill(dark))
            .border(1.dp, glassStroke(dark), shape).padding(6.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        items.forEach { t ->
            val on = t.key == selected
            GlassPill(Modifier.weight(1f), selected = on, onClick = { onSelect(t.key) }) {
                Column(Modifier.padding(vertical = 8.dp, horizontal = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(t.glyph, fontSize = 18.sp, color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(t.label, fontSize = 11.sp, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (on) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

private fun toneOf(v: String): Color = when (v) {
    "ACTIVE", "PUBLISHED", "PAID", "APPROVED", "RESOLVED", "SUCCESS", "SUCCEEDED" -> Color(0xFF2E9E6B)
    "SUSPENDED", "VOID", "REJECTED", "OPEN", "SEV1", "SEV2", "FAILURE", "FAILED", "REVOKED" -> Color(0xFFD83A3A)
    "TRIAL", "PAST_DUE", "ISSUED", "PENDING", "ACK", "INVESTIGATING", "SEV3", "REQUESTED", "PENDING_PAYMENT", "MANUAL_REQUIRED" -> Color(0xFFD08A00)
    else -> Color(0xFF7A7690)
}

/** Etiqueta de estado con tono semántico. */
@Composable
fun StatusChip(value: String, label: String = statusLabel(value)) {
    val c = toneOf(value)
    Box(Modifier.clip(CircleShape).background(c.copy(alpha = 0.16f)).padding(horizontal = 10.dp, vertical = 3.dp)) {
        Text(label, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = c)
    }
}

/** Encabezado de sección dentro de una pantalla. */
@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier.padding(top = 8.dp), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
}

/** Fila clave/valor ancho completo dentro de una GlassCard. */
@Composable
fun GlassRow(title: String, subtitle: String? = null, trailing: @Composable () -> Unit = {}, onClick: (() -> Unit)? = null) {
    val click = if (onClick != null) Modifier.clickable { onClick() } else Modifier
    Row(Modifier.fillMaxWidth().then(click).padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        trailing()
    }
}
