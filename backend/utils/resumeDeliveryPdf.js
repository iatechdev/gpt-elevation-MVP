// ES-471 · Escritor del PDF de la hoja de vida enriquecida. Lee SOLO el modelo de utils/resumeDocument.js (nunca la base de datos ni la solicitud).
// Diseño aprobado (maqueta de ES-471): Carta, márgenes de 0,75 in, UNA columna, sin tablas, imágenes, iconos ni cuadros de texto; una sola fuente (Inter Regular y Bold,
// incrustadas, licencia OFL en assets/fonts); texto real con mapa a Unicode; orden de lectura = orden visual; sin enlaces activos; sin autor en los metadatos.
// Las viñetas se dibujan como vectores (no son texto): el texto extraído no lleva símbolos sueltos. Colores de los tokens --v7-*.
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { LABELS } = require('./resumeDocument');

const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');
let fonts; // se leen una vez
const loadFonts = () => (fonts ??= { regular: fs.readFileSync(path.join(FONT_DIR, 'Inter-Regular.ttf')), bold: fs.readFileSync(path.join(FONT_DIR, 'Inter-Bold.ttf')) });

const PAGE = { width: 612, height: 792 }; // Carta
const MARGIN = 54; // 0,75 in
const COLOR = { ink: '#14173d', head: '#3a3796', muted: '#4b507a', line: '#d9dcf0' };
const SIZE = { name: 20, body: 10.5, heading: 11, contact: 9.5 };
const GAP = 12; // entre el texto y los años
const MAX_PAGES = 12; // tope duro: 300 datos como máximo caben de sobra; si no, es un error y no un archivo gigante
const RENDER_TIMEOUT_MS = 10000;

