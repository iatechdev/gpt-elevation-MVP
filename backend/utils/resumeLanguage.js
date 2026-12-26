// ES-531 (HU-05): idioma de una hoja de vida SIN IA. Cuenta palabras funcionales frecuentes de cada idioma en el texto ya extraído.
// Devuelve 'es' | 'en' | null. null = texto corto o ambiguo: el cliente no cambia nada. Función pura: no guarda ni envía el texto a ningún lado.
const ES = new Set(['de', 'la', 'el', 'en', 'y', 'con', 'para', 'por', 'que', 'los', 'las', 'del', 'un', 'una', 'al', 'se', 'su', 'sus', 'como', 'más', 'desde', 'entre', 'sobre', 'también', 'trabajo', 'experiencia', 'años', 'responsable', 'gestión', 'equipo']);
const EN = new Set(['the', 'and', 'of', 'to', 'in', 'with', 'for', 'at', 'on', 'by', 'an', 'a', 'is', 'as', 'from', 'that', 'this', 'was', 'were', 'led', 'across', 'over', 'work', 'experience', 'years', 'responsible', 'management', 'team']);
const MIN_WORDS = 40; // por debajo no hay base para decidir
const MARGIN = 0.2; // el ganador debe superar al otro en al menos 20 %
const MAX_CHARS = 60000; // una hoja real no pasa de aquí; evita trabajo inútil con texto hostil

function detectResumeLanguage(text) {
  if (typeof text !== 'string' || text.length === 0) return null;
  const words = text.slice(0, MAX_CHARS).toLowerCase().match(/[a-záéíóúüñ]+/g) ?? [];
  if (words.length < MIN_WORDS) return null;
  let es = 0; let en = 0;
  for (const word of words) { if (ES.has(word)) es += 1; if (EN.has(word)) en += 1; }
  const accents = (text.slice(0, MAX_CHARS).match(/[áéíóúñ¿¡]/gi) ?? []).length;
  es += Math.min(accents, words.length / 40); // los acentos y la ñ empujan un poco hacia español, con tope bajo
  if (es + en < 8) return null;
  if (es > en * (1 + MARGIN)) return 'es';
  if (en > es * (1 + MARGIN)) return 'en';
  return null;
}

module.exports = { detectResumeLanguage };
