# Portada v7 · Una sola medida, «Tú decides» y animaciones

[UX/UI-Claude] 4-dic. **Solo diseño; falta aprobación de Mauricio.** Maqueta: `portada-anchos.html` (ES/EN, claro/oscuro). Capturas: `capturas/`.
Base: el prototipo aprobado (`landing-v7`) más las tarjetas de «El recorrido» de ES-441. La barra oscura superior es de la maqueta, no del producto.

## Regla de ancho (barra, héroe, secciones, cierre y pie)
`--gutter: clamp(16px, 4.17vw, 80px)` · `--w: min(1760px, 100% - 2 × gutter)`. Los fondos (escena del héroe y del cierre) siguen a sangre; el contenido se alinea en `--w`.
| Ventana | Margen | Contenido | Letra base | Rejillas |
|---|---|---|---|---|
| 1920 | 80 | 1760 | 19 px | recorrido 5, hoy 4, preguntas 2 |
| 1440 | 60 | 1320 | ~17,6 px | igual |
| 1366 | 57 | 1252 | ~17,3 px | igual |
| 1280 | 53 | 1173 | ~17 px | recorrido 5, preguntas 2, hoy 2 |
| 1024 | 43 | 939 | ~16 px | recorrido 2, demostración apilada |
| 768 | 32 | 704 | 16 px | recorrido 2, hoy 1–2 |
| 390 | 16 | ~358 | 16 px | todo a 1 columna, menú hamburguesa |
Párrafos limitados a ~62 caracteres. Hoy hay cuatro medidas distintas (todo el ancho, 1520, 1240 y pie).

## Altos (medidos; «héroe» incluye ~50 px de la barra de la maqueta)
Héroe: 1169 de 1200 · 970 de 960 (≈920 sin la barra) · 909 de 900 · 791 de 768 (≈740) · 809 de 800. Demostración en el paso 3 con respuesta: caja de 708 / 560 / 605 / 625 px a 1920×1200 / 1920×960 / 1440×900 / 1366×768. A 1024 y menos va apilada y requiere desplazarse.

## «Tú decides»
Hoy: sin elegir, el clic en 3 deja en 2 (reproducido en vivo; `demoLogic.ts`). Propuesta: el paso 2 solo **sugiere**; el paso 3 abre siempre, ahí están «Sí / No» y el resultado; «Siguiente» se bloquea en el 3 hasta elegir. **Sin textos nuevos**: antes de elegir, el paso 3 usa el texto existente de «elige una respuesta».

## Animaciones
| Qué | Prototipo aprobado | En vivo | Propuesta |
|---|---|---|---|
| «Sí» en la demostración | cambia la luz, animado | cambia **de golpe** (`AmanecerScene paused`) | la montaña **sube** y amanece (~2 s) |
| Línea del recorrido | se dibuja al entrar | fija (`Journey.tsx`) | se dibuja una vez |
| Hover | tarjetas de «Qué es» | no comprobado | elevación leve en tarjetas y filas, solo con puntero |
| Movimiento reducido | sin animación | — | sin animación: estado final directo |
La subida de la montaña es **nueva** (no estaba en el prototipo): en el producto es un parámetro más del motor (`engine.ts`). La demostración debe animar solo mientras cambia y detenerse después.

## Diferencias de la maqueta con lo publicado
La barra de la maqueta no trae «Crear cuenta»; el cierre dibuja la escena (en vivo es un degradado); el pie es el del prototipo. Si no se quieren esos cambios, se conserva lo publicado y se aplica solo la regla de ancho.

## Verificado
`node check.cjs`: 8 tamaños × ES/EN (16 escenas): mismo borde y ancho en barra, secciones, cierre y pie; sin desbordes; botones ≥ 44 px; axe sin violaciones (8 escenas ES); paso 3, «Sí» y panel funcionan; la montaña sube de forma progresiva; la línea se dibuja; con movimiento reducido no redibuja.

## No verificado
Solo Chromium; sin pantallas ni dispositivos reales, Safari, Firefox, lector de pantalla ni personas. Rendimiento de la animación sin medir con GPU. Tema oscuro no se recorrió en esta tanda. La respuesta «No» no se probó en esta maqueta. Comportamiento con textos editados más largos en Administración.
