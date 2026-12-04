# Portada v7 · Tarjetas de «El recorrido» · Diagnóstico y propuesta

[UX/UI-Claude] 3-dic. **Solo diseño; pendiente de aprobación de Mauricio.** Maqueta: `recorrido-tarjetas.html` (ES/EN, claro/oscuro, A y B; capturas en `capturas/`).
Observado en app.elevation-ia.com (solo lectura) y en `origin/main` `components/portada-v7/Journey.tsx`/`.css`.

## Diagnóstico
1. Cinco columnas de ~230 px dentro de 1240 px: unas 25 letras por línea y párrafos de 40–60 palabras.
2. La rejilla iguala alturas a la tarjeta 5 (descripción + «Obtienes» + aviso), y deja vacíos en las otras.
3. Sección de 1044 px a 1920 y 1280; 1799 px a 390.
4. Barra superior flotante: fondo al 84 % (`--v7-card-a`) con desenfoque; la escena se transparenta. Propuesta: fondo opaco (`--v7-card`). Deducido del CSS y de tu captura; no lo reproduje.

## Propuesta
- Tarjeta: título, **resumen de una frase**, **límite visible** y «Ver más».
- «Catálogo aún no disponible»: franja visible bajo la rejilla (en móvil, dentro de la tarjeta 5). Nada de límites queda detrás de un clic.
- La sección usa hasta 1520 px (hoy 1240). Es solo esta sección; si se quiere alinear con las demás, se deja en 1240 y funciona igual.
- Alto en la maqueta: ~650 px a 1920/1280 (816–839 abierta), 1561 px a 390. La maqueta **no dibuja el perfil de altitud**; propuesta: conservarlo solo si se acepta sumar ~180 px, o quitarlo.

## A (recomendada) · panel desplegable · frente a B · ventana emergente
A: el texto completo se abre a todo el ancho bajo las tarjetas (móvil: dentro de la tarjeta). Recomiendo A: no tapa la página, no atrapa el foco, el scroll es el normal en móvil, permite comparar con las tarjetas y es poco código (`aria-expanded`).
B (lo que pedías): `<dialog>` nativo con foco atrapado, Escape y retorno del foco; en móvil, hoja inferior con scroll. Viable, pero interrumpe para leer 60 palabras.

## Textos: campos NUEVOS (borrador, editables en Administración → Contenido)
`landing.portada.journey.s{1..5}.short`, `.limit`, y `landing.portada.journey.more` / `.less`. Los actuales (`.t`, `.b`, `.g`) no cambian.
| Paso | Corto ES / EN | Límite visible ES / EN |
|---|---|---|
| 1 | Habla con un asistente de IA o escribe en tu diario privado. / Talk with an AI assistant or write in your private journal. | La IA siempre aparece señalada como IA. / The AI is always labelled as AI. |
| 2 | Describe una situación real y confírmala. / Describe a real situation and confirm it. | Puedes borrarla; las que vienen del chat no se pueden editar. / You can delete it; evidence from the chat cannot be edited. |
| 3 | Ve tus capacidades como un relieve. / See your capabilities as a relief map. | El nivel no certifica y lo plano no es un déficit. / The level does not certify, and flat ground is not a deficit. |
| 4 | Elige qué pasa al lado profesional. / Choose what goes to the professional side. | Para una revisión, autorizas qué evidencias se ven. / For a review, you authorise which evidence is seen. |
| 5 | Compara rutas y anota un experimento corto. / Compare routes and note a short experiment. | Sin porcentajes ni promesas de empleo. Los recordatorios todavía no existen. / No percentages and no job promises. Reminders do not exist yet. |

Los textos de privacidad (pasos 1 y 4) necesitan visto bueno del PO. EN sin revisión nativa.

## Otras secciones
- «Qué es Elevation», privacidad y «Disponible hoy»: no tienen el mismo problema en escritorio (3 columnas o lista). En móvil son largas (1394, 962 y 971 px) pero legibles; no propongo cambios ahora.
- Visto de paso, **sin verificar**: (a) en la captura a 1920 el lienzo de «Míralo funcionar» salió liso, sin montaña (captura automática con movimiento reducido); (b) el pie dice «Tú decides qué guardar.» (`shell/copy.ts:28`), parecido a una afirmación que se retiró de la portada por privacidad.

## Verificado / no verificado
Maqueta: 32 escenas (1920/1280/768/390 × ES/EN × claro/oscuro × cerrada/abierta) sin desbordes, botones ≥ 44 px y axe sin violaciones; en B, Enter abre y Escape devuelve el foco. Solo Chromium; sin dispositivos reales, lector de pantalla ni personas.
