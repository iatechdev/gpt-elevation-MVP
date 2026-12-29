// ES-540: textos del objetivo y del contexto de «Hablar» (diseño aprobado en el ticket, comentarios 13506 y 13507). ES y EN con las mismas claves y marcadores.
const es = {
  goalTitle: 'Empecemos por lo que necesitas', goalLegend: '¿Qué te gustaría explorar hoy?',
  kinds: { strengths: 'Descubrir mis fortalezas', job_search: 'Preparar mi búsqueda laboral', one_experience: 'Contar una experiencia', continue: 'Continuar una conversación' },
  goalTextLabel: 'O cuéntalo con tus propias palabras', goalTextHelp: 'Hasta 300 caracteres. Se usa solo como contexto de esta conversación.',
  goalNote: 'Puedes cambiar tu objetivo cuando quieras, sin perder tus respuestas.', next: 'Continuar',
  ctxTitle: '¿Desde dónde te gustaría empezar?', goalIs: 'Objetivo: {goal}', goalChange: 'Cambiar objetivo', back: 'Atrás',
  suggestedTitle: 'Experiencia sugerida', suggestedWhy: 'La sugerimos porque aparece en lo que confirmaste y es la más reciente.', useSuggested: 'Usar esta experiencia',
  other: 'Elegir otra experiencia', otherLegend: 'Experiencias que confirmaste', none: 'Empezar sin usar mi historial', pickLegend: 'Contexto de inicio',
  willUse: 'Usaremos: {what}', willNot: 'No usaremos tu historial confirmado.', willPick: 'Elige desde dónde empezar.',
  ctxNote: 'Solo usaremos el contexto que elijas. Puedes cambiarlo después.', begin: 'Empezar conversación',
  saving: 'Guardando…', saveError: 'No pudimos guardar tu elección. Lo que escribiste sigue aquí: puedes intentarlo otra vez.', saveRetry: 'Intentar de nuevo',
  riskTitle: 'No guardamos ese texto', present: 'actual',
  chipGoal: 'Objetivo: {goal}', chipNoGoal: 'Objetivo: sin indicar', editGoal: 'Editar objetivo', addGoal: 'Agregar objetivo',
  chipExp: 'Experiencia: {what}', chipNoHistory: 'Sin historial', unavailableChip: 'Experiencia: ya no está disponible', unavailableTitle: 'La experiencia que elegiste ya no está disponible', unavailableBody: 'Mientras eliges otra, la conversación no usa tu historial: puedes seguir contándome una situación de tu trabajo.', chooseAnother: 'Elegir otra experiencia', chipAll: 'Experiencia: todas las que confirmaste', changeExp: 'Cambiar experiencia',
  save: 'Guardar', cancel: 'Cancelar', editGoalTitle: 'Editar objetivo', changeExpTitle: 'Cambiar experiencia', editNote: 'Tus respuestas no cambian.',
  readyTitle: 'Ya puedes revisar tus ejemplos', readyBody: 'Con lo que contaste, ya puedes revisar ejemplos de tu trabajo. No hace falta responder las preguntas que faltan, y puedes pausar y volver después.',
  review: 'Revisar mis ejemplos', keep: 'Seguir explorando',
}
export type TalkPlanCopy = typeof es
const en: TalkPlanCopy = {
  goalTitle: 'Let’s start with what you need', goalLegend: 'What would you like to explore today?',
  kinds: { strengths: 'Discover my strengths', job_search: 'Prepare my job search', one_experience: 'Tell about one experience', continue: 'Continue a conversation' },
  goalTextLabel: 'Or say it in your own words', goalTextHelp: 'Up to 300 characters. It is only used as context for this conversation.',
  goalNote: 'You can change your goal any time without losing your answers.', next: 'Continue',
  ctxTitle: 'Where would you like to start?', goalIs: 'Goal: {goal}', goalChange: 'Change goal', back: 'Back',
  suggestedTitle: 'Suggested experience', suggestedWhy: 'We suggest it because it appears in what you confirmed and it is the most recent.', useSuggested: 'Use this experience',
  other: 'Choose another experience', otherLegend: 'Experiences you confirmed', none: 'Start without using my history', pickLegend: 'Starting context',
  willUse: 'We will use: {what}', willNot: 'We won’t use your confirmed history.', willPick: 'Choose where to start.',
  ctxNote: 'We will only use the context you choose. You can change it later.', begin: 'Start conversation',
  saving: 'Saving…', saveError: 'We couldn’t save your choice. What you wrote is still here: you can try again.', saveRetry: 'Try again',
  riskTitle: 'We didn’t save that text', present: 'current',
  chipGoal: 'Goal: {goal}', chipNoGoal: 'Goal: not set', editGoal: 'Edit goal', addGoal: 'Add a goal',
  chipExp: 'Experience: {what}', chipNoHistory: 'No history', unavailableChip: 'Experience: no longer available', unavailableTitle: 'The experience you chose is no longer available', unavailableBody: 'Until you choose another one, the conversation does not use your history: you can keep telling me about a situation from your work.', chooseAnother: 'Choose another experience', chipAll: 'Experience: all you confirmed', changeExp: 'Change experience',
  save: 'Save', cancel: 'Cancel', editGoalTitle: 'Edit goal', changeExpTitle: 'Change experience', editNote: 'Your answers do not change.',
  readyTitle: 'You can review your examples now', readyBody: 'With what you shared, you can review examples from your work. You don’t need to answer the remaining questions, and you can pause and come back later.',
  review: 'Review my examples', keep: 'Keep exploring',
}
export const talkPlanCopy = { es, en }
