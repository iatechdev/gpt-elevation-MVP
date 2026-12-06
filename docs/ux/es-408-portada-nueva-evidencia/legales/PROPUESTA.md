# Páginas legales con el estilo de la portada v7 · Propuesta

[UX/UI-Claude] **Solo propuesta; Mauricio aprueba antes de programar.** Maqueta: `paginas-legales.html` (barra superior de la maqueta: Página · Estado · Tema; ES/EN en la cabecera). Capturas: `capturas/`. Texto vigente: `texto-vigente.json`, leído de app.elevation-ia.com (solo lectura, 6-dic).

## Hoy (en producción)
Tipografía condensada en mayúsculas, caja de «Borrador sin revisión legal», 11 huecos entre corchetes con subrayado punteado, sin índice; ancho de lectura correcto pero sin jerarquía; el manifiesto es una línea y un botón. Cabecera y pie son los antiguos (el pie dice «Tú decides qué guardar.»).

## Qué propongo
- **Estructura de lectura:** columna de ~44 rem (≈ 70 caracteres), título Playfair grande, `h2` Playfair, texto a 1,06–1,12 rem con interlineado 1,75; viñetas con punto índigo. **Índice lateral fijo** en ≥ 1100 px, con la sección activa marcada; en pantallas menores, un **desplegable «En esta página»** sobre el texto.
- **Estado «borrador»:** una sola píldora ámbar «Borrador sin revisión legal · versión 2026-11-v2» (texto vigente), en lugar de la caja con borde.
- **Huecos:** cada `[POR COMPLETAR…]`, `[VERIFICAR…]` o `[POR REVISAR LEGAL…]` pasa a una **marca en línea** con su etiqueta en versalitas («Por completar», «Por verificar», «Por revisar legal») y el dato que falta; fondo ámbar con borde punteado (índigo para verificar, coral sólido para revisión legal), nunca solo color. Un **resumen plegable** bajo el título cuenta los pendientes (11 en privacidad: 8 · 2 · 1; 3 en términos) y cada línea lleva al hueco.
- **Estado «completo» (maqueta):** sin píldora ni resumen; el hueco se vuelve un campo discreto en cursiva (‹razón social›) para ver la página con texto final. Cuando Alejo y el abogado lo entreguen, el campo es texto normal.
- **Términos:** hoy es una lista de párrafos con negrita inicial; se presenta como secciones con `h2` (la negrita, sin el punto final) y su párrafo, para que entre en el índice.
- **Manifiesto sin publicar:** mismo diseño que una portada tranquila: título, «Aún no hay un manifiesto publicado.» en la voz serif, «Volver al inicio» y a la derecha el paisaje **antes del amanecer** (misma escena, sin sol ni sendero). No parece un error.
- **Cabecera y pie:** los de la portada v7 (píldora flotante, ES/EN, menú hamburguesa ≤ 900 px; pie con tres enlaces y «No es terapia, diagnóstico ni atención de urgencias.»).

## Componentes
| Reutilizados de v7 | Nuevos |
|---|---|
| tokens de color y tipografía, claro/noche, cabecera, pie, hamburguesa, botón fantasma, `details`, píldoras, escena (manifiesto) | `doc` (índice + artículo), `toc`/`tocm`, píldora de estado, resumen de pendientes, marca de hueco (`todo`) y campo (`slot`) |

## Textos nuevos (BORRADOR)
«En esta página / On this page», «Pendientes en este texto / Pending in this text», «Completo (maqueta)» (solo de la maqueta), «Paisaje al amanecer: aún no ha salido el sol / Landscape before dawn…» (alternativa de la imagen), «Por completar / To complete», «Por verificar / To verify», «Por revisar legal / For legal review». Todo lo demás es el texto vigente. De los huecos solo se muestra otra forma: el prefijo pasa a etiqueta y los corchetes se quitan; **no se inventa ni se cambia contenido legal**. El EN de los huecos es el de producción («[TO BE COMPLETED: …]»); mis etiquetas EN no tienen revisión nativa.

## Medido (`check.cjs`)
180 escenas: 8 tamaños (1920×1200, 1920×960, 1366×768, 1280×600, 1024×768, 768×1024, 390×844, 320×700) × 5 vistas (privacidad y términos en borrador y completo, manifiesto) × ES/EN × claro/noche, más letra grande (22 px) a 1366 y 390: **0 fallos** de axe (contraste real: los fondos son lisos), desbordes, objetivos táctiles ≥ 44 px, textos sin clave y huecos.

## Sigue flojo / no verificado
- En móvil la barra de la maqueta ocupa ~170 px: no existe en producción.
- Una marca de hueco larga (p. ej. proveedores) ocupa 2–3 líneas; es legible, pero pesada si hubiera muchos huecos juntos.
- Los 11 pendientes siguen a la vista: es lo correcto mientras falten datos.
- Falta decidir el destino de `/terminos` y `/manifiesto` en la cabecera (aquí solo Privacidad y Manifiesto).
- Solo Chromium; sin dispositivos reales ni lector de pantalla; EN sin revisión nativa; el estado «completo» es una maqueta, no texto aprobado.
