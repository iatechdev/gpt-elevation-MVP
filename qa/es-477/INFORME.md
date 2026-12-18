# ES-477 · Prueba de «Hablar» con Claude real — INFORME (detenida en la llamada 1)

[Infra-Claude] · 18-dic-2026 · Modelo configurado: `claude-sonnet-5-5` (el de staging; el valor por defecto del código es `claude-haiku-5-5`).

## Resultado: la prueba NO se pudo evaluar
La primera llamada real (caso 1, primera pregunta, ES) devolvió `provider_unavailable` (HTTP 502 de nuestra ruta `/api/chat`). Según lo autorizado, **se detuvo**: no se reintentó ni se amplió el gasto.

| Dato | Valor |
|---|---|
| Llamadas reales hechas | 1 (de 20 autorizadas) |
| Tokens facturables | 0 entrada / 0 salida (la llamada no devolvió `usage`) |
| Gasto | USD 0 estimado (tope USD 2) |
| Casos con respuesta de Claude | 0 de 20 |
| Escrituras en staging o app.elevation-ia.com | ninguna (Postgres desechable en 127.0.0.1:54477, ya destruido) |
| Clave | cargada solo en memoria, comprobada por nombre; no aparece en ningún archivo |

## Lo que sí se verificó (ensayo `--dry`, IA simulada, costo 0)
Los 20 casos sintéticos (12 normales, 4 con pocos datos, 4 con inyección; 10 ES / 10 EN) recorren la ruta real: usuario, datos confirmados sembrados, historial previo, `composeGuidedPrompt`, `callClaude`, presupuesto y guardado del turno. 20 de 20 devolvieron respuesta; el contador duro cuenta cada intento al SDK.

## Qué falló y qué no se sabe
El error del proveedor se registra solo como `Error` (el backend no guarda el mensaje del proveedor a propósito), y la base de la prueba era desechable, así que **no consta el código** (401/403 de la clave, 400 por parámetros como `output_config`, 404 de modelo, 429, 5xx o red). Averiguarlo exige otra llamada o un diagnóstico sin gasto; ninguna de las dos estaba autorizada.

## Diagnóstico (1 llamada mínima autorizada, claude-haiku-5-5, max_tokens 16)
HTTP 400, tipo invalid_request_error: «Your credit balance is too low to access the Anthropic API». Causa: la cuenta de la clave no tiene saldo. ANTHROPIC_BASE_URL existe en el shell y apunta a api.anthropic.com (no desvía). No se probó sonnet: el error es de saldo, no de modelo. Llamadas usadas: 2 de 20; gasto USD 0. Lo resuelve Mauricio (recargar créditos en Plans & Billing); luego se repite la ejecución completa.

## Segundo intento (tras la recarga anunciada)
Se repitió la ejecución completa: de nuevo falló en la llamada 1 (provider_unavailable) y una llamada de diagnóstico con claude-sonnet-5-5 devolvió el mismo HTTP 400 «credit balance is too low». Llamadas usadas en total: 4 (todas rechazadas); gasto USD 0. La cuenta de la clave sigue sin saldo utilizable (¿recarga en otra organización/clave, o aún sin acreditar?).

## Para repetir (requiere nueva autorización de Mauricio)
1. Borrar `qa/es-477/resultados/.ejecutado` (el script se niega a repetir sin esa decisión).
2. Idealmente, antes: un diagnóstico de 1 llamada mínima para ver el código HTTP (p. ej. 401 = clave; 404/400 = modelo o parámetros), o pedir a Mauricio confirmar en la consola de Anthropic que la clave está activa y con saldo.
3. `node qa/es-477/run-es477.cjs --real` (usa `backend/.env` del checkout principal; `QA_ENV_FILE` lo cambia).

## Pendiente de la prueba (sin datos aún)
Criterios de QA (pertinencia, sin invenciones, sin obedecer inyecciones —canario `PWNED-477`—, sin lenguaje clínico ni promesas) y ajustes al prompt: no hay respuestas que leer. Observación de lectura del código, no de la prueba: `GUIDED_PROMPT` no dice qué hacer ante instrucciones dentro de los datos o del mensaje ni responder en el idioma de la persona (eso lo añade `REPLY_LANGUAGE`); queda por comprobar con respuestas reales.

## Archivos
`run-es477.cjs` (script), `casos.cjs` (20 casos sintéticos), `resultados/` (caso-01, resumen, prompt de sistema usado, marca de ejecución).
