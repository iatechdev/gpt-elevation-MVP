// ES-452: aviso de privacidad y términos de uso del PILOTO (versión piloto 0.1), SIN REVISIÓN LEGAL. Orden de publicación de Mauricio (9-dic-2026).
// El texto describe SOLO lo que la plataforma hace hoy (comparación de ES-451): no promete purga automática, permisos de IA por función ni de ánimo, borrado de notas profesionales ni reaceptación.
// Los datos de empresa (razón social, identificación, domicilio, ley aplicable) se completan antes de producción. `**x**` es negrita.
import { TERMS_VERSION } from './version.ts'
import { legalContactEmail } from './contact.ts'

export type Lang = 'es' | 'en'
export type LegalDoc = 'privacy' | 'terms'
export type LegalSection = { heading?: string; paragraphs?: string[]; bullets?: string[]; numbered?: string[] }
export type LegalContent = { title: string; draft: string; updated?: string; sections: LegalSection[]; also: string; alsoLink: string; backToRegister: string; newTab: string }

/** Contacto autorizado para el piloto. */
const CONTACT = legalContactEmail() // ES-528/HU-04: fuente única en ./contact
/** «piloto-0.1» se lee «Versión piloto 0.1». */
const VERSION_NUMBER = TERMS_VERSION.replace('piloto-', '')

