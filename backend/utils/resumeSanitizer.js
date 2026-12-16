// ES-109 (criterio 8): depuración de datos de contacto del texto de una hoja de vida ANTES de enviarlo a la IA.
// Reglas deterministas y de MEJOR ESFUERZO (no promete eliminar el 100 % de lo que alguien escriba en texto libre). Quita: correos, teléfonos,
// direcciones postales, enlaces y perfiles en redes, y números de documento de identidad. No toca nombres, cargos, organizaciones ni habilidades.
// Falla CERRADO: si tras limpiar aún se detecta contacto, o el texto no sirve, lanza ResumeSanitizeError y NO se llama a la IA.
// Nunca registra el texto (ni el original ni el depurado).
const { normalizeText } = require('./promptSafety');

class ResumeSanitizeError extends Error {
  constructor(code) { super('No se pudo depurar el texto de la hoja de vida.'); this.code = code; }
}
const MAX_CHARS = 100000; // acota el tiempo de las reglas y el costo de IA
const MIN_CHARS = 40;     // menos que esto no es una hoja de vida legible (p. ej. un PDF escaneado sin texto)

const YEAR = '(?:19|20)\\d{2}';
const isYearToken = (token) => new RegExp(`^${YEAR}$`).test(token);
// Etiquetas de contacto: se quita la etiqueta y el resto de la línea («LinkedIn: juanperez», «Tel.: …», «Dirección: …»).
const LABELS = /^[^\S\n]*(?:e-?mail|correo(?: electr[oó]nico)?|tel[eé]fono|tel\.?|cel(?:ular)?\.?|m[oó]vil|whats\s?app|phone|mobile|linkedin|github|gitlab|behance|dribbble|twitter|instagram|facebook|telegram|skype|portafolio|portfolio|website|web|sitio web|p[aá]gina web|direcci[oó]n|domicilio|address|home address|vivo en)\b[^\n]*$/gim;
// Datos personales que no hacen falta para leer la trayectoria y que sesgan: edad, nacimiento, estado civil, nacionalidad, sexo/género, religión.
// Con etiqueta y dos puntos o guion se quita la línea («Fecha de nacimiento: 12/03/1990»). Sin dos puntos solo formas inequívocas, para no borrar contenido
// profesional («10 años de experiencia en análisis», «Single sign-on con Okta»): una línea que EMPIEZA con una de estas palabras solo se quita si encaja con la forma de un dato personal.
const PERSONAL_LABEL = /^[^\S\n]*(?:fecha de nacimiento|f\.? ?de nacimiento|lugar de nacimiento|nacimiento|nacido(?:\/a)?|nacida|edad|estado civil|nacionalidad|sexo|g[eé]nero|religi[oó]n|date of birth|birth ?date|birthplace|place of birth|dob|born|age|marital status|civil status|nationality|citizenship|gender|sex|religion)[^\S\n]*(?::|-|–|—)[^\n]*$/gim;
const PERSONAL_FORMS = [
  /^[^\S\n]*(?:fecha de nacimiento|date of birth|birth ?date)\b[^\n]{0,60}$/,                                                         // «Fecha de nacimiento 12/03/1990»
  /^[^\S\n]*d\.?o\.?b\.?[^\S\n]*\d[^\n]{0,40}$/,                                                                                    // «DOB 12/03/1990»
  /^[^\S\n]*(?:edad|age)[^\S\n]+\d{1,3}\b[^\n]{0,20}$/,                                                                              // «Edad 34»
  /^[^\S\n]*(?:nacionalidad|nationality|citizenship)[^\S\n]+[a-zñáéíóúü]+(?:[^\S\n]+[a-zñáéíóúü]+){0,2}[^\S\n]*$/,                   // «Nacionalidad colombiana»
  /^[^\S\n]*(?:tengo|i am|i'm)[^\S\n]+\d{2}[^\S\n]*(?:años|years old|y\.o\.)?[^\n]{0,30}$/,                                           // «Tengo 34 años»
  /^[^\S\n]*\d{2}[^\S\n]{0,3}(?:años|years old|yo)(?:[^\S\n]+de[^\S\n]+edad)?[^\S\n]*[.,;|·]?[^\S\n]*$/,                              // la línea es solo «34 años»
  /^[^\S\n]*\d{2}[^\S\n]*años[^\S\n]+de[^\S\n]+edad\b[^\n]{0,40}$/,                                                                  // «34 años de edad, casada»
  /^[^\S\n]*(?:nació|nacio|nacido|nacida)(?![a-zñáéíóúü])(?=[^\n]*(?:\d|[^\S\n](?:el|en)[^\S\n]))[^\n]{0,60}$/,                              // «Nació el 12 de marzo»
  /^[^\S\n]*born[^\S\n]+(?:(?:on[^\S\n]+)?(?:[a-z]+[^\S\n]+)?\d|in[^\S\n]+[a-záéíóúñ]+(?:,?[^\S\n]+[a-záéíóúñ]+){0,2}[^\S\n]*$)[^\n]{0,40}/,    // «Born March 12, 1990», «Born in Medellín»
  /^[^\S\n]*(?:soltero|soltera|casado|casada|divorciado|divorciada|viudo|viuda|uni[oó]n libre|single|married|divorced|widowed)[^\S\n]*(?:$|[,.;|·][^\n]{0,40}$)/, // «Casado, 2 hijos»; no «Single sign-on»
];
const PERSONAL_LINE = new RegExp(PERSONAL_FORMS.map((form) => form.source).join('|'), 'gim');
const URL = /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
// Dominios sin esquema (p. ej. «linkedin.com/in/ana», «ana-gomez.dev»). Se detectan por TOKENS (separados por espacios) en tiempo lineal:
// una expresión regular anidada sobre texto hostil se vuelve cuadrática.
const TLDS = new Set(['com', 'net', 'org', 'io', 'dev', 'me', 'co', 'app', 'ai', 'info', 'biz', 'edu', 'gov', 'xyz', 'site', 'online', 'tech', 'design', 'studio', 'page', 'link', 'pro', 'cloud', 'ly', 'gl', 'to', 'cc', 'ee', 'sh', 'is', 'es', 'mx', 'ar', 'cl', 'pe', 'br', 'uk', 'us', 'de', 'fr', 'it']);
const LABEL = /^[a-z0-9][a-z0-9-]*$/i;
function isDomainToken(raw) {
  if (raw.length > 300) return true; // un «token» de más de 300 caracteres no es una palabra: se trata como enlace y se quita
  const core = tokenCore(raw);
  const host = core.split(/[/?#]/, 1)[0];
  if (!host.includes('.')) return false;
  const labels = host.split('.');
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label))) return false;
  return TLDS.has(labels[labels.length - 1].toLowerCase());
}
const tokenCore = (raw) => raw.replace(/^[("'<\[¿¡]+/, '').replace(/[)"'>\],;:!?]+$/, '').replace(/\.+$/, '');
// ES-475: nombres de tecnologías que se escriben igual que un dominio. Lista cerrada y solo para el token COMPLETO: con ruta, consulta,
// subdominio o cualquier otro añadido («socket.io/ana», «ana.bun.sh») es un enlace.
// Para TODAS las reglas siguen siendo un dominio (se quitan en el mismo punto), así que las demás reglas ven exactamente el mismo texto
// que verían sin la excepción: ni alargan una línea, ni se interponen entre una etiqueta y su valor, ni parten un teléfono.
// Solo al final se devuelve el nombre a su sitio, y únicamente si ninguna otra regla quitó nada de su línea.
const TECH_NAMES = new Set(['asp.net', 'socket.io', 'spring.io', 'bun.sh']);
const isTechToken = (raw) => raw.length <= 300 && TECH_NAMES.has(tokenCore(raw).toLowerCase());
const hasTechToken = (text) => { for (const m of text.matchAll(/\S+/g)) if (isTechToken(m[0])) return true; return false; };
const hasDomain = (text, except = () => false) => { for (const m of text.matchAll(/\S+/g)) if (isDomainToken(m[0]) && !except(m[0])) return true; return false; };
const EMAIL = /(?<![a-z0-9._%+-])[a-z0-9._%+-]{1,64}\s{0,5}(?:@|\(\s{0,3}at\s{0,3}\)|\[\s{0,3}at\s{0,3}\]|\s{1,3}arroba\s{1,3})\s{0,5}[a-z0-9-]{1,63}(?:\s{0,5}(?:\.|\(\s{0,3}dot\s{0,3}\)|\[\s{0,3}dot\s{0,3}\]|\s{1,3}punto\s{1,3})\s{0,5}[a-z0-9-]{1,63}){1,6}/gi;
const HANDLE = /(?<![\w@])@[a-z0-9_.]{3,30}\b/gi;
// Teléfonos: secuencias de 7–15 dígitos con separadores; se descartan años y rangos de años.
const PHONE = /(?<![\w.])(?:\+|00)?\(?\d[\d\s().‐-―-]{5,22}\d(?![\w])/g;
// Calle/carrera/avenida/street + número, o «Cl. 45 # 12-34». Se quita la línea completa.
const STREET = /\b(?:calle|carrer|rua|rúa|passeig|paseo|rue|cll?\.?|carrera|cra?\.?|kr|avenida|av\.?|diagonal|dg\.?|transversal|tv\.?|autopista|circular|manzana|mz|street|st\.|avenue|ave\.?|road|rd\.?|boulevard|blvd\.?|lane|ln\.?|drive|dr\.?|apartado a[eé]reo|apto\.?|barrio)\b[^\n]{0,40}?(?:#|n[°ºo]\.?|no\.?)?\s*\d+[a-z]?\b[^\n]*/gi;
// Estilo anglosajón: el número va ANTES del nombre de la calle («123 Main Street, Springfield»).
const STREET_US = /\b\d{1,5}[a-z]?\s{1,3}(?:[a-z.]{1,20}\s{1,3}){1,3}(?:street|st\.?|avenue|ave\.?|road|rd\.?|boulevard|blvd\.?|lane|ln\.?|drive|dr\.?|way|court|ct\.?|plaza|place|pl\.?)(?![a-z])[^\n]*/gi;
const POSTAL = /\b(?:c\.?p\.?|zip|c[oó]digo postal|postal code)\s*:?\s*[a-z0-9-]{4,10}\b/gi;
// Documentos de identidad: con etiqueta (cualquier valor alfanumérico razonable) y formatos autoexplicativos.
const ID_LABEL = /\b(?:c\.?\s?c\.?|c[eé]dula(?: de ciudadan[ií]a)?|c[eé]dula de extranjer[ií]a|c\.?\s?e\.?|tarjeta de identidad|t\.?\s?i\.?|dni|nie|nit|rut|curp|rfc|cpf|cnpj|ssn|passport|pasaporte|documento(?: de identidad)?|identificaci[oó]n|id number|n[uú]mero de documento|licencia de conducir)(?![a-z0-9])\s*(?:n[°ºo]\.?|no\.?|num\.?|n[uú]mero|#|:)?\s*[a-z0-9][a-z0-9.\- ]{4,20}[a-z0-9]/gi;
const ID_SHAPES = [
  /\b\d{3}-\d{2}-\d{4}\b/g,                  // SSN
  /\b\d{1,3}(?:\.\d{3}){3}\b/g,              // cédula colombiana de 10 dígitos con puntos
  /\b\d{2}\.\d{3}\.\d{3}-[\dk]\b/gi,         // RUT chileno
  /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,          // CPF
  /\b\d{8}[a-z]\b/gi,                        // DNI español
  /\b[xyz]\d{7}[a-z]\b/gi,                   // NIE
  /\b[a-z]{4}\d{6}[a-z]{6}[a-z0-9]\d\b/gi,   // CURP
];

const digitsOf = (value) => value.replace(/\D/g, '');
function phoneLike(candidate) {
  const digits = digitsOf(candidate);
  if (digits.length < 7 || digits.length > 15) return false;
  const tokens = candidate.split(/[^\d]+/).filter(Boolean);
  if (tokens.every(isYearToken)) return false;                                  // «2018 2021», «2021-2026»
  if (/^\(?\d{1,2}\)?\s*[-–—]\s*\d{1,2}$/.test(candidate.trim())) return false;
  if (/^\d{1,3}(?:\.\d{3})+$/.test(candidate.trim())) return false;              // cifras con puntos de miles («1.200.000»)
  return true;
}

// ES-476: dos reglas se llevan texto profesional: «TI» es también «tecnologías de la información» (ID_LABEL borra lo que sigue) y «Web» abre
// cargos como «Web developer» (LABELS borra la línea). Las reglas NO cambian: se quita exactamente lo mismo, en el mismo punto, y solo al final
// se devuelve lo quitado, y únicamente si encaja con estas formas cerradas y su línea entera pasa `safeToRestore`. Ante la duda, no se devuelve.
const TI_PHRASE = /^TI[^\S\n]+(?:con|y|e|para|and|with|en|in|senior|junior|corporativ[ao]|empresarial)(?![\p{L}\p{N}])[^\n]*$/u;
const WEB_PHRASE = /^[^\S\n]*web[^\S\n]+(?:developer|development|designer|design|engineer|engineering|apps?|applications?|services|performance|analytics|accessibility|technologies|programming|architecture|scraping|m[aá]ster)(?:[^\S\n]*$|[^\S\n]+(?:with|using|in|at|and|for|con|en|y|para)(?![\p{L}\p{N}])[^\n]*$)/iu;
const claimTI = (match) => TI_PHRASE.test(match); // la línea entera se comprueba al devolverla: el tramo se corta a media palabra
const claimWeb = (match) => WEB_PHRASE.test(match) && safeToRestore(match);
// Vocabulario de dato personal, de documento o de contacto (se compara en minúsculas y sin tildes). Con cualquiera de estas palabras no se devuelve nada.
const NOT_RESTORABLE = new RegExp(['edad', 'age\\b', 'aged', 'years old', 'y\\.o', 'nacimiento', 'nacid', 'nacio', 'born', 'birth', '\\bdob\\b',
  'casad', 'solter', 'divorci', 'viud', 'union libre', 'married', 'single', 'widow', 'espos', 'conyuge', 'spouse', '\\bwife', 'husband', '\\bhij[oa]', 'children', '\\bkids',
  'nacionalidad', 'nationality', 'citizen', 'colombian', 'venezolan', 'mexican', 'peruan', 'argentin', 'chilen', 'ecuatorian',
  'sexo', 'genero', 'gender', '\\bsex\\b', '\\b(?:fe)?male\\b', 'hombre', 'mujer', 'masculin', 'femenin', 'religi', 'catolic', 'cristian', 'judi[oa]', 'musulm', 'discapacidad', 'disabilit',
  'tarjeta', 'identidad', 'identific', 'documento', 'cedula', '\\bc\\.?\\s?[ce]\\b', 'pasaporte', 'passport', 'expedid', 'numero', '\\bno\\.', '\\bnum\\b', '#', '\\bid\\b', '\\b(?:dni|nie|nit|rut|curp|rfc|cpf|cnpj|ssn)\\b', 'licencia de conducir',
  '\\bc\\.?p\\b', '\\bzip\\b', 'postal', '\\b(?:calle|carrera|carrer|cll?|cra?|kr|rua|rue|passeig|paseo|avenida|av|ave|avenue|diagonal|dg|transversal|tv|autopista|circular|manzana|mz|apartado|apto|street|st|road|rd|boulevard|blvd|lane|ln|drive|dr)\\b', 'direccion', 'domicilio', 'address', '\\bvivo\\b', 'resid', 'barrio', '\\blive[sd]?\\b',
  '\\btel\\b', 'telefono', '\\bcel\\b', 'celular', 'movil\\b', '\\bmobile\\b', '\\bphone', 'whats', 'linkedin', 'github', 'gitlab', 'behance', 'dribbble', 'twitter', 'instagram', 'facebook', 'telegram', 'skype', 'portafolio', 'portfolio',
  'usuario\\s*:', 'username', 'perfil\\s*:', 'correo', 'e-?mail', 'contacto', 'contact\\b', 'arroba', '\\bpunto\\b', '\\bdot\\b', '\\(\\s*at\\s*\\)', '\\[\\s*at\\s*\\]', 'www', 'https?',
  'enferm', 'diagnos', 'embaraz', 'pregnan', 'diabet', 'cancer', '\\b(?:vih|hiv|gay)\\b', 'lesbian', 'sindicat',
  'veinti', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'twenty', 'thirty', 'forty', 'fifty', 'sixty'].join('|'));
// Los únicos números admitidos: un año («2019») y «N años de experiencia».
const ALLOWED_NUMBERS = /(?<![\p{N}/.-])(?:19|20)\d{2}(?![\p{N}/.])|(?<![\p{N}])\d{1,2}\+?[^\S\n]+(?:anos de experiencia|years of experience)/gu;
function safeToRestore(line) {
  if (line.includes('@') || hasDomain(line, isTechToken) || otherSignals(line)) return false;
  const plain = line.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return !NOT_RESTORABLE.test(plain) && !/\p{N}/u.test(plain.replace(ALLOWED_NUMBERS, ''));
}
const mightRestore = (text) => hasTechToken(text) || /\bTI\b/.test(text) || /^[^\S\n]*web\b/im.test(text);

// Quita lo que encaja con `pattern` (salvo lo que `keep` conserve). `state` = { text, marks, wounds }: `marks` es lo pendiente de devolver
// (nombres de tecnología y, con `claim`, frases de ES-476) y `wounds` los puntos donde una regla quitó algo que no se va a devolver.
function cut(state, pattern, { keep = () => false, wound = true, onCut = null, claim = null } = {}) {
  const ranges = [];
  const lost = [];
  let gone = 0;
  const found = [];
  state.text = state.text.replace(pattern, (...args) => {
    const match = args[0]; const at = args[args.length - 2];
    if (!match.length || keep(match)) return match;
    ranges.push([at, at + match.length]);
    if (claim && claim(match)) {
      // lo que ya estaba pendiente dentro de este tramo (un nombre de tecnología) viaja dentro de la frase, en su sitio
      let token = match;
      const inside = state.marks.filter((mark) => mark.at > at && mark.at <= at + match.length).sort((a, b) => b.at - a.at);
      for (const mark of inside) token = token.slice(0, mark.at - at) + mark.token + token.slice(mark.at - at);
      if (inside.length) state.marks = state.marks.filter((mark) => !inside.includes(mark));
      found.push({ at: at - gone, token, phrase: true });
    } else {
      lost.push(at - gone);
      if (onCut) onCut(match, at - gone, found);
    }
    gone += match.length;
    return '';
  });
  if (!ranges.length || !state.track) return;
  const move = (points) => {
    points.sort((a, b) => a.at - b.at);
    let i = 0; let before = 0;
    for (const point of points) {
      while (i < ranges.length && ranges[i][1] <= point.at) { before += ranges[i][1] - ranges[i][0]; i += 1; }
      point.at = (i < ranges.length && ranges[i][0] < point.at ? ranges[i][0] : point.at) - before;
    }
  };
  move(state.marks); move(state.wounds);
  state.marks.push(...found);
  if (wound) for (const at of lost) state.wounds.push({ at });
}

function strip(state, firstPass) {
  const restoring = firstPass && state.track && !state.namesOnly;
  cut(state, LABELS, { claim: restoring ? claimWeb : null }); cut(state, PERSONAL_LABEL); cut(state, PERSONAL_LINE);
  cut(state, EMAIL);
  cut(state, URL);
  cut(state, /\S+/g, {
    keep: (token) => !isDomainToken(token), wound: false,
    onCut: firstPass && state.track ? (token, at, found) => { if (isTechToken(token)) found.push({ at, token }); } : null,
  });
  cut(state, HANDLE);
  cut(state, ID_LABEL, { claim: restoring ? claimTI : null });
  for (const shape of ID_SHAPES) cut(state, shape);
  cut(state, POSTAL); cut(state, STREET); cut(state, STREET_US);
  cut(state, PHONE, { keep: (match) => !phoneLike(match) });
}

// Devuelve a su sitio lo pendiente, línea por línea: nada si otra regla quitó algo en esa línea y, cuando hay una frase de ES-476,
// nada tampoco si la línea ya recompuesta no pasa `safeToRestore`.
function withRestored({ text, marks, wounds }) {
  marks.sort((a, b) => a.at - b.at); wounds.sort((a, b) => a.at - b.at);
  let out = ''; let done = 0; let w = 0; let i = 0;
  while (i < marks.length) {
    const lineStart = marks[i].at === 0 ? 0 : text.lastIndexOf('\n', marks[i].at - 1) + 1;
    let lineEnd = text.indexOf('\n', marks[i].at);
    if (lineEnd < 0) lineEnd = text.length;
    let line = ''; let from = lineStart; let phrase = false;
    for (; i < marks.length && marks[i].at <= lineEnd; i++) {
      line += text.slice(from, marks[i].at) + marks[i].token;
      from = marks[i].at;
      phrase = phrase || Boolean(marks[i].phrase);
    }
    line += text.slice(from, lineEnd);
    while (w < wounds.length && wounds[w].at < lineStart) w += 1;
    if (w < wounds.length && wounds[w].at <= lineEnd) continue;
    if (phrase && !safeToRestore(line)) continue;
    out += text.slice(done, lineStart) + line;
    done = lineEnd;
  }
  return out + text.slice(done);
}

// Señales que NO deben sobrevivir a la limpieza (el servidor las comprueba de nuevo y falla cerrado).
function otherSignals(text) {
  if (new RegExp(PERSONAL_LABEL.source, 'im').test(text) || new RegExp(PERSONAL_LINE.source, 'im').test(text)) return true;
  for (const match of text.matchAll(PHONE)) if (phoneLike(match[0])) return true;
  return ID_SHAPES.some((shape) => new RegExp(shape.source, shape.flags.replace('g', '')).test(text));
}
function leftover(text, except) {
  if (new RegExp(EMAIL.source, 'i').test(text) || /\b(?:https?:\/\/|www\.)\S/i.test(text)) return true;
  if (hasDomain(text, except)) return true;
  return otherSignals(text);
}
// Para lo que devuelve el modelo: un nombre de la lista no es contacto por sí mismo; con él presente, el texto se rechaza si alguna regla
// quitaría algo al verlo sin el nombre.
function containsContact(text) {
  if (!hasTechToken(text)) return leftover(text);
  if (leftover(text, isTechToken)) return true;
  const state = { text, track: true, namesOnly: true, marks: [], wounds: [] };
  strip(state, true);
  return state.wounds.length > 0 || leftover(state.text);
}

// -> { text, removed } con `removed` = número de fragmentos quitados (sin contenido). Lanza ResumeSanitizeError si no es seguro continuar.
function sanitizeResumeText(raw) {
  if (typeof raw !== 'string') throw new ResumeSanitizeError('no_text');
  if (raw.length > MAX_CHARS * 2) throw new ResumeSanitizeError('too_long');
  // NFKC primero: «＠» y los dígitos de ancho completo se vuelven «@» y 0-9 y las reglas los ven (QA ES-109).
  let text = normalizeText(raw.normalize('NFKC'));
  if (text.length > MAX_CHARS) throw new ResumeSanitizeError('too_long');
  let removed = 0;
  const state = { text, track: mightRestore(text), marks: [], wounds: [] };
  // Dos pasadas: lo que una regla deja al quitar otra (p. ej. un teléfono tras quitar su etiqueta) se limpia en la segunda.
  for (let pass = 0; pass < 2; pass++) {
    const before = state.text;
    strip(state, pass === 0);
    if (state.text !== before) removed += 1;
  }
  const tidy = (value) => value.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  text = tidy(state.text);
  if (leftover(text)) throw new ResumeSanitizeError('contact_remaining');
  if (text.length < MIN_CHARS) throw new ResumeSanitizeError('no_text');
  if (state.marks.length) {
    const restored = tidy(withRestored(state));
    if (!leftover(restored, isTechToken)) text = restored; // ante la duda, se entrega el texto sin devolver nada
  }
  return { text, removed };
}
module.exports = { sanitizeResumeText, ResumeSanitizeError, containsContact, MAX_CHARS, MIN_CHARS };
