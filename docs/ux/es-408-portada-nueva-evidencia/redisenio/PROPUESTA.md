# Portada · Rediseño completo (una propuesta)

[UX/UI-Claude] Solo diseño. `portada.html` (ES/EN; claro/oscuro según el equipo, o `?theme=dark&lang=en`). **No publicado en el enlace compartido** hasta la revisión.

## Qué cambia
- **Ningún texto sobre el dibujo**, en ninguna parte: texto a un lado y escena en su marco; leyenda y avisos fuera.
- **Una acción principal: «Iniciar sesión»** (piloto cerrado, dicho en la primera pantalla). Sin «Crear cuenta». «Míralo funcionar» queda como enlace.
- Héroe sin escala, etapas, rótulos ni «mueve el cursor»: un solo control (pausar).
- Barra sólida a todo el ancho; nada asoma por encima.
- «Tú decides» abre siempre; las capacidades pasan a fichas bajo el mapa.
- «Hoy» en dos listas (Disponible / En preparación) sin diez etiquetas.
- Sin textos nuevos (salvo «Cómo funciona», «Privacidad», «Preguntas», «Menú» de la barra). Privacidad y límites completos, con los textos existentes.
- Se retiran de la vista: el perfil de altitud, la escala de nivel y las etapas manuales del héroe.

## Preguntas para Mauricio
1. ¿«Crear cuenta» debe quedarse? Propongo quitarlo mientras el piloto sea cerrado; si las invitaciones usan registro, entran por su enlace (**no verificado**).
2. ¿«Iniciar sesión» también en la barra? Hoy solo está en el héroe y el cierre.
3. ¿Manifiesto ético en la barra? Aquí va solo en el pie.

## Capturas (`capturas/`)
`{light,dark}-{1920x1200,1920x960,1366x768,1280x600,1024x768,390x844,320x700}-1.jpg` (primera pantalla) y `*-pagina.jpg` (página completa en 1920×960, 1366×768 y 390).

## Comprobado
`check.cjs`: 7 tamaños × ES/EN × claro/oscuro (más letra grande en claro): primera pantalla completa, ningún texto sobre un lienzo, una acción principal, sin desbordes, táctil ≥ 44 px, axe sin violaciones, paso 3, sin errores. 42 escenas, 0 fallos.

## Lo que me sigue pareciendo flojo (mirado a ojo)
1. **Con letra grande la primera pantalla no cabe** (1366×768, 1280×600, 1024×768, 390×844): hay que desplazarse. No se pierde nada, pero no cumple la condición 3 en ese modo.
2. A 390 el dibujo queda pequeño (~175 px) y el sendero se ve apretado; la leyenda ocupa dos filas y «Pausar» una tercera.
3. En móvil y en ventanas bajas se oculta el pie de ilustración («No predice ni promete empleo»); queda «No promete empleo» junto al botón.
4. La misma montaña aparece tres veces; el sendero en zigzag es algo infantil.
5. El aviso de piloto y el botón se repiten en el cierre.
6. La página móvil sigue siendo muy larga (~7.300 px).
7. A 1920×1200 el texto del héroe flota con mucho aire arriba.
8. En la captura de página completa la barra aparece a media página: es efecto de la captura.

## No verificado
Solo Chromium; sin dispositivos reales, Safari, Firefox, lector de pantalla ni personas. Movimiento comprobado a ojo no (las capturas usan movimiento reducido). EN sin revisión nativa; capturas EN no revisadas una por una. Enlaces inertes.