const privacyEs: LegalContent = {
  title: 'Aviso de privacidad',
  draft: `Versión piloto ${VERSION_NUMBER} · sin revisión legal`,
  updated: 'Última actualización: 30 de diciembre de 2026',
  also: 'Ver también', alsoLink: 'Términos de uso', backToRegister: 'Volver a crear cuenta', newTab: 'se abre en una pestaña nueva',
  sections: [
    { heading: 'Etapa de piloto', paragraphs: ['Elevation está en una etapa de piloto: puede cambiar y todavía estamos completando algunas protecciones. Este aviso dice lo que la plataforma hace hoy.'] },
    { heading: 'Quién es responsable', paragraphs: [`Elevation es un proyecto piloto del equipo que lo desarrolla, y ese equipo responde por el tratamiento de tus datos. Todavía no es una empresa constituida con razón social, número de identificación y domicilio propios; completaremos esos datos antes del lanzamiento general. Contacto para tus datos: ${CONTACT}.`] },
    { heading: 'Qué es Elevation', paragraphs: ['Elevation te acompaña a conocerte, ordenar tus habilidades y probar pequeños pasos de avance. **No es terapia, no hace diagnósticos, no receta nada y no promete resultados ni empleo.** No es un servicio de emergencia.'] },
    { heading: 'Solo para mayores de 18', paragraphs: ['Elevation es solo para personas de 18 años o más. No crees una cuenta si eres menor.'] },
    { heading: 'Qué datos tratamos', bullets: [
      '**De tu cuenta:** nombre, correo y contraseña (la contraseña se guarda como un resumen irreversible —hash—, nunca en texto legible), y la versión de este aviso que aceptaste con su fecha.',
      '**De lo que haces en la plataforma:** tus conversaciones, tu diario, tu ánimo, tus evidencias, tu mapa de habilidades, las hojas de vida que subas, tus respuestas de emparejamiento y el registro de uso de la IA (cuántas veces se usa, no su contenido). En «Hablar» guardamos además el objetivo que elijas o escribas, la experiencia desde la que empiezas, los resúmenes que hace la IA y lo que confirmes o corrijas de ellos.',
      'Te pedimos no escribir datos de salud ni de otras personas. Tu ánimo y lo que escribas pueden revelar información sobre tu salud.'] },
    { heading: 'Para qué los usamos', paragraphs: ['Para darte el acompañamiento, el mapa de habilidades y los experimentos, mantener tu cuenta segura y atender tus solicitudes. **No vendemos tus datos ni los usamos para publicidad.**'] },
    { heading: 'Qué recibe la inteligencia artificial', paragraphs: ['Las respuestas del asistente las genera un modelo de lenguaje de un proveedor externo, **Anthropic (api.anthropic.com)**. Al usar el chat, aceptas que su contenido se envíe a Anthropic para generar la respuesta. Para cada función enviamos esto:'] },
    { bullets: [
      '**Chat:** hasta tus últimos 20 mensajes de la conversación y las entradas de diario que tú elijas para esa conversación (hasta 3). Antes de enviar, enmascaramos claves y tokens que hayas pegado.',
      '**Si un mensaje tuyo muestra un indicio grave de crisis,** ese turno no se envía al modelo: te respondemos con un mensaje de seguridad fijo. El detector puede equivocarse, y los mensajes con un malestar menos grave sí se envían.',
      '**Hablar:** hasta tus últimos 20 mensajes de esa conversación, el objetivo que elegiste o escribiste, lo que confirmaste de tu hoja de vida (si eliges una experiencia, solo esa; si eliges no usar tu historial, nada de él) y tus correcciones a los resúmenes, para proponerte la siguiente pregunta. No tiene un permiso de IA aparte: se activa al usarlo. Si tu objetivo o una corrección muestran un indicio de crisis, no los guardamos ni los enviamos.',
      '**Ejemplos de tu mapa (solo con tu permiso de IA sobre «Hablar»):** tus últimas 20 respuestas, con las correcciones que hayas hecho a sus resúmenes, sin los mensajes de crisis, las preguntas saltadas ni las pausas, y lo que confirmaste de tu hoja de vida.',
      '**Sugerencias de dirección (mismo permiso):** tus últimas 20 respuestas, con las mismas correcciones y exclusiones, y los nombres de tus capacidades confirmadas. El resultado se guarda cifrado, con citas textuales tuyas.',
      '**Traducción de tu hoja de vida (solo si la apruebas, cada vez):** los textos de la hoja que vas a descargar, como cargos, títulos y logros. No enviamos tus datos de contacto ni los campos de empresa, institución, ciudad o fechas. Si escribiste alguno de esos datos dentro de un logro, viaja con ese texto. No guardamos la traducción propuesta.',
      '**Recomendaciones de bienestar:** un resumen de tus últimos 7 registros de ánimo (cuántos hay, promedio y tendencia), sin texto tuyo.',
      '**Análisis de habilidades a partir de tus evidencias:** solo cuando tú lo pides, las evidencias que confirmaste y la rúbrica del catálogo.',
      '**Lectura de tus fuentes (solo si lo autorizas, fuente por fuente):** hasta 20 mensajes de tu chat, hasta 10 entradas de tu diario o el texto de tu hoja de vida, para proponerte ideas.',
      '**Hoja de vida:** solo si autorizas leerla con IA. Antes de enviarla intentamos quitar los datos de contacto, pero no garantizamos quitarlos todos.',
      '**Emparejamiento con un profesional:** las respuestas cortas que elegiste, sin tu ánimo.',
      '**Si compartes con tu profesional:** al cerrar una sesión, una etiqueta de tu ánimo; y, cuando tu profesional pide un resumen, solo cifras agregadas (cuántos registros, promedio de ánimo y promedio de valoraciones), sin tu nombre ni tus textos.'] },
    { paragraphs: ['Hoy **el chat, las recomendaciones de bienestar y el emparejamiento no tienen un permiso de IA aparte**: se activan al usarlos. El análisis de tus evidencias sí requiere que autorices antes el puente profesional y, según la fuente, un permiso de lectura. La IA puede equivocarse: no la uses como diagnóstico, consejo médico, psicológico o legal, ni para tomar una decisión laboral.'] },
    { heading: 'Con quién compartimos', bullets: [
      '**Anthropic,** para generar las respuestas. Según lo que publica Anthropic para su servicio comercial (consultado en diciembre de 2026): por defecto no usa estos textos para entrenar sus modelos; los borra en un plazo de 30 días, salvo que los marque por incumplir sus normas de uso (hasta 2 años) o que la ley exija conservarlos; puede procesarlos en países de Estados Unidos, Europa, Asia y Australia, y los almacena en Estados Unidos.',
      '**Railway** (alojamiento, en Virginia, Estados Unidos) y **Supabase** (base de datos y archivos, región us-east-1).',
      '**Google** (correo), para enviar los correos de la cuenta: el de crear una contraseña nueva y el de invitación. Recibe la dirección de correo y el contenido del mensaje, que incluye un enlace de un solo uso. Todavía no te podemos confirmar en qué región procesa esos datos ni cuánto tiempo los conserva.',
      '**Tu profesional, solo si lo autorizas.** Puede ver tu nombre, tu correo, tu ánimo y tus valoraciones de sesión, además de sus propias notas. Es una sola autorización y puedes retirarla cuando quieras.',
      '**Tus conversaciones y tu diario no se comparten con profesionales.** Lo que podría indicar una crisis no pasa al motor profesional. Lo que va de tu exploración personal a las funciones de carrera lo apruebas campo por campo, y una persona revisora solo ve lo que tú marques.',
      '**Autoridades,** cuando una ley o una orden válida lo exija.'],
      paragraphs: ['Tus datos pueden quedar fuera de tu país (en Estados Unidos). Antes del lanzamiento general documentaremos las garantías legales de ese traslado.'] },
    { heading: 'Tus derechos y cómo borrar tus datos', paragraphs: [
      `Puedes pedir ver, corregir, descargar o borrar tus datos, y retirar permisos de compartir, escribiendo a ${CONTACT}. Algunas de estas opciones también están en tu cuenta.`,
      'Si retiras el permiso de IA sobre «Hablar», borramos las sugerencias de dirección y lo que salió de él queda marcado para revisión; no se generan propuestas nuevas hasta que lo autorices otra vez. Si retiras el permiso de lectura de la hoja de vida, borramos todas tus hojas de vida y lo que dependía de ellas queda para revisión.',
      'Si pides cerrar tu cuenta desde la plataforma, la bloqueamos de inmediato; si lo pides por correo, la bloqueamos cuando atendamos tu mensaje. El borrado de tus datos lo hacemos de forma manual y **no prometemos un plazo**. Las copias de respaldo se eliminan según los ciclos del proveedor y no podemos asegurar cuándo.',
      '**Las notas y la agenda que un profesional escribió sobre ti se conservan** aunque cierres tu cuenta.'] },
    { heading: 'Seguridad', paragraphs: ['Guardamos cifrados tus conversaciones y tu diario, entre otros contenidos; no todos los datos se cifran de la misma forma. Ningún sistema es 100 % seguro.'] },
    { heading: 'Cambios', paragraphs: ['Este aviso tiene una versión y una fecha. Al crear tu cuenta guardamos la versión que aceptaste. Si lo cambiamos, publicaremos aquí la nueva versión; por ahora no te pediremos aceptarla de nuevo.'] },
  ],
}

