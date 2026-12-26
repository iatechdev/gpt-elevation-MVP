// ES-470: textos ES/EN de «Ver respaldos» y «Confirmar respaldos» (maqueta aprobada «Tu mapa, dibujado», pestaña B). Tono no clínico: el nivel cuenta respaldo confirmado, no certifica nada.
export type BackingsCopy = {
  step: string; of: string; map: string; backings: string; backToMap: string; myMap: string
  title1: string; title2: string;
  levelOf: string; noEvidence: string; backing1: string; backingN: string; level: string
  ledeL1: string; ledeL2: string; ledeL3: string; ledeL3NeedsLead: string; ledeL4: string; needLevel4: string
  from: string; whereConv: string; whereDirect: string; direct: string; conversation: string
  saysWhat: string; saysNot: string; confirmed: string; youSaid: string
  editDraft: string; editDraftOf: string; editLabel: string; editHint: string; editEmpty: string; editSave: string
  correct: string; correctOf: string; correctLabel: string; correctHint: string; correctSave: string; correctSaving: string; correctCancel: string; correctEmpty: string; correctedTitle: string; correctedBody: string
  remove: string; removeOf: string; removeAsk: string; removeBody: string; removeYes: string; removeNo: string
  removedTitle: string; removedBody: string; backToNone: string; noneTitle: string; noneBody: string; tellGo: string; tellAnother: string
  leadTitle: string; leadLabel: string; leadHint: string; leadOn: string; leadOff: string
  whyQ: string; whyBody: string
  loading: string; errorTitle: string; saveErrorTitle: string; errorBody: string; actionError: string; confirmPartial: string; tryAgain: string; unknownSkill: string
  confirmEyebrow: string; confirmTitle1: string; confirmTitle2: string; confirmLede: string; confirmHint: string
  pickAll: string; pickNone: string; confirmN1: string; confirmNMany: string; confirmBusy: string; discard: string; discardAsk: string; discardBody: string; discardYes: string; discardNo: string
  expires: string; draftEmptyTitle: string; draftEmptyBody: string; draftGone: string; discarded: string
  consentTitle: string; consentBody: string; consentGo: string; unselected: string; selectedCount: string; pageLoading: string
}

