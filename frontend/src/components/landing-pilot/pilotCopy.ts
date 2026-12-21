// ES-484: textos de la landing del piloto (diseño aprobado, comentario 13270). ES/EN. Sujetos a la revisión de tono con la guía ética; el inglés es borrador.
// ES-492 (landing v2): textos NUEVOS = `lede`, `calm` y `heading` de cada paso. BORRADOR para revisión de tono (guía Brújula); el inglés es borrador. El resto de los textos (privacidad, límites, pasos) NO cambia: lo fija es-492-landing-v2.test.mjs.
// Las dos frases de privacidad marcadas «por confirmar» se contrastaron con lo que hace el sistema (ver el PR); si Infra pide otro texto se cambia aquí.
export type PilotLang = 'es' | 'en'

type Step = { n: number; title: string; heading: string; does: string; gets: string; limit: string }
export type PilotCopy = {
  pageTitle: string; skip: string
  eyebrow: string; titleFirst: string; titleRest: string; lede: string; calm: string
  create: string; signIn: string; continue: string; signedIn: string; seeSteps: string
  chips: string[]
  pilotTitle: string; pilotBody: string
  stepsTag: string; stepsTitle: string; stepsLede: string; stepWord: string; stepsLabel: string; doesLabel: string; getsLabel: string
  steps: Step[]
  howTag: string; howTitle: string; howLede: string; howSeen: string; peekCaption: string; peekNow: string; peekPending: string
  peekTitle: string; peekExample: string; peekDone: string; peekTry: string; peekReset: string; peekStep: string; peekEnd: string // ES-508: demo tocable
  peek: { title: string; body: string }[]
  principles: { title: string; body: string }[]
  privTag: string; privTitle: string
  priv: { label: string; body: string }[]
  deletionContact: string; deletionNoContact: string
  privacyLink: string
  helpTitle: string; helpBody: string
  notTitle: string; notItems: string[]
  finalTitle: string; finalBody: string
  pause: string; play: string; sceneAlt: string
}

