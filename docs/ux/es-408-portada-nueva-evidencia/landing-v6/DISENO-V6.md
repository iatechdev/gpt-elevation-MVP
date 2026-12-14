# ES-408 · Portada v6 «mapa vivo» · Diseño

[UX/UI-Claude] Solo diseño: no hay código de frontend/ ni backend/. Abrir `elevation-landing-v6.html` (un solo archivo, sin red).

## 1. Qué cambia respecto a la v5
- **Se conserva** la estructura y los textos que se aprobaron como «muy bien» (152 claves; 138 vienen de v4/v5, ver `TEXTOS-V6.md`).
- **Cambia por completo el diseño visual**: el héroe pasa a ser un mapa topográfico vivo, a pantalla completa, dibujado en canvas con curvas de nivel reales (campo de alturas + marching squares). Cartas de vidrio sobre el mapa, marcas de esquina, tipografía y paleta noche/día propias de Cartografía.
- **Nuevo: animación «dónde estás → a dónde llegas»** en el héroe y en la demostración.

## 2. Concepto «mapa vivo»
Tu mapa de capacidades es un terreno. Hoy está casi plano y tú estás en un punto («Tú estás aquí»). Cada evidencia que confirmas **levanta el terreno** y amplía el círculo de **lo que ya puedes respaldar**; un sendero punteado y una bandera señalan **tu siguiente paso**.

Etapas del héroe (autoplay 0,9 s → 3,4 s por etapa; se detiene en la última):
| Etapa | Terreno | Círculo «lo que ya puedes respaldar» | Sendero | Indicador |
|---|---|---|---|---|
| 0 · Hoy | casi plano | mínimo | ninguno | Nivel 0 de 4 · ejemplo |
| 1 · Con una evidencia | una cima | medio | 1 tramo | Nivel 1 de 4 · ejemplo |
| 2 · Con varias evidencias | relieve completo | amplio | 2 tramos + bandera | Nivel 3 de 4 · ejemplo |

Interacción: el cursor levanta el terreno bajo el puntero (táctil: pista distinta); chips para saltar a cualquier etapa; «Ver otra vez»; «Pausar animación».

## 3. Demostración (4 pasos, sí/no)
Reutiliza el mismo motor: al confirmar («Tú decides») el terreno sube hasta el primer nivel; si dices «no», el mapa no cambia. Es un ejemplo ficticio y simplificado (rótulo visible): en la cuenta real primero se registra y confirma una evidencia y el nivel se propone a partir de ella.

## 4. Recorrido
Perfil de altitud en SVG que se dibuja al entrar en pantalla (`pathLength`), con los mismos pasos de la v5.

## 5. Accesibilidad y rendimiento
- `prefers-reduced-motion`: render estático del estado final, sin autoplay.
- Botón «Pausar animación» (WCAG 2.2.2); la animación también se detiene fuera de pantalla (IntersectionObserver) y con la pestaña oculta.
- Destinos táctiles ≥ 44 px, texto ≥ 12,5 px, orden de encabezados, ids únicos, foco visible, teclado completo en la demostración.
- El canvas es decorativo (`aria-hidden`); el estado se comunica con texto (leyenda, indicador de nivel, pie de ilustración «No predice ni promete empleo»).
- Rendimiento: DPR máx. 1,5; celdas de 8–14 px; menos niveles en pantallas pequeñas.

## 6. Afirmaciones → evidencia (honestidad)
- «Lo que ya puedes respaldar» describe evidencia que la persona confirma; **no** es un pronóstico ni una promesa de resultados (sin porcentajes, testimonios, edades, ofertas ni garantías de empleo).
- Nivel propuesto a partir de evidencia confirmada: `utils/skillProposal.js:60-72`, `routes/skillMap.js:42-43`.
- Privacidad: textos corregidos según QA 13048 y ES-412 (sin GDPR/AI Act). Rutas: «catálogo aún no disponible». Hoja de vida: ES-411, no se anuncia. 18+: no publicar la frase antes de desplegar ES-409.

## 7. Verificado
`node check.cjs`: **60 escenas** (1440/1024/768/390/320 × ES/EN × claro/oscuro × inicio/demo sí/demo no) sin desbordes, objetivos táctiles, tamaños de texto, jerarquía de encabezados, ids, etiquetas del mapa recortadas o solapadas, frases prohibidas; axe (A/AA) 12 escenas sin violaciones; funcional: el terreno sube (tinta 504 → 2354 en la demo), el cursor lo levanta, pausa detiene los cuadros, fuera de pantalla se detiene, movimiento reducido es estático. Héroe a 1440 px ≈ 32 cuadros/s en Chromium sin GPU.

## 8. No verificado
Solo Chromium (Playwright). Sin Safari/Firefox, dispositivos reales, lector de pantalla ni pruebas con personas. EN sin revisión nativa («Recognise your path» pendiente de OK). Texto legal sin revisión. Rendimiento en gama baja sin medir.

## 9. Decisiones pendientes (Mauricio / Alejo)
1. Aprobar la dirección visual «mapa vivo».
2. OK al EN de la promesa.
3. Redacción de privacidad (PO).
4. Si las rutas se muestran como «aún no disponible».
5. ES-409 desplegado antes de publicar la frase 18+.
