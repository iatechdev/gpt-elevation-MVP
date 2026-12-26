// ES-509: textos ES/EN de «Armar tu mapa» (paso 3, entre «Hablar» y «Confirmar respaldos»). Un solo bloque, fácil de cambiar.
// Redactados por UX (maqueta https://claude.ai/artifact/7tau2GmkraGTUd8GxfwDPE). Son textos de consentimiento: cuatro de las cinco líneas son NUEVAS y pasan por revisión del PO antes de abrir el piloto;
// la línea de riesgo (`dlg_risk` de El Puente) y «a un profesional no llega nada» ya existían. No cambiar las líneas de consentimiento sin esa revisión.
/** Cuántas respuestas suyas lee la IA. Debe coincidir con MAX_ANSWERS de backend/utils/backing.js (se comprueba en test). */
export const READ_LIMIT = 20
export type ArmarCopy = {
  eyebrow: string; title1: string; title2: string
  checking: string
  consentTitle: string; consentRead: string; points: [string, string, string, string, string] // la 5.ª lleva {where}
  where: string; later: string
  authorize: string; authorizing: string; notNow: string
  consentErrorTitle: string; consentErrorBody: string; tryAgain: string
  grantedTitle: string; grantedBody: string
  working: string; workingNote: string
  errorTitle: string; errorBody: string; netTitle: string; netBody: string
  budgetTitle: string; budgetBody: string; budgetReset: string; expiredBody: string
  noPermTitle: string; noPermBody: string; noPermGo: string
  goneTitle: string; goneBody: string
  noTalkTitle: string; noTalkBody: string; toTalk: string
  noneTitle: string; noneBody: string; toMap: string; backToMap: string
}

export const armarCopy: Record<'es' | 'en', ArmarCopy> = {
  es: {
    eyebrow: 'Paso 3 de 5 · Mapa', title1: 'Armar', title2: 'mi mapa',
    checking: 'Revisando tu mapa…',
    consentTitle: 'Armar tu mapa con lo que contaste',
    consentRead: `La IA lee lo que respondiste en «Hablar» (hasta ${READ_LIMIT} mensajes) para proponerte qué capacidades respalda lo que contaste.`,
    points: [
      'No lee tu diario, tus estados de ánimo ni las respuestas del asistente.',
      'Los textos que el sistema marca como de riesgo se saltan: no se leen.',
      'El texto lo procesa el proveedor de IA; a un profesional no llega nada.',
      'Son hipótesis: solo entran a tu mapa las capacidades que tú confirmes.',
      'Puedes retirar este permiso cuando quieras, en {where}.',
    ],
    where: 'Tus permisos',
    later: 'Si eliges «Ahora no», sigues en el camino y tu mapa queda en «Sin nivel todavía» hasta que confirmes ejemplos de tu trabajo.',
    authorize: 'Autorizar', authorizing: 'Guardando…', notNow: 'Ahora no',
    consentErrorTitle: 'No se guardó la autorización', consentErrorBody: 'No pudimos guardar tu autorización y no se leyó nada. Inténtalo de nuevo.', tryAgain: 'Reintentar',
    grantedTitle: 'Autorizaste usar lo que respondiste.', grantedBody: 'Puedes retirar este permiso cuando quieras.',
    working: 'Armando tu mapa…', workingNote: 'Puede tardar hasta un minuto.',
    errorTitle: 'No pudimos armar tu mapa', errorBody: 'No se creó ningún ejemplo de tu trabajo ni se cambió tu mapa. Tu conversación sigue guardada.',
    netTitle: 'No pudimos conectar', netBody: 'Revisa tu conexión y reintenta. No se guardó ningún ejemplo de tu trabajo ni se cambió tu mapa.',
    budgetTitle: 'No pudimos armar tu mapa', budgetBody: 'Llegaste al límite de análisis de este periodo. Lo que ya confirmaste y lo que escribiste siguen guardados, y podrás volver a intentarlo más adelante.', budgetReset: 'El límite se renueva el {date}.',
    expiredBody: 'Tu sesión venció. Entra de nuevo para seguir.',
    noPermTitle: 'Tu mapa sigue sin análisis de IA', noPermBody: 'No leímos nada de lo que respondiste. Tu mapa queda en «Sin nivel todavía» hasta que confirmes ejemplos de tu trabajo; puedes autorizar cuando quieras.', noPermGo: 'Seguir',
    goneTitle: 'La autorización ya no está activa', goneBody: 'No se leyó nada de lo que respondiste. Si quieres que armemos tu mapa con IA, vuelve a autorizar.',
    noTalkTitle: 'Todavía no hay respuestas tuyas', noTalkBody: 'Todavía no hay respuestas tuyas en la conversación.', toTalk: 'Volver a Hablar',
    noneTitle: 'No encontramos ejemplos de tu trabajo', noneBody: 'La IA no encontró nada que proponer con tu evidencia actual.', toMap: 'Ir al mapa', backToMap: 'Volver al mapa',
  },
  en: {
    eyebrow: 'Step 3 of 5 · Map', title1: 'Build', title2: 'my map',
    checking: 'Checking your map…',
    consentTitle: 'Build your map from what you shared',
    consentRead: `The AI reads what you answered in “Talk” (up to ${READ_LIMIT} messages) to suggest which abilities what you shared backs up.`,
    points: [
      'It does not read your journal, your mood entries or the assistant’s replies.',
      'Texts the system flags as risky are skipped: they are not read.',
      'The text is processed by the AI provider; nothing reaches a professional.',
      'They are hypotheses: only the abilities you confirm go into your map.',
      'You can withdraw this permission at any time, in {where}.',
    ],
    where: 'Your permissions',
    later: 'If you choose “Not now”, you stay on the path and your map stays at “No level yet” until you confirm examples of your work.',
    authorize: 'Allow', authorizing: 'Saving…', notNow: 'Not now',
    consentErrorTitle: 'The permission was not saved', consentErrorBody: 'We could not save your permission and nothing was read. Try again.', tryAgain: 'Try again',
    grantedTitle: 'You allowed using what you answered.', grantedBody: 'You can withdraw this permission at any time.',
    working: 'Building your map…', workingNote: 'It can take up to a minute.',
    errorTitle: 'We couldn’t build your map', errorBody: 'No example of your work was created and your map was not changed. Your conversation is still saved.',
    netTitle: 'We couldn’t connect', netBody: 'Check your connection and try again. No example of your work was saved and your map was not changed.',
    budgetTitle: 'We couldn’t build your map', budgetBody: 'You reached the analysis limit for this period. What you already confirmed and wrote stays saved, and you can try again later.', budgetReset: 'The limit renews on {date}.',
    expiredBody: 'Your session expired. Sign in again to continue.',
    noPermTitle: 'Your map continues without AI analysis', noPermBody: 'We read nothing of what you answered. Your map stays at “No level yet” until you confirm examples of your work; you can allow it whenever you like.', noPermGo: 'Continue',
    goneTitle: 'The permission is no longer active', goneBody: 'Nothing of what you answered was read. If you want your map built with AI, allow it again.',
    noTalkTitle: 'There are no answers from you yet', noTalkBody: 'There are no answers from you in the conversation yet.', toTalk: 'Back to Talk',
    noneTitle: 'We found no examples of your work', noneBody: 'The AI found nothing to propose with your current evidence.', toMap: 'Go to the map', backToMap: 'Back to the map',
  },
}
