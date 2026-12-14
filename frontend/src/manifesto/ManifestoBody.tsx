// ES-458: cuerpo del manifiesto (capítulos, tabla, anexo con acordeón). Lo comparten la pantalla pública y la vista de junta.
// Solo elementos React construidos a partir del modelo del parser: nunca HTML del texto. Los efectos (aparición, subrayado) los pone useReveal con clases; sin ellos todo se ve.
import { Fragment, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useLanguage } from '../i18n/useLanguage'
import type { AnnexItem, Block, Chapter, Fact, Inline, ParsedManifesto } from './parse'

export function InlineText({ parts }: { parts: Inline[] }) {
  const { t } = useLanguage()
  return (
    <>
      {parts.map((part, index) => {
        if (part.t === 'text') return <Fragment key={index}>{part.v}</Fragment>
        if (part.t === 'strong') return <strong key={index}><InlineText parts={part.c} /></strong>
        if (part.t === 'key') return <mark key={index} className="mf-key"><InlineText parts={part.c} /></mark>
        if (part.t === 'blank') return <span key={index} className="mf-blank" role="img" aria-label={t('manifest_read_blank')} />
        return <span key={index} className="mf-box" role="img" aria-label={t('manifest_read_box')}>☐</span>
      })}
    </>
  )
}

