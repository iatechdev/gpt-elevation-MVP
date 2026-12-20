// ES-509: textos ES/EN de «Armar tu mapa» (paso 3, antes de «Confirmar respaldos»).
// Los marcados PROVISIONAL (bloque de consentimiento) los sustituye la pieza de UX; el resto repite textos ya aprobados de «Hablar», «Confirmar respaldos» y el análisis con IA.
export type ArmarCopy = {
  eyebrow: string; title1: string; title2: string
  checking: string
  consentTitle: string; consentRead: string; consentNotRead: string; authorize: string; authorizing: string; notNow: string // PROVISIONAL (UX)
  consentErrorTitle: string; consentErrorBody: string // PROVISIONAL (UX)
  working: string; workingNote: string
  errorTitle: string; errorBody: string; tryAgain: string; budgetBody: string; expiredBody: string
  noTalkTitle: string; noTalkBody: string; toTalk: string
  noneTitle: string; noneBody: string; toMap: string; backToMap: string
}

export const armarCopy: Record<'es' | 'en', ArmarCopy> = {
  es: {
    eyebrow: 'Paso 3 de 4 · Mapa', title1: 'Armar', title2: 'tu mapa',
    checking: 'Revisando tu mapa…',
    consentTitle: 'Antes de armar tu mapa', // PROVISIONAL
    consentRead: 'Para proponerte respaldos, la IA leerá las respuestas que escribiste en «Hablar» (hasta 20 mensajes). Tú decides cuáles confirmar.', // PROVISIONAL
    consentNotRead: 'No lee tu diario, tus estados de ánimo ni las respuestas del asistente. Puedes retirar el permiso cuando quieras.', // PROVISIONAL
    authorize: 'Autorizar', authorizing: 'Guardando…', notNow: 'Ahora no', // PROVISIONAL
    consentErrorTitle: 'No pudimos guardar tu autorización', consentErrorBody: 'No se leyó nada. Inténtalo de nuevo o sigue sin la IA.', // PROVISIONAL
    working: 'Armando tus respaldos con lo que contaste…', workingNote: 'Puede tardar hasta un minuto. No cierres esta pantalla.',
    errorTitle: 'La IA no pudo responder', errorBody: 'No se guardó nada. Puedes volver a intentarlo.', tryAgain: 'Intentar de nuevo',
    budgetBody: 'Llegaste al límite de análisis de este periodo. Podrás volver a intentarlo más adelante.',
    expiredBody: 'Tu sesión venció. Entra de nuevo para seguir.',
    noTalkTitle: 'Todavía no hay respuestas tuyas', noTalkBody: 'Todavía no hay respuestas tuyas en la conversación.', toTalk: 'Volver a Hablar',
    noneTitle: 'No encontramos respaldos', noneBody: 'La IA no encontró nada que proponer con tu evidencia actual.', toMap: 'Ir al mapa', backToMap: 'Volver al mapa',
  },
  en: {
    eyebrow: 'Step 3 of 4 · Map', title1: 'Build', title2: 'your map',
    checking: 'Checking your map…',
    consentTitle: 'Before building your map', // PROVISIONAL
    consentRead: 'To suggest backings, the AI will read the answers you wrote in “Talk” (up to 20 messages). You decide which ones to confirm.', // PROVISIONAL
    consentNotRead: 'It does not read your journal, your mood entries or the assistant’s replies. You can withdraw the permission at any time.', // PROVISIONAL
    authorize: 'Allow', authorizing: 'Saving…', notNow: 'Not now', // PROVISIONAL
    consentErrorTitle: 'We couldn’t save your permission', consentErrorBody: 'Nothing was read. Try again or continue without the AI.', // PROVISIONAL
    working: 'Building your backings from what you told us…', workingNote: 'It can take up to a minute. Please keep this screen open.',
    errorTitle: 'The AI couldn’t answer', errorBody: 'Nothing was saved. You can try again.', tryAgain: 'Try again',
    budgetBody: 'You reached the analysis limit for this period. You can try again later.',
    expiredBody: 'Your session expired. Sign in again to continue.',
    noTalkTitle: 'There are no answers from you yet', noTalkBody: 'There are no answers from you in the conversation yet.', toTalk: 'Back to Talk',
    noneTitle: 'We found no backings', noneBody: 'The AI found nothing to propose with your current evidence.', toMap: 'Go to the map', backToMap: 'Back to the map',
  },
}
