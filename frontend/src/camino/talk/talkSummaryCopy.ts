// ES-542: textos de «confirmar o corregir el resumen de la IA» en «Hablar» (diseño aprobado en el ticket ES-542, comentarios 13520 y 13521). ES y EN con las mismas claves.
const es = {
  group: 'Revisar este resumen', confirm: 'Así es', correct: 'Corregir', editCorrection: 'Editar corrección',
  confirmed: 'Confirmaste este resumen.', corrected: 'Corregido: {text}',
  panelTitle: '¿Qué cambiarías de este resumen?', label: 'Tu corrección', help: 'Hasta 300 caracteres. Se usa en tus siguientes preguntas y pasos; no borra lo que ya contaste.',
  save: 'Guardar', cancel: 'Cancelar', saving: 'Guardando…', saveError: 'No pudimos guardar. Lo que escribiste sigue aquí: puedes intentarlo otra vez.', retry: 'Intentar de nuevo',
  riskTitle: 'Primero, tú', optional: 'Revisarlo es opcional: puedes seguir respondiendo sin hacerlo.',
}
const en: typeof es = {
  group: 'Review this summary', confirm: 'That’s right', correct: 'Correct it', editCorrection: 'Edit correction',
  confirmed: 'You confirmed this summary.', corrected: 'Corrected: {text}',
  panelTitle: 'What would you change in this summary?', label: 'Your correction', help: 'Up to 300 characters. It is used in your next questions and steps; it does not erase what you already shared.',
  save: 'Save', cancel: 'Cancel', saving: 'Saving…', saveError: 'We could not save. What you wrote is still here: you can try again.', retry: 'Try again',
  riskTitle: 'First, you', optional: 'Reviewing it is optional: you can keep answering without it.',
}
export const talkSummaryCopy = { es, en }
export type TalkSummaryCopy = typeof es
