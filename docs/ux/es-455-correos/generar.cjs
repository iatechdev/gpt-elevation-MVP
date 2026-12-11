// ES-455 · Diseño de los correos de Elevation (maqueta, no es código de la app). Genera en salida/: HTML y texto plano de cada correo (ES/EN) y vista.html.
const fs = require('fs'); process.chdir(__dirname)
const IMG = 'data:image/jpeg;base64,' + fs.readFileSync('amanecer.jpg').toString('base64')
const VALORES = { hours: 72, minutes: 30 } // valores por defecto de la aplicación; en el envío real salen del servidor

const COPY = {
  invitacion: {
    nombre: { es: 'Invitación', en: 'Invitation' },
    es: {
      asunto: 'Tu camino empieza con algo que ya hiciste', otros: ['Te invitaron a Elevation: reconoce tu camino', '¿Qué sabes hacer? Empieza por contarlo'],
      vista: 'Te invitaron a Elevation. Crea tu cuenta y cuenta tu primera situación real.',
      antetitulo: 'Te invitaron a Elevation', titulo: 'Tu camino empieza con algo que ya hiciste',
      cuerpo: 'Un problema que resolviste. Un equipo que coordinaste. Un cliente que escuchaste. Cuéntalo en Elevation y mira qué capacidades aparecen ahí.',
      pasos: [['Cuenta una situación real', 'Con tus palabras. No tiene que ser extraordinaria.'], ['Revisa lo que aparece', 'La IA sugiere capacidades. Tú decides si las respaldas.'], ['Mira crecer tu mapa', 'Con lo que puedes respaldar, a tu ritmo.']],
      boton: 'Crear mi cuenta', nota: 'El enlace sirve una sola vez y vence en {hours} horas.',
      seguridad: 'Si no esperabas esta invitación, ignora este mensaje: no se crea ninguna cuenta.', alt: 'Montaña al amanecer con un camino que sube hasta la cumbre'
    },
    en: {
      asunto: 'Your path starts with something you already did', otros: ['You have been invited to Elevation: recognise your path', 'What can you do? Start by telling it'],
      vista: 'You have been invited to Elevation. Create your account and tell your first real situation.',
      antetitulo: 'You have been invited to Elevation', titulo: 'Your path starts with something you already did',
      cuerpo: 'A problem you solved. A team you coordinated. A customer you listened to. Tell it in Elevation and see which capabilities show up.',
      pasos: [['Tell a real situation', 'In your own words. It does not need to be remarkable.'], ['Review what shows up', 'The AI suggests capabilities. You decide whether you back them.'], ['Watch your map grow', 'With what you can back up, at your own pace.']],
      boton: 'Create my account', nota: 'The link works once and expires in {hours} hours.',
      seguridad: 'If you did not expect this invitation, ignore this message: no account is created.', alt: 'Mountain at dawn with a path climbing to the summit'
    }
  },
  contrasena: {
    nombre: { es: 'Contraseña nueva', en: 'New password' },
    es: {
      asunto: 'Crea tu contraseña nueva y vuelve a tu mapa', otros: ['Tu mapa te espera: elige una contraseña nueva', 'Crea una contraseña nueva en Elevation'],
      vista: 'El enlace sirve una sola vez y vence en {minutes} minutos.',
      antetitulo: 'Contraseña nueva', titulo: 'Vuelve a tu mapa',
      cuerpo: 'Recibimos una solicitud para crear una contraseña nueva en tu cuenta de Elevation. Elígela y entra: lo que ya escribiste sigue ahí.',
      pasos: null, boton: 'Crear contraseña nueva', nota: 'El enlace sirve una sola vez y vence en {minutes} minutos.',
      seguridad: 'Si no fuiste tú, ignora este mensaje: tu contraseña actual no cambia.', alt: 'Montaña al amanecer con un camino que sube hasta la cumbre'
    },
    en: {
      asunto: 'Create your new password and get back to your map', otros: ['Your map is waiting: choose a new password', 'Create a new password for Elevation'],
      vista: 'The link works once and expires in {minutes} minutes.',
      antetitulo: 'New password', titulo: 'Get back to your map',
      cuerpo: 'We received a request to create a new password for your Elevation account. Choose it and sign in: what you already wrote is still there.',
      pasos: null, boton: 'Create new password', nota: 'The link works once and expires in {minutes} minutes.',
      seguridad: 'If this was not you, ignore this message: your current password does not change.', alt: 'Mountain at dawn with a path climbing to the summit'
    }
  }
}
const COMUN = {
  es: { copia: 'Si el botón no funciona, copia este enlace en tu navegador:', pie: 'Elevation es acompañamiento y autoconocimiento. No es terapia ni diagnóstico, y no promete empleo.', mayores: 'El piloto es solo para mayores de 18 años.', priv: 'Aviso de privacidad', terminos: 'Términos de uso' },
  en: { copia: 'If the button does not work, copy this link into your browser:', pie: 'Elevation is support and self-knowledge. It is not therapy or diagnosis, and it does not promise a job.', mayores: 'The pilot is only for people 18 or older.', priv: 'Privacy notice', terminos: 'Terms of use' }
}
const LINK = { invitacion: 'https://app.elevation-ia.com/accept-invitation#token=EJEMPLO', contrasena: 'https://app.elevation-ia.com/reset-password#token=EJEMPLO' }
const fill = s => s.replace('{hours}', VALORES.hours).replace('{minutes}', VALORES.minutes)
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", SERIF = "'Playfair Display',Georgia,'Times New Roman',serif"

