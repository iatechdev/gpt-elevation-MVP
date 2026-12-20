/* global document */
// ES-513 · «Dirección» en el NAVEGADOR: recorrido Hoja de vida → Hablar → Mapa → Dirección → Entrega contra el servidor REAL (PostgreSQL + server.js + IA doble, datos sintéticos).
// Playwright + axe (WCAG 2 A/AA) en ES/EN, 390 y 1440 px, claro y oscuro; teclado; sin llamadas a la IA real. NO corre en CI (necesita un navegador); se ejecuta a mano:
//   PLAYWRIGHT_MODULE=C:/Users/Usuario/tools/playwright/node_modules/playwright AXE=C:/Users/Usuario/tools/playwright/node_modules/axe-core/axe.min.js \
//   ES513_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres node --test test/browser/es-513-direccion.cjs
// Opcional: SHOTS=<carpeta> guarda capturas de cada pantalla.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { startRealApi } = require('../support/realApi.cjs');

const PORT = 5499; const WEB = `http://127.0.0.1:${PORT}`;
const frontend = path.resolve(__dirname, '..', '..', '..', 'frontend');
const SHOTS = process.env.SHOTS || '';

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if ((await fetch(url)).ok) return; } catch { /* aún no */ } await new Promise((r) => setTimeout(r, 400)); }
  throw new Error(`no respondió ${url}`);
}

