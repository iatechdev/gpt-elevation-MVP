// ES-492: piezas puras de la landing v2 (se prueban sin navegador).

/** Todo el movimiento de la página: solo si la persona no pidió «reducir movimiento» en su sistema Y no pulsó «Pausar animación». */
export const motionOn = (paused: boolean, reducedMotion: boolean): boolean => !paused && !reducedMotion

/**
 * «Quién lo ve» se muestra en párrafos cortando SOLO en los puntos finales que el texto ya tiene (punto + espacio + mayúscula).
 * No cambia ni una palabra: unir los párrafos con un espacio devuelve el texto original (lo comprueba es-492-landing-v2.test.mjs).
 */
export const splitAtSentences = (text: string): string[] => text.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ])/u)
