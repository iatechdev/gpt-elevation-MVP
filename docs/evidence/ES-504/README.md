# ES-504 — Acceso con el diseño nuevo (v7)

Pantallas: entrar, crear cuenta, recuperar, restablecer y aceptar invitación (misma tarjeta `AccessCard`). Sin cambios de flujo, campos, sesión, bloqueo, 18+ ni términos.

## Qué hay
- `lado-a-lado/`: maqueta (izquierda) · implementación (derecha).
- `matriz-resultados.json`: 205 capturas (ES/EN × claro/oscuro × 360/390/768/1280 en pantallas base; estados en 390 y 1280) con axe y desbordamiento horizontal: **0 violaciones axe, 0 desbordes, 0 fallos**. API simulada, datos sintéticos.
- `real/`: recorrido contra backend + Postgres reales locales (`real-resultados.json`): registro con 18+ y términos, credenciales erróneas, entrar, recuperar, restablecer (enlace sembrado en la base local por no haber proveedor de correo), enlace usado, entrar con la contraseña nueva. 9/9 OK.
- `drawer-390.png`: cajón del menú, `position: fixed` de pantalla completa, ES/EN con `aria-pressed`, Escape lo cierra.
- `scripts/`: matrix.cjs, sbs.cjs, real.cjs.

## Diferencias frente a la maqueta (a propósito o por límite)
1. Pie: se usa el pie legal ya existente («No es terapia, diagnóstico ni atención de urgencias.» + Manifiesto, Privacidad, Términos); la maqueta mostraba la frase corta y dos enlaces.
2. Ilustración: el degradado de cielo funciona (en la maqueta el `id` no coincidía y no se pintaba).
3. Botón bloqueado: sin icono de candado (el texto «Cuenta bloqueada temporalmente.» y el aviso ya lo dicen).
4. «Cuenta creada»: en la app real, tras registrar se pasa a la pantalla de entrar con el aviso (comportamiento existente); la maqueta lo mostraba dentro de «Crear cuenta».
5. Botón «Crear cuenta» queda bajo el pliegue en móvil (acordado).
