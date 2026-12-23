# Pruebas de UX/UI con Playwright (ES-147)

Carpeta **aislada**: tiene su propio `package.json` y no forma parte de la instalación raíz, de `backend/` ni de `frontend/`. No entra en las imágenes de Docker ni en el despliegue de Railway.

## Qué cubre hoy
Pantallas **públicas** (landing y acceso), en **español e inglés**, en **escritorio y móvil**:

- La página carga con contenido y sin errores de consola.
- Sin desborde horizontal.
- El teclado llega a un control con foco visible.
- Accesibilidad automática (axe, WCAG 2 A/AA): sin violaciones graves ni críticas.

Estas pruebas (`tests/publico.spec.ts`) no inician sesión ni escriben datos.

## Pruebas por perfil (`tests/roles.spec.ts`)
**Solo contra bucle local** (ver «Destino»). Con 4 cuentas sintéticas de la base local (persona, terapeuta, administrador, superadministrador). Corren **en serie y solo en escritorio** (el acceso está limitado a 10 por minuto por dirección). Necesitan las variables `E2E_<ROL>_EMAIL` y `E2E_<ROL>_PASSWORD` (ROL = USER, THERAPIST, ADMIN, SUPERADMIN), siempre por entorno y nunca en el repositorio; sin ellas se omiten.

- **Persona:** inicia sesión; un envío al chat que falla con 429 (simulado, no llega al servidor) queda como «sin confirmar», **sobrevive a recargar** y se recupera con «Consultar estado» → «Reintentar el mismo envío». El reintento hace **1 llamada real a la IA** (unos pocos miles de tokens de salida y ~15 mil de entrada; no medido).
- **Terapeuta:** ve a su persona asignada; por API **no recibe** los mensajes de la persona y no accede a la API de administración; no se queda en `/admin`.
- **Administrador:** en «Crear usuario» no puede elegir superadmin ni junta.
- **Superadministrador:** accede a los catálogos de habilidades y de rutas y puede elegir todos los roles.

Notas de diseño: la ruta `/app/chat` es una pantalla de la aplicación de una sola página (siempre responde 200), así que el aislamiento del terapeuta se comprueba por **datos en el servidor**, no por el código HTTP de la ruta. Las pruebas no crean cuentas ni escriben datos de otras personas.

## Cómo correrlas

```bash
cd e2e
npm ci
npx playwright install chromium     # descarga el navegador (una vez)
npm test                            # contra la app local en http://localhost:8080 (hay que tenerla corriendo)
npm run test:guard                  # solo la guarda de destino (sin navegador ni dependencias)
```

## Destino (ES-415)
**El staging de Railway es hoy el entorno del piloto. No admite pruebas con escritura.**

- Sin `E2E_BASE_URL` la suite va a `http://localhost:8080`. Nunca a un remoto por defecto.
- Todo lo que **inicia sesión o escribe** (`tests/roles.spec.ts`) corre **solo contra bucle local** (`localhost`, `127.0.0.1`, `[::1]`). Contra un remoto esas pruebas se omiten con el motivo, no se entregan credenciales y `login()` lanza un error. No hay variable para saltarse la regla.
- En las pruebas que escriben, **nada sale de bucle local desde el navegador ni desde `page.request`** (por si el frontend local está compilado contra una API remota o algo local redirige fuera): además del filtro de peticiones (que avisa con «Bloqueado (ES-415)»), todo lo que no sea `localhost`, `127.0.0.1` o `[::1]` va a un proxy inexistente. Así se cubren también las **redirecciones** 302/307, los **WebSocket** y `page.request` con URL absoluta o redirigido.
- `tests/guarda.spec.ts` lo comprueba con un navegador real, sin necesitar la aplicación: 8 formas de salir, primero sin guarda (todas llegan) y luego con ella (ninguna). `npm test -- guarda.spec.ts`.
- Nada de esto cubre lo que haga el **servidor** local: no lo configure con la base de datos ni con claves del piloto.
- `app.elevation-ia.com` y cualquier otro host se rechazan al cargar la configuración. Un `https://backend-staging-*.up.railway.app` solo se admite si se pide en `E2E_BASE_URL`, y solo para las pruebas públicas de lectura (toda petición que no sea GET, HEAD u OPTIONS se corta). **Mientras el piloto use ese entorno, no lo corra sin autorización de Infra.**

Variables de entorno:

| Variable | Para qué | Por defecto |
|---|---|---|
| `E2E_BASE_URL` | Destino de las pruebas | `http://localhost:8080` |
| `E2E_USER_EMAIL`, `E2E_USER_PASSWORD` | Cuenta de persona (futuras pruebas) | sin definir |
| `E2E_THERAPIST_*`, `E2E_ADMIN_*`, `E2E_SUPERADMIN_*` | Idem por rol | sin definir |

La regla de destino está en `lib/target.ts` y su prueba en `unit/target.test.mjs`.

Si la app local usa otro puerto: `E2E_BASE_URL=http://localhost:5173 npm test`.

## Reporte
`npm run report` abre el reporte HTML. Las capturas, trazas y videos se guardan **solo ante fallos** en `test-results/` y `playwright-report/` (ignorados por Git).

## Reglas
- Nunca poner credenciales, tokens ni datos personales en el repositorio, en los tests ni en capturas versionadas.
- Usar solo cuentas **sintéticas** de una base local. Nunca cuentas de staging ni del piloto.
- No apuntar a producción. No hacer pruebas de carga desde aquí.
- Para ejecutar en CI se necesita descargar navegadores (pesan): hoy se corre a mano; evaluar después.