const es: BackingsCopy = {
  step: 'Paso', of: 'de', map: 'Mapa', backings: 'Respaldos', backToMap: 'Volver a Tu mapa', myMap: '← Tu mapa',
  title1: 'Tus', title2: 'respaldos',
  levelOf: 'Nivel {n} de 4', noEvidence: 'Sin evidencia todavía', backing1: '1 respaldo', backingN: '{n} respaldos', level: 'Nivel',
  ledeL1: 'Tienes 1 respaldo. Es el nivel 1. Para el nivel 2 hace falta un respaldo en el que cuentes qué hiciste.',
  ledeL2: 'Tienes 1 respaldo en el que cuentas qué hiciste. Eso es el nivel 2. Con otro respaldo distinto sería el nivel 3.',
  ledeL3: 'Tienes {n} respaldos distintos. Eso es el nivel 3. El nivel 4 pide 3 respaldos y que digas que lideras o enseñas esto.',
  ledeL3NeedsLead: 'Tienes {n} respaldos distintos. El nivel 4 también pide que digas que lideras o enseñas esto; sin eso, el tope es 3.',
  ledeL4: 'Tienes {n} respaldos distintos y dices que lideras o enseñas esto. Eso es el nivel 4.',
  needLevel4: 'El nivel 4 necesita 3 respaldos distintos y que digas que lideras o enseñas esto.',
  from: 'Dónde:', whereConv: 'Paso 2 · Hablar', whereDirect: 'Registrado por ti', direct: 'Registrado por ti', conversation: 'Conversación',
  saysWhat: 'Cuentas qué hiciste', saysNot: 'Sin detalle de lo que hiciste', confirmed: 'Confirmado', youSaid: 'Lo que dijiste',
  editDraft: 'Editar', editDraftOf: 'Editar la frase de {name}', editLabel: 'Tu frase (puedes editarla)', editHint: 'Cambia solo esta frase. Lo que dijiste en «Hablar» no cambia, y no se guarda nada hasta que confirmes.', editEmpty: 'Escribe una frase para guardar.', editSave: 'Guardar',
  correct: 'Corregir', correctOf: 'Corregir respaldo {n} de {name}', correctLabel: 'Tu frase (puedes corregirla)',
  correctHint: 'Cambia solo esta frase. El origen, la fecha y lo que dijiste no cambian. Si es otra experiencia, mejor quita este respaldo y cuéntala aparte.',
  correctSave: 'Guardar corrección', correctSaving: 'Guardando…', correctCancel: 'Cancelar', correctEmpty: 'Escribe una frase para guardar la corrección.',
  correctedTitle: 'Corregiste el respaldo', correctedBody: 'Tu nivel de {name} se volvió a calcular: {level}.',
  remove: 'Quitar', removeOf: 'Quitar respaldo {n} de {name}', removeAsk: '¿Quitar este respaldo?',
  removeBody: 'Dejará de contar en tu mapa. Tu hoja de vida y tus conversaciones no se borran. El nivel se vuelve a calcular.',
  removeYes: 'Sí, quitar', removeNo: 'Mejor no',
  removedTitle: 'Quitaste el respaldo', removedBody: 'Tu nivel de {name} ahora es {level}. Si fue sin querer, puedes contarlo otra vez en «Hablar».',
  backToNone: 'Esta capacidad volvió a «Sin evidencia todavía»', noneTitle: 'Todavía no hay respaldos de esta capacidad',
  noneBody: 'No es una falta tuya: solo no hay un respaldo confirmado. Cuando cuentes una experiencia, aparecerá aquí.',
  tellGo: 'Contar una experiencia', tellAnother: 'Contar otra experiencia de {name}',
  leadTitle: 'Tu declaración', leadLabel: 'Lidero o enseño esto en situaciones complejas',
  leadHint: 'Lo dices tú: no lo verificamos y no certifica nada. Puedes quitarlo cuando quieras.',
  leadOn: 'Guardaste tu declaración. Tu nivel se volvió a calcular.', leadOff: 'Quitaste tu declaración. Tu nivel se volvió a calcular.',
  whyQ: '¿Qué pasa si corrijo o quito un respaldo?',
  whyBody: 'Corregir cambia solo la frase y el nivel se vuelve a calcular. Quitar hace que deje de contar en tu mapa; tu hoja de vida y tus conversaciones no se borran. El nivel se vuelve a calcular.',
  loading: 'Abriendo tus respaldos…', errorTitle: 'No pudimos abrir los respaldos', saveErrorTitle: 'No pudimos guardar', errorBody: 'No cambiamos nada. Tus respaldos siguen como estaban. Puedes intentarlo otra vez.',
  actionError: 'No pudimos guardar el cambio. Revisa cómo quedó y, si hace falta, vuelve a intentarlo.', confirmPartial: 'No pudimos terminar de guardar. Puede que algo ya esté guardado, pero tu borrador sigue aquí: toca Confirmar otra vez para completarlo. No se duplica nada.', tryAgain: 'Intentar de nuevo', unknownSkill: 'No encontramos esa capacidad en tu mapa.',
  confirmEyebrow: 'Paso 3 de 5 · Mapa · Confirmar respaldos', confirmTitle1: 'Confirmar', confirmTitle2: 'respaldos',
  confirmLede: 'Esto salió de lo que contaste en «Hablar». Solo cuenta lo que confirmes: nada se guarda hasta entonces.',
  confirmHint: 'Marca los respaldos que sí quieres guardar. Puedes dejar fuera los que no te representen.',
  pickAll: 'Elegir todos', pickNone: 'Quitar la elección', confirmN1: 'Confirmar 1 respaldo', confirmNMany: 'Confirmar {n} respaldos', confirmBusy: 'Guardando…',
  discard: 'Descartar todos', discardAsk: '¿Descartar estos respaldos?', discardBody: 'No se guarda ninguno. Podrás volver a contar tus experiencias en «Hablar».', discardYes: 'Sí, descartar', discardNo: 'Mejor no',
  expires: 'Vencen el {date}.', draftEmptyTitle: 'No tienes respaldos por confirmar', draftEmptyBody: 'Cuando cuentes una experiencia en «Hablar», sus respaldos aparecerán aquí para que los confirmes.',
  draftGone: 'Estos respaldos ya no están o vencieron. Cuenta una experiencia en «Hablar» para generar otros.', discarded: 'Descartaste los respaldos. No se guardó nada.',
  consentTitle: 'Falta una autorización', consentBody: 'Para guardar respaldos necesitamos tu autorización. Revísala y vuelve a confirmar.', consentGo: 'Revisar autorizaciones',
  unselected: 'Elige al menos un respaldo para confirmar.', selectedCount: '{n} de {total} elegidos', pageLoading: 'Cargando…',
}

