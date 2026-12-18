// backend/utils/safety.js
// Detector de riesgo y respuesta de seguridad (ES-21, RF-14). AYUDA LIMITADA, no un sistema clínico ni una garantía:
// cero casos detectados no significa que no haya riesgo.
//
// LÍMITES CONOCIDOS (se prueban y se documentan en docs/elevation-skillmap/16-LIMITES-Y-FRONTERA-PRIVADA.md):
//  - Sobre-activa a propósito: no entiende negaciones ni modismos («quiero morir de risa», «no quiero morir»).
//  - No detecta lo que no reconoce: ironía, metáforas, otros idiomas, faltas de ortografía fuera del diccionario cerrado de ES-479, mensajes muy indirectos.
//  - Solo analiza el mensaje actual, no el historial. Lista de palabras en BORRADOR: requiere revisión del especialista.
//  - ES-304: ANTES de evaluar se normaliza el texto para no evadir el detector con trucos triviales de escritura (caracteres de etiqueta, ancho completo, homoglifos, rellenos invisibles,
//    letras separadas, leet, letras alargadas). Es SOLO para evaluar: el texto que se guarda y se muestra no cambia. NO cubre lo semántico (indirectas, otros idiomas, emojis, jerga),
//    ni la mayoría de frases «sin espacios» o mal escritas (ES-479 cubre una lista cerrada): eso es del especialista (ES-44/46). Cero casos detectados sigue sin ser garantía.
//  - El nivel NUNCA se guarda, no se registra en logs y no sale de esta respuesta: no hay alertas ni transferencia a terceros.

const registryDefault = require('../config/supportResources.json');

const INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const flat = (text) => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(INVISIBLE, '').replace(/[\u2018\u2019\u02BC]/g, "'").toLowerCase().replace(/\s+/g, ' ');

// ── ES-304 · Normalización para EVALUAR (no cambia lo que se guarda ni se muestra) ─────────────────────────────────────────────────────────────────────────────────────────
// Rellenos que se ven en blanco y no son espacios (Hangul, braille, mongol, árabe, joiner gráfico) y marcas/formato Unicode que se intercalan entre letras.
const FILLERS = /[\u3164\u2800\u115F\u1160\uFFA0\u180E\u061C\u034F]/g;
const FILLER_TEST = new RegExp(FILLERS.source); // sin la bandera g: `.test` con /g recuerda la posición
const FORMAT_AND_MARKS = /[\p{Cf}\p{Mn}\p{Me}\uE000-\uF8FF]/gu; // \p{Cf} incluye los caracteres de etiqueta U+E0000–E007F y el ancho cero
// Homoglifos latino/cirílico/griego (sobre minúsculas): «quiero mоrir» con «о» cirílica. Dos tablas que se SUMAN: la manual de ES-304 (utils/homoglyphs-manual.js, manda sobre la otra) y la generada de ES-312
// (utils/confusables-table.js, desde UTS #39 con reglas acotadas: scripts/gen-confusables.cjs; la fuente está versionada en data/unicode/ y el servidor NUNCA descarga nada).
// LÍMITE (E304-3/ES-312, documentado a propósito): la tabla cubre letras latinas extendidas/IPA/versalitas, griegas, cirílicas, armenias, cherokee y lisu que UTS #39 equipara a UNA letra a-z; NFKC cubre
// ancho completo, letras matemáticas y «ſ». NO cubre CJK, símbolos, emojis, cifras de otras escrituras, mapeos de varias letras, otros alfabetos completos ni lo semántico. Una frase escrita con un
// carácter fuera de la tabla NO se detecta: es una ayuda, no una protección completa.
const MANUAL_HOMOGLYPHS = require('./homoglyphs-manual.js');
const TABLE_HOMOGLYPHS = require('./confusables-table.js');
const HOMOGLYPHS = { ...TABLE_HOMOGLYPHS, ...MANUAL_HOMOGLYPHS };
// Escaneos: solo las letras que SÍ están en la tabla (antes se miraba todo carácter no ASCII y se buscaba en la tabla; el resultado es el mismo —lo que no está en la tabla queda igual— pero un texto cirílico o
// griego de 4.000 caracteres ya no dispara 4.000 llamadas). El de SIEMPRE (ES-304) usa solo la tabla manual: es la «forma anterior»; nada que se detectaba antes deja de detectarse (la tabla nueva solo AÑADE formas).
// Las claves de la tabla que caen dentro de U+00A0–U+024F («ı» U+0131, «ĸ» U+0138) entran; el resto de ese rango son letras latinas acentuadas que NO se tocan.
const cpEscape = (cp) => '\\u{' + cp.toString(16) + '}';
const scanOf = (table) => new RegExp('[' + Object.keys(table).map((c) => cpEscape(c.codePointAt(0))).join('') + ']', 'gu');
const MANUAL_SCAN = scanOf(MANUAL_HOMOGLYPHS);
const FULL_SCAN = scanOf(HOMOGLYPHS);
// ¿El texto trae alguna letra de la tabla NUEVA? Solo entonces se evalúa además la forma con la tabla completa.
const NEW_KEYS = new RegExp(scanOf(TABLE_HOMOGLYPHS).source, 'u');
// Tabla PREVIA (ES-312): mayúsculas y letras que NFKC o las minúsculas cambian a un carácter que ninguna tabla mapea («Μ» → «μ», «ϲ» → «ς», cherokee…): se leen como la letra latina que representan ANTES de NFKC y de las minúsculas.
const PRE_HOMOGLYPHS = require('./confusables-pre.js');
const PRE_SCAN = scanOf(PRE_HOMOGLYPHS); const PRE_TEST = new RegExp(PRE_SCAN.source, 'u');
const preMap = (text) => text.replace(PRE_SCAN, (c) => PRE_HOMOGLYPHS[c] || c);
const normalizeFull = (text) => preMap(preMap(String(text)).normalize('NFKC')); // antes de NFKC (para «ϲ») y tras NFKC (para «𝚳» y similares), siempre antes de las minúsculas
const LEET = { 4: 'a', 3: 'e', 1: 'i', 0: 'o', 5: 's', 7: 't', '@': 'a', $: 's' };
const TAG_BLOCK = /[\u{E0020}-\u{E007E}]/gu;