// El correo: tablas y estilos en línea (lo que entienden los clientes de correo). Ningún texto va sobre la imagen. Sin píxeles ni enlaces de seguimiento.
function cuerpo(tipo, l, img) {
  const c = COPY[tipo][l], k = COMUN[l], link = LINK[tipo]
  const pasos = c.pasos ? `<tr><td class="px" style="padding:4px 36px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${c.pasos.map((p, i) => `<tr><td width="44" valign="top" style="padding:10px 0"><div class="num" style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#e8e9fb;color:#3a3796;text-align:center;font:700 14px ${SANS}">${i + 1}</div></td><td valign="top" style="padding:10px 0"><div class="ink" style="font:700 16px/1.4 ${SANS};color:#14173d">${p[0]}</div><div class="muted" style="font:400 15px/1.5 ${SANS};color:#4b507a">${p[1]}</div></td></tr>`).join('')}</table></td></tr>` : ''
  return `<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#eef0f9"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td class="px" style="padding:22px 36px 18px"><span class="ink" style="font:400 28px ${SERIF};color:#14173d">Elevation<span style="color:#c4304f">.</span></span></td></tr>
<tr><td style="background:#b7a3dd"><img src="${img}" width="600" alt="${c.alt}" style="display:block;width:100%;height:auto;border:0;color:#14173d;font:14px ${SANS}"></td></tr>
<tr><td class="px" style="padding:30px 36px 6px"><div class="coral" style="font:700 12px ${SANS};letter-spacing:1.6px;text-transform:uppercase;color:#b02a48">${c.antetitulo}</div>
<h1 class="ink h1" style="margin:10px 0 14px;font:400 34px/1.15 ${SERIF};color:#14173d">${c.titulo}</h1>
<p class="ink" style="margin:0;font:400 17px/1.6 ${SANS};color:#14173d">${c.cuerpo}</p></td></tr>
${pasos}
<tr><td class="px" align="left" style="padding:20px 36px 8px"><table role="presentation" cellpadding="0" cellspacing="0" class="btnw"><tr><td class="btnbg" align="center" bgcolor="#3a3796" style="border-radius:999px;background:#3a3796"><a class="btn" href="${link}" style="display:inline-block;padding:16px 36px;font:700 17px ${SANS};color:#ffffff;text-decoration:none">${c.boton} &rarr;</a></td></tr></table>
<p class="muted" style="margin:12px 0 0;font:400 14px/1.5 ${SANS};color:#4b507a">${fill(c.nota)}</p></td></tr>
<tr><td class="px" style="padding:16px 36px 4px"><div class="safe" style="background:#fdf0d2;border-radius:12px;padding:13px 16px;font:400 14px/1.5 ${SANS};color:#14173d">${c.seguridad}</div></td></tr>
<tr><td class="px" style="padding:16px 36px 26px"><p class="muted" style="margin:0;font:400 13px/1.5 ${SANS};color:#4b507a">${k.copia}<br><a class="lnk" href="${link}" style="color:#3a3796;word-break:break-all">${link}</a></p></td></tr>
<tr><td class="px line" style="padding:18px 36px 24px;border-top:1px solid #d9dcf0"><p class="muted" style="margin:0 0 6px;font:400 13px/1.5 ${SANS};color:#4b507a">${k.pie}${tipo === 'invitacion' ? ' ' + k.mayores : ''}</p>
<p style="margin:0;font:400 13px ${SANS}"><a class="lnk" href="https://app.elevation-ia.com/privacidad" style="color:#3a3796">${k.priv}</a> &nbsp;·&nbsp; <a class="lnk" href="https://app.elevation-ia.com/terminos" style="color:#3a3796">${k.terminos}</a></p></td></tr>
</table></td></tr></table>`
}
const DARK = s => `${s} .bg{background:#090c26!important}${s} .card{background:#121638!important}${s} .ink{color:#eef0ff!important}${s} .muted{color:#b6bbe3!important}${s} .coral{color:#ff8a9d!important}${s} .num{background:#252b66!important;color:#cfceff!important}${s} .btnbg{background:#b9b7ff!important}${s} .btn{color:#0d1033!important}${s} .safe{background:#3a2d12!important;color:#fff0cf!important}${s} .lnk{color:#b9b7ff!important}${s} .line{border-color:#2b3170!important}`
const MOVIL = s => `${s} .px{padding-left:22px!important;padding-right:22px!important}${s} .h1{font-size:28px!important}${s} .btnw,${s} .btn{width:100%!important}${s} .btn{box-sizing:border-box;padding-left:12px!important;padding-right:12px!important}`

