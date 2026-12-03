// ES-425 · Preguntas frecuentes (bandera de confianza). a1 y a2 son las redacciones de la v7; el resto se comparte con la portada actual.
import { useV7Text } from './useV7Text'
import { FAQ_ROWS } from './filas'
import './secciones.css'
import './Faq.css'

export function Faq() {
  const text = useV7Text()
  return (
    <section id="preguntas" className="v7-sec" aria-labelledby="v7-faq" tabIndex={-1}>
      <p className="v7-tag">{text('landing.portada.nav.faq')}</p>
      <h2 id="v7-faq">{text('landing.faq.title')}</h2>
      <div className="v7-faq">
        {FAQ_ROWS.map(([question, answer]) => (
          <details key={question}>
            <summary>{text(question)}</summary>
            <p>{text(answer)}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