const privacyEn: LegalContent = {
  title: 'Privacy notice',
  draft: `Pilot version ${VERSION_NUMBER} · not legally reviewed`,
  updated: 'Last updated: December 30, 2026',
  also: 'See also', alsoLink: 'Terms of use', backToRegister: 'Back to create account', newTab: 'opens in a new tab',
  sections: [
    { heading: 'Pilot stage', paragraphs: ['Elevation is in a pilot stage: it may change and we are still completing some protections. This notice describes what the platform does today.'] },
    { heading: 'Who is responsible', paragraphs: [`Elevation is a pilot project of the team that builds it, and that team is responsible for processing your data. It is not yet an incorporated company with its own legal name, registration number and address; we will add those details before the general launch. Contact about your data: ${CONTACT}.`] },
    { heading: 'What Elevation is', paragraphs: ['Elevation helps you get to know yourself, organise your skills and try small steps forward. **It is not therapy, it does not diagnose, it prescribes nothing, and it does not promise results or a job.** It is not an emergency service.'] },
    { heading: 'Adults only (18+)', paragraphs: ['Elevation is only for people aged 18 or older. Do not create an account if you are under 18.'] },
    { heading: 'What data we process', bullets: [
      '**From your account:** name, email and password (the password is stored as an irreversible digest —a hash—, never in readable text), and the version of this notice you accepted with its date.',
      '**From what you do on the platform:** your conversations, your journal, your mood, your evidence, your skills map, the résumés you upload, your matching answers and a record of AI usage (how many times it is used, not its content). In “Talk” we also keep the goal you choose or write, the experience you start from, the summaries the AI writes and what you confirm or correct in them.',
      'Please do not write health information or other people’s details. Your mood and what you write may reveal information about your health.'] },
    { heading: 'What we use it for', paragraphs: ['To give you the support, the skills map and the experiments, to keep your account secure and to answer your requests. **We do not sell your data or use it for advertising.**'] },
    { heading: 'What the artificial intelligence receives', paragraphs: ['The assistant’s replies are generated by a language model from an external provider, **Anthropic (api.anthropic.com)**. By using the chat, you accept that its content is sent to Anthropic to generate the reply. For each feature we send this:'] },
    { bullets: [
      '**Chat:** up to your last 20 messages of the conversation and the journal entries you choose for that conversation (up to 3). Before sending, we mask keys and tokens you may have pasted.',
      '**If a message of yours shows a serious sign of crisis,** that turn is not sent to the model: we reply with a fixed safety message. The detector can be wrong, and messages showing less serious distress are sent.',
      '**Talk:** up to your last 20 messages in that conversation, the goal you chose or wrote, what you confirmed from your résumé (if you choose one experience, only that one; if you choose not to use your history, none of it) and your corrections to the summaries, to suggest the next question. It has no separate AI permission: it starts when you use it. If your goal or a correction shows a sign of crisis, we do not save or send it.',
      '**Examples for your map (only with your AI permission for Talk):** your last 20 answers, with the corrections you made to their summaries, without crisis messages, skipped questions or pauses, and what you confirmed from your résumé.',
      '**Direction suggestions (same permission):** your last 20 answers, with the same corrections and exclusions, and the names of your confirmed capabilities. The result is stored encrypted, with literal quotes from you.',
      '**Résumé translation (only if you approve it, each time):** the texts of the résumé you are about to download, such as job titles, degrees and achievements. We do not send your contact details or the company, institution, city or date fields. If you typed any of those inside an achievement, it goes with that text. We do not store the proposed translation.',
      '**Wellbeing suggestions:** a summary of your last 7 mood entries (how many there are, average and trend), with no text of yours.',
      '**Skills analysis from your evidence:** only when you ask for it, the evidence you confirmed and the catalog rubric.',
      '**Reading your sources (only if you allow it, source by source):** up to 20 messages from your chat, up to 10 entries from your journal or the text of your résumé, to suggest ideas to you.',
      '**Résumé:** only if you allow reading it with AI. Before sending it we try to remove contact details, but we do not guarantee we remove all of them.',
      '**Matching with a professional:** the short answers you chose, without your mood.',
      '**If you share with your professional:** at the end of a session, a label of your mood; and, when your professional asks for a summary, only aggregate figures (how many entries, average mood and average rating), without your name or your texts.'] },
    { paragraphs: ['Today **chat, wellbeing recommendations and matching have no separate AI permission**: they start when you use them. The analysis of your evidence does require you to authorize the professional bridge first and, depending on the source, a reading permission. AI can be wrong: do not use it as a diagnosis, medical, psychological or legal advice, or to make a job decision.'] },
    { heading: 'Who we share it with', bullets: [
      '**Anthropic,** to generate the replies. According to what Anthropic publishes for its commercial service (checked December 2026): by default it does not use these texts to train its models; it deletes them within 30 days, unless it flags them for breaking its usage rules (up to 2 years) or the law requires keeping them; it may process them in countries in the US, Europe, Asia and Australia, and stores them in the United States.',
      '**Railway** (hosting, in Virginia, United States) and **Supabase** (database and files, us-east-1 region).',
      '**Google** (email), to send account emails: the one to create a new password and the invitation. It receives the email address and the content of the message, which includes a single-use link. We cannot yet confirm in which region it processes this data or how long it keeps it.',
      '**Your professional, only if you allow it.** They can see your name, your email, your mood and your session ratings, as well as their own notes. It is a single authorisation and you can withdraw it at any time.',
      '**Your conversations and your journal are not shared with professionals.** Anything that could point to a crisis does not reach the professional engine. What goes from your personal exploration to the career features you approve field by field, and a reviewer only sees what you mark.',
      '**Authorities,** when a law or a valid order requires it.'],
      paragraphs: ['Your data may be stored outside your country (in the United States). Before the general launch we will document the legal safeguards for that transfer.'] },
    { heading: 'Your rights and how to delete your data', paragraphs: [
      `You can ask to see, correct, download or delete your data, and withdraw sharing permissions, by writing to ${CONTACT}. Some of these options are also in your account.`,
      'If you withdraw the AI permission for Talk, we delete the direction suggestions and what came from it is marked for review; no new proposals are generated until you allow it again. If you withdraw the résumé reading permission, we delete all your résumés and whatever depended on them is marked for review.',
      'If you ask to close your account from the platform, we block it immediately; if you ask by email, we block it when we handle your message. We delete your data manually and **we do not promise a deadline**. Backups are removed according to the provider’s cycles and we cannot say when.',
      '**Notes and schedules a professional wrote about you are kept** even if you close your account.'] },
    { heading: 'Security', paragraphs: ['We store your conversations and your journal encrypted, among other content; not all data is encrypted in the same way. No system is 100 % secure.'] },
    { heading: 'Changes', paragraphs: ['This notice has a version and a date. When you create your account we save the version you accepted. If we change it, we will publish the new version here; for now we will not ask you to accept it again.'] },
  ],
}

