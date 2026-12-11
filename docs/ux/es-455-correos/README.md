# ES-455 · Diseño de los correos de Elevation

Estado: **propuesta, pendiente de aprobación de Mauricio o Alejo.** Solo diseño: no cambia código de la aplicación.

Revisar desde el teléfono: https://claude.ai/artifact/7t5u44o41ubV8NfKCC3f5S (privado)

| Correo | HTML | Texto plano | Asunto propuesto (ES) |
|---|---|---|---|
| Invitación | `salida/invitacion-es.html` · `-en.html` | `salida/invitacion-es.txt` · `-en.txt` | Tu camino empieza con algo que ya hiciste |
| Contraseña nueva | `salida/contrasena-es.html` · `-en.html` | `salida/contrasena-es.txt` · `-en.txt` | Crea tu contraseña nueva y vuelve a tu mapa |

Regenerar: `node generar.cjs`. Comprobar: `node comprobar.cjs` (usa rutas locales de Playwright y axe).

## Para quien lo implemente (tras la aprobación)

- `backend/utils/mailSmtp.js` solo envía `text`; hay que pasar también `html` desde `backend/utils/mailer.js`. El texto plano se conserva.
- Variables: `{link}`, `{hours}` (invitación, hoy 72 por defecto) y `{minutes}` (contraseña, hoy 30 por defecto). El correo no usa el nombre de la persona.
- La imagen `amanecer.jpg` (32 KB) va servida desde el propio dominio con una URL fija, igual para todos. No usar `data:` (varios clientes lo bloquean) ni parámetros por destinatario.
- Sin píxeles ni enlaces de seguimiento. Revisar que el proveedor de correo no los añada por su cuenta.
- Escapar `{link}` al insertarlo en el HTML.
- El pie enlaza a `/privacidad` y `/terminos`, que existen en la aplicación.

## Verificado

56 escenas en Chromium (320, 390 y 900 px; claro y oscuro; con y sin imagen; ES y EN; y la página de revisión): sin desborde, botón de al menos 44 px y sin fallos de contraste según axe.

## No verificado

- Cómo se ve en Gmail, Outlook y Apple Mail reales: no se ha enviado ningún correo. Outlook de escritorio ignorará las esquinas redondeadas, y algunos clientes cambian los colores del modo oscuro a su manera.
- La tipografía Playfair no se carga en el correo: se ve en Georgia.
- Revisión de los textos en inglés por una persona nativa.

## Fuera de esta propuesta

Correos nuevos (bienvenida, recordatorio) quedan solo como idea: necesitan consentimiento expreso y enlace de baja.
