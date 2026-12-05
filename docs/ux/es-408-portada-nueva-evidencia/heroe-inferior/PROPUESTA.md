# Portada v7 · Parte inferior del héroe

[UX/UI-Claude] **Solo propuesta; Mauricio aprueba antes de programar.** Maqueta: `heroe.html` (botones «Hoy · A · B»; ES/EN, claro/oscuro). Mismos anchos que `anchos-v7.css` (maqueta de anchos). Capturas en `capturas/`: `hoy-*` son de app.elevation-ia.com (solo lectura); `a-*` son la propuesta.

## Diagnóstico
1. Bajo la línea de pinos (≈67 % del alto) el lienzo solo pinta un color: a 1920×960 son unos 300 px planos.
2. El velo (`.v7-marks::before`) es una franja vertical de alto completo (sólida hasta el 30 %, desaparece al 58 %): aclara también la pradera, deja la mitad izquierda pálida y marca una costura.
3. Con letra grande: la barra tapa el rótulo «Lo que ya puedes respaldar» (1920×960) y en móvil ese rótulo cae sobre el antetítulo (medido en la réplica de «hoy», no en vivo).

## A (recomendada)
- Velo **solo detrás del texto**, difuminado en todas direcciones (sin costura).
- **Primer plano**: dos lomas con pinos grandes y el tramo del sendero que llega hasta «Tú estás aquí» (decorativo; no añade datos ni afirmaciones). Solo en escritorio.
- La escena se ajusta sola para que los rótulos queden por encima de la barra, medida real (también con letra grande y ventanas bajas).
- Móvil: margen bajo el lienzo para que los rótulos no pisen el texto.
- Sin textos nuevos.
## B (alternativa barata)
Mismo velo, sin dibujo nuevo, héroe más bajo (máx. 820 px) para que asome la sección siguiente. Quita la costura, pero la pradera sigue plana; en esta maqueta B no incluye el arreglo de móvil con letra grande.

## Medido (`node check.cjs a|b|hoy`)
12 tamaños (de 1920×1200 a 390×667, incluidos 1920×800, 1366×640 y 1280×600) × claro/oscuro × ES/EN × 3 etapas, más letra grande en tres; contraste sobre los píxeles reales detrás de cada texto (percentil 2); solapes con la barra y desbordes; movimiento reducido.
| | Fallos | Titular (mín 3) | «tu camino» (mín 3) | Antetítulo (mín 4,5) |
|---|---|---|---|---|
| Hoy (réplica) | 108 | 1,47 | 1,02 | 2,22 |
| B | 8 | 7,93 | 4,10 | 2,22 |
| **A** | **0** | 7,92 | 4,10 | 4,52 (justo) |
Botones, subtítulo y frase 18+ en A: ≥ 9,8.

## Esfuerzo (estimación, no medida)
- A: 1 a 1,5 días de desarrollo (capas en `amanecer/engine.ts`, velo y márgenes en `hero-v7.css`, ajuste de `--sy`, pruebas) más QA.
- B: unas 2 a 3 horas más QA.

## No verificado
Solo Chromium; «hoy» se midió sobre la réplica del prototipo, no sobre el código publicado; sin dispositivos reales ni personas; rendimiento de las capas nuevas sin medir (se pintan en cada cuadro: conviene guardarlas en caché); ventanas entre los tamaños barridos; contraste durante las transiciones (se midió el estado final de cada etapa).
