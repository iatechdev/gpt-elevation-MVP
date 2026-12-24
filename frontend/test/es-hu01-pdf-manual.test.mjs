// HU-01 (PRD v2): si falla el análisis del PDF o el archivo no sirve, el botón PRINCIPAL es «Completar perfil manualmente» (ES/EN); el tipo y el tamaño se validan antes de enviar.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
const starter = read('../src/context/resume/ResumeStarter.tsx'), copy = read('../src/context/resume/resumeCopy.ts'), api = read('../src/context/resume/resumeApi.ts')
test('HU-01: en el error, «Completar perfil manualmente» es el botón principal y reintentar/otro archivo el secundario', () => {
  const block = starter.slice(starter.indexOf("{stage === 'error' &&"), starter.indexOf("{stage === 'done'"))
  assert.match(block, /className="elv-btn elv-btn-primary" onClick=\{\(\) => \{ reset\(\); onManual\(\) \}\}>\{t\('resume_err_hand'\)\}/)
  assert.equal((block.match(/elv-btn-primary/g) || []).length, 1, 'un solo botón principal')
  assert.match(copy, /resume_err_hand: 'Completar perfil manualmente'/); assert.match(copy, /resume_err_hand: 'Complete profile manually'/)
})
test('HU-01: tipo y tamaño se validan en el navegador antes de enviar nada', () => {
  assert.match(api, /if \(!\/\\\.pdf\$\/i\.test\(file\.name\)[^\n]*return 'not_pdf'/); assert.match(api, /file\.size > MAX_RESUME_BYTES\) return 'too_large'/)
  assert.match(starter, /const problem = checkFile\(chosen\)[\s\S]*setStage\('error'\); return/)
})
