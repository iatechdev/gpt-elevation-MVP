// ES-542 M4 · un resumen cuyo texto lleva espacio antes de la puntuación también se reemplaza en el historial que va al proveedor.
// Sin base ni IA: solo la función pura.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { extractSummary, supersedeSummary } = require('../utils/talkSummary');

const MARK = '[summary superseded by the person\'s own correction — see the SUMMARY CORRECTIONS block]';

test('M4: el resumen con espacio antes de la puntuación se reemplaza aunque el texto guardado ya no lo tenga', () => {
  const { text, summary } = extractSummary('Entiendo: ⟦lideraste el cierre del mes , con tres personas .⟧ ¿Es así?');
  assert.ok(summary);
  const out = supersedeSummary(text, summary);
  assert.ok(out.includes(MARK), out);
  assert.ok(!out.includes('lideraste'), out);
  assert.ok(out.endsWith('¿Es así?'), out);
});

test('M4: sin espacios raros sigue funcionando y sin coincidencia no toca el texto', () => {
  const { text, summary } = extractSummary('Entiendo: ⟦lideraste el cierre del mes.⟧ ¿Es así?');
  assert.ok(supersedeSummary(text, summary).includes(MARK));
  assert.equal(supersedeSummary('otro texto', summary), 'otro texto');
  assert.equal(supersedeSummary('texto', null), 'texto');
});
