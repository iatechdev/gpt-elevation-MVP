// backend/utils/mailer.js
// ES-132: envío de correo transaccional. El proveedor real lo elige ES-12 y se registra en `providers`;
// el nombre llega en MAIL_PROVIDER y MAIL_FROM es el remitente verificado. Sin proveedor no se envía nada.
// Nunca se escribe el enlace, el token ni el destinatario en logs.

// ES-371: `smtp` (buzón del equipo en staging). Otros proveedores se registran aquí cuando se decidan.
const { sendSmtp } = require('./mailSmtp');
const providers = { smtp: sendSmtp };

// ES-456: asunto, HTML y texto plano salen de mailTemplates.js (diseño aprobado en ES-455).
const { renderMail } = require('./mailTemplates');

const passwordResetMessage = ({ link, locale, minutes }) => renderMail('passwordReset', { link, locale, values: { minutes } });

// Devuelve { sent: boolean }. Un proveedor mal configurado lanza (quien llama lo registra sin datos personales).
async function sendPasswordReset({ to, link, locale, minutes }) {
  const name = process.env.MAIL_PROVIDER;
  if (!name) return { sent: false };
  const send = providers[name];
  if (typeof send !== 'function') throw new Error('Proveedor de correo no soportado.');
  await send({ to, from: process.env.MAIL_FROM, ...passwordResetMessage({ link, locale, minutes }) });
  return { sent: true };
}

// ES-192: invitación por enlace. Mismo contrato que el restablecimiento: sin proveedor no se envía; nunca se registra el enlace ni el destinatario.
const invitationMessage = ({ link, locale, hours }) => renderMail('invitation', { link, locale, values: { hours } });

async function sendInvitation({ to, link, locale, hours }) {
  const name = process.env.MAIL_PROVIDER;
  if (!name) return { sent: false };
  const send = providers[name];
  if (typeof send !== 'function') throw new Error('Proveedor de correo no soportado.');
  await send({ to, from: process.env.MAIL_FROM, ...invitationMessage({ link, locale, hours }) });
  return { sent: true };
}

// ES-379: ¿hay un proveedor registrado y elegido? Sin él no se crea ningún enlace que nadie pueda recibir.
const providerConfigured = () => typeof providers[process.env.MAIL_PROVIDER] === 'function';

module.exports = { providerConfigured, providers, sendPasswordReset, passwordResetMessage, sendInvitation, invitationMessage };
