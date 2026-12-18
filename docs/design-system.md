# STUVVION Surface · sistema de diseño web (v2.0)

Fuente única: `webApp/src/css/stuvvion-surface.css`. El mismo archivo, idéntico, vive en
`stuvgraph-app/webApp/src/css/`. Si se cambia en un repositorio, se copia al otro en el mismo PR o en uno hermano.

## Estilo
Referencia: paneles claros tipo "Stoqo" / "Store Inventory" (cristal suave).

| Capa | Token | Uso |
|---|---|---|
| Fondo | `--backdrop` | Degradado cálido difuso, fijo detrás de todo (`body::before`). Sin orbes ni imágenes. |
| Marco | `--frame`, `--frame-stroke`, `--frame-shadow` | Desde 768px, un panel blanco translúcido (radio 28px, margen 12px) contiene sidebar y contenido. |
| Tarjeta | `--surface`, `--surface-shadow` | `.glass`, `.glass-table` y `[data-slot=card]`: blanco casi opaco, borde de 1px, radio 18px. |
| Flotante | `--float`, `--float-shadow` | Header fijo al hacer scroll, menús, diálogos, hoja móvil. Único sitio con `backdrop-filter`. |
| Acción primaria | `--primary` | Grafito (claro) / blanco cálido (oscuro). |
| Marca | `--brand`, `--chart-*` | Terracota: gráficos, acentos, avisos. No para botones primarios. |

El modo claro es el predeterminado; el oscuro sigue disponible en Ajustes › Apariencia y en el selector del menú de usuario.

## Responsive
| Ancho | Comportamiento |
|---|---|
| < 768px | Sin marco. Sidebar como hoja lateral. Las acciones de página bajan a una segunda fila del header con scroll horizontal. Diálogos a casi pantalla completa. |
| 768–1023px | Marco visible; la sidebar arranca en modo icono. |
| ≥ 1024px | Marco + sidebar expandida. |

Reglas que evitan desbordes:
- `[data-slot=sidebar-inset]` y los hijos de `grid`/`flex` del contenido tienen `min-width: 0`.
- Las tablas hacen scroll horizontal dentro de su tarjeta (`[data-slot=table-container]`), nunca la página.
- Las celdas de acciones (`Actions`) pueden pasar a dos líneas antes de forzar scroll.

## Verificación
Capturas a 390, 820 y 1440px de todas las vistas de operación y del portal, sin elementos que sobresalgan del viewport
(script de comprobación: elementos con `getBoundingClientRect().right > innerWidth` fuera de un contenedor con scroll).
