// ES-301: versión del aviso de privacidad y de los términos que acepta quien se registra. DEBE ser igual a TERMS.version de backend/utils/terms.js
// (la prueba es-301-legal.test.mjs lo comprueba). Un cambio de fondo del texto sube la versión en AMBOS lados. Solo se exige al REGISTRARSE (o aceptar una invitación): las cuentas ya creadas conservan la suya y no se les pide aceptar de nuevo.
export const TERMS_VERSION = 'piloto-0.1'

// ES-409: versión de la declaración de 18 años o más. DEBE ser igual a ADULT.version de backend/utils/adult.js (lo comprueba es-409-declaracion-edad.test.mjs).
export const ADULT_VERSION = '2026-11-v1'