const es: PilotCopy = {
  pageTitle: 'Elevation · Reconoce tu camino',
  skip: 'Saltar al contenido',
  eyebrow: 'Piloto cerrado · Solo mayores de 18 años',
  titleFirst: 'Reconoce', titleRest: 'tu camino',
  lede: 'Empiezas con la hoja de vida que ya tienes. Conversamos un rato, ves lo que ya sabes hacer y terminas con una hoja nueva, hecha solo con lo que tú confirmaste.',
  calm: 'Sin prisa: puedes parar cuando quieras y seguir donde quedaste.',
  create: 'Crear cuenta', signIn: 'Iniciar sesión', continue: 'Seguir en mi camino', signedIn: 'Ya tienes la sesión abierta.', seeSteps: 'Ver los cinco pasos',
  chips: ['No es terapia ni diagnóstico', 'No promete empleo', 'Solo para mayores de 18 años'],
  pilotTitle: 'Elevation está en piloto cerrado',
  pilotBody: 'Por ahora el servicio es para un grupo pequeño de personas, en Colombia y Dinamarca. Si ya tienes cuenta, inicia sesión. Mientras lo probamos, algunas cosas pueden cambiar.',
  stepsTag: 'El recorrido', stepsTitle: 'Cinco pasos, uno a la vez',
  stepsLede: 'Puedes parar cuando quieras y seguir donde quedaste. Cada paso se abre cuando terminas el anterior.',
  stepWord: 'Paso', stepsLabel: 'Los cinco pasos', doesLabel: 'Qué haces', getsLabel: 'Qué obtienes',
  steps: [
    { n: 1, title: 'Hoja de vida', heading: 'Cuéntanos de dónde vienes', does: 'Subes tu hoja de vida en PDF (hasta 5 MB), o nos cuentas escribiendo. Revisas lo que entendimos: confirmas, corriges o quitas cada dato.', gets: 'Un resumen de ti que tú validaste.', limit: 'Solo lo que confirmas pasa al siguiente paso.' },
    { n: 2, title: 'Hablar', heading: 'Conversemos un rato', does: 'Conversas con una IA que parte de lo que confirmaste. Te pregunta por situaciones reales de tu trabajo.', gets: 'Tus propias palabras, convertidas en respaldos que revisas.', limit: 'La IA siempre aparece señalada como IA y puede equivocarse. Tú revisas.' },
    { n: 3, title: 'Mapa', heading: 'Mira lo que ya sabes hacer', does: 'Confirmas los respaldos y miras tu mapa de habilidades: tus capacidades como un relieve.', gets: 'Una imagen de qué ya puedes respaldar con lo que viviste.', limit: 'Lo plano no es un déficit y el nivel no certifica nada.' },
    { n: 4, title: 'Dirección', heading: 'Mira hacia dónde puedes apuntar', does: 'Si lo autorizas, una IA lee lo que contaste y las capacidades que confirmaste, y te sugiere 2 o 3 direcciones para tu hoja. Eliges una o sigues sin dirección.', gets: 'Ideas para pensar, apoyadas en tus propias palabras.', limit: 'Son sugerencias, no un resultado: no traen vacantes ni prometen empleo.' },
    { n: 5, title: 'Entrega', heading: 'Llévate tu hoja nueva', does: 'Revisas tu hoja de vida nueva y la descargas.', gets: 'Tu hoja de vida enriquecida, hecha solo con lo que confirmaste.', limit: 'No promete pasar filtros ni conseguir empleo.' },
  ],
  howTag: 'Cómo funciona', howTitle: 'Qué vas a ver al entrar',
  howLede: 'Entras a «Mi camino»: los cinco pasos con su estado y un solo botón, «Continuar», que te lleva al siguiente.',
  howSeen: 'En todas las pantallas del camino ves en qué paso vas.',
  peekCaption: '«Mi camino», tu pantalla de inicio. Ejemplo: no son datos de nadie.', peekNow: 'En curso', peekPending: 'Pendiente',
  peekTitle: 'Mi camino', peekExample: 'Ejemplo, no son datos de nadie', peekDone: 'Listo', peekTry: 'Probar «Continuar»', peekReset: 'Volver a empezar',
  peekStep: 'Listo el paso {n}. Ahora: {name}.', peekEnd: 'Terminaste los cinco pasos del ejemplo.',
  peek: [
    { title: 'Hoja de vida', body: 'Subes tu hoja y confirmas lo que entendimos de ti.' },
    { title: 'Hablar', body: 'Se abre cuando termines el paso 1.' },
    { title: 'Mapa', body: 'Se abre cuando termines de hablar.' },
    { title: 'Dirección', body: 'Se abre cuando tengas tu mapa.' },
    { title: 'Entrega', body: 'Se abre cuando decidas tu dirección.' },
  ],
  principles: [
    { title: 'Tú confirmas', body: 'Nada pasa al siguiente paso sin que lo confirmes. Puedes corregir o quitar cualquier dato.' },
    { title: 'La IA propone, tú decides', body: 'Una IA te hace preguntas y sugiere capacidades. Puede equivocarse: tú revisas lo que propone.' },
    { title: 'A tu ritmo', body: 'Puedes parar y seguir donde quedaste. «Mi camino» te dice en qué paso vas.' },
  ],
  privTag: 'Privacidad', privTitle: 'Privacidad, en palabras simples',
  priv: [
    { label: 'Lo que entra', body: 'Tu hoja de vida (PDF, hasta 5 MB), lo que cuentas en la conversación y, si quieres, tu país.' },
    { label: 'Quién lo ve', body: 'Elevation no muestra tu conversación a otras personas. Para responderte, el chat envía a un proveedor de IA tu mensaje y los mensajes recientes de la conversación. Para leer tu hoja de vida le enviamos su texto; antes intentamos quitar los datos de contacto (teléfono, correo…), pero la limpieza es automática y puede fallar si están dentro de un párrafo.' },
    { label: 'Tu país y la crisis', body: 'Tu país solo sirve para mostrarte ayuda de tu país. No guardamos ninguna alerta de crisis sobre ti ni la compartimos con nadie. Si escribes algo que parezca una crisis grave, la IA no responde: recibes un mensaje con ayuda.' },
    { label: 'Borrar tus datos', body: '' },
  ],
  deletionContact: 'Puedes pedir que se borren desde tu cuenta, en «Mis datos», o escribiendo al contacto del piloto: {contact}. El borrado es manual.',
  deletionNoContact: 'Puedes pedir que se borren desde tu cuenta, en «Mis datos». El borrado es manual.',
  privacyLink: 'Leer la política de privacidad',
  helpTitle: 'Si necesitas ayuda',
  helpBody: 'Elevation no es terapia, diagnóstico ni atención de urgencias. Si dices tu país, Colombia o Dinamarca, el chat puede mostrarte números de ayuda de tu país.',
  notTitle: 'Lo que Elevation no es',
  notItems: ['No es terapia, diagnóstico ni atención de urgencias.', 'No certifica tus competencias.', 'No promete empleo ni resultados.', 'La IA puede equivocarse. Tú revisas lo que propone.'],
  finalTitle: 'Empieza con tu hoja de vida',
  finalBody: 'Crea tu cuenta o inicia sesión. El piloto es solo para mayores de 18 años.',
  pause: 'Pausar animación', play: 'Reanudar animación', sceneAlt: 'Ilustración decorativa: un sendero que sube por colinas, con cinco faroles que marcan los pasos.',
}

