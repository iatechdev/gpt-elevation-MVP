# QA E2E del piloto en staging (ES-509)

Guiones de Playwright (Node 22) del recorrido completo del piloto contra https://app.elevation-ia.com con **cuentas sintéticas** y gasto de IA real acotado (autorizado por escrito por el PO el 20-dic-2026; excepción única).

- `lib.cjs` rechaza cualquier URL que no sea staging o localhost.
- Las credenciales se generan con `mkcreds.cjs <ruta>` en un archivo **fuera del repo** (variable `CREDS`); nunca se imprimen.
- Variables: `PLAYWRIGHT_MODULE`, `PLAYWRIGHT_BROWSERS_PATH`, `CREDS`, `OUT`, `MSYS_NO_PATHCONV=1` (Git Bash).
- Orden usado: `ab-publicas-acceso` → `mkcv` → `c-*` (hoja) → `d-hablar-es/en` → `e-*` (mapa; `e-proponer` usa la API porque la UI no genera propuestas, ver informe) → `f-*` (entrega) → `h-*` (seguridad) → `i-rendimiento`, `j-*` (axe, teclado) → `g-exportar`, `g-eliminar`.
- `usage.cjs` lee `/api/ai/usage` (tokens usados) para vigilar el tope de gasto.
