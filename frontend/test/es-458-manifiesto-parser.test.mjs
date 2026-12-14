// ES-458: parser puro del texto marcado del manifiesto (portada, capítulos, anexo, tabla, frases clave). Sin DOM.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseManifesto, parseInline, plain, slugify } from '../src/manifesto/parse.ts'

const real = fs.readFileSync(new URL('./fixtures/manifiesto-v2.1-marcado.txt', import.meta.url), 'utf8')

test('ES-458: el texto real v2.1 se divide en portada, 9 capítulos y el anexo', () => {
  const doc = parseManifesto(real)
  assert.equal(doc.structured, true)
  assert.equal(doc.cover.brand, 'ELEVATION + SKILLMAP')
  assert.match(doc.cover.lede, /^Manifiesto Ético: Autonomía/)
  assert.deepEqual(doc.cover.facts.map(f => f.label), ['Versión', 'Fecha', 'Alcance'])
  assert.equal(plain(doc.cover.facts[0].value), '2.1 — Consolidado Operativo')
  assert.deepEqual(doc.cover.rest, [])
  assert.deepEqual(doc.chapters.map(c => c.tocLabel), [
    'Preámbulo', 'I · Principios Fundamentales', 'II · Arquitectura de Espacios y Flujo del Usuario', 'III · El Puente Profesional y el Consentimiento Granular',
    'IV · Gobernanza Humana y Límites de la Inteligencia Artificial', 'V · Privacidad, Seguridad y Ciclo de Vida de los Datos', 'VI · Protocolos de Cuidado y Situaciones de Riesgo',
    'VII · Programas Organizacionales (B2B2C) y Protección Laboral', 'VIII · Compromiso de Integridad Documental y Actualización', 'Anexo A'])
  assert.deepEqual(doc.chapters.map(c => c.kind), ['preamble', ...Array(8).fill('chapter'), 'annex'])
  assert.deepEqual(doc.chapters.map(c => c.numeral), [null, 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'A'])
  assert.equal(doc.chapters[2].id, 'ii-arquitectura-de-espacios-y-flujo-del-usuario')
  assert.equal(doc.chapters[1].title, 'Principios Fundamentales')
})

test('ES-458: el anexo tiene 4 autorizaciones (acordeón) y el Registro de Conformidad como cierre', () => {
  const annex = parseManifesto(real).chapters.at(-1)
  assert.equal(annex.pre, 'Anexo A:')
  assert.match(annex.title, /^Consentimiento Informado/)
  assert.equal(annex.items.length, 4)
  assert.match(annex.items[0].title, /^1\. Aceptación General del Servicio/)
  assert.match(annex.items[3].title, /^4\. Participación en Evaluación/)
  assert.equal(annex.register.title, 'Registro de Conformidad Digital')
  assert.equal(annex.blocks.length, 1) // la introducción
  const list = annex.register.blocks[0]
  assert.equal(list.k, 'ul')
  assert.equal(list.items.length, 4)
  assert.ok(list.items[0].some(p => p.t === 'blank'), 'línea para completar')
  assert.equal(list.items[1].filter(p => p.t === 'box').length, 2, 'dos casillas')
})

test('ES-458: la tabla de los cuatro espacios tiene cabecera y 4 filas (no es un párrafo)', () => {
  const chapter = parseManifesto(real).chapters[2]
  const table = chapter.blocks.find(b => b.k === 'table')
  assert.ok(table)
  assert.deepEqual(table.labels, ['Momento', 'Propósito', 'Naturaleza de los datos', 'Límite del sistema'])
  assert.equal(table.rows.length, 4)
  assert.ok(table.rows.every(row => row.length === 4))
  assert.equal(plain(table.rows[0][0]), '1. Elevation (La Brújula)')
  assert.equal(chapter.blocks[0].k, 'p') // el párrafo anterior a la tabla sigue siendo párrafo
})

test('ES-458: las 6 frases clave del texto real quedan marcadas y sin marcadores', () => {
  const found = []
  const walk = (blocks) => blocks.forEach(b => {
    const parts = b.k === 'p' || b.k === 'quote' ? [b.c] : b.k === 'ul' ? b.items : b.k === 'table' ? b.rows.flat() : []
    parts.forEach(inline => inline.forEach(p => { if (p.t === 'key') found.push(plain(p.c)) }))
  })
  const doc = parseManifesto(real)
  doc.chapters.forEach(c => { walk(c.blocks); c.items.forEach(i => walk(i.blocks)) })
  assert.equal(found.length, 6)
  assert.match(found[0], /^nunca diagnostica, no certifica capacidades/)
  assert.ok(found.includes('Un «sí» en el chat no activa transferencias'))
  assert.ok(found.includes('no vende datos personales'))
})

