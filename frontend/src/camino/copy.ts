// ES-474: textos de la base visual del camino (diseño aprobado en ES-466). Solo ES/EN; los textos definitivos de cada pantalla llegan con ES-467 a ES-472
// y siguen sujetos a la revisión de tono con la guía Brújula antes de QA. El inglés es borrador.
const es = {
  // estados de un paso
  stepDone: 'Hecho', stepNow: 'Ahora', stepNext: 'Siguiente', stepLocked: 'Bloqueado', step: 'Paso',
  // indicador de pasos
  trackerLabel: 'Tu camino', trackerOf: 'de', trackerDone: 'Hecho:',
  // estados genéricos
  loadingDefault: 'Cargando…', savedDefault: 'Guardado.', errorDefault: 'No pudimos completar esto.', retry: 'Reintentar', working: 'Un momento…',
  // campo de oferta pegada
  offerLabel: 'Anuncio de empleo (opcional)',
  offerHint: 'Pega el texto de un anuncio como complemento. Es una muestra, no el mercado: no cambia tu mapa.',
  offerPlaceholder: 'Pega aquí el texto del anuncio',
  offerCount: 'caracteres',
  // página del kit (/design-system/camino)
  kitTitle: 'Base visual del camino',
  kitLede: 'Piezas compartidas de las pantallas del camino: Hoja de vida, Hablar, Mapa y Entrega.',
  kitSteps: 'Tarjeta de paso',
  kitTracker: 'Indicador de pasos',
  kitStates: 'Estados',
  kitButtons: 'Botones',
  kitOffer: 'Campo de oferta pegada',
  kitPrimary: 'Acción principal', kitSecondary: 'Acción secundaria', kitQuiet: 'Acción de texto',
  kitBusy: 'Guardando…', kitDisabled: 'No disponible',
  kitStepCv: 'Hoja de vida', kitStepTalk: 'Hablar', kitStepMap: 'Mapa', kitStepDelivery: 'Entrega',
  kitStepCvBody: 'Sube tu hoja y revisa lo que entendimos.', kitStepTalkBody: 'Cuéntanos tu experiencia con tus palabras.',
  kitStepMapBody: 'Confirma los respaldos y mira tu mapa.', kitStepDeliveryBody: 'Descarga tu hoja enriquecida.',
  kitLockedWhy: 'Se abre cuando confirmes lo que entendimos de tu hoja.',
  kitEmpty: 'Todavía no hay nada aquí', kitEmptyBody: 'Cuando haya algo, lo verás en este lugar.',
  kitLoading: 'Cargando tus datos', kitError: 'No pudimos cargar esto', kitErrorBody: 'Tu información sigue como estaba. Puedes intentarlo de nuevo.',
  kitSaved: 'Guardado', kitSavedBody: 'Tus cambios quedaron guardados.',
  kitInfo: 'Dato para tener en cuenta', kitInfoBody: 'Un aviso que no es un error ni un éxito.',
  kitOff: 'Todavía no disponible', kitOffBody: 'Esta parte del camino se abre más adelante.',
  // Entrega: mientras la pantalla no exista (ES-471)
  deliveryTitle: 'Entrega', deliveryLede: 'Aquí vas a descargar tu hoja de vida enriquecida.',
  deliveryOffTitle: 'Todavía no disponible', deliveryOffBody: 'Esta parte del camino se abre más adelante. Mientras tanto puedes seguir con tu hoja de vida, hablar o mirar tu mapa.',
}
const en: typeof es = {
  stepDone: 'Done', stepNow: 'Now', stepNext: 'Next', stepLocked: 'Locked', step: 'Step',
  trackerLabel: 'Your path', trackerOf: 'of', trackerDone: 'Done:',
  loadingDefault: 'Loading…', savedDefault: 'Saved.', errorDefault: 'We could not complete this.', retry: 'Try again', working: 'One moment…',
  offerLabel: 'Job posting (optional)',
  offerHint: 'Paste the text of a posting as a complement. It is a sample, not the market: it does not change your map.',
  offerPlaceholder: 'Paste the text of the posting here',
  offerCount: 'characters',
  kitTitle: 'Visual base of the path',
  kitLede: 'Shared pieces of the path screens: Résumé, Talk, Map and Delivery.',
  kitSteps: 'Step card',
  kitTracker: 'Step indicator',
  kitStates: 'States',
  kitButtons: 'Buttons',
  kitOffer: 'Pasted posting field',
  kitPrimary: 'Main action', kitSecondary: 'Secondary action', kitQuiet: 'Text action',
  kitBusy: 'Saving…', kitDisabled: 'Not available',
  kitStepCv: 'Résumé', kitStepTalk: 'Talk', kitStepMap: 'Map', kitStepDelivery: 'Delivery',
  kitStepCvBody: 'Upload your résumé and review what we understood.', kitStepTalkBody: 'Tell us about your experience in your own words.',
  kitStepMapBody: 'Confirm the backing and see your map.', kitStepDeliveryBody: 'Download your enriched résumé.',
  kitLockedWhy: 'Opens once you confirm what we understood from your résumé.',
  kitEmpty: 'Nothing here yet', kitEmptyBody: 'When there is something, you will see it here.',
  kitLoading: 'Loading your data', kitError: 'We could not load this', kitErrorBody: 'Your information is as it was. You can try again.',
  kitSaved: 'Saved', kitSavedBody: 'Your changes were saved.',
  kitInfo: 'Something to keep in mind', kitInfoBody: 'A notice that is neither an error nor a success.',
  kitOff: 'Not available yet', kitOffBody: 'This part of the path opens later.',
  deliveryTitle: 'Delivery', deliveryLede: 'Here you will download your enriched résumé.',
  deliveryOffTitle: 'Not available yet', deliveryOffBody: 'This part of the path opens later. Meanwhile you can keep going with your résumé, talk, or look at your map.',
}
export const caminoCopy = { es, en }
export type CaminoCopy = typeof es
