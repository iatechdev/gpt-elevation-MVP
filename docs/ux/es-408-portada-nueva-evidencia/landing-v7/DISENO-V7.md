# ES-408 · Portada v7 «amanecer en alta montaña» · Diseño

[UX/UI-Claude] Solo diseño: no hay código de frontend/ ni backend/. Abrir `elevation-landing-v7.html` (un solo archivo, sin red).
Reemplaza la dirección visual de la v6 (negro + naranja/crema + tipografía condensada), que se parecía a otra marca de IA. Misma estructura y mismos textos (152 claves, ninguna cambia: `TEXTOS-V7.md`).

## 1. Identidad nueva (propia de Elevation)
| | v6 (descartada) | v7 |
|---|---|---|
| Idea | mapa de curvas de nivel sobre fondo oscuro | **alta montaña al amanecer**: la montaña es tu potencial; lo que cambia es la luz |
| Color | negro verdoso, naranja, crema | **índigo, violeta, coral, oro y verde azulado** sobre cielo pastel (claro) o noche con brasa (oscuro) |
| Tipografía | Barlow condensada en mayúsculas | **Playfair Display** (títulos, tokens del sistema), **Noto Serif cursiva** (voz de Elevation), Inter/sistema (cuerpo) |
| Forma | bordes rectos, marcas de esquina | píldoras y radios del sistema (`--elv-r-*`), cabecera flotante en píldora, tarjetas con sombra suave |
| Recorrido | curvas que se levantan | **sendero de zigzag** por la ladera hasta la cumbre, con bandera en «tu siguiente paso» |

Sistema de diseño reutilizado: fuentes y licencias de `frontend/src/assets/fonts` (Playfair, Noto Serif), escala de radios, objetivo táctil 44 px, foco visible de 3 px, par de temas claro/oscuro (`tokens.css`). Lo nuevo (a proponer como tokens si se aprueba): `--sc-*` (colores de la escena), `--ind`, `--ind2`, `--coral`, `--gold`, `--teal`.

## 2. «Tú estás aquí → a dónde puedes llegar» (animación)
Etapas del héroe (autoplay 0,9 s → 3,4 s; termina en la última):
| Etapa | Cielo y luz | Tu luz (óvalo en el prado) | Sendero | Indicador |
|---|---|---|---|---|
| Hoy | nublado, sin sol, montaña difuminada | mínima | no | Sin evidencia todavía |
| Con una evidencia | sale el sol, cielo rosado | media | hasta la bandera | Nivel 1 de 4 · ejemplo |
| Con varias evidencias | amanecer dorado, nieve iluminada | amplia | hasta la cumbre | Nivel 3 de 4 · ejemplo |

El cursor desplaza las capas (profundidad); chips para saltar de etapa, «Ver otra vez», «Pausar animación». La demostración de 4 pasos reutiliza la misma escena: «Sí» la hace amanecer; «No» la deja nublada. El perfil de altitud del recorrido se dibuja al entrar en pantalla.

## 3. Honestidad
La cumbre no es una promesa: «lo que ya puedes respaldar» es la luz de tus evidencias confirmadas. Pie visible: «No predice ni promete empleo». Sin porcentajes, testimonios, edades, ofertas ni garantías. La demostración es un ejemplo ficticio simplificado (en la cuenta real, el nivel se propone a partir de evidencia confirmada: `utils/skillProposal.js:60-72`).

## 4. Accesibilidad y rendimiento
Movimiento reducido: imagen final estática. Pausa visible (WCAG 2.2.2); el dibujo se detiene fuera de pantalla y con la pestaña oculta. El lienzo es decorativo (`aria-hidden`); el estado va en texto. Texto sobre la escena siempre con velo o píldora de fondo (contraste medido sobre las etapas extremas). Dibujo ligero: 6 capas y 1 camino, sin mallas pesadas.

## 5. No verificado
Solo Chromium (Playwright); sin Safari/Firefox, dispositivos reales, lector de pantalla ni personas. Contraste del texto sobre el lienzo comprobado por captura y velo, no con medición automática (axe no puede leer el fondo del canvas). EN sin revisión nativa. Tipografía Inter cae a la del sistema (el producto no la empaqueta).

## 6. Decisiones pendientes (Mauricio / Alejo)
1. Aprobar la identidad «amanecer» (paleta índigo/coral/oro) y si pasa al sistema de diseño como tokens propios.
2. Playfair en titulares grandes (ya es la fuente del sistema).
3. OK al EN de la promesa; redacción de privacidad (PO); rutas «aún no disponible»; ES-409 antes de publicar la frase 18+.

## 7. Verificado (`node check.cjs`)
60 escenas (1440/1024/768/390/320 × ES/EN × claro/oscuro × inicio/demo sí/demo no) sin fallos; axe A/AA en 12 escenas sin violaciones; el amanecer progresa (luz 0 → ~0,6 → 1) y la imagen cambia de verdad; el cursor mueve las capas; «Pausar» detiene el dibujo; se detiene fuera de pantalla; movimiento reducido es estático; la demostración «sí» amanece y «no» queda nublada.
**Rendimiento: ~14 cuadros/s en Chromium sin GPU** (software); en un equipo con GPU debería ir fluido, pero **no está medido**. Es el punto a vigilar si se lleva a producción (opción: congelar las nubes o bajar a 30 cuadros/s).
- 5-dic: `landing.next.pilot.title` y `.body` cambian (aprobado por Mauricio): registro abierto, se quita «cerrado». La frase de 18 años no cambia.
