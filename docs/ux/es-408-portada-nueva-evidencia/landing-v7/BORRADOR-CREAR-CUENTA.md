# «Crear cuenta» junto a «piloto cerrado» · BORRADOR

[UX/UI-Claude] Decidido por Mauricio (comunicado por Infra): **«Crear cuenta» se mantiene.** Esto es un borrador; **no está publicado** en el enlace ni en el producto.

## Hecho que condiciona el texto
`POST /api/register` (`backend/routes/auth.js`, origin/main) **no pide invitación**: valida nombre, correo, contraseña, términos y mayoría de edad. Es decir, hoy cualquiera puede crear una cuenta (leído en el código; **no probado** en staging). «Piloto cerrado» y «por ahora el servicio es para las personas del piloto» no describen eso.

## Opciones
**A · El piloto es por invitación (recomendada si es la intención).** El botón se queda y el aviso, justo encima de los botones, dice para quién es:
| | ES (borrador) | EN (borrador) |
|---|---|---|
| Título | Piloto por invitación | Invitation-only pilot |
| Texto | Si te invitaron al piloto, crea tu cuenta con el correo de tu invitación. Si ya tienes cuenta, inicia sesión. | If you were invited to the pilot, create your account with the email from your invitation. If you already have an account, sign in. |
Condición: el texto **no restringe nada por sí solo**. Para que sea cierto, el registro tendría que exigir invitación (cambio de backend, ticket aparte; decisión de Mauricio/PO).

**B · El registro queda abierto.** Entonces se quita «cerrado»:
| | ES (borrador) | EN (borrador) |
|---|---|---|
| Título | Elevation está en etapa de piloto | Elevation is in its pilot stage |
| Texto | Es una versión de prueba: algunas funciones aún están en preparación. | This is a trial version: some features are still in preparation. |

## Disposición (ambas)
Un solo bloque, en este orden: aviso → **Crear cuenta** (principal) · Iniciar sesión (secundario) → «El piloto es solo para mayores de 18 años». Igual en el héroe y en el cierre. El aviso va antes del botón para que nadie lo descubra después de pulsarlo. Nunca sobre el dibujo sin fondo propio.

## Preguntas
1. ¿El registro debe ser solo por invitación? (define A o B).
2. Los textos legales/de límites: ¿los revisa el PO? EN sin revisión nativa.
