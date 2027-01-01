// ES-513: textos ES/EN de «Dirección» (paso 4 de 5, entre «Mapa» y «Entrega»). Aprobados por el PO sobre la maqueta v2 (D6, 20-dic-2026), salvo los marcados abajo.
// Textos nuevos que NO estaban en la maqueta (revisión del PO): skipT, skipBtn, fewB0, gateT, gateB, gateGo, gateT, gateB, gateGo, y gateH1 (ES-517), y {n} dentro de fewB (el número real de respuestas en lugar de «2»).
// Las líneas de consentimiento (cRead y pts) son las aprobadas; no cambiarlas sin esa revisión.
/** Cuántas respuestas suyas lee la IA: igual que READ_LIMIT de «Armar tu mapa» y MAX_ANSWERS de backend/utils/directions.js (se comprueba en test). */
export const DIRECCION_READ_LIMIT = 20
export type DireccionCopy = {
  eyebrow: string
  title: string
  lead: string
  cTitle: string
  cRead: string
  pts: [string, string, string, string, string]
  allow: string
  notNow: string
  granted: string
  ask: string
  askAgain: string
  update: string
  working: string
  workingNote: string
  dir: string
  why: string
  said: string
  skills: string
  pick: string
  unpick: string
  notMe: string
  picked: string
  foot: string
  pickedT: string
  pickedB: string
  toDelivery: string
  reviewT: string
  reviewB: string
  fewT: string
  fewB: string
  toTalk: string
  errT: string
  errB: string
  retry: string
  netT: string
  netB: string
  budT: string
  budB: string
  budReset: string
  busyT: string
  busyB: string
  noneT: string
  noneB: string
  goneT: string
  goneB: string
  nomapT: string
  nomapB: string
  toMap: string
  skipNote: string
  nocapT: string
  nocapB: string
  delChosen: string
  delNone: string
  delChange: string
  delT: string
  delL: string
  delUse: string
  delHint: string
  trkLabel: string
  skipT: string
  fewB0: string
  skipBtn: string
  gateT: string
  gateB: string
  gateGo: string
  staleT: string; staleB: string; confirm: string; confirmedT: string; cfErrT: string; cfErrB: string; cfChgT: string; cfChgB: string; cfReload: string // ES-539 (O589-2): fallos al CONFIRMAR, sin IA; textos nuevos para revisión del PO
  // ES-539: textos nuevos (revisión del PO): dirección elegida por revisar en «Dirección»
  // ES-559: qué cambió, estados por dirección y «No me representa» guardado (textos aprobados en el ticket; «Por revisar» / «To review» es la etiqueta que ya usa el camino (stepReview))
  chgT: string; chgAns: (added: number, edited: number, removed: number) => string; chgMap: (added: string, removed: string) => string; goTalk: string; goMap: string
  stConfirmed: string; stReview: string; diffNote: string; discT: string; discOn: string; recover: string; actErr: string
  delStaleT: string; delStaleB: string; delReview: string // ES-539: ídem en Entrega
  blockT: string; blockB: string; stillRight: string; pickOther: string; blockErrT: string // ES-552: Entrega BLOQUEADA con la dirección por revisar ({title} se reemplaza)
  gateH1: string // ES-517: texto nuevo, título de «Entrega» mientras falta decidir la dirección
}
export const direccionCopy: Record<'es' | 'en', DireccionCopy> = {
  es: {
    eyebrow: "Paso 4 de 5 · Dirección",
    title: "¿Hacia dónde apuntar tu hoja de vida?",
    lead: "Con lo que dijiste en «Hablar» y las capacidades que confirmaste en tu mapa, la IA puede sugerirte 2 o 3 direcciones. Son ideas para pensar: no son un resultado ni una promesa.",
    cTitle: "Autoriza que la IA lea lo que contaste",
    cRead: "La IA lee lo que respondiste en «Hablar» (hasta 20 mensajes) y los nombres de las capacidades que confirmaste, para sugerirte direcciones.",
    pts: [
      "No lee tu diario, tus estados de ánimo ni las respuestas del asistente.",
      "Los textos que el sistema marca como de riesgo se saltan: no se leen.",
      "El texto lo procesa el proveedor de IA; a un profesional no llega nada.",
      "No traemos vacantes, sueldos ni datos del mercado: solo lo que tú dijiste.",
      "Puedes retirar este permiso cuando quieras, en Tus permisos. Si lo retiras, se borran las sugerencias guardadas."
    ],
    allow: "Autorizar y ver sugerencias",
    notNow: "Omitir por ahora",
    granted: "Ya autorizaste que la IA lea lo que respondiste. La IA solo lee cuando tú pides sugerencias.",
    ask: "Pedir sugerencias",
    askAgain: "Pedir otras sugerencias (usa IA)",
    update: "Actualizar sugerencias (usa IA)",
    working: "Buscando direcciones…",
    workingNote: "Puede tardar hasta un minuto.",
    dir: "Dirección",
    why: "Por qué la sugerimos (escrito por la IA)",
    said: "Lo que dijiste",
    skills: "Capacidades de tu mapa que van con ella",
    pick: "Elegir como enfoque",
    unpick: "Quitar elección",
    notMe: "No me representa",
    picked: "Elegida",
    foot: "Sugerencias generadas por IA a partir de tus palabras. No son ofertas, vacantes ni una promesa de empleo.",
    pickedT: "Elegiste una dirección",
    pickedB: "En Entrega puedes usarla como punto de partida del perfil de tu hoja. Puedes cambiarla cuando quieras.",
    toDelivery: "Continuar a Entrega",
    reviewT: "Tus respuestas o tu mapa cambiaron",
    reviewB: "Estas sugerencias se generaron con lo anterior. Siguen guardadas, pero puede que ya no te representen.",
    fewT: "Todavía tenemos poco de lo que dijiste",
    fewB: "Con {n} todavía no podemos sugerir direcciones con base suficiente. Cuéntanos un poco más en «Hablar» (con {min} respuestas alcanza para empezar).",
    toTalk: "Volver a Hablar",
    errT: "No pudimos generar las sugerencias",
    errB: "No se guardó nada y tu hoja sigue igual. Puedes reintentar.",
    retry: "Reintentar",
    netT: "No pudimos conectar",
    netB: "Revisa tu conexión y reintenta. No se guardó nada.",
    budT: "No pudimos generar las sugerencias",
    budB: "Llegaste al límite de análisis de este periodo. Lo que confirmaste y lo que escribiste siguen guardados. Puedes seguir a Entrega ahora, sin dirección, o pedir las sugerencias cuando se renueve el límite.",
    budReset: "El límite se renueva el {date}.",
    busyT: "Ya hay una búsqueda en curso",
    busyB: "Espera unos segundos y vuelve a abrir esta pantalla: no se gastará otra consulta.",
    noneT: "No encontramos direcciones con base suficiente",
    noneB: "Con lo que dijiste hasta ahora, la IA no pudo apoyar ninguna sugerencia en tus palabras. Cuéntanos más en «Hablar» y vuelve a intentar.",
    goneT: "El permiso ya no está activo",
    goneB: "No se leyó nada y se borraron las sugerencias guardadas. Si quieres sugerencias, vuelve a autorizar.",
    nomapT: "Primero tu mapa",
    nomapB: "Las sugerencias usan las capacidades que confirmaste. Arma tu mapa y vuelve.",
    toMap: "Ir al mapa",
    skipNote: "Si omites, Entrega sigue funcionando: tu hoja sale sin una dirección. Puedes volver cuando quieras.",
    nocapT: "Tus ejemplos de trabajo necesitan reconfirmarse",
    nocapB: "Al retirar el permiso, lo que salió de tu conversación quedó «para revisión». Reconfírmalo en Mapa y vuelve aquí para pedir sugerencias.",
    staleT: "Revisa tu dirección",
    staleB: "Tus respuestas o tu mapa cambiaron después de que la elegiste. Confírmala o actualiza las sugerencias antes de usarla en tu entrega.",
    confirm: "Confirmar esta dirección",
    confirmedT: "Confirmaste tu dirección.",
    cfErrT: "No pudimos confirmar tu dirección",
    cfErrB: "No se guardó nada. Puedes reintentar: confirmar no usa IA ni gasta tu presupuesto.",
    cfChgT: "Tu dirección cambió",
    cfChgB: "Otra pestaña la cambió o ya no está disponible. Vuelve a cargar para ver la actual.",
    cfReload: "Volver a cargar",
    chgT: "Tus datos cambiaron desde que la elegiste",
    chgAns: (a, e, r) => ['Hablar: ', [a ? (a === 1 ? '1 respuesta nueva' : `${a} respuestas nuevas`) : '', e ? (e === 1 ? '1 cambiada' : `${e} cambiadas`) : '', r ? (r === 1 ? '1 ya no entra entre las últimas 20' : `${r} ya no entran entre las últimas 20`) : ''].filter(Boolean).join(', ')].join(''),
    chgMap: (a, r) => `Mapa: ${[a ? `se agregó ${a}` : '', r ? `se quitó ${r}` : ''].filter(Boolean).join('; ')}`,
    goTalk: "Revisar en Hablar",
    goMap: "Revisar en el Mapa",
    stConfirmed: "Confirmada el {date}",
    stReview: "Por revisar",
    diffNote: "Elegida: es la que usará tu hoja. Confirmada: la revisaste después de que cambiaran tus datos.",
    discT: "Descartadas ({n})",
    discOn: "Descartada el {date}",
    recover: "Recuperar",
    actErr: "No pudimos guardarlo. Tu elección sigue igual.",
    delStaleT: "Tu dirección está por revisar",
    delStaleB: "Tus respuestas o tu mapa cambiaron después de elegirla. Confírmala antes de usarla.",
    delReview: "Revisar dirección",
    blockT: "Revisa tu dirección antes de ver o descargar tu hoja",
    blockB: "Desde que la elegiste (“{title}”), lo que contaste o tu mapa cambió. No la cambiamos por ti.",
    stillRight: "Sigue vigente",
    pickOther: "Elegir otra",
    blockErrT: "No pudimos comprobar tu dirección",
    delChosen: "Dirección elegida",
    delNone: "Sin dirección: tu hoja sale sin enfoque. Puedes elegir una cuando quieras.",
    delChange: "Cambiar dirección",
    delT: "Perfil de tu hoja (opcional)",
    delL: "Texto del perfil",
    delUse: "Usar mi dirección como punto de partida",
    delHint: "Pone una frase base con la dirección que elegiste. La editas tú; no se usa IA.",
    trkLabel: "Tus cinco pasos",
    skipT: "Seguiste sin dirección",
    fewB0: "Todavía no hay respuestas tuyas en «Hablar». Cuéntanos un poco más (con {min} respuestas alcanza para empezar).",
    skipBtn: "Seguir sin dirección",
    gateT: "Antes de armar tu hoja, decide tu dirección",
    gateB: "Elige una de las sugerencias o sigue sin dirección: no te bloquea y puedes cambiarla cuando quieras.",
    gateGo: "Ir a Dirección",
    gateH1: "Falta un paso para tu hoja de vida"
  },
  en: {
    eyebrow: "Step 4 of 5 · Direction",
    title: "Where could your résumé point?",
    lead: "Using what you said in “Talk” and the skills you confirmed on your map, the AI can suggest 2 or 3 directions. They are ideas to think about: not a result and not a promise.",
    cTitle: "Allow the AI to read what you shared",
    cRead: "The AI reads what you answered in “Talk” (up to 20 messages) and the names of the skills you confirmed, to suggest directions.",
    pts: [
      "It does not read your journal, your mood entries or the assistant’s replies.",
      "Texts the system flags as risky are skipped: they are not read.",
      "The text is processed by the AI provider; nothing reaches a professional.",
      "We bring no job openings, salaries or market data: only what you said.",
      "You can withdraw this permission at any time, in Your permissions. If you do, saved suggestions are deleted."
    ],
    allow: "Allow and see suggestions",
    notNow: "Skip for now",
    granted: "You already allowed the AI to read what you answered. It only reads when you ask for suggestions.",
    ask: "Ask for suggestions",
    askAgain: "Ask for other suggestions (uses AI)",
    update: "Update suggestions (uses AI)",
    working: "Looking for directions…",
    workingNote: "It can take up to a minute.",
    dir: "Direction",
    why: "Why we suggest it (written by the AI)",
    said: "What you said",
    skills: "Skills on your map that go with it",
    pick: "Choose as focus",
    unpick: "Remove choice",
    notMe: "This is not me",
    picked: "Chosen",
    foot: "Suggestions generated by AI from your own words. They are not offers, job openings or a promise of employment.",
    pickedT: "You chose a direction",
    pickedB: "In Delivery you can use it as the starting point for your résumé profile. You can change it any time.",
    toDelivery: "Continue to Delivery",
    reviewT: "Your answers or your map changed",
    reviewB: "These suggestions were generated with the earlier version. They are still saved, but they may no longer represent you.",
    fewT: "We still have little of what you said",
    fewB: "With {n} we cannot suggest directions with enough basis yet. Tell us a bit more in “Talk” ({min} answers is enough to start).",
    toTalk: "Back to Talk",
    errT: "We couldn’t generate the suggestions",
    errB: "Nothing was saved and your résumé is unchanged. You can try again.",
    retry: "Try again",
    netT: "We couldn’t connect",
    netB: "Check your connection and try again. Nothing was saved.",
    budT: "We couldn’t generate the suggestions",
    budB: "You reached the analysis limit for this period. What you confirmed and wrote stays saved. You can continue to Delivery now, without a direction, or ask for the suggestions when the limit renews.",
    budReset: "The limit renews on {date}.",
    busyT: "A search is already running",
    busyB: "Wait a few seconds and reopen this screen: no extra request will be spent.",
    noneT: "We found no directions with enough basis",
    noneB: "With what you have said so far, the AI could not tie any suggestion to your words. Tell us more in “Talk” and try again.",
    goneT: "The permission is no longer active",
    goneB: "Nothing was read and saved suggestions were deleted. If you want suggestions, allow it again.",
    nomapT: "Your map first",
    nomapB: "Suggestions use the skills you confirmed. Build your map and come back.",
    toMap: "Go to the map",
    skipNote: "If you skip, Delivery still works: your résumé comes out without a direction. You can come back any time.",
    nocapT: "Your examples of your work need to be reconfirmed",
    nocapB: "When you withdrew the permission, what came from your conversation was marked “for review”. Reconfirm it in Map and come back to ask for suggestions.",
    staleT: "Review your direction",
    staleB: "Your answers or your map changed after you chose it. Confirm it or update the suggestions before using it in your delivery.",
    confirm: "Confirm this direction",
    confirmedT: "You confirmed your direction.",
    cfErrT: "We couldn’t confirm your direction",
    cfErrB: "Nothing was saved. You can try again: confirming uses no AI and spends none of your budget.",
    cfChgT: "Your direction changed",
    cfChgB: "Another tab changed it or it is no longer available. Reload to see the current one.",
    cfReload: "Reload",
    chgT: "Your data changed since you picked it",
    chgAns: (a, e, r) => ['Talk: ', [a ? (a === 1 ? '1 new answer' : `${a} new answers`) : '', e ? `${e} changed` : '', r ? (r === 1 ? '1 no longer among the last 20' : `${r} no longer among the last 20`) : ''].filter(Boolean).join(', ')].join(''),
    chgMap: (a, r) => `Map: ${[a ? `added ${a}` : '', r ? `removed ${r}` : ''].filter(Boolean).join('; ')}`,
    goTalk: "Review in Talk",
    goMap: "Review in the Map",
    stConfirmed: "Confirmed on {date}",
    stReview: "To review",
    diffNote: "Picked: the one your résumé will use. Confirmed: you reviewed it after your data changed.",
    discT: "Discarded ({n})",
    discOn: "Discarded on {date}",
    recover: "Recover",
    actErr: "We couldn’t save it. Your choice is unchanged.",
    delStaleT: "Your direction needs review",
    delStaleB: "Your answers or your map changed after you chose it. Confirm it before using it.",
    delReview: "Review direction",
    blockT: "Review your direction before previewing or downloading your résumé",
    blockB: "Since you chose it (“{title}”), what you shared or your map changed. We did not change it for you.",
    stillRight: "Still right",
    pickOther: "Pick another",
    blockErrT: "We could not check your direction",
    delChosen: "Chosen direction",
    delNone: "No direction: your résumé comes out without a focus. You can choose one any time.",
    delChange: "Change direction",
    delT: "Your résumé profile (optional)",
    delL: "Profile text",
    delUse: "Use my direction as a starting point",
    delHint: "Inserts a base sentence with the direction you chose. You edit it; no AI is used.",
    trkLabel: "Your five steps",
    skipT: "You went on without a direction",
    fewB0: "There are no answers from you in “Talk” yet. Tell us a bit more ({min} answers is enough to start).",
    skipBtn: "Go on without a direction",
    gateT: "Before building your résumé, settle your direction",
    gateB: "Pick one of the suggestions or go on without a direction: it does not block you and you can change it any time.",
    gateGo: "Go to Direction",
    gateH1: "One step left for your résumé"
  }
}
