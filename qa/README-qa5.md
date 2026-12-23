# Scripts de QA-Claude-5 (qa/qa5-*)

Pruebas de verificación de PR, mutaciones y regresión escritas por QA-Claude-5 (read-only sobre el código de la aplicación). **No forman parte del CI.** Datos sintéticos; sin credenciales, correos reales, tokens ni rutas locales.

## Cómo se usan
- Variables: `QA_TOOLS` (carpeta con `qa5/`, `node22/`, `playwright/`, `pw-browsers/`, `lh/node_modules/axe-core`), `QA_REPO` (raíz del repositorio), `PLAYWRIGHT_MODULE`, `PLAYWRIGHT_BROWSERS_PATH`, `AXE`, `DATABASE_URL` (PostgreSQL **desechable propio**), `API`, `BASE`, `STG` (URL de staging, solo para los scripts `*-staging*`).
- Casi todos ejecutan el backend real contra una base desechable con un doble del proveedor de IA (sin gasto). Las mutaciones se aplican sobre una **copia de trabajo** y se restauran con git; nunca sobre el repositorio.
- Los scripts de staging (`qa5-es45-staging.cjs`, `qa5-es45-roles-staging.cjs`, `qa5-es45-abuso-staging.cjs`, `qa5-staging-ro.cjs`) **escriben** (cuentas `qa-sint-*`) y exigen la confirmación directa del responsable del producto; las credenciales de roles las lee de un archivo local fuera del repositorio.

## ES-45 (E2E ES/EN, privacidad y abuso en registro)
`qa5-es45-recorrido.cjs` (recorrido completo, local), `qa5-es45-privacidad.cjs` (diario/crisis frente al proveedor), `qa5-es45-abuso.cjs` (registro/login con límites de producción, local), `qa5-es45-staging.cjs`, `qa5-es45-roles-staging.cjs`, `qa5-es45-abuso-staging.cjs`, `qa5-es45-explore.cjs`, `qa5-es45-carrera-dbg.cjs`, `qa5-es45-contexto-errores.cjs`.
Resultados en Jira ES-45: comentarios 12977 (Fase 0 local), 12997 y 13000 (Fase A en staging, commit b2ad42b) y 13001 (informe final).
**No verificado en ES-45:** propuesta de evidencia/habilidades con modelo real, tono con muestra mayor, vista del profesional del material autorizado, rol administración y junta, correo/invitaciones/recordatorios, 390 px y oscuro del recorrido de la persona, lector de pantalla y navegadores reales, purga física, catálogo real de rutas.

## Guarda de destinos (ES-408; hallazgo P-01 de ES-40)

El «staging» de Railway y `app.elevation-ia.com` son hoy el entorno del piloto: **no se escribe en ellos**. Todo `qa5-*.cjs`/`.mjs` carga `qa5-guard.cjs` como primera línea.

- `local()` (por defecto): solo bucle local. Revisa las variables de entorno con URL, corta cualquier conexión de red de Node a otro host y hace que Chromium no resuelva otros nombres (salvo las tipografías de Google). Sale con código 2 antes de conectar. No hay variable para saltarla.
- `readOnly([hosts])`: solo para la lista fija de `qa5-guard.test.cjs`; únicamente GET, HEAD y OPTIONS.
- Los scripts `qa5-es45-*staging*` y `qa5-es45-cls-onboarding.cjs` ya **no corren contra staging**: su guarda anterior aceptaba el entorno del piloto. Para repetirlos, `STG=http://127.0.0.1:<puerto>`.
- Si un script se copia a otra carpeta para ejecutarlo, hay que copiar también `qa5-guard.cjs`; sin ella no arranca.
- Firefox y WebKit se rechazan en los dos modos (no admiten las reglas de resolución): los scripts usan Chromium. `worker_threads` también se rechaza, porque un hilo no heredaría la guarda (E408-1 y E408-3).
- En `readOnly()` el método se comprueba en la línea de petición que Node va a enviar; HTTP/2 y WebSocket a hosts no locales se cortan, y el navegador va sin service workers y con WebSocket cerrado (E408-2).
- Límites que quedan: procesos hijos que no carguen la guarda (un backend lanzado sin ella, o `curl` dentro de un `.sh`; la prueba estática exige que ningún `.sh` nombre una URL remota). En modo solo lectura, además: un socket `net`/`tls` escrito a mano o un `createConnection` propio hacia un host permitido podría enviar cualquier cosa, y en el navegador no se filtran las peticiones que nacen de una redirección (por ejemplo, un 307 que conserve un POST). Por eso el modo solo lectura se limita a la lista fija de scripts, que se revisan al cambiar.

Prueba: `node --test qa/qa5-guard.test.cjs` (con `PLAYWRIGHT_MODULE` incluye el caso de navegador).

### Scripts de otras sesiones o del producto que escriben (no modificados)

Lista orientativa por búsqueda de texto, no por ejecución. Escriben en la base que indique su configuración y no vi en ellos una restricción a bucle local: `backend/scripts/` `adopt-existing-schema.cjs`, `migrateCareerPlan.js`, `purgeProfessionalApplications.js`, `reencryptProfessional.js`, `reviewedPricingCopy.cjs`, `schema-sync-once.cjs`, `seedLandingContent.js`, `seedLegal.cjs`, `seedRouteCatalogSynthetic.js`, `seedSkillCatalogDraft.js`, `seedSkillCatalogTechnicalDraft.js`, `seedStagingDemo.js`. Varios son herramientas de operación que deben poder correr contra un entorno remoto; decide su dueño. Además nombran staging o el dominio: `e2e/lib/target.ts`, `e2e/tests/publico.spec.ts` y `docs/ux/auditoria-diagramacion/scripts/{measure,measure_roles,probe2,probe3,probe4,probe5}.mjs` (no revisé si escriben). En la rama sin fusionar `origin/qa3-es329-es310` hay scripts de `qa/` de otra sesión (no revisados).