function render(model, contactText) {
  const f = loadFonts();
  const doc = new PDFDocument({
    size: [PAGE.width, PAGE.height], margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN }, lang: model.lang, bufferPages: false,
    info: { Title: LABELS[model.lang].title, Producer: 'Elevation', Creator: 'Elevation' }, // sin autor ni nombre en los metadatos
  });
  doc.registerFont('R', f.regular); doc.registerFont('B', f.bold);
  const chunks = [];
  let pages = 1;
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), pages })); doc.on('error', reject); });

  const width = PAGE.width - MARGIN * 2; const bottom = PAGE.height - MARGIN;
  doc.on('pageAdded', () => { pages += 1; if (pages > MAX_PAGES) throw new Error('too_many_pages'); });
  const room = (height) => { if (doc.y + height > bottom) { doc.addPage(); doc.x = MARGIN; } };
  const heightOf = (text, w, font = 'R', size = SIZE.body) => { doc.font(font).fontSize(size); return doc.heightOfString(text, { width: w }); };

  // Cabecera: nombre, titular y contacto.
  doc.x = MARGIN; doc.y = MARGIN;
  if (model.header.name) { doc.font('B').fontSize(SIZE.name).fillColor(COLOR.ink).text(model.header.name, MARGIN, doc.y, { width }); }
  if (model.header.headline) { doc.font('R').fontSize(SIZE.body).fillColor(COLOR.muted).text(model.header.headline.text, MARGIN, doc.y + 1, { width }); }
  if (model.header.objective) { doc.font('B').fontSize(SIZE.body).fillColor(COLOR.ink).text(`${model.header.objective.label}: ${model.header.objective.text}`, MARGIN, doc.y + 1, { width }); } // ES-544
  if (contactText) { doc.font('R').fontSize(SIZE.contact).fillColor(COLOR.muted).text(contactText, MARGIN, doc.y + 2, { width }); }

  for (const section of model.sections) {
    const first = section.blocks[0];
    const firstHeight = first.kind === 'entry' ? heightOf(`${first.title}${first.detail ? ` · ${first.detail}` : ''}`, width - 90, 'B') : heightOf(first.kind === 'story' || first.kind === 'card' ? first.title : `${first.heading ? `${first.heading} ` : ''}${first.text}`, width);
    room(SIZE.heading + 14 + 8 + firstHeight);
    doc.y += 12;
    doc.font('B').fontSize(SIZE.heading).fillColor(COLOR.head).text(section.heading, MARGIN, doc.y, { width });
    const ruleY = doc.y + 2;
    doc.moveTo(MARGIN, ruleY).lineTo(MARGIN + width, ruleY).lineWidth(0.75).strokeColor(COLOR.line).stroke();
    doc.y = ruleY + 6;

    // Viñetas seguidas se dibujan como una sola lista (las viñetas son vectores, no texto).
    let pending = [];
    const flush = () => {
      if (pending.length === 0) return;
      doc.font('R').fontSize(SIZE.body).fillColor(COLOR.ink).list(pending, MARGIN, doc.y, { width, bulletRadius: 1.4, textIndent: 11, bulletIndent: 2, lineGap: 1.5 });
      doc.x = MARGIN; pending = [];
    };
    for (const block of section.blocks) {
      if (block.kind === 'bullet') { pending.push(block.text); continue; }
      flush();
      if (block.kind === 'story') {
        // ES-489: logro confirmado = título en negrita y, debajo, lo que la persona dijo (situación, acciones, resultado) como viñetas.
        room(heightOf(block.title, width, 'B') + (block.lines[0] ? heightOf(block.lines[0], width - 11) : 0) + 6);
        doc.font('B').fontSize(SIZE.body).fillColor(COLOR.ink).text(block.title, MARGIN, doc.y + 3, { width });
        if (block.lines.length) {
          doc.font('R').fontSize(SIZE.body).fillColor(COLOR.ink).list(block.lines, MARGIN, doc.y + 1, { width, bulletRadius: 1.4, textIndent: 11, bulletIndent: 2, lineGap: 1.5 });
          doc.x = MARGIN;
        }
        continue;
      }
      if (block.kind === 'card') {
        // ES-491: «Qué puedo aportar»: la capacidad en negrita y, debajo, la frase de la persona que la respalda.
        room(heightOf(block.title, width, 'B') + (block.text ? heightOf(block.text, width) : 0) + 6);
        doc.font('B').fontSize(SIZE.body).fillColor(COLOR.ink).text(block.title, MARGIN, doc.y + 3, { width });
        if (block.text) doc.font('R').fontSize(SIZE.body).fillColor(COLOR.muted).text(block.text, MARGIN, doc.y, { width });
        continue;
      }
      if (block.kind === 'inline') {
        // ES-491: con encabezado de categoría, «Categoría: A · B» en un solo párrafo (la categoría en negrita).
        if (block.heading) {
          room(heightOf(`${block.heading}: ${block.text}`, width) + 2);
          doc.font('B').fontSize(SIZE.body).fillColor(COLOR.ink).text(`${block.heading}: `, MARGIN, doc.y + 2, { width, continued: true });
          doc.font('R').text(block.text, { width });
          doc.x = MARGIN;
          continue;
        }
        room(heightOf(block.text, width));
        doc.font('R').fontSize(SIZE.body).fillColor(COLOR.ink).text(block.text, MARGIN, doc.y, { width });
        continue;
      }
      // entrada: «Título · Detalle» a la izquierda (el título en negrita) y los años a la derecha, en la misma línea.
      doc.font('R').fontSize(SIZE.body);
      const dateWidth = block.dates ? doc.widthOfString(block.dates) : 0;
      const leftWidth = block.dates ? width - dateWidth - GAP : width;
      const leftText = block.detail ? `${block.title} · ${block.detail}` : block.title;
      const height = heightOf(leftText, leftWidth, block.emphasis ? 'B' : 'R');
      room(height + 5);
      const y0 = doc.y + 3;
      if (block.emphasis && block.detail) {
        doc.font('B').fontSize(SIZE.body).fillColor(COLOR.ink).text(block.title, MARGIN, y0, { width: leftWidth, continued: true });
        doc.font('R').text(` · ${block.detail}`, { width: leftWidth });
      } else {
        doc.font(block.emphasis ? 'B' : 'R').fontSize(SIZE.body).fillColor(COLOR.ink).text(leftText, MARGIN, y0, { width: leftWidth });
      }
      const yEnd = doc.y;
      if (block.dates) { doc.font('R').fontSize(SIZE.body).fillColor(COLOR.muted).text(block.dates, MARGIN + width - dateWidth, y0, { width: dateWidth + 1, lineBreak: false }); }
      doc.x = MARGIN; doc.y = yEnd;
      // ES-554: las líneas confirmadas de la experiencia, como viñetas bajo su cargo.
      if (Array.isArray(block.lines) && block.lines.length) {
        const texts = block.lines.map((line) => line.text);
        room(heightOf(texts[0], width - 11) + 2);
        doc.font('R').fontSize(SIZE.body).fillColor(COLOR.ink).list(texts, MARGIN, doc.y + 1, { width, bulletRadius: 1.4, textIndent: 11, bulletIndent: 2, lineGap: 1.5 });
        doc.x = MARGIN;
      }
    }
    flush();
  }
  doc.end();
  return done;
}

/** model: salida de buildDocument. contactText: línea ya validada (o ''). Devuelve un Buffer con el PDF. Falla con Error (sin contenido en el mensaje). */
async function renderWithPages(model, contactText = '') {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('render_timeout')), RENDER_TIMEOUT_MS); });
  try { return await Promise.race([render(model, contactText), timeout]); } finally { clearTimeout(timer); }
}
async function renderResumePdf(model, contactText = '') { return (await renderWithPages(model, contactText)).buffer; }
/** ES-530: cuántas páginas ocuparía este documento (sin contacto: el contacto no cambia el total de forma apreciable). null si no se pudo calcular. */
async function countPages(model) { try { return (await renderWithPages(model, '')).pages; } catch { return null; } }

module.exports = { renderResumePdf, countPages, PAGE, MARGIN, MAX_PAGES, RENDER_TIMEOUT_MS };
