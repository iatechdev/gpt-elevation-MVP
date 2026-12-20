# ES-500 · «Los dos» idiomas (2 PDF) — evidencia (Dev-Claude)
Capturas de la implementación con API simulada y datos sintéticos (Playwright + Chromium), 390/768/1280, español: `dos-aprobados` (traducción aprobada, antes de descargar), `dos-parcial` (español descargado, inglés con 429), `dos-exito` (reintento solo del inglés).
Llamadas a `resume.pdf` observadas en el flujo: `es`, `en` con traducción y, tras el 429, solo `en` otra vez.
La maqueta v2.1 (variantes 9 y 11 de «Descargar») muestra los mismos dos botones «Descargar español (PDF)» / «Descargar English (PDF)».
No probado: el aviso de «varias descargas» de Chrome real (Chromium headless no lo muestra); por eso cada archivo tiene su propio botón.

## Lado a lado (`lado-a-lado/`, maqueta izquierda · implementación derecha)
`4-descargar_v9_*` (traducción aprobada, antes de descargar) y `4-descargar_v11_*` (tras descargar), a 390/768/1280.
Diferencias que quedan, y por qué:
1. La maqueta tras descargar muestra un solo aviso «Tu hoja se descargó»; aquí hay un aviso por archivo («hoja-de-vida.pdf se descargó», «resume.pdf se descargó»), porque cada PDF tiene su propio estado y puede fallar por separado (`dos-parcial_*`).
2. Los botones pasan a «Descargar español otra vez / Descargar English otra vez» tras descargar; la maqueta los deja con el texto original.
3. Falta el botón «Volver a mi camino» tras el éxito (no estaba en la implementación de ES-493 y no es parte de este ticket).
4. La franja superior (indicador de paso, pestañas) es de la maqueta; en la captura aparece «No pudimos ver en qué paso vas» porque la API de progreso no está simulada.
5. Los textos en negrita parciales de «Sobre la traducción» (Es automática…, No guardamos la traducción…) no están en negrita aquí (diferencia de ES-493, no de este ticket).