const en: PilotCopy = {
  pageTitle: 'Elevation · Recognize your path',
  skip: 'Skip to content',
  eyebrow: 'Closed pilot · Only people 18 and over',
  titleFirst: 'Recognize', titleRest: 'your path',
  lede: 'You start with the résumé you already have. We chat for a while, you see what you can already do, and you end with a new résumé, built only from what you confirmed.',
  calm: 'No rush: you can stop whenever you like and pick up where you left off.',
  create: 'Create account', signIn: 'Sign in', continue: 'Continue on my path', signedIn: 'You are already signed in.', seeSteps: 'See the five steps',
  chips: ['Not therapy or diagnosis', 'Does not promise a job', 'Only for people 18 and over'],
  pilotTitle: 'Elevation is in a closed pilot',
  pilotBody: 'For now the service is for a small group of people, in Colombia and Denmark. If you already have an account, sign in. While we test it, some things may change.',
  stepsTag: 'The path', stepsTitle: 'Five steps, one at a time',
  stepsLede: 'You can stop whenever you like and pick up where you left off. Each step opens when you finish the previous one.',
  stepWord: 'Step', stepsLabel: 'The five steps', doesLabel: 'What you do', getsLabel: 'What you get',
  steps: [
    { n: 1, title: 'Résumé', heading: 'Tell us where you come from', does: 'You upload your résumé as a PDF (up to 5 MB), or tell us by typing. You review what we understood: confirm, correct or remove each item.', gets: 'A summary of you that you validated.', limit: 'Only what you confirm moves on to the next step.' },
    { n: 2, title: 'Talk', heading: 'Let’s chat for a while', does: 'You talk with an AI that starts from what you confirmed. It asks about real situations from your work.', gets: 'Your own words, turned into backing that you review.', limit: 'The AI is always labelled as AI and can be wrong. You review.' },
    { n: 3, title: 'Map', heading: 'See what you can already do', does: 'You confirm the backing and look at your skill map: your abilities as a relief.', gets: 'A picture of what you can already back up with what you lived.', limit: 'Flat is not a deficit and a level certifies nothing.' },
    { n: 4, title: 'Direction', heading: 'See where you could aim', does: 'If you allow it, an AI reads what you shared and the abilities you confirmed, and suggests 2 or 3 directions for your résumé. You pick one or go on without a direction.', gets: 'Ideas to think about, grounded in your own words.', limit: 'They are suggestions, not a result: no job openings and no promise of employment.' },
    { n: 5, title: 'Delivery', heading: 'Take your new résumé with you', does: 'You review your new résumé and download it.', gets: 'Your enriched résumé, built only from what you confirmed.', limit: 'It does not promise to pass filters or to get a job.' },
  ],
  howTag: 'How it works', howTitle: 'What you will see when you sign in',
  howLede: 'You land on “My path”: the five steps with their status and a single button, “Continue”, that takes you to the next one.',
  howSeen: 'On every screen of the path you can see which step you are on.',
  peekCaption: '“My path”, your home screen. Example: not anyone’s data.', peekNow: 'In progress', peekPending: 'Not started',
  peekTitle: 'My path', peekExample: 'Example, not anyone’s data', peekDone: 'Done', peekTry: 'Try “Continue”', peekReset: 'Start over',
  peekStep: 'Step {n} done. Now: {name}.', peekEnd: 'You finished all five steps of the example.',
  peek: [
    { title: 'Résumé', body: 'You upload your résumé and confirm what we understood about you.' },
    { title: 'Talk', body: 'Opens when you finish step 1.' },
    { title: 'Map', body: 'Opens when you finish talking.' },
    { title: 'Direction', body: 'Opens when you have your map.' },
    { title: 'Delivery', body: 'Opens when you settle your direction.' },
  ],
  principles: [
    { title: 'You confirm', body: 'Nothing moves to the next step unless you confirm it. You can correct or remove any item.' },
    { title: 'The AI proposes, you decide', body: 'An AI asks questions and suggests abilities. It can be wrong: you review what it proposes.' },
    { title: 'At your pace', body: 'You can stop and pick up where you left off. “My path” tells you which step you are on.' },
  ],
  privTag: 'Privacy', privTitle: 'Privacy, in plain words',
  priv: [
    { label: 'What goes in', body: 'Your résumé (PDF, up to 5 MB), what you say in the conversation and, if you want, your country.' },
    { label: 'Who sees it', body: 'Elevation does not show your conversation to other people. To answer you, the chat sends your message and the recent messages of the conversation to an AI provider. To read your résumé we send its text; before that we try to remove contact details (phone, email…), but the cleanup is automatic and can fail if they are inside a paragraph.' },
    { label: 'Your country and crisis', body: 'Your country is only used to show you help from your country. We do not store any crisis alert about you or share it with anyone. If you write something that looks like a serious crisis, the AI does not reply: you get a message with help.' },
    { label: 'Deleting your data', body: '' },
  ],
  deletionContact: 'You can ask for them to be deleted from your account, under “My data”, or by writing to the pilot contact: {contact}. Deletion is manual.',
  deletionNoContact: 'You can ask for them to be deleted from your account, under “My data”. Deletion is manual.',
  privacyLink: 'Read the privacy policy',
  helpTitle: 'If you need help',
  helpBody: 'Elevation is not therapy, diagnosis or emergency care. If you tell us your country, Colombia or Denmark, the chat can show you help numbers from your country.',
  notTitle: 'What Elevation is not',
  notItems: ['It is not therapy, diagnosis or emergency care.', 'It does not certify your skills.', 'It does not promise a job or results.', 'The AI can be wrong. You review what it proposes.'],
  finalTitle: 'Start with your résumé',
  finalBody: 'Create your account or sign in. The pilot is only for people 18 and over.',
  pause: 'Pause animation', play: 'Resume animation', sceneAlt: 'Decorative illustration: a path climbing through hills, with five lanterns marking the steps.',
}

