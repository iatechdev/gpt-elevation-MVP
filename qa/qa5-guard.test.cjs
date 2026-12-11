// [QA-Claude] Pruebas de la guarda de destinos. Todo lo que intenta abrir red usa nombres .test o direcciones de documentación (QA-Claude-4): si la guarda fallara,
// no llegaría nada a un servidor real. Los dominios del piloto solo aparecen como VALOR de variables, en procesos que no hacen ninguna petición. Uso: node --test qa/qa5-guard.test.cjs
const { test } = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path'); const { spawnSync } = require('child_process')
const DIR = __dirname; const GUARD = JSON.stringify(path.join(DIR, 'qa5-guard.cjs'))
const SOLO_LECTURA = ['qa5-es40-pasiva-a.cjs', 'qa5-es40-pasiva-b.cjs', 'qa5-es40-pasiva-c.cjs', 'qa5-staging-ro.cjs']
const scripts = fs.readdirSync(DIR).filter((f) => /^qa5-.*\.(cjs|mjs)$/.test(f) && !/^qa5-guard/.test(f))
const code = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('//') && !l.startsWith('#!') && !/^['"]use strict/.test(l))
const BASE_ENV = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot }
const run = (body, env = {}) => spawnSync(process.execPath, ['-e', body], { env: { ...BASE_ENV, ...env }, encoding: 'utf8', timeout: 90000 })
const local = `require(${GUARD}).local();`

