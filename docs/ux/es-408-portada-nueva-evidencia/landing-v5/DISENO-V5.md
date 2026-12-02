# ES-408 · Portada v5: «Reconoce tu camino» con relieve y demostración

[UX/UI-Claude] · Solo diseño; no se tocó `frontend/` ni `backend/`. Nada se implementa sin aprobación de Mauricio o Alejo. Parte de la v4 (`../DISENO.md`) y la **reemplaza como propuesta de portada**; las decisiones vigentes (18+, rutas dentro con «catálogo aún no disponible», privacidad corregida, hoja de vida = ES-411) se mantienen.

**Ábrela:** [`elevation-landing-v5.html`](elevation-landing-v5.html) (un solo archivo, doble clic). ES/EN en la cabecera; tema en la barra negra. Textos: [`TEXTOS-V5.md`](TEXTOS-V5.md).

## 1. La idea
La v4 era correcta pero parecía un documento. Lo que hace único a Elevation ya existe en el producto: **el mapa en relieve** y el «Tú estás aquí». La v5 lo convierte en la identidad de la portada:
1. **Héroe oscuro con relieve que se dibuja** y un sendero hacia «Tu siguiente paso». Es lo primero que se ve, y es el producto, no una foto.
2. **«Qué es Elevation, en 20 segundos»:** qué hacemos, para quién y qué obtienes, en tres bloques, y debajo lo que **no** es.
3. **«Míralo funcionar»:** una demostración de cuatro pasos en la que la persona elige «sí» o «no» y **ve cómo el relieve se levanta (o se queda plano)**. Explica el producto sin leer nada.
4. **«De tu experiencia a tu camino»:** el recorrido como un **perfil de altitud**; la última estación, las rutas, va punteada y «En preparación».
5. **Privacidad con una frase grande** y tres cuadros de lo que conviene saber; el detalle completo queda plegado, a un clic.
6. Disponible hoy, profesionales, preguntas y un cierre con el mismo relieve.

## 2. Qué cambia
| | Portada de hoy | v4 | v5 |
|---|---|---|---|
| Primer vistazo | héroe claro con relieve decorativo | texto + relieve pequeño | héroe oscuro a gran escala; el relieve se dibuja; titular de 7 rem |
| Explicar qué hacemos | repartido en varias secciones | recorrido en texto | bloque «20 segundos» + demostración interactiva |
| Recorrido | tres pasos | cinco pasos en lista | perfil de altitud con cinco estaciones |
| Privacidad | varias secciones y FAQ | lista larga | una frase + tres cuadros + detalle plegado |
| Bordes | contenedores 1080/1240/1280 | 1240 | **1240 en todo** (cabecera, secciones, pie); solo el fondo oscuro va de borde a borde |
Los textos «igual» (94 de 138) son idénticos a los de la v4; los 44 nuevos están en `TEXTOS-V5.md`.

## 3. Estados, teclado y movimiento
- **Demostración:** paso 1 situación · paso 2 sugerencia con «Sí, la respalda» / «No estoy de acuerdo» (**Siguiente** queda desactivado hasta responder y lo dice) · paso 3 resultado (con «sí» el mapa sube; con «no» queda plano y «no se anota nada») · paso 4 lectura del mapa y aviso «catálogo aún no disponible». «Volver a empezar» reinicia. Los cuatro pasos son botones; el foco se conserva al cambiar; la zona del mapa tiene alternativa de texto que cambia con el estado (`role=img` + `aria-label`) y el resultado se anuncia (`aria-live`).
- **Movimiento:** el relieve se dibuja y el halo late **solo** si no hay `prefers-reduced-motion`; con movimiento reducido todo aparece completo y quieto (comprobado).
- **Responsive:** a ≤ 900 px el relieve del héroe sube sobre el texto; la demostración pasa a pasos en fila; el recorrido, a lista vertical (≥ 1180 px, perfil de altitud); a ≤ 600 px botones a ancho completo.
- **Tema:** el héroe y el cierre son oscuros en ambos temas (son la identidad); el resto sigue claro/oscuro.

## 4. Afirmación → evidencia
| Afirmación | Evidencia | Alcance |
|---|---|---|
| Cuentas situaciones → ves qué capacidades muestran → mapa de lo que respaldas | evidencia: `utils/evidence.js:88-130`; propuestas de nivel a partir de evidencias **confirmadas**: `routes/skillMap.js:42-43`, `utils/skillProposal.js:60-72` (la IA propone; solo se guarda al confirmar) | La demostración **simplifica**: en el producto, primero se registra y confirma una evidencia y de ella se propone el nivel. El texto de la página lo dice |
| El nivel no certifica; lo plano no es un déficit | `skill-map/copy.ts:30,42` | Texto vigente del producto |
| Rutas comparan con tu evidencia, cuando haya catálogo | `utils/routeEngine.js:24-62`; estado «aún no disponible» `career/copy.ts:93` | Sin catálogo real no se probó con datos |
| Privacidad (frase principal, qué ve el profesional y la administración, qué recibe el proveedor, IA sin permiso aparte, borrado manual y sin plazo) | **idéntico a la v4**: ver `../DISENO.md` §0 bis (QA 13048 y ES-412) | QA probó la API en local, no pantallas ni staging |
| Piloto solo 18+ | decisión de Mauricio, ES-409 | **No publicar antes de que ES-409 esté desplegado** |
| El perfil de altitud, los nombres «Coordinar, Planear, Escuchar, Presentar» y la frase de ejemplo | ilustrativos y rotulados «ejemplo ficticio» (la frase es la del ejemplo fijo de hoy) | No son datos de nadie |
Lo que la portada **no** dice: GDPR/AI Act, cifras de usuarios, testimonios, mentor/coach, edades o rangos, porcentajes, promesas de empleo, mejora de la hoja de vida como disponible.

## 5. Decisiones que se piden
1. **Aprobar la dirección** (héroe oscuro de relieve + demostración + perfil de altitud) o indicar qué cambiar.
2. El EN de la promesa («Recognise your path») sigue **pendiente de OK**.
3. La redacción de privacidad (sugerida por QA) la decide el PO; el bloque quedó largo y conviene probarlo en lectura con el piloto.
4. Si se quiere que la demostración sea **real** (usar el motor con una situación escrita), es otra función: ahora es una escena fija, como en la portada actual.

## 6. Comprobado y no verificado
`node check.cjs` (Playwright, **Chromium**): 60 escenas (1440/1024/768/390/320 × ES/EN × claro/oscuro × inicio / demo «sí» / demo «no»), 0 fallos: desbordes, controles < 44 px, texto < 12,5 px, un solo h1 sin saltos de nivel, ids únicos, bordes izquierdos alineados, **frases prohibidas** (edades, «solo analiza», «tú decides qué guardas», «nadie puede», porcentajes, GDPR/AI Act, testimonios, mentor/coach), promesa y 18+ presentes, demostración con teclado, movimiento reducido; **axe WCAG 2.x A/AA en 12 escenas: 0 violaciones**.

**No verificado:** pruebas con personas (no sabemos si la demostración se entiende sola); Safari/iOS, Firefox, teléfono real, lector de pantalla, zoom 200 %; rendimiento y peso reales (archivo de ~175 KB con fuentes; no medí CLS ni carga); EN sin revisión nativa; textos legales sin revisión; no es código de producto y no se conecta a registro.
