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
  step: 'Paso', of: 'de', map: 'Mapa', backings: 'Ejemplos de tu trabajo', backToMap: 'Volver a Tu mapa', myMap: '← Tu mapa',
  title1: 'Tus', title2: 'ejemplos de trabajo',
  levelOf: 'Nivel {n} de 4', noEvidence: 'Sin evidencia todavía', backing1: '1 ejemplo', backingN: '{n} ejemplos', level: 'Nivel',
  ledeL1: 'Tienes 1 ejemplo de tu trabajo. Es el nivel 1. Para el nivel 2 hace falta un ejemplo en el que cuentes qué hiciste.',
  ledeL2: 'Tienes 1 ejemplo en el que cuentas qué hiciste. Eso es el nivel 2. Con otro ejemplo distinto sería el nivel 3.',
  ledeL3: 'Tienes {n} ejemplos distintos. Eso es el nivel 3. El nivel 4 pide 3 ejemplos de tu trabajo y que digas que lideras o enseñas esto.',
  ledeL3NeedsLead: 'Tienes {n} ejemplos distintos. El nivel 4 también pide que digas que lideras o enseñas esto; sin eso, el tope es 3.',
  ledeL4: 'Tienes {n} ejemplos distintos y dices que lideras o enseñas esto. Eso es el nivel 4.',
  needLevel4: 'El nivel 4 necesita 3 ejemplos distintos y que digas que lideras o enseñas esto.',
  from: 'Dónde:', whereConv: 'Paso 2 · Hablar', whereDirect: 'Registrado por ti', direct: 'Registrado por ti', conversation: 'Conversación',
  saysWhat: 'Cuentas qué hiciste', saysNot: 'Sin detalle de lo que hiciste', confirmed: 'Confirmado', youSaid: 'Lo que dijiste',
  editDraft: 'Editar', editDraftOf: 'Editar la frase de {name}', editLabel: 'Tu frase (puedes editarla)', editHint: 'Cambia solo esta frase. Lo que dijiste en «Hablar» no cambia, y no se guarda nada hasta que confirmes.', editEmpty: 'Escribe una frase para guardar.', editSave: 'Guardar',
  correct: 'Corregir', correctOf: 'Corregir ejemplo {n} de {name}', correctLabel: 'Tu frase (puedes corregirla)',
  correctHint: 'Cambia solo esta frase. El origen, la fecha y lo que dijiste no cambian. Si es otra experiencia, mejor quita este ejemplo de tu trabajo y cuéntala aparte.',
  correctSave: 'Guardar corrección', correctSaving: 'Guardando…', correctCancel: 'Cancelar', correctEmpty: 'Escribe una frase para guardar la corrección.',
  correctedTitle: 'Corregiste el ejemplo de tu trabajo', correctedBody: 'Tu nivel de {name} se volvió a calcular: {level}.',
  remove: 'Quitar', removeOf: 'Quitar ejemplo {n} de {name}', removeAsk: '¿Quitar este ejemplo de tu trabajo?',
  removeBody: 'Dejará de contar en tu mapa. Tu hoja de vida y tus conversaciones no se borran. El nivel se vuelve a calcular.',
  removeYes: 'Sí, quitar', removeNo: 'Mejor no',
  removedTitle: 'Quitaste el ejemplo de tu trabajo', removedBody: 'Tu nivel de {name} ahora es {level}. Si fue sin querer, puedes contarlo otra vez en «Hablar».',
  backToNone: 'Esta capacidad volvió a «Sin evidencia todavía»', noneTitle: 'Todavía no hay ejemplos de esta capacidad',
  noneBody: 'No es una falta tuya: solo no hay un ejemplo confirmado. Cuando cuentes una experiencia, aparecerá aquí.',
  tellGo: 'Contar una experiencia', tellAnother: 'Contar otra experiencia de {name}',
  leadTitle: 'Tu declaración', leadLabel: 'Lidero o enseño esto en situaciones complejas',
  leadHint: 'Lo dices tú: no lo verificamos y no certifica nada. Puedes quitarlo cuando quieras.',
  leadOn: 'Guardaste tu declaración. Tu nivel se volvió a calcular.', leadOff: 'Quitaste tu declaración. Tu nivel se volvió a calcular.',
  whyQ: '¿Qué pasa si corrijo o quito un ejemplo?',
  whyBody: 'Corregir cambia solo la frase y el nivel se vuelve a calcular. Quitar hace que deje de contar en tu mapa; tu hoja de vida y tus conversaciones no se borran. El nivel se vuelve a calcular.',
  loading: 'Abriendo tus ejemplos de trabajo…', errorTitle: 'No pudimos abrir los ejemplos de tu trabajo', saveErrorTitle: 'No pudimos guardar', errorBody: 'No cambiamos nada. Tus ejemplos de trabajo siguen como estaban. Puedes intentarlo otra vez.',
  actionError: 'No pudimos guardar el cambio. Revisa cómo quedó y, si hace falta, vuelve a intentarlo.', confirmPartial: 'No pudimos terminar de guardar. Puede que algo ya esté guardado, pero tu borrador sigue aquí: toca Confirmar otra vez para completarlo. No se duplica nada.', tryAgain: 'Intentar de nuevo', unknownSkill: 'No encontramos esa capacidad en tu mapa.',
  confirmEyebrow: 'Paso 3 de 5 · Mapa · Confirmar ejemplos de tu trabajo', confirmTitle1: 'Confirmar', confirmTitle2: 'ejemplos de tu trabajo',
  confirmLede: 'Esto salió de lo que contaste en «Hablar». Solo cuenta lo que confirmes: nada se guarda hasta entonces.',
  confirmHint: 'Marca los ejemplos de tu trabajo que sí quieres guardar. Puedes dejar fuera los que no te representen.',
  pickAll: 'Elegir todos', pickNone: 'Quitar la elección', confirmN1: 'Confirmar 1 ejemplo de tu trabajo', confirmNMany: 'Confirmar {n} ejemplos de tu trabajo', confirmBusy: 'Guardando…',
  discard: 'Descartar todos', discardAsk: '¿Descartar estos ejemplos de tu trabajo?', discardBody: 'No se guarda ninguno. Podrás volver a contar tus experiencias en «Hablar».', discardYes: 'Sí, descartar', discardNo: 'Mejor no',
  expires: 'Vencen el {date}.', draftEmptyTitle: 'No tienes ejemplos de tu trabajo por confirmar', draftEmptyBody: 'Cuando cuentes una experiencia en «Hablar», sus ejemplos aparecerán aquí para que los confirmes.',
  draftGone: 'Estos ejemplos de tu trabajo ya no están o vencieron. Cuenta una experiencia en «Hablar» para generar otros.', discarded: 'Descartaste los ejemplos de tu trabajo. No se guardó nada.',
  consentTitle: 'Falta una autorización', consentBody: 'Para guardar ejemplos de tu trabajo necesitamos tu autorización. Revísala y vuelve a confirmar.', consentGo: 'Revisar autorizaciones',
  unselected: 'Elige al menos un ejemplo para confirmar.', selectedCount: '{n} de {total} elegidos', pageLoading: 'Cargando…',
}