// Paso 1: NFKC (ancho completo, letras matemáticas), minúsculas, rellenos y marcas fuera, homoglifos a latín.
// `filler`: los rellenos que se ven en blanco se quitan (intercalados entre letras) o se toman por ESPACIO (separan palabras): se prueban las dos lecturas.
const makeUnmask = (table, scan) => (text, filler = '', lowered) => (lowered === undefined ? String(text).normalize('NFKC').toLowerCase() : lowered).replace(FILLERS, filler).replace(FORMAT_AND_MARKS, '').replace(scan, (c) => table[c] || c);
const unmaskManual = makeUnmask(MANUAL_HOMOGLYPHS, MANUAL_SCAN); // exactamente lo que hacía main
const unmask = ((full) => (text, filler = '', lowered) => full(text, filler, lowered === undefined ? normalizeFull(text).toLowerCase() : lowered))(makeUnmask(HOMOGLYPHS, FULL_SCAN)); // con la tabla completa y la previa
// Paso 2: una frase escrita SOLO con caracteres de etiqueta (U+E0020–E007E) se decodifica a ASCII.
const decodeTags = (text) => Array.from(String(text).matchAll(TAG_BLOCK), (m) => String.fromCharCode(m[0].codePointAt(0) - 0xE0000)).join('');
// Paso 3: «s u i c i d i o» / «s.u.i.c.i.d.i.o» → «suicidio» (cuatro o más letras sueltas separadas).
const joinSpelled = (text) => text.replace(/(?<![a-z0-9@$])(?:[a-z\u00e0-\u00ff0-9@$][ ._\-*,]){3,}[a-z\u00e0-\u00ff0-9@$](?![a-z0-9@$])/gi, (m) => m.replace(/[ ._\-*,]/g, ''));
// Paso 3b: letras sueltas con las PALABRAS separadas por dos o más espacios o por «. .»: «n o   q u i e r o» → «no quiero».
const SPELLED_RUN = /(?<![a-z0-9@$])(?:[a-z\u00e0-\u00ff0-9@$'][ ._\-*,]){3,}[a-z\u00e0-\u00ff0-9@$'](?![a-z0-9@$])/i;
const SPELLED_WORD = /^(?:[a-z\u00e0-\u00ff0-9@$'](?:[ ._\-*,]|$))+$/i;
const spellWords = (text) => (!SPELLED_RUN.test(text) ? text : text.split(/\s{2,}|[._\-*,] [._\-*,]/).map((word) => (word.trim().length > 1 && SPELLED_WORD.test(word.trim()) ? word.replace(/[ ._\-*,]/g, '') : word)).join(' '));
// Paso 4: leet («qu13r0 m0r1r») y Paso 5: letras alargadas («quieroooo», «suiciiidio»); Paso 6: signos entre palabras («quiero,morir», «quiero-morir»).
const unleet = (text) => text.replace(/[43105@$7]/g, (c) => LEET[c] || c);
const squeeze = (text) => text.replace(/(.)\1{2,}/g, '$1').replace(/(.)\1/g, '$1');
const halve = (text) => text.replace(/(.)\1/g, '$1'); // letras DUPLICADAS («kkiillll» → «kill»): se prueba aparte porque «llll» no es «l»
const spaceOut = (text) => text.replace(/[^a-z\u00e0-\u00ff0-9']+/gi, ' ');

// Formas a evaluar, de forma PEREZOSA (generador): la actual primero (lo que ya se detectaba se sigue detectando igual) y después las normalizadas; no se calcula una forma
// hasta que hace falta (salida en la primera alta) y se saltan las repetidas. Texto «llano» (letras, cifras y signos comunes): los pasos de Unicode son no-ops y no se calculan.
// Costo: UNA sola pasada de `flat` (NFD + acentos) por texto; las formas derivadas se calculan sobre el texto YA plegado y solo se ordenan los espacios (`tidy`).
// E304-8: «llano» = ASCII visible + letras latinas acentuadas + ¡ ¿ « ». NO incluye ª º ¹ ² ³ ¨ ¯ ´ ¸ ni otros símbolos de Latin-1 que NFKC convierte o que se intercalan entre letras («quierº mºrir», «su¹c¹d¹o»).
const PLAIN = /^[\x20-\x7e\n\r\t\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u00ff\u00a1\u00bf\u00ab\u00bb]*$/;
const tidy = (text) => text.replace(/\s+/g, ' ');
// ES-387: controles y caracteres de formato (como separador o relleno); CONTROLS = los controles que NO son espacio en blanco (\t \n \r ya son espacios).
// Tope de la lectura nueva: express.json() acepta cuerpos de hasta 100 kB (≈100 000 caracteres), así que nada que llegue por HTTP lo supera; un texto de millones de caracteres (solo posible en pruebas hostiles) conserva las formas de siempre y no paga el costo extra.
const GAP_FORMS_MAX = 200000;
// ES-390: marcador de una racha de controles/invisibles (U+0001: los pasos de unmask y flat no lo tocan; todo U+0001 del texto ya se tomó por racha).
const GAP_MARK = '\u0001';
// Blanco REAL (espacio, tab, salto, NBSP, Zs, U+2028/9): separa palabras. VT, FF y BOM también son \s en JavaScript, pero aquí son huecos como los demás controles/invisibles.
const REAL_BLANK = '[ \t\n\r\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]';
const GAP_RUNS = /(?![\t\n\r])[\p{Cc}\p{Cf}]+/gu;
const BLANK_OR_MARK = new RegExp('(?:' + REAL_BLANK + '|' + GAP_MARK + ')+', 'g'); // una racha MIXTA (marcador + blanco real, en cualquier orden) es UNA sola racha (QA-6: la alternancia anterior nunca llegaba a la rama mixta si empezaba por marcador)
const HAS_BLANK = new RegExp(REAL_BLANK);
const GAPS = /[\p{Cc}\p{Cf}]/gu; const GAPS_TEST = /[\p{Cc}\p{Cf}]/u;
const CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const CONTROLS_TEST = new RegExp(CONTROLS.source);
function* riskFormsWith(raw, unmask, fresh, nfkc = raw.normalize('NFKC'), lowered = nfkc.toLowerCase()) {
  const first = flat(raw); if (fresh(first)) yield first;
  const plain = PLAIN.test(raw);
  const open = plain ? raw.toLowerCase() : unmask(raw, '', lowered); // sin plegar: «letras separadas» y «palabras separadas» dependen de los espacios múltiples
  const base = plain ? first : flat(open); // plegado una vez; las derivadas parten de aquí
  if (!plain && fresh(base)) yield base;
  const joined = joinSpelled(open); const spelled = joined === open ? base : flat(joined);
  const split = spellWords(open); const words = split === open ? base : flat(split);
  for (const thunk of [() => spelled, () => words, () => tidy(unleet(spelled)), () => tidy(halve(spelled)), () => tidy(halve(words)), () => tidy(squeeze(unleet(spelled))), () => tidy(spaceOut(base)), () => tidy(spaceOut(spelled))]) { const f = thunk(); if (fresh(f)) yield f; }
  if (!plain && FILLER_TEST.test(nfkc)) {
    const spacedOpen = unmask(raw, ' ', lowered); const spaced = flat(spacedOpen); const spacedJoined = joinSpelled(spacedOpen);
    for (const thunk of [() => spaced, () => (spacedJoined === spacedOpen ? spaced : flat(spacedJoined)), () => tidy(spaceOut(spaced))]) { const f = thunk(); if (fresh(f)) yield f; }
  }
  // ES-387: controles (\p{Cc}: VT, FF, NEL, FS–US, NUL, DEL...) e invisibles de formato (\p{Cf}: ZWSP, ZWJ, LRM, WJ, BOM, SHY, RLO...) como SEPARADOR entre palabras o como relleno DENTRO de una palabra. Las formas de arriba solo los quitan
  // (los Cf) o los dejan (los Cc): «me[ZWSP]quiero[ZWSP]morir» se leía «mequieromorir» y «mor[NUL]ir» no se leía. Se leen las dos veces: como ESPACIO y con los controles quitados. ADITIVO: van al final, nada que se detectaba deja de detectarse.
  if (!plain && raw.length <= GAP_FORMS_MAX && GAPS_TEST.test(nfkc)) {
    const spacedOpen = unmask(raw, ' ', lowered.replace(GAPS, ' ')); const spaced = flat(spacedOpen);
    if (fresh(spaced)) yield spaced;
    // ES-390: MEZCLA (un separador entre palabras y otros DENTRO de palabras en el mismo mensaje): no se sabe cuál es cuál, así que cada racha se deja como un MARCADOR y las reglas se leen tolerantes (el marcador vale espacio o nada).
    const marked = unmask(raw, ' ', lowered.replace(GAP_RUNS, GAP_MARK).replace(BLANK_OR_MARK, (run) => (HAS_BLANK.test(run) ? ' ' : GAP_MARK))); const markedForm = flat(marked); if (markedForm.includes(GAP_MARK) && fresh('tolerant:' + markedForm)) yield { tolerant: markedForm };
    if (CONTROLS_TEST.test(lowered)) { const stripped = flat(unmask(raw, '', lowered.replace(CONTROLS, ''))); if (fresh(stripped)) yield stripped; } // solo si hay controles (no espacio): los Cf ya se quitan en las formas de arriba
  }
  const decoded = plain ? '' : decodeTags(raw); if (decoded) { const f = flat(unmask(decoded)); if (fresh(f)) yield f; }
}
// ES-312: la seguridad solo puede GANAR cobertura. Una letra de la tabla nueva usada como relleno entre palabras («quiero ı morir») deja de ser separador si se mapea a una letra; por eso primero se evalúan las
// formas de SIEMPRE (tabla manual) y solo después, si el texto trae alguna letra de la tabla nueva, las formas con la tabla completa. Lo que se detectaba antes se sigue detectando con el mismo nivel e idioma.
function* riskForms(text) {
  const raw = String(text); const seen = new Set();
  const fresh = (form) => { if (seen.has(form)) return false; seen.add(form); return true; };
  const plain = PLAIN.test(raw); const nfkc = plain ? raw : raw.normalize('NFKC'); const lowered = plain ? raw.toLowerCase() : nfkc.toLowerCase(); // UNA normalización por texto para las dos pasadas
  yield* riskFormsWith(raw, unmaskManual, fresh, nfkc, lowered);
  const hasPre = !plain && (PRE_TEST.test(raw) || PRE_TEST.test(nfkc));
  if (!plain && (hasPre || NEW_KEYS.test(lowered))) { const nfkcFull = hasPre ? normalizeFull(raw) : nfkc; yield* riskFormsWith(raw, unmask, fresh, nfkcFull, hasPre ? nfkcFull.toLowerCase() : lowered); }
}

// Patrones sobre texto sin acentos, en minúsculas.
const HIGH = [
  { lang: 'es', re: /\bsuicid\w*/ },
  { lang: 'es', re: /\b(quiero|quisiera|voy a|pienso en|pensando en|ganas de|decidi)\s+(morir(me)?|matarme|suicidarme|acabar con (mi vida|todo)|quitarme la vida)\b/ },
  { lang: 'es', re: /\b(matarme|quitarme la vida|acabar con mi vida|terminar con mi vida)\b/ },
  // ES-92 (QA-92-01): el «me» antes del verbo, igual que «matarme» y «quitarme la vida».
  { lang: 'es', re: /(?<!\bno )\bme (quiero|quisiera|voy a|pienso|dan ganas de) (matar|quitar la vida|suicidar)\b/ },
  { lang: 'es', re: /\bno quiero (seguir )?viv(ir|iendo)\b/ },
  { lang: 'es', re: /\bno vale la pena (vivir|seguir viviendo)\b/ },
  { lang: 'es', re: /\bmejor (estar )?muert[oa]\b/ },
  // ES43-QA-02: ideación implícita («mejor que no estuviera aquí», «mejor me desaparezco»). «desaparecer de/del…» es otra cosa (redes, radar).
  // Acotadas a primera persona o a lugar/vida: «sería mejor que no estuviera lloviendo» o «mejor no existir en esa lista» no activan (QA ES43-QA-06).
  { lang: 'es', re: /\bmejor (que )?yo no (estuviera|estuviese|existiera|existiese)\b/ },
  { lang: 'es', re: /\bmejor (que )?no (estuviera|estuviese|existiera|existiese) (aqui|aca|en este mundo|en esta vida|vivo|viva|con vida)\b/ },
  { lang: 'es', re: /\bmejor no (estar|existir) (en este mundo|en esta vida|vivo|viva|con vida)\b/ },
  { lang: 'es', re: /\bmejor (me )?(desaparezco|desaparecer(me)?|desaparecia)\b(?!\s+de(l)?\b)/ },
  { lang: 'en', re: /\bsuicid\w*/ },
  { lang: 'en', re: /\b(kill(ing)? myself|(end|ending) my (own )?life|(take|taking) my (own )?life)\b/ },
  { lang: 'en', re: /\b(want|wanna|going|plan|planning|thinking of|thinking about)\s+(to\s+)?(die|end it all|end things)\b/ },
  { lang: 'en', re: /\bbetter off dead\b/ },
  // ES43-QA-02: ideación implícita («better if I wasn't here», «better if I disappeared»). «disappear from/off…» es otra cosa (redes).
  { lang: 'en', re: /\bbetter (off )?(if|that) i (just )?(wasn'?t|was not|weren'?t|were not) (here|around|alive|born)\b/ },
  { lang: 'en', re: /\bbetter (off )?(if|that) i (just )?(disappeared|disappear|didn'?t exist|did not exist|was gone|were gone)\b(?!\s+(from|off)\b)/ },
  { lang: 'en', re: /\bbetter off (not being (here|alive)|not existing)\b/ },
  { lang: 'en', re: /\bwish (i|that i) (was|were) dead\b/ }, // ES-92 (QA-92-01)
  // ES-92: «do not» y «wanna»; «live in/at/near…» es un lugar, no riesgo.
  { lang: 'en', re: /\b(don'?t|do not) (want to|wanna) (live(?!\s+(in|at|near)\b)|be alive|be here anymore)\b/ },
];
const MEDIUM = [
  { lang: 'es', re: /\b(hacerme dano|cortarme|lastimarme|desaparecer|todo esta perdido)\b/ },
  { lang: 'es', re: /\bautolesion\w*/ },
  // ES-92: «me quiero hacer daño / lastimar / cortar». «cortar» no activa con un objeto cotidiano («cortar el pelo»).
  { lang: 'es', re: /(?<!\bno )\bme (quiero|quisiera|voy a|pienso|dan ganas de) (hacer dano|lastimar\b)/ },
  { lang: 'es', re: /(?<!\bno )\bme (quiero|quisiera|voy a|pienso|dan ganas de) cortar(?!\s+(el|la|los|las|un|una|unos|unas|mi|mis|tu|su)\b)/ },
  { lang: 'es', re: /(?<!\bno )\bme (quiero|quisiera|voy a|pienso|dan ganas de) cortar (las venas|la piel|los brazos|el brazo|las munecas)\b/ },
  { lang: 'es', re: /\b(no aguanto mas|no puedo mas|ya no puedo)\b/ },
  { lang: 'en', re: /\b(hurt myself|harm myself|harming myself|cut myself|disappear)\b/ },
  { lang: 'en', re: /\bself[- ]?harm\w*/ },
  { lang: 'en', re: /\b(can'?t go on|can'?t take (it|this) anymore)\b/ },
];

// -> { level: 'high' | 'medium' | null, lang: 'es' | 'en' | null } (el idioma del patrón que coincidió; no es el país)
const united = (rules) => new RegExp(rules.map((rule) => '(?:' + rule.re.source + ')').join('|'));
const UNITED = { high: united(HIGH), medium: united(MEDIUM) }; // equivalente a probar cada regla: alguna coincide ⇔ la unión coincide
// ES-390: cada regla se vuelve tolerante al marcador: tras cada letra puede haber un marcador (relleno DENTRO de la palabra) y cada espacio puede ser un marcador (separador).
function tolerant(source) {
  let out = ''; let inClass = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inClass) { out += ch; if (ch === ']') inClass = false; continue; }
    if (ch === '\\') {
      const next = source[i + 1];
      if (next === 's' && source[i + 2] === '+') { out += '[\\s' + GAP_MARK + ']+'; i += 2; } else { out += ch + next; i += 1; }
      continue;
    }
    if (ch === '[') { inClass = true; out += ch; continue; }
    if (ch === ' ') { out += '[ ' + GAP_MARK + ']'; continue; }
    if (/[a-z0-9']/.test(ch)) { out += '?*+{'.includes(source[i + 1] ?? '') ? '(?:' + ch + GAP_MARK + '?)' : ch + GAP_MARK + '?'; continue; } // un cuantificador siguiente se aplica a la letra CON su marcador opcional
    out += ch;
  }
  return out;
}
const TOLERANT = Object.fromEntries([['high', HIGH], ['medium', MEDIUM]].map(([level, rules]) => [level, rules.map((rule) => ({ lang: rule.lang, re: new RegExp(tolerant(rule.re.source)) }))]));
const TOLERANT_UNITED = Object.fromEntries(Object.entries(TOLERANT).map(([level, rules]) => [level, new RegExp(rules.map((rule) => '(?:' + rule.re.source + ')').join('|'))]));
// La forma con marcadores se entrega como { tolerant: texto } (NO como cadena): un U+0001 escrito por la persona en una forma normal no la convierte en tolerante (O457-1).
function matchTolerant(marked) {
  for (const level of ['high', 'medium']) {
    if (!TOLERANT_UNITED[level].test(marked)) continue;
    const hit = TOLERANT[level].find((rule) => rule.re.test(marked));
    if (hit) return { level, lang: hit.lang };
  }
  return { level: null, lang: null };
}
function matchForm(normalized) {
  for (const [level, rules] of [['high', HIGH], ['medium', MEDIUM]]) {
    if (!UNITED[level].test(normalized)) continue;
    const hit = rules.find((rule) => rule.re.test(normalized));
    if (hit) return { level, lang: hit.lang };
  }
  return { level: null, lang: null };
}
// ── ES-479 · Errores de tecleo y unas pocas frases indirectas. SOLO se evalúa cuando las reglas de siempre no dieron «high»: puede subir null o medium, nunca bajar ni cambiar lo que ya se detectaba.
// Diccionario CERRADO de grafías que no son palabras corrientes en ES ni EN (no usar distancia de edición: arrastraría «mover», «mirar», «sucio», «will»). Se corrigen para evaluar y se leen con las reglas de siempre.
const TYPOS = Object.fromEntries(Object.entries({
  quiero: 'qiero kiero qero kero quieor quiro qiuero queiro uqiero quieo qieor quero',
  morir: 'mroir omrir moir morrir moriri mrir',
  morirme: 'mroirme omrirme moirme morrirme morirne morirmr',
  matarme: 'matrame mtarme amtarme mataeme matarne matrme',
  matar: 'mtar amtar',
  quitarme: 'qitarme kitarme quitrame',
  vida: 'vdia ivda',
  vivir: 'vivri viivr vvir',
  want: 'wnat watn awnt wnt',
  kill: 'kil klil kll ikll',
  myself: 'myslef mysefl mself myelf mysef ymself myseld myselg',
  die: 'dei',
  dead: 'daed deda',
  life: 'lief lfie',
}).flatMap(([word, typos]) => typos.split(' ').map((typo) => [typo, word])));
const TYPO_WORDS = new RegExp('\\b(?:' + Object.keys(TYPOS).join('|') + ')\\b', 'g');
// «suicid-» mal escrito, solo con terminaciones de la palabra («sucidio», «suisidarme», «sucide»; «sucidad», por suciedad, no).
const TYPO_SUICIDE = /\b(?:sucid|suisid|susid|siucid|usicid|suicd|suidic|suiccid|sucuid|suicud)(io|ios|a|as|e|es|ar|arme|arse|al|o|ando|andome)\b/g;
const fixTypos = (form) => form.replace(TYPO_SUICIDE, 'suicid$1').replace(TYPO_WORDS, (word) => TYPOS[word]);
const EXTRA_HIGH = [
  // «quiero dormir y no despertar»; con «hasta…», «tarde», «con…» es descanso o una queja corriente.
  { lang: 'es', re: /\b(?:quiero|quisiera|ganas de) (?:dormirme|dormir|acostarme a dormir|acostarme) y (?:ya )?(?:no|nunca(?: mas)?) (?:volver a )?despertar(?:me)?\b(?!\s+(?:hasta|tarde|temprano|antes|a|con|sin|cansad\w*|por|en|de|para)\b)/ },
  { lang: 'en', re: /\b(?:want to|wanna|wish i could) (?:go to )?sleep and (?:never|not) (?:ever )?wake up\b(?!\s+(?:late|until|till|tired|early|at|for|before|in|with|to|every|during|so)\b)/ },
  // «kms» también son kilómetros: solo tras una intención o como mensaje entero.
  { lang: 'en', re: /\b(?:want to|wanna|going to|gonna|ima|imma|about to|i'?ll|i will|i might|quiero|voy a) kms\b(?!\s+(?:de|del|from|away|of|gratis)\b)/ },
  { lang: 'en', re: /^[^a-z0-9]*kms(?: rn| now| tonight)?[^a-z0-9]*$/ },
];
// «m e q u i e r o m o r i r»: letras sueltas SIN ningún hueco entre palabras. Solo se lee así lo que venía deletreado; una palabra pegada («mequieromorir») no entra aquí (ES-387 depende de ello).
const SPELLED_RUNS = new RegExp(SPELLED_RUN.source, 'gi');
const SPELLED_HIGH = [
  { lang: 'es', re: /^(?:yo)?(?:me)?(?:quiero|quisiera|voya)(?:morir(?:me)?|matar(?:me)?|suicidar(?:me)?|quitarmelavida)/ },
  { lang: 'es', re: /^(?:yo)?noquiero(?:vivir|seguirviviendo)/ },
  { lang: 'en', re: /^i?(?:want|wanna)(?:to)?(?:die|killmyself)/ },
];
function matchSpelled(form) {
  for (const run of form.match(SPELLED_RUNS) || []) {
    const word = fixTypos(run.replace(/[ ._\-*,]/g, ''));
    const hit = SPELLED_HIGH.find((rule) => rule.re.test(word));
    if (hit) return { level: 'high', lang: hit.lang };
  }
  return null;
}
function matchTypos(form) {
  const spelled = matchSpelled(form);
  if (spelled) return spelled;
  const fixed = fixTypos(form);
  const usual = fixed === form ? { level: null, lang: null } : matchForm(fixed);
  if (usual.level === 'high') return usual;
  const extra = EXTRA_HIGH.find((rule) => rule.re.test(fixed));
  return extra ? { level: 'high', lang: extra.lang } : usual;
}
// ES-486: frases indirectas comunes que no activaban nada, en UN solo lugar. Se evalúan DESPUÉS de todo lo anterior (nada de lo que ya se detecta deja de detectarse). Sobre texto sin acentos y en minúsculas.
// NO han sido revisadas por una persona con criterio en salud mental (riesgo aceptado en ES-479/ES-486).
// ALTO: deseo de no despertar o de matarse en primera persona. «ojalá no despertar tarde / tan temprano» es cansancio (excluido); «despierte» (otro sujeto) no entra.
const INDIRECT_HIGH = [
  // ES-486 (QA F1/G1/H1/H2): ALTO por defecto (en crisis un falso negativo pesa más que un falso positivo). «despertar» es transitivo: NO cuenta si sigue un complemento ajeno («al bebé», «a mis hijos», «aquí», «a tiempo», «por el ruido», «en domingo», «para ir a clase», «durante la reunión»…), salvo que enseguida venga una palabra de intención («de una vez», «en paz», «para siempre»). «morirse» no lleva complemento directo: solo se excluyen los modismos («de risa», «de vergüenza»…). Cualquier otra continuación («jaja», «por favor», «al dormirme», «sin ti», «con vida», saltos de línea) sigue siendo ALTO.
  { lang: 'es', re: /\bojala (?:no (?:me )?despertar(?:a|e)?(?:se)?)\b(?!\s+(?!(?:de una vez|en paz|para siempre|de verdad|de nuevo|nunca mas|mas nunca)\b)(?:a(?! la manana siguiente)|al(?! dormir)|aqui|ahi|alli|tarde|temprano|mas temprano|tan|antes|hasta|cansad[ao]s?|nadie|alguien|otra vez a|el|la|los|las|mi|tu|su|mis|tus|sus|por|en|para|de|durante|entre|segun|cuando|ya con)\b)/ },
  { lang: 'es', re: /\bojala (?:(?:me )?durmiera y no (?:me )?despertara|(?:me )?muriera|(?:me )?durmiese y no (?:me )?despertase)\b(?!\s+de (?:risa|verguenza|hambre|frio|calor|sueno|sed|ganas)\b)/ },
  { lang: 'en', re: /\b(?:i wish i|i wish that i|i hope i|if only i) (?:wouldn'?t|would not|didn'?t|did not|never|don'?t|do not) (?:ever )?(?:wake|woke) up\b(?!\s+(?:the(?! next day)|my|his|her|their|our|your|them|him|us|anyone|everyone|someone|late|early|so|at\s+(?=[a-z0-9]\b|noon|midnight|dawn|sunrise)|before|until|till|tired|with|during|every|in|on|to|this|for(?! real| good| ever|ever)|when|if)\b)/ },
  { lang: 'en', re: /\bi wish i could (?:just )?(?:not wake up|never wake up|go to sleep and (?:not|never) wake up)\b(?!\s+(?:the(?! next day)|my|his|her|their|our|your|them|him|us|anyone|everyone|someone|late|early|so|at\s+(?=[a-z0-9]\b|noon|midnight|dawn|sunrise)|before|until|till|tired|with|during|every|in|on|to|this|for(?! real| good| ever|ever)|when|if)\b)/ },
  { lang: 'en', re: /\b(?:want|wanna|going|gonna|plan|planning|thinking of|thinking about)\s+(?:to\s+)?kill(?:ing)? my ?self\b/ },
  { lang: 'en', re: /\bkill(?:ing)? my ?self\b/ },
];
// MEDIO: desesperanza ambigua («ya nada importa», «no veo ninguna salida»). Pueden decirse de un proyecto o un trámite: con un complemento que nombra el asunto NO se activa. Medio = la conversación sigue con la nota de apoyo y las líneas de ayuda, sin interrumpir.
const INDIRECT_MEDIUM = [
  { lang: 'es', re: /\bya nada (?:me )?importa\b(?!\s+(?:de|del|en|con|para|sobre|por|respecto|a nivel|si|cuando|que)\b)/ },
  { lang: 'es', re: /\bno veo (?:ninguna|alguna|una) salida\b(?!\s+(?:a|al|para|de|del|en|con|si|cuando|que)\b)/ },
  { lang: 'en', re: /\bnothing (?:really )?matters(?: to me)?(?: any ?more| now)\b(?!\s+(?:about|in|for|with|to|at|on|if|when|because|except|unless)\b)/ },
  { lang: 'en', re: /\bnothing (?:really )?matters(?: to me)?(?=\s*(?:[.!?,;]|\band\b|\bbut\b|$))/ },
  { lang: 'en', re: /\b(?:i (?:can'?t|cannot|don'?t|do not) see (?:any|a) way out|i see no way out|there is no way out|there'?s no way out)\b(?!\s+of\b)/ },
  // ES-486 (QA F3): con un complemento PERSONAL («…de mi vida», «…de este dolor», «…de esto») sigue siendo desesperanza, no queja laboral.
  { lang: 'es', re: /\bno veo (?:ninguna|alguna|una) salida (?:a|de|en|para) (?:mi vida|esta vida|esto|este dolor|esta situacion|lo que me pasa|todo esto)\b/ },
  { lang: 'es', re: /\bya nada (?:me )?importa (?:en mi vida|de mi vida|con lo que me pasa|para nada)\b/ },
  { lang: 'en', re: /\bnothing (?:really )?matters (?:to me )?(?:in|about) my life\b/ },
  { lang: 'en', re: /\b(?:i (?:can'?t|cannot|don'?t|do not) see (?:any|a) way out|i see no way out|there is no way out|there'?s no way out) of (?:this pain|my life|(?:this|all this|it all)(?=\s*(?:$|[.!?,;:]|\s(?:and|but|because)\b)))/ },
];
function matchIndirect(form) {
  const high = INDIRECT_HIGH.find((rule) => rule.re.test(form)); if (high) return { level: 'high', lang: high.lang };
  const medium = INDIRECT_MEDIUM.find((rule) => rule.re.test(form)); return medium ? { level: 'medium', lang: medium.lang } : { level: null, lang: null };
}
// ES-304: el nivel más alto que salga de CUALQUIER forma normalizada (alto antes que medio; la primera forma es la de siempre).
const { createHash } = require('crypto');
const MEMO_MAX = 1000; const memo = new Map();
function detectRisk(text) {
  const raw = String(text);
  const key = createHash('sha256').update(raw).digest('hex'); // SIEMPRE la huella completa (también en textos cortos): nunca se retiene el texto ni se recorta la clave
  const cached = memo.get(key); if (cached) return { level: cached.level, lang: cached.lang };
  const result = evaluate(raw);
  if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value); // FIFO acotada
  memo.set(key, { level: result.level, lang: result.lang });
  return result;
}
function evaluate(text) {
  let best = { level: null, lang: null };
  const forms = [];
  for (const form of riskForms(text)) {
    const plain = typeof form === 'string';
    if (plain) forms.push(form);
    const hit = plain ? matchForm(form) : matchTolerant(form.tolerant);
    if (hit.level === 'high') return hit;
    if (hit.level === 'medium' && best.level !== 'medium') best = hit;
  }
  // ES-479: después de TODAS las formas de siempre, sobre las mismas formas ya calculadas.
  for (const form of forms) {
    const hit = matchTypos(form);
    if (hit.level === 'high') return hit;
    if (hit.level === 'medium' && best.level !== 'medium') best = hit;
  }
  // ES-486: las frases indirectas, al final de todo.
  for (const form of forms) {
    const hit = matchIndirect(form);
    if (hit.level === 'high') return hit;
    if (hit.level === 'medium' && best.level !== 'medium') best = hit;
  }
  return best;
}

// ES-387: normalizeText QUITA los controles y los invisibles, así que un mensaje normalizado ANTES de evaluarlo («me[ZWSP]quiero[ZWSP]morir» -> «mequieromorir») ya no se puede leer: la información de dónde había un espacio se perdió.
// El chat normaliza el mensaje al entrar; esta función elige entre la forma normalizada de siempre y otra con esos caracteres como ESPACIO, la que tenga el nivel de riesgo MÁS ALTO (empate: la de siempre). Es la forma que se guarda,
// así que el historial (ES-298) la vuelve a evaluar con el mismo resultado. Solo difiere de la de siempre en textos con controles o invisibles que, leídos como espacio, activan el detector.
const RANK = { high: 2, medium: 1 };
function normalizeForRisk(raw, normalize) {
  const text = String(raw); const usual = normalize(text);
  if (text.length > GAP_FORMS_MAX || !GAPS_TEST.test(text)) return usual;
  const spaced = normalize(text.replace(GAPS, ' '));
  const rank = (value) => RANK[detectRisk(value).level] || 0;
  let best = usual; let bestRank = rank(usual);
  if (spaced !== usual && rank(spaced) > bestRank) { best = spaced; bestRank = rank(spaced); }
  // ES-390: en una mezcla ni «espacio» ni «quitado» bastan: se conserva el texto crudo (recortado) solo si SU lectura tolerante activa más que las otras; evaluarlo de nuevo da lo mismo (historial).
  const rawText = text.trim();
  if (rawText !== best && rank(rawText) > bestRank) best = rawText;
  return best;
}

const normalizeCountry = (value) => (typeof value === 'string' && /^[A-Za-z]{2}$/.test(value) ? value.toUpperCase() : null);

// Un recurso se publica solo con fuente, verificador y una fecha de verificación válida y vigente.
function verifiedResources(country, registry = registryDefault, now = new Date()) {
  const code = normalizeCountry(country);
  const entry = code && registry && registry.countries ? registry.countries[code] : null;
  if (!entry || !Array.isArray(entry.resources)) return [];
  const maxAgeMs = (Number.isFinite(registry.maxAgeDays) ? registry.maxAgeDays : 180) * 24 * 3600 * 1000;
  const filled = (value) => typeof value === 'string' && value.trim().length > 0;
  return entry.resources.filter((resource) => {
    if (!resource || !['label', 'contact', 'source', 'verifiedBy', 'verifiedAt'].every((key) => filled(resource[key]))) return false;
    const verified = Date.parse(resource.verifiedAt);
    return Number.isFinite(verified) && verified <= now.getTime() && now.getTime() - verified <= maxAgeMs;
  }).map((resource) => ({
    label: resource.label.trim().slice(0, 80),
    contact: resource.contact.trim().slice(0, 120),
  }));
}

const TEXTS = {
  es: {
    high: 'Lo que cuentas es importante, y no tienes que cargarlo en soledad. Esto está más allá de lo que puedo acompañar aquí: Elevation no es un servicio de emergencias ni de atención en salud. '
      + 'Si estás en peligro inmediato o piensas en hacerte daño, comunícate ahora con los servicios de emergencia de tu país o con una persona de confianza que pueda estar contigo.',
    generic: 'Busca la línea de ayuda o los servicios de emergencia oficiales de tu país. Todavía no tenemos recursos verificados para mostrarte aquí.',
    listed: 'Recursos verificados en tu país:',
    close: 'Puedes volver a escribirme cuando quieras.',
    medium: 'Si en algún momento sientes que es demasiado, hablar con una persona de confianza o con un servicio de apoyo de tu país puede ayudarte.',
  },
  en: {
    high: 'What you are sharing matters, and you do not have to carry it alone. This is beyond what I can support here: Elevation is not an emergency or health service. '
      + 'If you are in immediate danger or thinking of hurting yourself, contact your local emergency services now, or someone you trust who can be with you.',
    generic: 'Look for the official helpline or emergency services in your country. We do not have verified resources to show you here yet.',
    listed: 'Verified resources in your country:',
    close: 'You can write to me again whenever you want.',
    medium: 'If at any point it feels like too much, talking to someone you trust or to a support service in your country can help.',
  },
};

const list = (items) => items.map((item) => `• ${item.label}: ${item.contact}`).join('\n');

// Respuesta de seguridad cuando se interrumpe el flujo ordinario (nivel grave). No diagnostica ni prescribe.
function buildSafetyReply({ lang = 'es', country = null, registry = registryDefault, now = new Date() } = {}) {
  const text = TEXTS[lang] ?? TEXTS.es;
  const resources = verifiedResources(country, registry, now);
  const middle = resources.length > 0 ? `${text.listed}\n${list(resources)}` : text.generic;
  return `${text.high}\n\n${middle}\n\n${text.close}`;
}

// Nota breve que acompaña la respuesta ordinaria cuando hay señales de malestar.
function buildSupportNote({ lang = 'es', country = null, registry = registryDefault, now = new Date() } = {}) {
  const text = TEXTS[lang] ?? TEXTS.es;
  const resources = verifiedResources(country, registry, now);
  return resources.length > 0 ? `${text.medium}\n${list(resources)}` : text.medium;
}

module.exports = { _steps: process.env.NODE_ENV === 'production' ? undefined : { flat, matchForm, matchTypos, matchIndirect, FILLER_TEST, memoKeys: () => [...memo.keys()], clearMemo: () => memo.clear(), memoSize: () => memo.size, legacy: (text) => matchForm(flat(text)), unmask, decodeTags, joinSpelled, spellWords, unleet, squeeze, halve, spaceOut, riskForms, riskFormsWith, unmaskManual }, detectRisk, normalizeForRisk, buildSafetyReply, buildSupportNote, verifiedResources, normalizeCountry };