const en: BackingsCopy = {
  step: 'Step', of: 'of', map: 'Map', backings: 'Backings', backToMap: 'Back to Your map', myMap: '← Your map',
  title1: 'Your', title2: 'backings',
  levelOf: 'Level {n} of 4', noEvidence: 'No evidence yet', backing1: '1 backing', backingN: '{n} backings', level: 'Level',
  ledeL1: 'You have 1 backing. That is level 1. For level 2 you need a backing where you say what you did.',
  ledeL2: 'You have 1 backing where you say what you did. That is level 2. With another different backing it would be level 3.',
  ledeL3: 'You have {n} different backings. That is level 3. Level 4 asks for 3 backings and that you say you lead or teach this.',
  ledeL3NeedsLead: 'You have {n} different backings. Level 4 also asks you to say you lead or teach this; without that, the cap is 3.',
  ledeL4: 'You have {n} different backings and you say you lead or teach this. That is level 4.',
  needLevel4: 'Level 4 needs 3 different backings and that you say you lead or teach this.',
  from: 'Where:', whereConv: 'Step 2 · Talk', whereDirect: 'Recorded by you', direct: 'Recorded by you', conversation: 'Conversation',
  saysWhat: 'You say what you did', saysNot: 'No detail of what you did', confirmed: 'Confirmed', youSaid: 'What you said',
  editDraft: 'Edit', editDraftOf: 'Edit the sentence for {name}', editLabel: 'Your sentence (you can edit it)', editHint: 'Only this sentence changes. What you said in “Talk” stays as it is, and nothing is saved until you confirm.', editEmpty: 'Write a sentence to save.', editSave: 'Save',
  correct: 'Edit', correctOf: 'Edit backing {n} for {name}', correctLabel: 'Your sentence (you can edit it)',
  correctHint: 'This changes only the sentence. The source, the date and what you said do not change. If it is another experience, better remove this backing and tell it separately.',
  correctSave: 'Save edit', correctSaving: 'Saving…', correctCancel: 'Cancel', correctEmpty: 'Write a sentence to save the edit.',
  correctedTitle: 'You edited the backing', correctedBody: 'Your {name} level was recalculated: {level}.',
  remove: 'Remove', removeOf: 'Remove backing {n} for {name}', removeAsk: 'Remove this backing?',
  removeBody: 'It will stop counting on your map. Your résumé and your conversations are not deleted. The level is recalculated.',
  removeYes: 'Yes, remove', removeNo: 'Keep it',
  removedTitle: 'You removed the backing', removedBody: 'Your {name} level is now {level}. If it was by accident, you can tell it again in “Talk”.',
  backToNone: 'This ability went back to “No evidence yet”', noneTitle: 'There are no backings for this ability yet',
  noneBody: 'It is not a failing of yours: there is just no confirmed backing. When you tell an experience, it will appear here.',
  tellGo: 'Tell an experience', tellAnother: 'Tell another experience about {name}',
  leadTitle: 'Your statement', leadLabel: 'I lead or teach this in complex situations',
  leadHint: 'You say it: we do not verify it and it certifies nothing. You can remove it whenever you like.',
  leadOn: 'Your statement is saved. Your level was recalculated.', leadOff: 'Your statement was removed. Your level was recalculated.',
  whyQ: 'What happens if I edit or remove a backing?',
  whyBody: 'Edit changes only the sentence and the level is recalculated. Remove makes it stop counting on your map; your résumé and conversations are not deleted. The level is recalculated.',
  loading: 'Opening your backings…', errorTitle: 'We couldn’t open the backings', saveErrorTitle: 'We couldn’t save', errorBody: 'We changed nothing. Your backings are as they were. You can try again.',
  actionError: 'We couldn’t save the change. Check how it turned out and, if needed, try again.', confirmPartial: 'We couldn’t finish saving. Something may already be saved, but your draft is still here: tap Confirm again to complete it. Nothing is duplicated.', tryAgain: 'Try again', unknownSkill: 'We could not find that ability on your map.',
  confirmEyebrow: 'Step 3 of 5 · Map · Confirm backings', confirmTitle1: 'Confirm', confirmTitle2: 'backings',
  confirmLede: 'These came from what you told in “Talk”. Only what you confirm counts: nothing is saved until then.',
  confirmHint: 'Check the backings you do want to keep. You can leave out any that do not represent you.',
  pickAll: 'Choose all', pickNone: 'Clear choice', confirmN1: 'Confirm 1 backing', confirmNMany: 'Confirm {n} backings', confirmBusy: 'Saving…',
  discard: 'Discard all', discardAsk: 'Discard these backings?', discardBody: 'None is saved. You can tell your experiences again in “Talk”.', discardYes: 'Yes, discard', discardNo: 'Keep them',
  expires: 'They expire on {date}.', draftEmptyTitle: 'You have no backings to confirm', draftEmptyBody: 'When you tell an experience in “Talk”, its backings will appear here for you to confirm.',
  draftGone: 'These backings are gone or expired. Tell an experience in “Talk” to generate new ones.', discarded: 'You discarded the backings. Nothing was saved.',
  consentTitle: 'An authorization is missing', consentBody: 'To save backings we need your authorization. Review it and confirm again.', consentGo: 'Review authorizations',
  unselected: 'Choose at least one backing to confirm.', selectedCount: '{n} of {total} chosen', pageLoading: 'Loading…',
}

export const backingsCopy = { es, en } as const
export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