function documento(tipo, l, img) {
  const c = COPY[tipo][l]
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${c.asunto}</title>
<style>body{margin:0;padding:0}@media (max-width:480px){${MOVIL('')}}@media (prefers-color-scheme:dark){${DARK('')}}</style></head><body class="bg" style="margin:0;background:#eef0f9">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${fill(c.vista)}</div>
${cuerpo(tipo, l, img)}</body></html>`
}
function plano(tipo, l) {
  const c = COPY[tipo][l], k = COMUN[l]
  return [c.titulo, '', c.cuerpo, '', ...(c.pasos ? [...c.pasos.map((p, i) => `${i + 1}. ${p[0]}. ${p[1]}`), ''] : []), `${c.boton}:`, '{link}', '', c.nota, c.seguridad, '', '—', k.pie + (tipo === 'invitacion' ? ' ' + k.mayores : ''), `${k.priv}: https://app.elevation-ia.com/privacidad`].join('\n')
}

fs.mkdirSync('salida', { recursive: true })
for (const tipo of Object.keys(COPY)) for (const l of ['es', 'en']) {
  // en el envío real la imagen se sirve desde el propio dominio (un archivo fijo, igual para todos: sin seguimiento)
  fs.writeFileSync(`salida/${tipo}-${l}.html`, documento(tipo, l, IMG))
  fs.writeFileSync(`salida/${tipo}-${l}.txt`, `Asunto / Subject: ${COPY[tipo][l].asunto}\nVista previa / Preview: ${COPY[tipo][l].vista}\n\n${plano(tipo, l)}\n`)
}

