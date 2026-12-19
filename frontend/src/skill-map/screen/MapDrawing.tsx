// ES-495: el mapa dibujado (radar y relieve) de la maqueta aprobada. SVG decorativo (aria-hidden) + un botón de 44 px por capacidad; toda la información
// está también en la lista y el detalle. Sin evidencia todavía = sin punto (radar) y suelo llano (relieve): nunca un cero.
import { useId, useRef, type KeyboardEvent } from 'react'
import { RADAR, radarMarker, radarPath, radarRing, reliefLine, reliefPath, reliefX, reliefY } from './mapGeometry'
import { rowAria, showNames, levelText, type MapRow } from './mapView'
import type { MapCopy } from './mapCopy'

export type DrawingView = 'radar' | 'relief'
type Common = { rows: readonly MapRow[]; selected: string | null; onSelect: (key: string) => void; c: MapCopy }

/** Conmutador Radar / Relieve: radiogroup con tabulación móvil; las flechas mueven y seleccionan, Inicio y Fin van a los extremos. */
export function ViewSwitch({ view, onChange, c }: { view: DrawingView; onChange: (view: DrawingView) => void; c: MapCopy }) {
  const refs = useRef<Record<DrawingView, HTMLButtonElement | null>>({ radar: null, relief: null })
  const order: DrawingView[] = ['radar', 'relief']
  const move = (event: KeyboardEvent) => {
    const index = order.indexOf(view)
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? order[(index + 1) % 2] : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? order[(index + 1) % 2]
      : event.key === 'Home' ? order[0] : event.key === 'End' ? order[1] : null
    if (!next) return
    event.preventDefault(); onChange(next); refs.current[next]?.focus()
  }
  return (
    <div className="ms-seg ms-vsw" role="radiogroup" aria-label={c.viewAria} onKeyDown={move}>
      {order.map(id => (
        <button key={id} type="button" role="radio" aria-checked={view === id} tabIndex={view === id ? 0 : -1} data-view={id} ref={node => { refs.current[id] = node }} onClick={() => onChange(id)}>
          {id === 'radar' ? c.radar : c.relief}
        </button>
      ))}
    </div>
  )
}

function Marker({ row, className, style, selected, onSelect, c, name, children }: { row: MapRow; className: string; style: React.CSSProperties; selected: boolean; onSelect: () => void; c: MapCopy; name?: boolean; children?: React.ReactNode }) {
  return (
    <button type="button" className={`${className}${row.level === null ? ' is-none' : ''}`} data-k={row.key} aria-pressed={selected} style={style} aria-label={rowAria(c, row)} onClick={onSelect}>
      <span className="ms-mk" aria-hidden="true">{row.n}</span>
      {name !== false && <span className="ms-nm" aria-hidden="true"><b>{row.name}</b>{children}</span>}
    </button>
  )
}

export function RadarDrawing({ rows, selected, onSelect, c }: Common) {
  const total = rows.length, names = showNames(rows)
  const { path, dots } = radarPath(rows.map(row => row.level))
  return (
    <div className="ms-rdw ms-rdw--rd" data-pane="radar" data-names={names ? '' : undefined}>
      <svg viewBox={`0 0 ${RADAR.w} ${RADAR.h}`} aria-hidden="true" focusable="false">
        {[1, 2, 3, 4].map(level => <polygon key={level} className={level === 4 ? 'ms-rg o' : 'ms-rg'} points={radarRing(total, level)} />)}
        {rows.map((row, i) => <RadarAxis key={row.key} i={i} total={total} />)}
        {[1, 2, 3, 4].map(level => <text key={level} className="ms-rn" x={RADAR.cx + 4} y={RADAR.cy - (RADAR.r * level) / 4 - 3}>{level}</text>)}
        {path && <path className="ms-rln" d={path} />}
        {dots.map((p, i) => <circle key={i} className="ms-rdot" cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="5.5" />)}
      </svg>
      {rows.map((row, i) => {
        const m = radarMarker(i, total)
        return <Marker key={row.key} row={row} c={c} selected={selected === row.key} onSelect={() => onSelect(row.key)} name={names}
          className={`ms-ax h-${m.h}${m.h === 'c' ? ` v-${m.v}` : ''}`} style={{ left: `${m.left}%`, top: `${m.top}%` }}><small>{levelText(c, row.level)}</small></Marker>
      })}
    </div>
  )
}

function RadarAxis({ i, total }: { i: number; total: number }) {
  const m = radarMarker(i, total)
  const x2 = (m.left / 100) * RADAR.w, y2 = (m.top / 100) * RADAR.h
  return <line className="ms-rax" x1={RADAR.cx} y1={RADAR.cy} x2={x2.toFixed(1)} y2={y2.toFixed(1)} />
}

export function ReliefDrawing({ rows, selected, onSelect, c }: Common) {
  const total = rows.length, gradient = useId(), names = showNames(rows)
  return (
    <div className="ms-rdw ms-rdw--rl" data-pane="relief">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--v7-ind2)" stopOpacity=".55" /><stop offset="1" stopColor="var(--v7-ind)" stopOpacity=".25" /></linearGradient></defs>
        {[1, 2, 3, 4].map(level => <line key={level} x1="0" x2="100" y1={reliefLine(level)} y2={reliefLine(level)} stroke="var(--v7-line)" strokeWidth="1.2" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />)}
        <path d={reliefPath(rows.map(row => row.level))} fill={`url(#${gradient})`} stroke="var(--v7-ind)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="ms-rlg" aria-hidden="true" />
      {names && rows.map((row, i) => <span key={row.key} className="ms-rlc" aria-hidden="true" style={{ left: `${reliefX(i, total)}%` }}>{row.name}</span>)}
      {rows.map((row, i) => (
        <Marker key={row.key} row={row} c={c} selected={selected === row.key} onSelect={() => onSelect(row.key)} name
          className={`ms-rl${selected === row.key ? ' sel-n' : ''}`} style={{ left: `${reliefX(i, total)}%`, top: `${reliefY(row.level)}%` }} />
      ))}
    </div>
  )
}

export function DrawingKey({ view, c, hasNone }: { view: DrawingView; c: MapCopy; hasNone: boolean }) {
  return (
    <ul className="ms-vkey">
      <li><span className="d" aria-hidden="true" />{view === 'radar' ? c.keyBackedRadar : c.keyBackedRelief}</li>
      {hasNone && <li><span className="d n" aria-hidden="true" />{view === 'radar' ? c.keyNoneRadar : c.keyNoneRelief}</li>}
    </ul>
  )
}

