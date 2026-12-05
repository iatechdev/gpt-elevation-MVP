# Portada «amanecer» (v7) · Entrega a desarrollo

[UX/UI-Claude] Para el Tech Lead. **Diseño aprobado** (comunicado por Mauricio en la sesión de UX/UI). Aquí no hay código de producto: es la especificación para repartir.
Referencia visual y de comportamiento: `elevation-landing-v7.html` (abrir en el navegador). Detalle de diseño: `DISENO-V7.md`. Textos ES/EN: `TEXTOS-V7.md`.
Copia privada en línea: https://claude.ai/artifact/SyWgabP8U41KkZtyHAtfZW (acceso solo si Mauricio la comparte).

## 1. Qué se aprueba
Identidad «amanecer» **de la portada pública**: paleta índigo/violeta/coral/oro/verde azulado, Playfair Display + Noto Serif + Inter, héroe animado, demostración, recorrido, menú hamburguesa ≤ 900 px, claro y oscuro.
**No** está aprobado extender la paleta al resto de la app (sigue en Cartografía). Si se quiere, es otro diseño y otro ticket.

## 2. Punto de partida en el código (origin/main e740a49c)
| Hoy | Papel en la v7 |
|---|---|
| `frontend/src/pages/LandingPage.tsx` | punto de entrada; carga diferida ya montada |
| `components/portada/Portada.tsx` (`Hero`) | se reemplaza por el héroe v7 |
| `components/portada/PortadaBody.tsx` (`TryScene`…) | se reemplaza por demostración y recorrido v7 |
| `components/landing/LandingTail.tsx` | ver §3 antes de quitar nada |
| `shell/frames.tsx` (`PublicFrame`), `shell/NavDrawer.tsx` | cabecera y menú: reutilizar comportamiento, aplicar estilo v7 |
| `cartografia/theme.tsx` | tema claro/oscuro: reutilizar; la barra de tema del prototipo **no** se implementa |
| `components/portada/useAfterFirstPaint.ts`, `useScrollToHash.ts` | reutilizar |
| `styles/fonts.css`, `assets/fonts` | las tres familias ya están empaquetadas (Inter incluida) |
| `shared/landing-content.json`, `content/useLandingContent.ts`, `backend/routes/landingContent.js` | textos editables por superadministración |

Corrección a `DISENO-V7.md`: Inter **sí** está empaquetada en el producto (`@fontsource-variable/inter`); solo el prototipo usa la del sistema, así que el producto se verá ligeramente distinto.

## 3. Decisiones que el Tech Lead / PO deben cerrar antes de repartir
1. **DECIDIDO (Mauricio): la v7 sustituye las secciones actuales** `Features`, `SkillMap`, `Languages`, `NextStep`, `Professionals` y `LandingTrust`/`LandingFaq`. Su contenido queda cubierto por «Qué hacemos», «Disponible hoy», el bloque profesional, privacidad y preguntas de la v7. Se respetan las banderas de profesionales y confianza sobre los bloques equivalentes (propuesta de UX, a confirmar en el ticket), y el pie conserva sus enlaces legales y el manifiesto.
2. **Activación:** propuesta, bandera `VITE_ENABLE_LANDING_V7` (apagada por defecto) para poder volver atrás sin revertir código.
3. **18+:** no publicar la frase hasta que ES-409 esté desplegado.
4. **Privacidad (PO), EN de «Recognise your path», rutas «aún no disponible»:** pendientes.
5. **Anclas** existentes (`/#privacidad`, `/#planes`…): conservar las que sigan enlazadas.

## 4. Textos
152 claves en el prototipo: **27 ya existen iguales** en `shared/landing-content.json`, **2 cambian** (`landing.faq.a1`, `landing.faq.a2`) y **123 son nuevas**.
- Las claves del prototipo llevan prefijos de iteración (`v5.*`, `v6.*`, `landing.v2.*`): renombrarlas a `landing.portada.*` al llevarlas al catálogo.
- Si superadministración ya guardó un texto propio para una clave que cambia, el guardado manda sobre el catálogo: revisarlo en el entorno antes de publicar.
- Hay que verificar los límites de longitud y las validaciones del backend para las claves nuevas (**no verificado**).

