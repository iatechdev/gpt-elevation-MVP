// backend/utils/mailTemplates.js
// ES-456 · Los dos correos de Elevation (invitación y contraseña nueva) con el diseño aprobado en ES-455 (PR #509), en HTML y en texto plano, ES y EN.
// HTML de correo: tablas y estilos en línea. Ningún texto va sobre la imagen. SIN píxeles, enlaces de seguimiento ni redirecciones: los enlaces son los
// que recibe, tal cual (el token va en el fragmento). La imagen es un archivo FIJO del propio dominio (igual para todas las personas, sin parámetros).
// Todo valor insertado en el HTML pasa por `esc`. No se usa el nombre de la persona.

const IMAGE_PATH = '/correo/amanecer.jpg';
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "'Playfair Display',Georgia,'Times New Roman',serif";

const COPY = {
  invitation: {
    es: {
      subject: 'Tu camino empieza con algo que ya hiciste',
      preview: 'Te invitaron a Elevation. Crea tu cuenta y cuenta tu primera situación real.',
      kicker: 'Te invitaron a Elevation', title: 'Tu camino empieza con algo que ya hiciste',
      body: 'Un problema que resolviste. Un equipo que coordinaste. Un cliente que escuchaste. Cuéntalo en Elevation y mira qué capacidades aparecen ahí.',
      steps: [['Cuenta una situación real', 'Con tus palabras. No tiene que ser extraordinaria.'], ['Revisa lo que aparece', 'La IA sugiere capacidades. Tú decides cuáles confirmas con ejemplos de tu trabajo.'], ['Mira crecer tu mapa', 'Con lo que puedes mostrar, a tu ritmo.']],
      button: 'Crear mi cuenta', note: 'El enlace sirve una sola vez y vence en {hours} horas.',
      safety: 'Si no esperabas esta invitación, ignora este mensaje: no se crea ninguna cuenta.', adults: true,
    },
    en: {
      subject: 'Your path starts with something you already did',
      preview: 'You have been invited to Elevation. Create your account and tell your first real situation.',
      kicker: 'You have been invited to Elevation', title: 'Your path starts with something you already did',
      body: 'A problem you solved. A team you coordinated. A customer you listened to. Tell it in Elevation and see which capabilities show up.',
      steps: [['Tell a real situation', 'In your own words. It does not need to be remarkable.'], ['Review what shows up', 'The AI suggests capabilities. You decide which ones you confirm with examples of your work.'], ['Watch your map grow', 'With what you can show, at your own pace.']],
      button: 'Create my account', note: 'The link works once and expires in {hours} hours.',
      safety: 'If you did not expect this invitation, ignore this message: no account is created.', adults: true,
    },
  },
  passwordReset: {
    es: {
      subject: 'Crea tu contraseña nueva y vuelve a tu mapa',
      preview: 'El enlace sirve una sola vez y vence en {minutes} minutos.',
      kicker: 'Contraseña nueva', title: 'Vuelve a tu mapa',
      body: 'Recibimos una solicitud para crear una contraseña nueva en tu cuenta de Elevation. Elígela y entra: lo que ya escribiste sigue ahí.',
      steps: null, button: 'Crear contraseña nueva', note: 'El enlace sirve una sola vez y vence en {minutes} minutos.',
      safety: 'Si no fuiste tú, ignora este mensaje: tu contraseña actual no cambia.', adults: false,
    },
    en: {
      subject: 'Create your new password and get back to your map',
      preview: 'The link works once and expires in {minutes} minutes.',
      kicker: 'New password', title: 'Get back to your map',
      body: 'We received a request to create a new password for your Elevation account. Choose it and sign in: what you already wrote is still there.',
      steps: null, button: 'Create new password', note: 'The link works once and expires in {minutes} minutes.',
      safety: 'If this was not you, ignore this message: your current password does not change.', adults: false,
    },
  },
};
const COMMON = {
  es: { copy: 'Si el botón no funciona, copia este enlace en tu navegador:', footer: 'Elevation es acompañamiento y autoconocimiento. No es terapia ni diagnóstico, y no promete empleo.', adults: 'El piloto es solo para mayores de 18 años.', privacy: 'Aviso de privacidad', terms: 'Términos de uso', alt: 'Montaña al amanecer con un camino que sube hasta la cumbre' },
  en: { copy: 'If the button does not work, copy this link into your browser:', footer: 'Elevation is support and self-knowledge. It is not therapy or diagnosis, and it does not promise a job.', adults: 'The pilot is only for people 18 or older.', privacy: 'Privacy notice', terms: 'Terms of use', alt: 'Mountain at dawn with a path climbing to the summit' },
};

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

const DARK = '.bg{background:#090c26!important}.card{background:#121638!important}.ink{color:#eef0ff!important}.muted{color:#b6bbe3!important}.coral{color:#ff8a9d!important}.num{background:#252b66!important;color:#cfceff!important}.btnbg{background:#b9b7ff!important}.btn{color:#0d1033!important}.safe{background:#3a2d12!important;color:#fff0cf!important}.lnk{color:#b9b7ff!important}.line{border-color:#2b3170!important}';
const MOBILE = '.px{padding-left:22px!important;padding-right:22px!important}.h1{font-size:28px!important}.btnw,.btn{width:100%!important}.btn{box-sizing:border-box;padding-left:12px!important;padding-right:12px!important}';

