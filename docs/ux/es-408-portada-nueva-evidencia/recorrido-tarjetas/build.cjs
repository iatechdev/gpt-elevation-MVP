// Genera recorrido-tarjetas.html (maqueta, un solo archivo). Textos actuales: leídos de shared/landing-content-v7.json (ruta como argumento). Textos «corto» y «límite»: BORRADOR nuevo.
const fs = require('fs'), path = require('path')
const root = path.resolve(__dirname, '../../../..')
const raw = JSON.parse(fs.readFileSync(process.argv[2] || path.join(root, 'shared/landing-content-v7.json'), 'utf8'))
const list = Array.isArray(raw) ? raw : raw.entries; const cat = {}; list.forEach(x => { cat[x.key] = x })
const c = (k, l) => cat['landing.portada.' + k][l]
const NUEVO = {
  's1.short': ['Habla con un asistente de IA o escribe en tu diario privado.', 'Talk with an AI assistant or write in your private journal.'],
  's1.limit': ['La IA siempre aparece señalada como IA.', 'The AI is always labelled as AI.'],
  's2.short': ['Describe una situación real y confírmala.', 'Describe a real situation and confirm it.'],
  's2.limit': ['Puedes borrarla; las que vienen del chat no se pueden editar.', 'You can delete it; evidence from the chat cannot be edited.'],
  's3.short': ['Ve tus capacidades como un relieve.', 'See your capabilities as a relief map.'],
  's3.limit': ['El nivel no certifica y lo plano no es un déficit.', 'The level does not certify, and flat ground is not a deficit.'],
  's4.short': ['Elige qué pasa al lado profesional.', 'Choose what goes to the professional side.'],
  's4.limit': ['Para una revisión, autorizas qué evidencias se ven.', 'For a review, you authorise which evidence is seen.'],
  's5.short': ['Compara rutas y anota un experimento corto.', 'Compare routes and note a short experiment.'],
  's5.limit': ['Sin porcentajes ni promesas de empleo. Los recordatorios todavía no existen.', 'No percentages and no job promises. Reminders do not exist yet.'],
  'more': ['Ver más', 'Read more'], 'less': ['Ver menos', 'Show less'], 'close': ['Cerrar', 'Close']
}
const T = {}
for (const l of ['es', 'en']) {
  const i = l === 'es' ? 0 : 1, n = k => NUEVO[k][i]
  T[l] = { tag: c('nav.journey', l), title: c('journey.title', l), note: c('journey.note', l), get: c('journey.get', l), soon: l === 'es' ? 'En preparación' : 'In preparation', unavail: c('routes.unavailable', l), more: n('more'), less: n('less'), close: n('close'),
    s: [1, 2, 3, 4, 5].map(k => ({ t: c(`journey.s${k}.t`, l), b: c(`journey.s${k}.b`, l), g: c(`journey.s${k}.g`, l), short: n(`s${k}.short`), limit: n(`s${k}.limit`) })) }
}
const font = f => 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'frontend/src/assets/fonts', f)).toString('base64')
const html = fs.readFileSync(path.join(__dirname, 'plantilla.html'), 'utf8').replace('__PLAYFAIR__', () => font('playfair-display-latin-400-normal.woff2')).replace('__TEXTOS__', () => JSON.stringify(T))
fs.writeFileSync(path.join(__dirname, 'recorrido-tarjetas.html'), html)
console.log('ok', Math.round(html.length / 1024), 'KB')