export const PILOT_COPY: Record<PilotLang, PilotCopy> = { es, en }

/** Contacto del piloto para pedir el borrado: lo da el equipo por VITE_PILOT_CONTACT (correo o https). Sin valor válido, la landing no muestra contacto: nunca se inventa. */
export function pilotContact(raw: unknown): { href: string; label: string } | null {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 200) return null
  if (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(value)) return { href: `mailto:${value}`, label: value }
  try { const url = new URL(value); if (url.protocol === 'https:') return { href: url.toString(), label: url.host } } catch { /* no es una dirección */ }
  return null
}

/** Con sesión de persona (token guardado y rol «user») la entrada pasa a «Seguir en mi camino»: se lee del almacenamiento, sin red, para no demorar la carga. */
export function hasPersonSession(read: (key: string) => string | null): boolean {
  try { return !!read('elevation_token') && read('elevation_role') === 'user' } catch { return false }
}

/** La fila «Borrar tus datos»: con contacto válido, el texto con el enlace en su lugar; sin él, solo «Mis datos». Separado de React para probar los dos casos. */
export function deletionParts(c: Pick<PilotCopy, 'deletionContact' | 'deletionNoContact'>, contact: { href: string; label: string } | null): { before: string; after: string; link: { href: string; label: string } | null } {
  if (!contact) return { before: c.deletionNoContact, after: '', link: null }
  const [before, after] = c.deletionContact.split('{contact}')
  return { before, after: after ?? '', link: contact }
}
