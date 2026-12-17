// ES-469: textos de «Hablar» (maqueta aprobada en ES-466, pantalla 4). Los de estados que la maqueta no dibuja quedan pendientes de revisión de tono con la guía Brújula.
const es = {
  eyebrow: 'Paso 2 de 4 · Hablar', titleBefore: 'Hablemos de tu ', titleEm: 'trabajo',
  howTitle: 'Cómo funciona esta conversación',
  howBody: 'Una IA te hace preguntas sobre situaciones reales de tu trabajo, partiendo de lo que confirmaste. Puedes saltarte cualquier pregunta o pausar. Solo tú ves lo que escribes. La IA puede equivocarse: tú revisas lo que propone.',
  usesOne: 'Lo que usamos para hablar contigo (1 dato)', usesMany: 'Lo que usamos para hablar contigo ({n} datos)',
  usesNote: 'Solo lo que confirmaste. No usamos tu diario ni nada que no hayas confirmado.',
  loading: 'Cargando tu conversación…', loadErrorTitle: 'No pudimos cargar la conversación', loadErrorBody: 'Lo que escribiste antes no se perdió. Revisa tu conexión e inténtalo de nuevo.', retry: 'Intentar de nuevo',
  starting: 'Preparando tu primera pregunta con lo que confirmaste…',
  ai: 'Asistente de IA', you: 'Tú', thinking: 'La IA está escribiendo…', conversation: 'Conversación',
  answer: 'Tu respuesta', send: 'Enviar', skip: 'Saltar esta pregunta', pause: 'Pausar',
  readyTitle: 'Ya tenemos suficiente para armar tu mapa', readyBody: 'Puedes seguir ahora o continuar conversando.', toMap: 'Ir al mapa',
  aiErrorTitle: 'La IA no pudo responder', aiErrorBody: 'Tu mensaje se guardó, pero no hay respuesta todavía. Puedes volver a pedirla.', askAgain: 'Pedir respuesta otra vez',
  unknownTitle: 'No pudimos confirmar tu mensaje', unknownBody: 'Puede que haya llegado o que no. Tu texto sigue aquí; revisa antes de escribirlo otra vez.', check: 'Comprobar',
  actionErrorBody: 'Todavía no hay pregunta nueva. Lo que ya conversaste sigue aquí.',
  blockedTitle: 'Primero confirma algo de tu hoja de vida', blockedBody: 'La conversación parte de lo que confirmaste y ahora no hay ningún dato confirmado. No se perdió nada de lo que escribiste antes.', toReview: 'Ir a «Lo que entendimos»',
  offTitle: 'La conversación todavía no está disponible', offBody: 'Lo que ya hiciste sigue igual. Puedes volver más tarde.',
  risk: 'Si estás en una situación de riesgo, esto no es un servicio de urgencias: contacta a los servicios de emergencia o de salud de tu país.',
}
export type TalkCopy = typeof es
const en: TalkCopy = {
  eyebrow: 'Step 2 of 4 · Talk', titleBefore: 'Let’s talk about your ', titleEm: 'work',
  howTitle: 'How this conversation works',
  howBody: 'An AI asks about real situations from your work, starting from what you confirmed. You can skip any question or pause. Only you see what you write. The AI can be wrong: you review what it proposes.',
  usesOne: 'What we use to talk with you (1 item)', usesMany: 'What we use to talk with you ({n} items)',
  usesNote: 'Only what you confirmed. We don’t use your journal or anything you haven’t confirmed.',
  loading: 'Loading your conversation…', loadErrorTitle: 'We could not load the conversation', loadErrorBody: 'What you wrote before was not lost. Check your connection and try again.', retry: 'Try again',
  starting: 'Preparing your first question from what you confirmed…',
  ai: 'AI assistant', you: 'You', thinking: 'The AI is writing…', conversation: 'Conversation',
  answer: 'Your answer', send: 'Send', skip: 'Skip this question', pause: 'Pause',
  readyTitle: 'We now have enough to build your map', readyBody: 'You can move on now or keep talking.', toMap: 'Go to the map',
  aiErrorTitle: 'The AI couldn’t answer', aiErrorBody: 'Your message was saved, but there is no answer yet. You can ask for it again.', askAgain: 'Ask again',
  unknownTitle: 'We could not confirm your message', unknownBody: 'It may or may not have arrived. Your text is still here; check before writing it again.', check: 'Check',
  actionErrorBody: 'There is no new question yet. What you already talked about is still here.',
  blockedTitle: 'First confirm something from your résumé', blockedBody: 'The conversation starts from what you confirmed and right now no item is confirmed. Nothing you wrote before was lost.', toReview: 'Go to “What we understood”',
  offTitle: 'The conversation is not available yet', offBody: 'What you’ve already done stays as it is. You can come back later.',
  risk: 'If you are in a risky situation, this is not an emergency service: contact your country’s emergency or health services.',
}
export const talkCopy = { es, en }