## 5. Especificación técnica
- **Escena** (`scene.js`, ~170 líneas, canvas 2D sin dependencias) → componente React + TypeScript. Entradas: etapa (0/1/2), pausa, movimiento reducido. Salida: ninguna. Lienzo `aria-hidden`; el estado se dice en texto.
- Etapas: luz 0 / 0,62 / 1; alcance 0,05 / 0,15 / 0,27; sendero ninguno / hasta la bandera / hasta la cumbre; nivel de ejemplo 0 / 1 / 3. Autoplay a 0,9 s y 3,4 s, una sola vez.
- Colores `--sc-*` y de interfaz: copiar de `landing.css` con alcance limitado a la portada (no tocar `tokens.css` global sin acordarlo).
- Los rótulos HTML sobre la escena usan la misma geometría que el lienzo (`--sy`: 0,83 en ancho, 1 al apilar ≤ 900 px).
- Demostración: **ejemplo fijo**, sin red, sin guardar. «Sí» amanece; «No» queda nublada.
- Enlaces: en el prototipo son inertes. «Crear cuenta» → `/login?mode=register`; «Iniciar sesión» → `/login`; legales → rutas actuales.
- Menú ≤ 900 px: botón con `aria-expanded`, cierra con Escape (devuelve el foco), al elegir enlace y al ensanchar.

## 6. Criterios de aceptación (para QA)
- [ ] Coincide con el prototipo en 1440, 1024, 768, 390 y 320 px, claro y oscuro, ES y EN, sin desborde horizontal.
- [ ] Teclado completo; foco visible; objetivos táctiles ≥ 44 px; axe A/AA sin violaciones; contraste del texto sobre la escena revisado en las tres etapas.
- [ ] «Pausar animación» detiene el dibujo; fuera de pantalla y pestaña oculta no dibuja; `prefers-reduced-motion` muestra imagen fija.
- [ ] Sin porcentajes, testimonios, edades, promesas de empleo ni de resultados; pie «No predice ni promete empleo» visible.
- [ ] La escena carga después del primer pintado y no empeora el arranque (medir antes y después).
- [ ] **Rendimiento (umbral propuesto, a aprobar):** ≥ 30 cuadros/s en un portátil con GPU y en un teléfono de gama media. El prototipo midió ~12–16 cuadros/s en Chromium **sin** GPU; con GPU **no está medido**. Si no se cumple: capa estática en caché y animar solo nubes, marca y bandera.
- [ ] Banderas de profesionales y confianza siguen funcionando; pruebas `frontend/test/landing-*` y `es-155c-portada` actualizadas, no borradas sin reemplazo.

## 7. Reparto propuesto (los tickets los crea el Tech Lead)
| # | Trabajo | Depende de |
|---|---|---|
| A | Claves ES/EN en el catálogo, validaciones y renombrado | decisiones §3 |
| B | Componente de la escena + pruebas + medición de rendimiento | — |
| C | Estilos de la portada, cabecera y menú, tema, bandera de activación | — |
| D | Héroe (usa B, C, A) | A, B, C |
| E | Qué hacemos + demostración | A, B, C |
| F | Recorrido, privacidad, disponible hoy, profesional, preguntas, cierre | A, C |
| G | QA: criterios del §6, regresión y activación | D, E, F |

B y C pueden empezar ya y en paralelo. D, E y F tocan `LandingPage.tsx`: coordinar quién lo cambia (propuesta: lo monta C con huecos). Sin estimación de horas: la pone quien lo desarrolle.

## 8. No verificado
El prototipo solo se probó en Chromium. Sin Safari/Firefox, dispositivos reales, lector de pantalla ni personas. Textos EN sin revisión nativa. Texto legal sin revisión.
