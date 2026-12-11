# Prototipo v7 · correcciones del 6-dic (lista de Infra)

[UX/UI-Claude] Solo el prototipo (`elevation-landing-v7.html`); `redisenio/` queda como alternativa sin elegir. Capturas: `capturas-vigente/{escritorio 1920×960, movil 390×844}-{1-heroe,2-hoy,3-recorrido,4-cierre-y-pie}.jpg`.

## Héroe: qué se queda y qué sale (punto 3, 5, 6, 8)
**Se queda:** eyebrow, título, frase, **un botón («Crear cuenta»)** + enlace «Míralo funcionar», tres etiquetas iguales (incluida «El piloto es solo para mayores de 18 años», mismo tamaño y peso, juntas), leyenda de tres rótulos fuera del dibujo, «Pausar animación» y el pie de ilustración («No predice ni promete empleo»).
**Sale:** medidor «Nivel 3 de 4» (sigue en la demostración), los tres rótulos sobre el dibujo, los chips de etapa y «Ver otra vez», la caja gris. La animación (amanecer, sendero, bandera) no cambia y arranca sola.
## Por punto
1. Móvil: botón y enlace en la primera pantalla (medido a 390×844 y 320×700, ES/EN). 2. Sin rótulos sobre el dibujo → nada se pisa; el medidor ya no tapa la montaña. 4. «Hoy»: filas del mismo alto; aviso a todo el ancho, separado de la lista. 7. Velo: degradado radial, sin borde; el eyebrow y el enlace llevan fondo/color propio para llegar a AA. 9. Mitad inferior: lomas, pinos grandes y el tramo del sendero que llega a «Tú estás aquí» (heroe-inferior A). 10. Recorrido: gráfico más bajo, puntos centrados con las tarjetas (5 puntos; el 5.º es punteado por «en preparación»), etiqueta «En preparación» sobre el título, texto pequeño en tinta, aviso amarillo separado. 11. Pie: enlaces alineados con la frase y sin «·»; en móvil, uno por línea.

## Medido
Contraste sobre píxeles reales (`check-contraste.cjs`): 400 textos, 10 tamaños, claro/oscuro, ES/EN: 0 fallos. Primera pantalla, etiquetas iguales y desbordes (`tcheck`): sin fallos de móvil; a 1366×768 la leyenda llega a 775 px **con** la barra del prototipo (57 px) → ~718 en producto.

## Sigue flojo / no verificado
- Con letra grande la primera pantalla móvil no se probó en esta tanda.
- El gráfico del recorrido sigue pareciendo «4 puntos + 1 punteado».
- A 1920 el hueco bajo el título del héroe y el tramo de sendero que cruza la leyenda inferior (la leyenda lleva fondo propio).
- Solo Chromium; sin dispositivos reales; EN sin revisión nativa.

## 2.ª pasada (Infra, 6-dic)
1. Sendero del primer plano: nace en la loma (se desvanece) y ya no baja bajo la leyenda. 2. Velo del héroe acotado al texto (sin cola sobre los pinos ni columna clara). 3. Área del recorrido cerrada en el último punto; aviso del catálogo siempre bajo las tarjetas (escritorio y móvil) y con más aire. 4. «¿Eres profesional…?» es un enlace discreto subrayado, sobre un velo propio. Publicado en el enlace.

## Qué está probado y qué no (sin inventar)
Probado en Chromium con captura o medición: **inglés** y **Noche**, en escritorio 1920×960 y móvil 390×844 (héroe y cierre, capturas en `capturas-en-noche/`); **letra grande** (raíz a 22 px) en las mismas ocho combinaciones (es/en × día/noche × escritorio/móvil): sin desbordes ni errores y con botón y enlace en la primera pantalla; capturas de letra grande solo en español/día (`capturas-en-noche/*letra-grande*`). Contraste real: 400 textos, 10 tamaños, claro/oscuro, ES/EN: 0 fallos (1 aviso que resultó artefacto de la medición, revisado a ojo).
**No probado:** dispositivos reales, Safari, Firefox, lector de pantalla, «ajustes de accesibilidad» del sistema, pantallas táctiles reales (se emuló), el resto de secciones en inglés/noche/letra grande a ojo (solo por medición de desbordes), revisión nativa del inglés.
