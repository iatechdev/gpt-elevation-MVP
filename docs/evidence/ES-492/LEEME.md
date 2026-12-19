# ES-492 · evidencia visual (maqueta vs implementación)

`lado-a-lado-{375,768,1280}.jpg`: cada sección (héroe, piloto, pasos, cómo funciona, privacidad, cierre), maqueta a la izquierda e implementación a la derecha.

- La «maqueta» es una réplica local (`maqueta-replica/`) hecha con el CSS y el HTML de la pestaña «Después (v2)» del artefacto aprobado, sin la barra de la maqueta; no es una captura del artefacto (no se pudo abrir sin sesión). Es una réplica: puede diferir en detalles.
- Hallazgo: en el CSS de la maqueta, `.final>*{position:relative}` pisa a `.blob{position:absolute}`; la mancha verde del cierre queda en el flujo y la banda mide ~720–740 px con el título al fondo. En la implementación la mancha es un pseudo-elemento absoluto y la banda mide 343–432 px.
- Las capturas de la implementación son de elementos con la cabecera fija de la app encima en algunos recortes.