const en: BackingsCopy = {
  step: 'Step', of: 'of', map: 'Map', backings: 'Examples of your work', backToMap: 'Back to Your map', myMap: '← Your map',
  title1: 'Your', title2: 'examples of your work',
  levelOf: 'Level {n} of 4', noEvidence: 'No evidence yet', backing1: '1 example', backingN: '{n} examples', level: 'Level',
  ledeL1: 'You have 1 example of your work. That is level 1. For level 2 you need an example where you say what you did.',
  ledeL2: 'You have 1 example where you say what you did. That is level 2. With another different example it would be level 3.',
  ledeL3: 'You have {n} different examples. That is level 3. Level 4 asks for 3 examples of your work and that you say you lead or teach this.',
  ledeL3NeedsLead: 'You have {n} different examples. Level 4 also asks you to say you lead or teach this; without that, the cap is 3.',
  ledeL4: 'You have {n} different examples and you say you lead or teach this. That is level 4.',
  needLevel4: 'Level 4 needs 3 different examples and that you say you lead or teach this.',
  from: 'Where:', whereConv: 'Step 2 · Talk', whereDirect: 'Recorded by you', direct: 'Recorded by you', conversation: 'Conversation',
  saysWhat: 'You say what you did', saysNot: 'No detail of what you did', confirmed: 'Confirmed', youSaid: 'What you said',
  editDraft: 'Edit', editDraftOf: 'Edit the sentence for {name}', editLabel: 'Your sentence (you can edit it)', editHint: 'Only this sentence changes. What you said in “Talk” stays as it is, and nothing is saved until you confirm.', editEmpty: 'Write a sentence to save.', editSave: 'Save',
  correct: 'Edit', correctOf: 'Edit example {n} for {name}', correctLabel: 'Your sentence (you can edit it)',
  correctHint: 'This changes only the sentence. The source, the date and what you said do not change. If it is another experience, better remove this example of your work and tell it separately.',
  correctSave: 'Save edit', correctSaving: 'Saving…', correctCancel: 'Cancel', correctEmpty: 'Write a sentence to save the edit.',
  correctedTitle: 'You edited the example of your work', correctedBody: 'Your {name} level was recalculated: {level}.',
  remove: 'Remove', removeOf: 'Remove example {n} for {name}', removeAsk: 'Remove this example of your work?',
  removeBody: 'It will stop counting on your map. Your résumé and your conversations are not deleted. The level is recalculated.',
  removeYes: 'Yes, remove', removeNo: 'Keep it',
  removedTitle: 'You removed the example of your work', removedBody: 'Your {name} level is now {level}. If it was by accident, you can tell it again in “Talk”.',
  backToNone: 'This ability went back to “No evidence yet”', noneTitle: 'There are no examples of your work for this ability yet',
  noneBody: 'It is not a failing of yours: there is just no confirmed example. When you tell an experience, it will appear here.',
  tellGo: 'Tell an experience', tellAnother: 'Tell another experience about {name}',
  leadTitle: 'Your statement', leadLabel: 'I lead or teach this in complex situations',
  leadHint: 'You say it: we do not verify it and it certifies nothing. You can remove it whenever you like.',
  leadOn: 'Your statement is saved. Your level was recalculated.', leadOff: 'Your statement was removed. Your level was recalculated.',
  whyQ: 'What happens if I edit or remove an example of your work?',
  whyBody: 'Edit changes only the sentence and the level is recalculated. Remove makes it stop counting on your map; your résumé and conversations are not deleted. The level is recalculated.',
  loading: 'Opening your examples of your work…', errorTitle: 'We couldn’t open the examples of your work', saveErrorTitle: 'We couldn’t save', errorBody: 'We changed nothing. Your examples of your work are as they were. You can try again.',
  actionError: 'We couldn’t save the change. Check how it turned out and, if needed, try again.', confirmPartial: 'We couldn’t finish saving. Something may already be saved, but your draft is still here: tap Confirm again to complete it. Nothing is duplicated.', tryAgain: 'Try again', unknownSkill: 'We could not find that ability on your map.',
  confirmEyebrow: 'Step 3 of 5 · Map · Confirm examples of your work', confirmTitle1: 'Confirm', confirmTitle2: 'examples of your work',
  confirmLede: 'These came from what you told in “Talk”. Only what you confirm counts: nothing is saved until then.',
  confirmHint: 'Check the examples of your work you do want to keep. You can leave out any that do not represent you.',
  pickAll: 'Choose all', pickNone: 'Clear choice', confirmN1: 'Confirm 1 example of your work', confirmNMany: 'Confirm {n} examples of your work', confirmBusy: 'Saving…',
  discard: 'Discard all', discardAsk: 'Discard these examples of your work?', discardBody: 'None is saved. You can tell your experiences again in “Talk”.', discardYes: 'Yes, discard', discardNo: 'Keep them',
  expires: 'They expire on {date}.', draftEmptyTitle: 'You have no examples of your work to confirm', draftEmptyBody: 'When you tell an experience in “Talk”, its examples of your work will appear here for you to confirm.',
  draftGone: 'These examples of your work are gone or expired. Tell an experience in “Talk” to generate new ones.', discarded: 'You discarded the examples of your work. Nothing was saved.',
  consentTitle: 'An authorization is missing', consentBody: 'To save examples of your work we need your authorization. Review it and confirm again.', consentGo: 'Review authorizations',
  unselected: 'Choose at least one example of your work to confirm.', selectedCount: '{n} of {total} chosen', pageLoading: 'Loading…',
}

export const backingsCopy = { es, en } as const
export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