function Table({ block, caption }: { block: Extract<Block, { k: 'table' }>; caption?: string }) {
  // El rol de tabla se declara explícito: en tarjetas (móvil) el CSS cambia `display` y algunos navegadores pierden la semántica.
  return (
    <div className="mf-tablewrap rv">
      <table className="mf-table" role="table">
        {caption && <caption className="cg-sr">{caption}</caption>}
        <thead role="rowgroup"><tr role="row">{block.head.map((cell, i) => <th key={i} scope="col" role="columnheader"><InlineText parts={cell} /></th>)}</tr></thead>
        <tbody role="rowgroup">
          {block.rows.map((row, r) => (
            <tr key={r} role="row">
              {row.map((cell, c) => c === 0
                ? <th key={c} scope="row" role="rowheader"><InlineText parts={cell} /></th>
                : <td key={c} role="cell" data-label={block.labels[c]}><InlineText parts={cell} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** `caption`: nombre accesible de las tablas del trozo (el título del capítulo; no se inventa texto). */
export function Blocks({ blocks, caption }: { blocks: Block[]; caption?: string }) {
  return (
    <>
      {blocks.map((block, index) => {
        if (block.k === 'p') return <p key={index}><InlineText parts={block.c} /></p>
        if (block.k === 'ul') return <ul key={index}>{block.items.map((item, i) => <li key={i}><InlineText parts={item} /></li>)}</ul>
        if (block.k === 'quote') return <blockquote key={index} className="mf-epi rv"><p><InlineText parts={block.c} /></p></blockquote>
        if (block.k === 'h3') return <h3 key={index} id={block.id} tabIndex={-1} className="rv">{block.text}</h3>
        return <Table key={index} block={block} caption={caption} />
      })}
    </>
  )
}

/** Horizonte con el sol un poco más alto en cada capítulo (el VIII casi salido). `n` empieza en 1. */
function Emblem({ n }: { n: number }) {
  const clip = useId()
  const cy = 44.8 - Math.min(Math.max(n - 1, 0), 7) * 5.2
  return (
    <svg className="mf-emb" viewBox="0 0 120 60" aria-hidden="true" focusable="false">
      <defs><clipPath id={clip}><rect x="0" y="0" width="120" height="46" /></clipPath></defs>
      <circle className="mf-sun" cx="60" cy={cy.toFixed(1)} r="11" clipPath={`url(#${clip})`} />
      <path className="mf-ridge" d="M0 46 L0 40 Q22 28 44 38 T84 36 Q104 30 120 40 L120 46Z" />
      <path className="mf-hz" d="M0 46.5 H120" pathLength="1" />
    </svg>
  )
}

function Accordion({ items, labelId }: { items: AnnexItem[]; labelId: string }) {
  const { t } = useLanguage()
  const base = useId()
  const [open, setOpen] = useState<boolean[]>(() => items.map((_, i) => i === 0)) // varios a la vez; el 1.º desplegado
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const all = open.every(Boolean)
  const toggle = (index: number) => setOpen(prev => prev.map((value, i) => i === index ? !value : value))
  const move = (event: KeyboardEvent, index: number) => {
    const count = items.length
    const next = event.key === 'ArrowDown' ? (index + 1) % count : event.key === 'ArrowUp' ? (index + count - 1) % count : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : -1
    if (next >= 0) { event.preventDefault(); buttons.current[next]?.focus() }
  }
  return (
    <div className="mf-acc" role="group" aria-labelledby={labelId}>
      <p className="mf-acc__bar"><button type="button" className="mf-acc__all" onClick={() => setOpen(items.map(() => !all))}>{all ? t('manifest_read_close_all') : t('manifest_read_open_all')}</button></p>
      {items.map((item, index) => {
        const button = `${base}-b${index}`
        const panel = `${base}-p${index}`
        const expanded = open[index]
        return (
          <div key={item.id} className="mf-acc__item rv">
            <h3 className="mf-acc__h" id={item.id}>
              <button type="button" id={button} ref={el => { buttons.current[index] = el }} className="mf-acc__btn" aria-expanded={expanded} aria-controls={panel} onClick={() => toggle(index)} onKeyDown={event => move(event, index)}>
                <span>{item.title}</span><span className="mf-acc__ic" aria-hidden="true" />
              </button>
            </h3>
            <div id={panel} role="region" aria-labelledby={button} className={`mf-acc__p${expanded ? '' : ' closed'}`} inert={!expanded}>
              <div className="mf-acc__in"><Blocks blocks={item.blocks} /></div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ChapterView({ chapter, emblem }: { chapter: Chapter; emblem: number | null }) {
  const headingId = chapter.id
  const labelId = `${chapter.id}-annex`
  return (
    <section className={`mf-ch${chapter.kind === 'annex' ? ' mf-annex' : ''}`} aria-labelledby={headingId}>
      <header className="mf-open rv">
        {chapter.numeral && <p className="mf-kick" aria-hidden="true" data-n={chapter.numeral} />}
        {emblem !== null && <Emblem n={emblem} />}
        <h2 id={headingId} tabIndex={-1}>
          {chapter.kind === 'annex' && chapter.pre
            ? <><span className="mf-h2pre">{chapter.pre}</span> {chapter.title}</>
            : <>{chapter.kind === 'chapter' && chapter.numeral && <span className="cg-sr">{chapter.numeral}. </span>}{chapter.title}</>}
        </h2>
      </header>
      <Blocks blocks={chapter.blocks} caption={chapter.title} />
      {chapter.kind === 'annex' && chapter.items.length > 0 && (
        <>
          <p id={labelId} className="cg-sr">{chapter.title}</p>
          <Accordion items={chapter.items} labelId={labelId} />
        </>
      )}
      {chapter.register && (
        <article className="mf-card mf-reg rv" aria-labelledby={chapter.register.id}>
          <h3 id={chapter.register.id} tabIndex={-1}>{chapter.register.title}</h3>
          <Blocks blocks={chapter.register.blocks} />
        </article>
      )}
    </section>
  )
}

/** Versión, fecha y alcance (los datos del encabezado del texto). */
export function ManifestoFacts({ facts }: { facts: Fact[] }) {
  if (!facts.length) return null
  return (
    <dl className="mf-meta rv">
      {facts.map((fact, index) => (
        <div key={index} className={index === facts.length - 1 && facts.length > 2 ? 'mf-wide' : undefined}>
          <dt>{fact.label}</dt><dd><InlineText parts={fact.value} /></dd>
        </div>
      ))}
    </dl>
  )
}

/** `lead`: la vista de junta no tiene portada, así que el subtítulo y los datos del encabezado van arriba del cuerpo. La pantalla pública los pinta en su portada. */
export function ManifestoBody({ doc, lead = false }: { doc: ParsedManifesto; lead?: boolean }) {
  if (!doc.structured) return <Blocks blocks={doc.blocks} />
  const head = doc.cover
  let count = 0
  const emblems = doc.chapters.map(chapter => chapter.kind === 'chapter' && chapter.numeral ? ++count : null)
  return (
    <>
      {lead && head && (head.lede || head.facts.length > 0) && (
        <div className="mf-lead">
          {head.lede && <p className="mf-lede">{head.lede}</p>}
          <ManifestoFacts facts={head.facts} />
        </div>
      )}
      {head && <Blocks blocks={head.rest} />}
      {doc.chapters.map((chapter, index) => <ChapterView key={chapter.id} chapter={chapter} emblem={emblems[index]} />)}
    </>
  )
}
