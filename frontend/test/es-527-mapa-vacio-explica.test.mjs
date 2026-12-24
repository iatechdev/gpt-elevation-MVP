// ES-527: el anuncio de «Hablar» y el Mapa vacío explican qué falta (Armar: permiso, propuestas, confirmar) y llevan a «Armar», también sin presupuesto. Textos ES/EN; sin layout nuevo.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mapCopy } from '../src/skill-map/screen/mapCopy.ts'
import { talkCopy } from '../src/camino/talk/talkCopy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('Mapa vacío: dice que falta armarlo, ofrece «Armar» como acción principal y conserva «Contar una experiencia»', () => {
  for (const lang of ['es', 'en']) {
    const c = mapCopy[lang]
    assert.match(c.allNoneBody, lang === 'es' ? /permiso.*IA propone.*decides|límite de análisis/s : /permission.*AI proposes.*decide|analysis limit/s)
    assert.ok(c.allNoneGo.length > 3 && c.allNoneTell.length > 3 && c.allNoneGo !== c.allNoneTell)
  }
  const screen = read('../src/skill-map/screen/MapScreen.tsx')
  assert.match(screen, /to=\{MAP_ROUTES\.build\}>\{c\.allNoneGo\}/); assert.match(screen, /to=\{MAP_ROUTES\.tell\}>\{c\.allNoneTell\}/)
  assert.match(read('../src/skill-map/screen/mapRoutes.ts'), /build: MAP_BUILD_ROUTE/)
})

test('el anuncio «ya tenemos suficiente» dice qué sigue (permiso, propuestas, confirmar) y Armar sin presupuesto dice que lo confirmado sigue guardado', () => {
  for (const lang of ['es', 'en']) {
    assert.match(talkCopy[lang].readyBody, lang === 'es' ? /permiso.*IA propone.*decides/s : /permission.*AI proposes.*decide/s)
  }
  const armar = read('../src/skill-map/armar/armarCopy.ts')
  assert.match(armar, /siguen guardados, y podrás volver/); assert.match(armar, /stays saved, and you can try again later/)
})

test('HU-03: con al menos una habilidad confirmada el Mapa lleva la etiqueta «En construcción» / «In progress»; sin ninguna no', () => {
  assert.equal(mapCopy.es.building, 'En construcción'); assert.equal(mapCopy.en.building, 'In progress')
  assert.ok(mapCopy.es.buildingNote && mapCopy.en.buildingNote)
  assert.match(read('../src/skill-map/screen/MapScreen.tsx'), /backed\.length > 0 && <p className="cm-muted"><span className="cm-chip cm-chip--now">\{c\.building\}/)
})