function renderHtml({ c, k, lang, link, site, fill }) {
  const href = esc(link);
  const steps = c.steps ? `<tr><td class="px" style="padding:4px 36px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${c.steps.map(([head, text], i) => `<tr><td width="44" valign="top" style="padding:10px 0"><div class="num" style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#e8e9fb;color:#3a3796;text-align:center;font:700 14px ${SANS}">${i + 1}</div></td><td valign="top" style="padding:10px 0"><div class="ink" style="font:700 16px/1.4 ${SANS};color:#14173d">${esc(head)}</div><div class="muted" style="font:400 15px/1.5 ${SANS};color:#4b507a">${esc(text)}</div></td></tr>`).join('')}</table></td></tr>\n` : '';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(c.subject)}</title>
<style>body{margin:0;padding:0}@media (max-width:480px){${MOBILE}}@media (prefers-color-scheme:dark){${DARK}}</style></head><body class="bg" style="margin:0;background:#eef0f9">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(fill(c.preview))}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#eef0f9"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td class="px" style="padding:22px 36px 18px"><span class="ink" style="font:400 28px ${SERIF};color:#14173d">Elevation<span style="color:#c4304f">.</span></span></td></tr>
<tr><td style="background:#b7a3dd"><img src="${esc(site + IMAGE_PATH)}" width="600" alt="${esc(k.alt)}" style="display:block;width:100%;height:auto;border:0;color:#14173d;font:14px ${SANS}"></td></tr>
<tr><td class="px" style="padding:30px 36px 6px"><div class="coral" style="font:700 12px ${SANS};letter-spacing:1.6px;text-transform:uppercase;color:#b02a48">${esc(c.kicker)}</div>
<h1 class="ink h1" style="margin:10px 0 14px;font:400 34px/1.15 ${SERIF};color:#14173d">${esc(c.title)}</h1>
<p class="ink" style="margin:0;font:400 17px/1.6 ${SANS};color:#14173d">${esc(c.body)}</p></td></tr>
${steps}<tr><td class="px" align="left" style="padding:20px 36px 8px"><table role="presentation" cellpadding="0" cellspacing="0" class="btnw"><tr><td class="btnbg" align="center" bgcolor="#3a3796" style="border-radius:999px;background:#3a3796"><a class="btn" href="${href}" style="display:inline-block;padding:16px 36px;font:700 17px ${SANS};color:#ffffff;text-decoration:none">${esc(c.button)} &rarr;</a></td></tr></table>
<p class="muted" style="margin:12px 0 0;font:400 14px/1.5 ${SANS};color:#4b507a">${esc(fill(c.note))}</p></td></tr>
<tr><td class="px" style="padding:16px 36px 4px"><div class="safe" style="background:#fdf0d2;border-radius:12px;padding:13px 16px;font:400 14px/1.5 ${SANS};color:#14173d">${esc(c.safety)}</div></td></tr>
<tr><td class="px" style="padding:16px 36px 26px"><p class="muted" style="margin:0;font:400 13px/1.5 ${SANS};color:#4b507a">${esc(k.copy)}<br><a class="lnk" href="${href}" style="color:#3a3796;word-break:break-all">${href}</a></p></td></tr>
<tr><td class="px line" style="padding:18px 36px 24px;border-top:1px solid #d9dcf0"><p class="muted" style="margin:0 0 6px;font:400 13px/1.5 ${SANS};color:#4b507a">${esc(k.footer)}${c.adults ? ' ' + esc(k.adults) : ''}</p>
<p style="margin:0;font:400 13px ${SANS}"><a class="lnk" href="${esc(site)}/privacidad" style="color:#3a3796">${esc(k.privacy)}</a> &nbsp;·&nbsp; <a class="lnk" href="${esc(site)}/terminos" style="color:#3a3796">${esc(k.terms)}</a></p></td></tr>
</table></td></tr></table></body></html>`;
}

function renderText({ c, k, link, site, fill }) {
  return [c.title, '', c.body, '',
    ...(c.steps ? [...c.steps.map(([head, text], i) => `${i + 1}. ${head}. ${text}`), ''] : []),
    `${c.button}:`, link, '', fill(c.note), c.safety, '', '—',
    k.footer + (c.adults ? ' ' + k.adults : ''), `${k.privacy}: ${site}/privacidad`].join('\n');
}

// `kind`: 'invitation' | 'passwordReset'. El sitio (imagen, aviso y términos) es el mismo origen del enlace de la acción.
function renderMail(kind, { link, locale, values }) {
  const lang = locale === 'en' ? 'en' : 'es';
  const c = COPY[kind][lang];
  const k = COMMON[lang];
  const site = new URL(link).origin;
  const fill = (text) => text.replace(/\{(hours|minutes)\}/g, (_, name) => String(values[name]));
  const parts = { c, k, lang, link, site, fill };
  return { subject: c.subject, text: renderText(parts), html: renderHtml(parts) };
}

module.exports = { renderMail, esc, IMAGE_PATH };
