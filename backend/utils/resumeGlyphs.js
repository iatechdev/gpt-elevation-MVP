// ES-471 · Caracteres que la fuente incrustada (Inter) NO puede dibujar (emoji, CJK, árabe…). Un carácter sin glifo sale como recuadro vacío y su texto extraído trae NUL,
// así que se quita ANTES de armar el documento y se cuenta para avisarlo en la vista previa. Cirílico, griego, acentos y ñ sí tienen glifo.
// Se consulta la MISMA fuente que usa el PDF (nada de listas de rangos a mano). fontkit ya viene con pdfkit; se declara en package.json para no depender de un hoisting casual.
const path = require('node:path');
const fontkit = require('fontkit');

const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');
let fonts = null;
const loaded = () => (fonts ??= ['Inter-Regular.ttf', 'Inter-Bold.ttf'].map((file) => fontkit.openSync(path.join(FONT_DIR, file))));
// Un carácter se acepta solo si lo dibujan AMBAS tintas (regular y negrita).
const drawable = (codePoint) => loaded().every((font) => font.hasGlyphForCodePoint(codePoint));

/** { text, omitted }: `text` sin los caracteres sin glifo (espacios sobrantes colapsados); `omitted` = cuántos caracteres se quitaron. */
function stripUnsupported(text) {
  let omitted = 0; let out = '';
  for (const ch of String(text ?? '')) { if (drawable(ch.codePointAt(0))) out += ch; else omitted += 1; }
  return omitted === 0 ? { text: out, omitted } : { text: out.replace(/\s+/g, ' ').trim(), omitted };
}

module.exports = { stripUnsupported };
