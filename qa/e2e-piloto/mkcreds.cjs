// Genera credenciales sintéticas en un archivo LOCAL fuera del repo (nunca se imprimen).
const fs = require('fs'), c = require('crypto'); const out = process.argv[2]
const pw = () => 'Qa!' + c.randomBytes(9).toString('base64url') + 'x7'
const d = new Date().toISOString().slice(0, 10)
const mk = (k) => ({ email: `qa-e2e-${d}-${k}@example.test`, password: pw(), name: 'QA Sintetica ' + k.toUpperCase() })
fs.writeFileSync(out, JSON.stringify({ a: mk('a'), b: mk('b'), l: mk('l') }, null, 1)); console.log('creado', out)