// Página para revisarlos desde el teléfono
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
let paneles = ''
for (const tipo of Object.keys(COPY)) for (const l of ['es', 'en']) {
  const c = COPY[tipo][l]
  paneles += `<section class="panel" data-t="${tipo}" data-l="${l}" hidden lang="${l}">
<h2>${l === 'es' ? 'Así llega a la bandeja' : 'How it shows in the inbox'}</h2>
<div class="inbox"><span class="av">E</span><div><b>Elevation</b><span class="subj">${c.asunto}</span><span class="pre">${fill(c.vista)}</span></div></div>
<h2>${l === 'es' ? 'El correo' : 'The email'}</h2>
<div class="mail">${cuerpo(tipo, l, 'IMGSRC')}</div>
<h2>${l === 'es' ? 'Otros asuntos para elegir' : 'Other subject lines to choose from'}</h2><ul>${c.otros.map(o => `<li>${o}</li>`).join('')}</ul>
<details><summary>${l === 'es' ? 'Versión en texto plano' : 'Plain-text version'}</summary><pre>${esc(plano(tipo, l))}</pre></details></section>`
}
const css = `:root{--b:#f5f6fc;--i:#14173d;--m:#4b507a;--c:#fff;--ln:#d9dcf0;--a:#3a3796;--on:#fff}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--b:#060820;--i:#eef0ff;--m:#b6bbe3;--c:#121638;--ln:#2b3170;--a:#b9b7ff;--on:#0d1033;color-scheme:dark}}
:root[data-theme=dark]{--b:#060820;--i:#eef0ff;--m:#b6bbe3;--c:#121638;--ln:#2b3170;--a:#b9b7ff;--on:#0d1033;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--b);color:var(--i);font:400 16px/1.55 ${SANS}}
.w{max-width:640px;margin:0 auto;padding:16px max(14px,env(safe-area-inset-left,0px)) 48px}
h1{font:400 28px/1.2 ${SERIF};margin:6px 0 4px}h2{font:700 12px ${SANS};letter-spacing:1.4px;text-transform:uppercase;color:var(--m);margin:26px 0 10px}p{margin:6px 0}
.tabs{position:sticky;top:0;z-index:5;background:var(--b);padding:10px 0;display:flex;flex-wrap:wrap;gap:8px}
.tabs button{min-height:44px;padding:0 14px;border-radius:999px;border:1.5px solid var(--ln);background:var(--c);color:var(--i);font:600 14px ${SANS};cursor:pointer}.tabs button[aria-pressed=true]{background:var(--a);border-color:var(--a);color:var(--on)}.tabs .sp{flex:1}
.inbox{display:flex;gap:12px;background:var(--c);border:1px solid var(--ln);border-radius:14px;padding:12px 14px}.inbox>div{min-width:0}.inbox b,.inbox span.subj,.inbox span.pre{display:block}.subj{font-weight:700}.pre{color:var(--m);font-size:14px}.av{flex:none;width:40px;height:40px;border-radius:50%;background:#3a3796;color:#fff;display:grid;place-items:center;font:400 20px ${SERIF}}
.mail{border-radius:16px;overflow:hidden;border:1px solid var(--ln)}
details{margin-top:22px;border:1px solid var(--ln);border-radius:12px;background:var(--c);padding:0 14px}summary{min-height:44px;display:flex;align-items:center;font-weight:600;cursor:pointer}pre{white-space:pre-wrap;word-break:break-word;font-size:13px}
.prop{margin-top:36px;border:1.5px dashed var(--ln);border-radius:16px;padding:14px 16px}.prop li{margin-bottom:8px}
@media (max-width:640px){${MOVIL('.mail')}}
${DARK('[data-mail=dark] .mail')}`
const script = `var S={t:'invitacion',l:'es',d:'light'};try{if(matchMedia('(prefers-color-scheme: dark)').matches)S.d='dark'}catch(e){}
function r(){document.querySelectorAll('.panel').forEach(function(p){p.hidden=!(p.dataset.t===S.t&&p.dataset.l===S.l)});document.querySelectorAll('.tabs button').forEach(function(b){b.setAttribute('aria-pressed',String(S[b.dataset.k]===b.dataset.v))});document.body.setAttribute('data-mail',S.d)}
document.querySelector('.tabs').addEventListener('click',function(e){var b=e.target.closest('button');if(b){S[b.dataset.k]=b.dataset.v;r()}});
var src=document.getElementById('img').textContent;document.querySelectorAll('img[src=IMGSRC]').forEach(function(i){i.src=src});
document.querySelectorAll('.mail a').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault()})});r()`
const btn = (k, v, t) => `<button type="button" data-k="${k}" data-v="${v}">${t}</button>`
const vista = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Elevation Correos</title><meta name="claude:search" content="Propuesta de diseño de los dos correos de Elevation (invitación y contraseña nueva) en español e inglés. Se puede cambiar de correo, idioma y tema claro u oscuro, y ver asunto, vista previa y versión en texto plano. Maqueta de correo transaccional, aún sin aprobar."><style>${css}</style></head><body><div class="w">
<h1>Los correos de Elevation</h1><p>Propuesta de diseño (ES-455). Nada se envía todavía: falta la aprobación de Mauricio o Alejo.</p>
<div class="tabs" role="group" aria-label="Qué ver">${btn('t', 'invitacion', 'Invitación')}${btn('t', 'contrasena', 'Contraseña')}<span class="sp"></span>${btn('l', 'es', 'ES')}${btn('l', 'en', 'EN')}${btn('d', 'light', 'Claro')}${btn('d', 'dark', 'Oscuro')}</div>
${paneles}
<div class="prop"><h2 style="margin-top:0">Propuesta aparte · no incluida</h2><p>Para invitar a volver habría que enviar correos nuevos. Solo con permiso expreso de la persona y un enlace para darse de baja. Dos ideas, sin urgencia ni culpa:</p><ul><li><b>Bienvenida</b> (una sola vez): «Tu primera situación puede ser pequeña».</li><li><b>Recordatorio</b> (máximo uno al mes, si lo activa): «¿Pasó algo en tu trabajo que quieras guardar?»</li></ul></div>
</div><script type="text/plain" id="img">${IMG}</script><script>${script}</script></body></html>`
fs.writeFileSync('salida/vista.html', vista)
console.log('ok', fs.readdirSync('salida').join(' '), Math.round(vista.length / 1024) + ' KB')
