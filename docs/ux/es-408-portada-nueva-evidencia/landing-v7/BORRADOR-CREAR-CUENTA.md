# «Crear cuenta» y el aviso del piloto · BORRADOR (redacción sin aprobar)

[UX/UI-Claude] **Decidido** (Mauricio, comunicado por Infra, 5-dic): registro **abierto**, sin invitación, y «Crear cuenta» se mantiene. La opción «por invitación» queda descartada.
**Pendiente:** aprobar la redacción. Ya está en el enlace con la etiqueta «Texto en borrador»; no está en el producto.

| Clave | Hoy | Borrador ES | Borrador EN |
|---|---|---|---|
| `landing.next.pilot.title` | Elevation está en piloto cerrado | Elevation está en etapa de piloto | Elevation is in its pilot stage |
| `landing.next.pilot.body` | Por ahora el servicio es para las personas del piloto. Si ya tienes cuenta, inicia sesión. | Es una versión de prueba: algunas funciones aún están en preparación. Si ya tienes cuenta, inicia sesión. | This is a trial version: some features are still in preparation. If you already have an account, sign in. |

No cambia: `landing.portada.adults` («El piloto es solo para mayores de 18 años.»).

## Dónde se ve
En el enlace, en el bloque bajo «Qué puedes usar hoy». No añadí avisos nuevos junto a los botones del héroe ni del cierre (cambio de diseño: se hace si se pide).

## No verificado
EN sin revisión nativa. Registro abierto leído en `backend/routes/auth.js`, no probado en staging. En el producto los textos se editan en el catálogo/Administración; no revisé si hay un texto guardado que mande sobre el catálogo.