test('todo script qa5 carga la guarda como PRIMERA línea de código', () => {
  assert.ok(scripts.length > 100, 'se esperaban los scripts de qa/')
  const sin = scripts.filter((f) => { const first = code(f)[0] || ''; return f.endsWith('.mjs') ? !first.startsWith("import './qa5-guard-local.cjs'") : !/^require\('\.\/qa5-guard\.cjs'\)\.(local\(\)|readOnly\(\[)/.test(first) })
  assert.deepEqual(sin, [])
})
test('el modo de solo lectura lo usan únicamente los scripts de la lista', () => {
  assert.deepEqual(scripts.filter((f) => /qa5-guard\.cjs'\)\.readOnly\(/.test(code(f)[0] || '')).sort(), [...SOLO_LECTURA].sort())
})
test('ningún script que escribe nombra el entorno del piloto, y ningún .sh nombra una URL remota', () => {
  assert.deepEqual(scripts.filter((f) => !SOLO_LECTURA.includes(f) && /elevation-ia\.com|up\.railway\.app|backend-staging-/.test(fs.readFileSync(path.join(DIR, f), 'utf8'))), [])
  const remoto = /https?:\/\/(?!(127\.0\.0\.1|localhost|\[::1\]))[A-Za-z0-9[]/
  assert.deepEqual(fs.readdirSync(DIR).filter((f) => /^qa5-.*\.sh$/.test(f) && remoto.test(fs.readFileSync(path.join(DIR, f), 'utf8'))), [])
})
const REMOTOS = ['https://app.elevation-ia.com', 'https://elevation-ia.com', 'https://backend-staging-e3a6.up.railway.app', 'https://cualquier-cosa.up.railway.app', 'http://192.0.2.10:8080', 'https://localhost.evil.example.com', 'https://127.0.0.1.nip.io']
test('local(): una variable con destino remoto sale con código 2 antes de ejecutar nada', () => {
  for (const url of REMOTOS) for (const name of ['API', 'BASE', 'STG', 'CUALQUIER_NOMBRE']) { const r = run(local + 'console.log("NO")', { [name]: url }); assert.equal(r.status, 2, name + ' ' + url + ' ' + r.stderr); assert.ok(!r.stdout.includes('NO')) }
  const db = run(local + 'console.log("NO")', { DATABASE_URL: 'postgres://u:p@db.example.com:5432/x' }); assert.equal(db.status, 2); assert.ok(!db.stderr.includes(':p@'), 'el mensaje no repite credenciales')
})
test('local(): una conexión remota escrita en el código se corta (fetch, http, https, tls, net)', () => {
  for (const body of [`fetch('https://qa-piloto.test/api/health').catch(()=>{})`, `require('https').request('https://qa-staging.test/api/register',{method:'POST'}).on('error',()=>{}).end()`, `require('http').get('http://qa-piloto.test/').on('error',()=>{})`, `require('tls').connect({host:'qa-piloto.test',port:443}).on('error',()=>{})`, `require('net').connect(5432,'192.0.2.10').on('error',()=>{})`]) { const r = run(local + body + ';setTimeout(()=>console.log("SIGUIO"),1500)'); assert.equal(r.status, 2, body + ' → ' + r.status + ' ' + r.stderr); assert.match(r.stderr, /GUARDA qa5/) }
})
test('local(): el bucle local funciona (variables y conexiones)', () => {
  const r = run(local + `const s=require('http').createServer((q,w)=>w.end('ok')).listen(0,'127.0.0.1',async()=>{const p=s.address().port;const a=await (await fetch('http://127.0.0.1:'+p)).text();const b=await (await fetch('http://localhost:'+p).catch(()=>fetch('http://127.0.0.1:'+p))).text();require('http').get({host:'127.0.0.1',port:p},(x)=>{x.resume();x.on('end',()=>{console.log(a+b);s.close();s.closeAllConnections()})})})`, { API: 'http://127.0.0.1:8410', DATABASE_URL: 'postgres://u:p@localhost:54361/x', APP_BASE_URL: 'https://app.example.invalid' })
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /okok/)
})
test('readOnly(): POST, PUT, PATCH y DELETE a un host permitido, y cualquier acceso a otro host, salen con código 2', () => {
  const ro = `require(${GUARD}).readOnly(['qa-piloto.test']);`
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) for (const body of [`fetch('https://qa-piloto.test/api/x',{method:'${m}'}).catch(()=>{})`, `require('https').request('https://qa-piloto.test/api/x',{method:'${m}'}).on('error',()=>{}).end()`, `require('https').request({hostname:'qa-piloto.test',path:'/api/x',method:'${m}'}).on('error',()=>{}).end()`]) { const r = run(ro + body + ';setTimeout(()=>console.log("SIGUIO"),1500)'); assert.equal(r.status, 2, m + ' ' + body + ' ' + r.stderr) }
  assert.equal(run(ro + `fetch('https://qa-staging.test/api/health').catch(()=>{});setTimeout(()=>{},1500)`).status, 2)
  assert.equal(run(`require(${GUARD}).readOnly([])`).status, 2)
})
test('E408-2 · readOnly(): el método se mira en lo que Node va a enviar (http.get con method, ClientRequest, URL pisada por options, HTTP/2, WebSocket)', () => {
  const ro = `require(${GUARD}).readOnly(['qa-guarda.test']);`
  for (const body of [
    `require('http').get('http://qa-guarda.test/x',{method:'POST'}).on('error',()=>{})`,
    `const h=require('http');const q=new h.ClientRequest({host:'qa-guarda.test',method:'POST',path:'/x'});q.on('error',()=>{});q.end()`,
    `require('https').request('https://127.0.0.1:1/x',{hostname:'qa-guarda.test',method:'POST'}).on('error',()=>{}).end()`,
    `const q=require('https').request({host:'qa-guarda.test',method:'DELETE'});q.on('error',()=>{});q.end()`,
    `require('http2').connect('https://qa-guarda.test').on('error',()=>{})`,
    `new WebSocket('wss://qa-guarda.test/x')`,
  ]) { const r = run(ro + body + ';setTimeout(()=>console.log("SIGUIO"),1500)'); assert.equal(r.status, 2, body + ' → ' + r.status + ' ' + r.stdout + r.stderr); assert.match(r.stderr, /GUARDA qa5/) }
  // Control: GET y HEAD al host permitido no los corta la guarda (el nombre no existe, así que falla la resolución, no la guarda)
  const okro = run(ro + `for(const method of ['GET','HEAD','OPTIONS'])require('http').request({host:'qa-guarda.test',method}).on('error',()=>{}).end();setTimeout(()=>console.log('SIGUIO'),1500)`); assert.equal(okro.status, 0, okro.stderr); assert.match(okro.stdout, /SIGUIO/)
})
test('E408-3 · un hilo (worker_threads) no puede crearse bajo la guarda, ni con require ni con importación ESM', () => {
  for (const mode of ['local()', "readOnly(['qa-guarda.test'])"]) {
    const a = run(`require(${GUARD}).${mode};const {Worker}=require('worker_threads');new Worker('1',{eval:true});console.log('SIGUIO')`); assert.equal(a.status, 2, a.stdout + a.stderr)
    const b = run(`require(${GUARD}).${mode};import('node:worker_threads').then(({Worker})=>{new Worker('1',{eval:true});console.log('SIGUIO')})`); assert.equal(b.status, 2, b.stdout + b.stderr)
  }
})
test('E408-1 (si hay Playwright) · Firefox y WebKit se rechazan antes de arrancar, en los dos modos', { skip: !process.env.PLAYWRIGHT_MODULE }, () => {
  const pw = JSON.stringify(process.env.PLAYWRIGHT_MODULE)
  for (const mode of ['local()', "readOnly(['qa-guarda.test'])"]) for (const engine of ['firefox', 'webkit']) for (const call of ['launch()', "launchPersistentContext('x')", "connect('ws://127.0.0.1:1')"]) {
    const r = run(`require(${GUARD}).${mode};const p=require(${pw});p.${engine}.${call};console.log('SIGUIO')`); assert.equal(r.status, 2, mode + engine + call + ' ' + r.stdout + r.stderr); assert.match(r.stderr, new RegExp(engine))
  }
})
test('navegador (si hay Playwright): Chromium no llega al piloto en modo local y en modo lectura no envía POST', { skip: !process.env.PLAYWRIGHT_MODULE }, () => {
  const pw = JSON.stringify(process.env.PLAYWRIGHT_MODULE); const env = { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || '', LOCALAPPDATA: process.env.LOCALAPPDATA, TEMP: process.env.TEMP, USERPROFILE: process.env.USERPROFILE }
  const a = run(local + `(async()=>{const {chromium}=require(${pw});const b=await chromium.launch();const p=await b.newPage();let r='LLEGO';try{await p.goto('https://qa-piloto.test/',{timeout:10000})}catch(e){r=String(e.message).split('\\n')[0]}console.log(r);await b.close()})()`, env)
  assert.equal(a.status, 0, a.stderr); assert.match(a.stdout, /ERR_NAME_NOT_RESOLVED/)
  const b = run(local + `(async()=>{const s=require('http').createServer((q,w)=>w.end('<h1>local-ok</h1>')).listen(0,'127.0.0.1',async()=>{const {chromium}=require(${pw});const br=await chromium.launch();const p=await br.newPage();await p.goto('http://127.0.0.1:'+s.address().port);console.log(await p.textContent('h1'));await br.close();s.close();s.closeAllConnections()})})()`, env)
  assert.equal(b.status, 0, b.stderr); assert.match(b.stdout, /local-ok/)
  // Modo lectura: el host «permitido» es un nombre .test que no existe, para que ni un fallo de la guarda pueda enviar nada a un servidor real.
  const c = run(`require(${GUARD}).readOnly(['qa-guarda.test']);(async()=>{const {chromium}=require(${pw});const br=await chromium.launch();const ctx=await br.newContext();const p=await ctx.newPage();const fallos=[];p.on('requestfailed',(q)=>fallos.push(q.method()+' '+q.failure().errorText));await p.setContent('x');for(const m of ['POST','GET'])await p.evaluate((m)=>fetch('https://qa-guarda.test/x',{method:m,mode:'no-cors'}).catch(()=>{}),m);console.log(JSON.stringify(fallos));await br.close()})()`, env)
  assert.equal(c.status, 0, c.stderr); assert.match(c.stdout, /POST net::ERR_BLOCKED_BY_CLIENT/); assert.doesNotMatch(c.stdout, /GET net::ERR_BLOCKED_BY_CLIENT/)
  const d = run(`require(${GUARD}).readOnly(['qa-guarda.test']);(async()=>{const {chromium}=require(${pw});const br=await chromium.launch();const p=await br.newPage();await p.setContent('x');console.log(await p.evaluate(()=>new Promise((ok)=>{const w=new WebSocket('wss://qa-guarda.test/x');w.onclose=(e)=>ok('cerrado '+e.code);setTimeout(()=>ok('sin cierre'),8000)})));await br.close()})()`, env)
  assert.equal(d.status, 0, d.stderr); assert.match(d.stdout, /cerrado 4001/) // 4001 es el cierre de la guarda; un nombre que no resuelve daría 1006
})