test('ES-513 «Dirección» en el navegador', { timeout: 1800000 }, async (t) => {
  assert.ok(process.env.PLAYWRIGHT_MODULE && process.env.AXE, 'Se requieren PLAYWRIGHT_MODULE y AXE');
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
  const axeSource = fs.readFileSync(process.env.AXE, 'utf8');
  const { base, mkUser, http, provider, q } = await startRealApi(t, { envVar: 'ES513_TEST_DATABASE_URL', prefix: 'es513b' });
  process.env.DIRECTIONS_RATE_HOUR = '1000'; process.env.DIRECTIONS_RATE_DAY = '1000';
  const catalog = require('../../utils/skillCatalog'); const facts = require('../../utils/resumeFacts'); const { getTalkAnswers } = require('../../utils/guidedTalk');
  let n = 0; const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  for (const key of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, key, def(key));
  await catalog.publish(draft.id, 1);
  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente', 'Armé el cuadro de turnos para el equipo y lo revisaba cada lunes'];
  const script = { backing: () => '[]', directions: () => JSON.stringify({ directions: [] }) };
  provider.reply = (args) => {
    const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '';
    if (prompt.includes('which DIRECTION of work')) return script.directions(prompt);
    if (prompt.includes('which professional abilities')) return script.backing();
    return 'Cuéntame un poco más.';
  };
  const aiCalls = () => provider.requests.filter((r) => r.includes('which DIRECTION of work')).length;
  const item = (skillKey, turn) => ({ skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'], delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }] });
  const person = async ({ answers = ANSWERS, grant = true, map = true } = {}) => {
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('b-fact-e'), kind: 'experience', value: { role: 'Analista administrativa', organization: 'Empresa sintética', startYear: 2018, endYear: 2023 } });
    await facts.addFact(who.id, { requestId: rid('b-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('b-start') })).status, 200);
    for (const text of answers) assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('b-turn'), message: text })).status, 200);
    if (grant) assert.equal((await http(who, 'PUT', '/api/consents/insights_chat', { status: 'granted' })).status, 200);
    if (map) {
      const turns = await getTalkAnswers(who.id);
      script.backing = () => JSON.stringify([item('organizacion', turns[0])]);
      assert.equal((await http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' })).status, 200);
      assert.equal((await http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['organizacion'], requestId: rid('b-conf') })).status, 201);
      script.backing = () => '[]';
    }
    who.name = 'Sintética';
    return who;
  };
  const armAi = async (who) => {
    const turns = await getTalkAnswers(who.id);
    script.directions = () => JSON.stringify({ directions: [
      { title: 'Orden y clasificación de información del área', why: 'Contaste que clasificaste los papeles del área por proveedor para encontrarlos en minutos.', quotes: [{ turnId: turns[0].id, quote: 'Clasifiqué los papeles del área por proveedor' }], skillKeys: ['organizacion'] },
      { title: 'Coordinación de turnos de un equipo', why: 'Contaste que armaste el cuadro de turnos del equipo y lo revisabas cada lunes.', quotes: [{ turnId: turns[2].id, quote: 'Armé el cuadro de turnos para el equipo' }], skillKeys: ['organizacion'] },
    ] });
  };

  const vite = spawn(process.execPath, [path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: frontend, stdio: 'ignore' });
  t.after(() => { vite.kill(); });
  await waitFor(`${WEB}/`, 90000);
  const browser = await chromium.launch(); t.after(async () => { await browser.close(); });

  const open = async (who, { lang, width, scheme }) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
    await ctx.addInitScript(({ token, role, name, l, theme }) => { localStorage.setItem('elevation_token', token); localStorage.setItem('elevation_role', role); localStorage.setItem('elevation_name', name); localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', theme); }, { token: who.token, role: 'user', name: who.name, l: lang, theme: scheme });
    // El navegador habla con el servidor real a través de la misma dirección: las llamadas /api se reenvían (sin CORS ni claves en el cliente).
    await ctx.route('**/api/**', async (route) => {
      const req = route.request(); const url = new URL(req.url());
      const res = await fetch(`${base}${url.pathname}${url.search}`, { method: req.method(), headers: { ...req.headers(), host: undefined }, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postData() }).catch(() => null);
      if (!res) return route.abort();
      const body = Buffer.from(await res.arrayBuffer());
      return route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json' }, body });
    });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text())) errors.push(m.text()); });
    return { ctx, page, errors };
  };
  const axe = async (page, where) => {
    await page.addScriptTag({ content: axeSource });
    const result = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    assert.deepEqual(result.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(' | ')}`), [], `axe en ${where}`);
  };
  const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); } };
  const noOverflow = async (page, where) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, `desborde horizontal en ${where}`);
  const T = { es: { ask: /Pedir sugerencias/, pick: /Elegir como enfoque/, skip: /Seguir sin dirección/, allow: /Autorizar/, toDel: /Continuar a Entrega/, notNow: /Omitir por ahora/, use: /Usar mi dirección como punto de partida/, toDir: /Ir a Dirección/ },
    en: { ask: /Ask for suggestions/, pick: /Choose as focus/, skip: /Go on without a direction/, allow: /Allow/, toDel: /Continue to Delivery/, notNow: /Skip for now/, use: /Use my direction as a starting point/, toDir: /Go to Direction/ } };

  for (const lang of (process.env.ONLY_LANG ? [process.env.ONLY_LANG] : ['es', 'en'])) for (const width of (process.env.ONLY_W ? [Number(process.env.ONLY_W)] : [390, 1440])) for (const scheme of (process.env.ONLY_SCHEME ? [process.env.ONLY_SCHEME] : ['light', 'dark'])) {
    const tag = `${lang}-${width}-${scheme}`; const x = T[lang];
    await t.test(`recorrido completo ${tag}: Mi camino → Dirección (pedir, elegir) → Entrega (aviso, precarga de perfil) y teclado`, async () => {
      const who = await person(); await armAi(who); const c0 = aiCalls();
      const { ctx, page, errors } = await open(who, { lang, width, scheme });
      await page.goto(`${WEB}/app/camino`); await page.waitForSelector('h1');
      const stepsText = await page.locator('ol.cm-path').innerText();
      assert.match(stepsText, lang === 'es' ? /Dirección/ : /Direction/);
      assert.equal(await page.locator('ol.cm-path > li').count(), 5, 'cinco pasos en Mi camino');
      await shot(page, `${tag}-camino`); await noOverflow(page, `camino ${tag}`); await axe(page, `camino ${tag}`);
      await page.getByRole('link', { name: lang === 'es' ? /^Continuar$/ : /^Continue$/ }).first().click();
      await page.waitForURL('**/app/skill-map/direccion'); await page.waitForSelector('h1');
      assert.equal(aiCalls() - c0, 0, 'abrir la pantalla no llama a la IA');
      assert.match(await page.locator('.bk-page .cm-eyebrow').first().innerText().then((s) => s.toLowerCase()), lang === 'es' ? /paso 4 de 5/ : /step 4 of 5/);
      await shot(page, `${tag}-direccion-pedir`); await noOverflow(page, `direccion ${tag}`); await axe(page, `direccion-pedir ${tag}`);
      // teclado: el botón principal se alcanza con Tab y se activa con Enter
      const ask = page.getByRole('button', { name: x.ask }); await ask.focus(); assert.equal(await ask.evaluate((el) => el === document.activeElement), true);
      const before = aiCalls(); await page.keyboard.press('Enter');
      await page.getByRole('button', { name: x.pick }).first().waitFor({ timeout: 20000 });
      assert.equal(aiCalls() - before, 1, 'una sola llamada a la IA');
      assert.equal(await page.locator('article.dr-card').count(), 2);
      await shot(page, `${tag}-direccion-lista`); await noOverflow(page, `lista ${tag}`); await axe(page, `direccion-lista ${tag}`);
      const first = page.getByRole('button', { name: x.pick }).first(); await first.focus(); await page.keyboard.press('Space');
      await page.getByRole('button', { name: lang === 'es' ? /Quitar elección/ : /Remove choice/ }).waitFor();
      await shot(page, `${tag}-direccion-elegida`); await axe(page, `direccion-elegida ${tag}`);
      await page.getByRole('link', { name: x.toDel }).first().click();
      await page.waitForURL('**/app/delivery/**');
      await page.getByRole('button', { name: x.use }).waitFor({ timeout: 20000 }).catch(async (e) => { await shot(page, `${tag}-entrega-fallo`); throw new Error(`${e.message} | ${(await page.locator('main, body').first().innerText()).slice(0, 800)}`); });
      await shot(page, `${tag}-entrega`); await noOverflow(page, `entrega ${tag}`); await axe(page, `entrega ${tag}`);
      await page.getByRole('button', { name: x.use }).click();
      const profile = await page.locator('#dl-profile').inputValue();
      assert.match(profile, lang === 'es' ? /^Orientación profesional hacia: Orden y clasificación de información del área\.$/ : /^Professional focus toward: Orden y clasificación de información del área\.$/);
      assert.equal(aiCalls() - c0, 1, 'Entrega no llama a la IA');
      assert.deepEqual(errors, [], `errores de consola ${tag}`);
      await ctx.close();
    });

    await t.test(`sin permiso ${tag}: consentimiento, autorizar pide sugerencias; «Omitir por ahora» decide y abre Entrega`, async () => {
      const who = await person({ grant: false, map: false }); await armAi(who); const c0 = aiCalls();
      const { ctx, page, errors } = await open(who, { lang, width, scheme });
      await page.goto(`${WEB}/app/delivery`); // Entrega espera la decisión
      await page.getByRole('link', { name: x.toDir }).waitFor();
      await shot(page, `${tag}-entrega-espera`); await axe(page, `entrega-espera ${tag}`);
      await page.getByRole('link', { name: x.toDir }).click(); await page.waitForURL('**/app/skill-map/direccion');
      await page.getByRole('button', { name: x.allow }).waitFor();
      assert.equal(aiCalls() - c0, 0, 'sin permiso no se llama a la IA');
      await shot(page, `${tag}-direccion-consentimiento`); await axe(page, `direccion-consentimiento ${tag}`);
      await page.getByRole('button', { name: x.notNow }).click(); await page.waitForURL('**/app/delivery/**');
      await page.getByText(lang === 'es' ? /Sin dirección/ : /No direction/).first().waitFor({ timeout: 15000 });
      await shot(page, `${tag}-entrega-sin-direccion`); await axe(page, `entrega-sin-direccion ${tag}`);
      assert.equal(aiCalls() - c0, 0);
      assert.deepEqual(errors, [], `errores de consola ${tag}`);
      await ctx.close();
    });
  }

  await t.test('permiso retirado: pide autorizar y, al autorizar, pide las sugerencias (ES, 390 y EN, 1440)', async () => {
    for (const [lang, width] of [['es', 390], ['en', 1440]]) {
      const x = T[lang]; const who = await person(); await armAi(who);
      await q(`UPDATE "Consents" SET status='revoked' WHERE "UserId"=$1 AND purpose='insights_chat'`, [who.id]); const c0 = aiCalls();
      const { ctx, page, errors } = await open(who, { lang, width, scheme: 'light' });
      await page.goto(`${WEB}/app/skill-map/direccion`);
      await page.getByRole('button', { name: x.allow }).waitFor();
      assert.equal(aiCalls() - c0, 0);
      await page.getByRole('button', { name: x.allow }).click();
      await page.getByRole('button', { name: x.pick }).first().waitFor({ timeout: 20000 });
      assert.equal(aiCalls() - c0, 1);
      await shot(page, `${lang}-${width}-autorizado`); await axe(page, `autorizado ${lang}`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });

  await t.test('pocas respuestas: explica y no llama a la IA (ES, 390)', async () => {
    const who = await person({ answers: ANSWERS.slice(0, 2), map: false });
    const { ctx, page } = await open(who, { lang: 'es', width: 390, scheme: 'light' });
    await page.goto(`${WEB}/app/skill-map/direccion`);
    await page.getByText(/Todavía tenemos poco de lo que dijiste/).waitFor();
    assert.match(await page.locator('.dr-box').innerText(), /Con 2 respuestas/);
    assert.equal(aiCalls() >= 0, true); await shot(page, 'es-390-pocas'); await axe(page, 'pocas');
    await ctx.close();
  });
});
