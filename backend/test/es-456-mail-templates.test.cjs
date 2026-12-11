// ES-456 · Los dos correos con el diseño aprobado (ES-455): ES/EN, HTML y texto plano, sin seguimiento y con todo valor escapado. Sin red.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { passwordResetMessage, invitationMessage } = require('../utils/mailer');
const { IMAGE_PATH } = require('../utils/mailTemplates');
const { mountFrontend } = require('../utils/frontendStatic');

const SITE = 'https://app.example.test';
const INVITE = `${SITE}/accept-invitation#token=TOKEN_abc123_-XYZ`;
const RESET = `${SITE}/reset-password#token=TOKEN_abc123_-XYZ`;
const all = () => ['es', 'en'].flatMap((locale) => [
  { kind: 'invitation', locale, link: INVITE, ...invitationMessage({ link: INVITE, locale, hours: 72 }) },
  { kind: 'passwordReset', locale, link: RESET, ...passwordResetMessage({ link: RESET, locale, minutes: 30 }) },
]);
const matches = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

test('ES-456: asunto, vista previa, botón, vencimiento y aviso de seguridad en ES y EN, en HTML y en texto plano', () => {
  const expected = {
    'invitation/es': ['Tu camino empieza con algo que ya hiciste', 'Te invitaron a Elevation. Crea tu cuenta y cuenta tu primera situación real.', 'Crear mi cuenta', 'El enlace sirve una sola vez y vence en 72 horas.', 'no se crea ninguna cuenta'],
    'invitation/en': ['Your path starts with something you already did', 'You have been invited to Elevation. Create your account and tell your first real situation.', 'Create my account', 'The link works once and expires in 72 hours.', 'no account is created'],
    'passwordReset/es': ['Crea tu contraseña nueva y vuelve a tu mapa', 'El enlace sirve una sola vez y vence en 30 minutos.', 'Crear contraseña nueva', 'El enlace sirve una sola vez y vence en 30 minutos.', 'tu contraseña actual no cambia'],
    'passwordReset/en': ['Create your new password and get back to your map', 'The link works once and expires in 30 minutes.', 'Create new password', 'The link works once and expires in 30 minutes.', 'your current password does not change'],
  };
  for (const mail of all()) {
    const key = `${mail.kind}/${mail.locale}`;
    const [subject, preview, button, note, safety] = expected[key];
    assert.equal(mail.subject, subject, key);
    assert.match(mail.html, new RegExp(`<html lang="${mail.locale}">`), key);
    assert.ok(mail.html.includes(`opacity:0">${preview}</div>`), `${key}: vista previa`);
    assert.ok(mail.html.includes(`>${button} &rarr;</a>`), `${key}: botón`);
    for (const part of [mail.html, mail.text]) { assert.ok(part.includes(note), `${key}: ${note}`); assert.ok(part.includes(safety), `${key}: ${safety}`); }
    assert.ok(mail.text.includes(`${button}:\n${mail.link}\n`), `${key}: enlace en el texto`);
    assert.doesNotMatch(mail.html + mail.text, /\{\w+\}\s|\{(hours|minutes|link)\}|undefined/, key);
    // la línea de 18+ solo va en la invitación
    assert.equal(/mayores de 18|18 or older/.test(mail.text), mail.kind === 'invitation', key);
  }
});

test('ES-456: sin seguimiento: el único recurso externo es la imagen fija del propio sitio y los únicos enlaces son la acción, el aviso y los términos', () => {
  for (const mail of all()) {
    const key = `${mail.kind}/${mail.locale}`;
    assert.deepEqual(matches(mail.html, /<img[^>]*src="([^"]*)"/g), [SITE + IMAGE_PATH], key);
    assert.deepEqual(matches(mail.html, /href="([^"]*)"/g), [mail.link, mail.link, `${SITE}/privacidad`, `${SITE}/terminos`], key);
    assert.doesNotMatch(mail.html, /<script|<link|<iframe|url\(|data:|@import/i, key);
    assert.equal(new URL(mail.link).search, '', 'el token va en el fragmento');
    assert.doesNotMatch(SITE + IMAGE_PATH, /[?#]/);
  }
});

test('ES-456: todo valor insertado en el HTML va escapado', () => {
  const link = `${SITE}/reset-password#token="><script>alert(1)</script>&x='`;
  const { html } = passwordResetMessage({ link, locale: 'es', minutes: '<b>30</b>' });
  assert.doesNotMatch(html, /<script>|<b>30/);
  assert.ok(html.includes('href="https://app.example.test/reset-password#token=&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&amp;x=&#39;"'));
  assert.ok(html.includes('&lt;b&gt;30&lt;/b&gt;'));
});

test('ES-456: la imagen existe en el sitio, pesa poco y se sirve permitiendo que la pida un cliente de correo (otro origen); el resto no cambia', async (t) => {
  const source = path.join(__dirname, '..', '..', 'frontend', 'public', IMAGE_PATH);
  assert.ok(fs.statSync(source).size < 60 * 1024);
  const dist = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'es456-'));
  fs.mkdirSync(path.join(dist, 'correo'));
  fs.copyFileSync(source, path.join(dist, IMAGE_PATH));
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html>');
  const app = express();
  app.use(require('helmet')());
  mountFrontend(app, dist);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.close(); server.closeAllConnections?.(); fs.rmSync(dist, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const image = await fetch(base + IMAGE_PATH);
  assert.equal(image.status, 200); assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal(image.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.equal((await fetch(base + '/index.html')).headers.get('cross-origin-resource-policy'), 'same-origin');
});