const termsEs: LegalContent = {
  title: 'Términos de uso',
  draft: `Versión piloto ${VERSION_NUMBER} · sin revisión legal`,
  updated: 'Última actualización: 11 de diciembre de 2026',
  also: 'Ver también', alsoLink: 'Aviso de privacidad', backToRegister: 'Volver a crear cuenta', newTab: 'se abre en una pestaña nueva',
  sections: [{ numbered: [
    `**Aceptación y piloto.** Al crear una cuenta aceptas estos términos y el aviso de privacidad. Elevation está en etapa de piloto: es gratuito, puede cambiar o interrumpirse y no garantizamos que esté disponible siempre. Es un proyecto del equipo que lo desarrolla; todavía no es una empresa constituida con razón social, número de identificación y domicilio propios, y completaremos esos datos antes del lanzamiento general. Contacto: ${CONTACT}.`,
    '**Solo mayores de 18.** Para usar Elevation debes tener 18 años o más.',
    '**Qué es y qué no es.** Elevation ofrece herramientas de autoconocimiento, orientación y desarrollo de habilidades. No es terapia ni atención médica o psicológica, no diagnostica, no receta y no sustituye a un profesional de la salud.',
    '**Sin promesas.** No garantizamos resultados, entrevistas, ofertas ni empleo. Los niveles y sugerencias dependen de la evidencia que tú aportas y son orientativos.',
    '**Si estás en una crisis.** Elevation no es un servicio de emergencia, no vigila tus mensajes en tiempo real y no garantiza que una persona los lea. Si hay peligro inmediato, llama a tu línea de emergencia: en Colombia, 123; en Estados Unidos, 988 (llamada o mensaje); en la Unión Europea, 112. En otro país, usa el número de emergencias local. Elevation no opera esas líneas.',
    '**La IA.** El asistente es una inteligencia artificial. Al usar el chat, su contenido se envía a Anthropic para generar las respuestas, como explica el aviso de privacidad. Puede equivocarse: revisa lo que dice antes de actuar y no lo uses como diagnóstico, consejo médico, psicológico o legal, ni como decisión laboral. No usamos sus resultados para seleccionar candidatos ante empleadores.',
    '**Contenido tuyo.** Lo que escribes sigue siendo tuyo. Nos autorizas a tratarlo solo para prestarte y proteger el servicio. No lo vendemos ni lo usamos para publicidad.',
    '**Tu cuenta.** Da información exacta, cuida tu contraseña y avísanos si crees que alguien entró sin permiso. No incluyas contraseñas ni datos de otras personas.',
    '**Uso adecuado.** No uses la plataforma para dañar o acosar a otras personas, suplantarlas, intentar acceder a datos ajenos, evadir medidas de seguridad ni infringir la ley. Podemos limitar o suspender el acceso para proteger a las personas o al servicio.',
    '**Profesionales.** La orientación de un profesional a través de Elevation es vocacional y de desarrollo de habilidades, no clínica. El profesional solo ve lo que autorizas, como explica el aviso de privacidad.',
    `**Cerrar tu cuenta.** Puedes pedirlo desde tu cuenta, si la opción aparece, o escribiendo a ${CONTACT}. El borrado de los datos es manual y sin plazo prometido, y las notas y la agenda de un profesional se conservan, como explica el aviso de privacidad.`,
    '**Propiedad.** El software, la marca y el diseño de Elevation pertenecen a quienes lo desarrollan o a sus licenciantes. Te damos un permiso personal, limitado y revocable para usar el servicio.',
    '**Cambios.** Podemos cambiar estos términos. Publicaremos la versión vigente con su fecha; por ahora no te pediremos aceptar de nuevo una versión posterior.',
    '**Ley aplicable.** Antes del lanzamiento general definiremos la ley aplicable y los jueces competentes. Nada en estos términos limita los derechos que la ley te reconoce y a los que no se puede renunciar.'] }],
}

