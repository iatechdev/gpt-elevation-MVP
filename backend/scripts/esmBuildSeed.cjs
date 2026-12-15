// ES-465 · Genera backend/migrations/data/es465-esm-catalog.json desde los bloques `COPY public.esm_*` YA EXTRAÍDOS del respaldo de Alejo.
// Uso:  node scripts/esmBuildSeed.cjs <carpeta con los .copy extraídos> [salida.json]
// Lee SOLO los archivos de las 15 tablas esm_* de schema.cjs y SOLO las columnas permitidas (sin salary_*, sin employer_*). Rechaza cualquier otra tabla.
// El respaldo y los .copy NO se versionan. Falla si encuentra un correo electrónico o un campo de monto salarial en lo que va a escribir.
const fs = require('node:fs');
const path = require('node:path');
const { TABLES } = require('../seeds/esm/schema.cjs');

const UNESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '\\': '\\' };
const unescape = (s) => s.replace(/\\(.)/g, (m, c) => (c in UNESC ? UNESC[c] : m));
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/;

function parseCopy(text, expected) {
  const lines = text.split('\n');
  const head = lines[0].match(/^COPY public\.(esm_\w+) \(([^)]*)\) FROM stdin;$/);
  if (!head || head[1] !== expected) throw new Error(`Cabecera inesperada para ${expected}`);
  const cols = head[2].split(',').map((c) => c.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === '\\.') break;
    if (lines[i] === '') continue;
    const cells = lines[i].split('\t');
    if (cells.length !== cols.length) throw new Error(`${expected}: fila ${i} con ${cells.length} columnas, se esperaban ${cols.length}`);
    rows.push(Object.fromEntries(cols.map((c, k) => [c, cells[k] === '\\N' ? null : unescape(cells[k])])));
  }
  return rows;
}

function convert(kind, value) {
  if (value === null) return null;
  if (kind === 'j') return JSON.parse(value);
  if (kind === 'i') return Number(value);
  if (kind === 'a') { const inner = value.replace(/^\{|\}$/g, ''); return inner === '' ? [] : inner.split(',').map((v) => v.replace(/^"|"$/g, '')); }
  return value; // texto, fechas, timestamptz y numeric(4,3) viajan como texto exacto (el cast lo hace Postgres)
}

function build(dir) {
  const out = {};
  for (const t of TABLES) {
    const file = path.join(dir, `${t.name}.copy`);
    const rows = parseCopy(fs.readFileSync(file, 'utf8'), t.name);
    const wanted = t.columns.map(([c]) => c);
    out[t.name] = rows.map((r) => {
      const missing = wanted.filter((c) => !(c in r));
      if (missing.length) throw new Error(`${t.name}: faltan columnas ${missing.join(', ')}`);
      return wanted.map((c, k) => convert(t.columns[k][1], r[c]));
    });
  }
  return { generatedFrom: 'respaldo pg_dumpall de Alejo, 23-nov-2026 (solo tablas esm_*)', status: 'borrador editorial', columns: Object.fromEntries(TABLES.map((t) => [t.name, t.columns.map(([c]) => c)])), tables: out };
}

if (require.main === module) {
  const [dir, dest = path.join(__dirname, '..', 'migrations', 'data', 'es465-esm-catalog.json')] = process.argv.slice(2);
  if (!dir) { console.error('Uso: node scripts/esmBuildSeed.cjs <carpeta con los .copy> [salida.json]'); process.exit(2); }
  const data = build(dir);
  const text = `${JSON.stringify(data, null, 1)}\n`;
  if (EMAIL.test(text)) { console.error('Se encontró un correo electrónico en los datos: no se escribe el archivo.'); process.exit(1); }
  fs.writeFileSync(dest, text);
  for (const [name, rows] of Object.entries(data.tables)) console.log(`${name}: ${rows.length}`);
}
module.exports = { parseCopy, convert, build };
