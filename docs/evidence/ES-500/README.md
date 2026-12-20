# ES-500 · «Los dos» idiomas (2 PDF) — evidencia (Dev-Claude)
Capturas de la implementación con API simulada y datos sintéticos (Playwright + Chromium), 390/768/1280, español: `dos-aprobados` (traducción aprobada, antes de descargar), `dos-parcial` (español descargado, inglés con 429), `dos-exito` (reintento solo del inglés).
Llamadas a `resume.pdf` observadas en el flujo: `es`, `en` con traducción y, tras el 429, solo `en` otra vez.
La maqueta v2.1 (variantes 9 y 11 de «Descargar») muestra los mismos dos botones «Descargar español (PDF)» / «Descargar English (PDF)».
No probado: el aviso de «varias descargas» de Chrome real (Chromium headless no lo muestra); por eso cada archivo tiene su propio botón.