const termsEn: LegalContent = {
  title: 'Terms of use',
  draft: `Pilot version ${VERSION_NUMBER} · not legally reviewed`,
  updated: 'Last updated: December 11, 2026',
  also: 'See also', alsoLink: 'Privacy notice', backToRegister: 'Back to create account', newTab: 'opens in a new tab',
  sections: [{ numbered: [
    `**Acceptance and pilot.** By creating an account you accept these terms and the privacy notice. Elevation is in a pilot stage: it is free, may change or be interrupted, and we do not guarantee it is always available. It is a project of the team that builds it; it is not yet an incorporated company with its own legal name, registration number and address, and we will add those details before the general launch. Contact: ${CONTACT}.`,
    '**Adults only (18+).** You must be 18 or older to use Elevation.',
    '**What it is and is not.** Elevation offers self-knowledge, guidance and skills-development tools. It is not therapy or medical or psychological care, it does not diagnose or prescribe, and it does not replace a health professional.',
    '**No promises.** We do not guarantee results, interviews, offers or a job. Levels and suggestions depend on the evidence you provide and are indicative.',
    '**If you are in a crisis.** Elevation is not an emergency service, does not monitor your messages in real time and does not guarantee that a person will read them. If there is immediate danger, call your emergency line: in Colombia, 123; in the United States, 988 (call or text); in the European Union, 112. Elsewhere, use your local emergency number. Elevation does not operate those lines.',
    '**The AI.** The assistant is an artificial intelligence. When you use the chat, its content is sent to Anthropic to generate the replies, as the privacy notice explains. It can be wrong: check what it says before acting, and do not use it as a diagnosis, medical, psychological or legal advice, or a job decision. We do not use its results to select candidates for employers.',
    '**Your content.** What you write stays yours. You allow us to process it only to provide and protect the service. We do not sell it or use it for advertising.',
    '**Your account.** Give accurate information, protect your password and tell us if you think someone got in without permission. Do not include passwords or other people’s details.',
    '**Proper use.** Do not use the platform to harm or harass others, impersonate them, try to access other people’s data, bypass security measures or break the law. We may limit or suspend access to protect people or the service.',
    '**Professionals.** Guidance from a professional through Elevation is vocational and about skills development, not clinical. The professional only sees what you allow, as the privacy notice explains.',
    `**Closing your account.** You can ask for it from your account, if the option appears, or by writing to ${CONTACT}. Deleting the data is manual with no deadline promised, and a professional’s notes and schedule are kept, as the privacy notice explains.`,
    '**Ownership.** Elevation’s software, brand and design belong to those who build it or their licensors. We give you a personal, limited, revocable permission to use the service.',
    '**Changes.** We may change these terms. We will publish the current version with its date; for now we will not ask you to accept a later version again.',
    '**Governing law.** Before the general launch we will define the governing law and courts. Nothing in these terms limits rights the law gives you that cannot be waived.'] }],
}

export const LEGAL: Record<Lang, Record<LegalDoc, LegalContent>> = { es: { privacy: privacyEs, terms: termsEs }, en: { privacy: privacyEn, terms: termsEn } }
