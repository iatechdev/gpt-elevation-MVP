# ES-493 · Evidencia visual (Dev-Claude)

Capturas lado a lado: maqueta Entrega v2.1 (exportada por UX) a la izquierda, implementación (PR 543) a la derecha, a 390/768/1280, tema claro, español.
Datos sintéticos; la API del navegador está simulada (no hay servidor ni llamadas a Claude). `capturas.cjs` y `teclado.cjs` son los scripts usados (Playwright + Chromium).

Archivos: `lado-a-lado/{1-que-entra,2-competencias-clave,3-vista-previa,4-descargar,5-revisar-traduccion}_{390,768,1280}.png`.

## Diferencias que quedan, y por qué
1. La franja superior de la maqueta (indicador de paso, pestañas de idioma/tema/ancho, «Ejemplo con datos inventados») es de la maqueta, no de la app. A la derecha se ve el marco real de la app (menú, y el indicador de paso, que en estas capturas muestra «No pudimos ver en qué paso vas» porque la API de progreso del camino no está simulada).
2. «Los dos: español e English» (2 PDF) no está: va en otro PR (decisión de Infra).
3. «Estado de cada idioma» y «Sobre la traducción» solo se ven al elegir inglés (la maqueta no los muestra en español).
4. «Revisar traducción»: la maqueta lista también filas «Se queda igual» (empresa, fechas, institución). La propuesta del servidor solo trae las líneas traducibles, así que esas filas no existen; no las invento. Cada fila usa el título de su sección según el dato (`selection`), no el subtítulo fino de la maqueta («Experiencia · cargo»).
5. Cada área de traducción muestra un contador de caracteres con el tope que valida el servidor (la maqueta no lo tiene).
6. Vista previa: el orden de secciones, los títulos («Competencias» vs «Competencias clave») y la forma de «Competencias clave» (por categoría) los decide el servidor; con mi fixture salen distintos a los de la maqueta. El contenido real depende de la respuesta de `GET /api/user/delivery?enriched=1`.
7. «Competencias clave»: no hay grupo «Sin evidencia todavía» en el servidor (ES-491/494 no lo devuelve); la categoría de «Hojas de cálculo» sale en «De tu hoja de vida» y no como «Herramientas».
8. No se compararon: tema oscuro, ni las variantes `todas-las-variantes` de la maqueta (vacío/cargando/error/éxito), que no se capturaron en la implementación.