test('ES-458: ningún marcador se ve en ningún texto del documento real', () => {
  const texts = []
  const inl = (inline) => inline.forEach(p => { if (p.t === 'text') texts.push(p.v); else if (p.t === 'strong' || p.t === 'key') inl(p.c) })
  const walk = (blocks) => blocks.forEach(b => {
    if (b.k === 'p' || b.k === 'quote') inl(b.c)
    else if (b.k === 'ul') b.items.forEach(inl)
    else if (b.k === 'h3') texts.push(b.text)
    else if (b.k === 'table') { b.head.forEach(inl); b.rows.flat().forEach(inl) }
  })
  const doc = parseManifesto(real)
  walk(doc.cover.rest); doc.chapters.forEach(c => { texts.push(c.title); walk(c.blocks); c.items.forEach(i => { texts.push(i.title); walk(i.blocks) }); if (c.register) { texts.push(c.register.title); walk(c.register.blocks) } })
  const all = texts.join('\n')
  assert.doesNotMatch(all, /\*\*|==|^#|\n#|^\s*[>|]|\[ \]|____/m)
})

test('ES-458: texto sin marcas = párrafos como hoy (saltos simples conservados), sin portada ni índice', () => {
  const doc = parseManifesto('Primer párrafo\ncon salto simple.\n\nSegundo párrafo.\n\n\n  Tercero  ')
  assert.equal(doc.structured, false)
  assert.equal(doc.cover, null)
  assert.deepEqual(doc.chapters, [])
  assert.deepEqual(doc.blocks.map(b => b.k === 'p' ? plain(b.c) : null), ['Primer párrafo\ncon salto simple.', 'Segundo párrafo.', 'Tercero'])
})

test('ES-458: marcadores sin cerrar se eliminan, nunca se ven; HTML y enlaces quedan como texto', () => {
  assert.equal(plain(parseInline('hola **sin cerrar y ==tampoco')), 'hola sin cerrar y tampoco')
  assert.deepEqual(parseInline('<img src=x onerror=alert(1)> &amp; [a](http://x)'), [{ t: 'text', v: '<img src=x onerror=alert(1)> &amp; [a](http://x)' }])
  assert.equal(plain(parseInline('****')), '')
  assert.equal(plain(parseInline('==  ==')), '')
  const nested = parseInline('==frase con **negrita** dentro==')
  assert.equal(nested.length, 1)
  assert.equal(nested[0].t, 'key')
  assert.ok(nested[0].c.some(p => p.t === 'strong'))
  const doc = parseManifesto('## Uno\n\n#### Sub\n\n- **a** b\n>\n> cita\n> más\n\n| solo | una |\n\n| a | b |\n| c |\n')
  const chapter = doc.chapters[0]
  assert.deepEqual(chapter.blocks.map(b => b.k), ['h3', 'ul', 'quote', 'p', 'p'])
  assert.equal(plain(chapter.blocks[3].c), 'solo | una') // tabla sin cuerpo = párrafo
  assert.equal(plain(chapter.blocks[4].c), 'a | b\nc') // columnas desiguales = párrafo
})

test('ES-458: tabla con fila separadora y con barra final; los ids son únicos', () => {
  const doc = parseManifesto('## A\n\n| x | y |\n|---|:--:|\n| 1 | 2 |\n\n### Igual\n\n### Igual\n\n## A\n')
  const [first, second] = doc.chapters
  assert.deepEqual(first.blocks[0].labels, ['x', 'y'])
  assert.equal(first.blocks[0].rows.length, 1)
  const ids = [first.id, second.id, ...first.blocks.filter(b => b.k === 'h3').map(b => b.id)]
  assert.equal(new Set(ids).size, ids.length)
})

test('ES-458: texto con CRLF y portada con contenido extra', () => {
  const doc = parseManifesto('**MARCA**\r\n\r\n# Lede\r\n\r\nTexto suelto de portada.\r\n\r\n## Capítulo\r\n\r\nCuerpo')
  assert.equal(doc.cover.brand, 'MARCA')
  assert.equal(doc.cover.lede, 'Lede')
  assert.equal(doc.cover.rest.length, 1)
  assert.equal(doc.chapters[0].title, 'Capítulo')
  assert.equal(slugify('Preámbulo'), 'preambulo')
})

test('ES-458: texto vacío o solo marcadores no rompe', () => {
  assert.deepEqual(parseManifesto('').blocks, [])
  assert.equal(parseManifesto('##\n###\n-\n>').structured, false)
})
