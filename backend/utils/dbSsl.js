// ES-414 · TLS de la conexión a Postgres, en un solo sitio (API, worker, sequelize-cli y scripts).
//  - Sin DB_SSL_CA: comportamiento de siempre (cifra y NO valida el certificado del servidor). Nada cambia al desplegar.
//  - Con DB_SSL_CA (certificado raíz del proveedor, en PEM): se VALIDA la cadena contra ese CA y el nombre del servidor. Si algo no cuadra, no conecta.
// Falla cerrado: un DB_SSL_CA que no se puede leer, o junto con DB_SSL=false, detiene el arranque; nunca se «apaga» la validación en silencio.
// Ningún mensaje de aquí incluye el certificado, la URL de conexión ni credenciales.
const net = require('node:net');
const { X509Certificate } = require('node:crypto');

class DbSslConfigError extends Error {
  constructor(message) { super(message); this.name = 'DbSslConfigError'; this.code = 'db_ssl_config'; }
}

const PEM_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g;

// -> PEM (uno o varios certificados) o null si no está configurado. Admite los saltos de línea escritos como «\n» (algunos paneles de variables los aplanan).
function readCa(env = process.env) {
  const raw = env.DB_SSL_CA;
  if (raw === undefined || raw.trim() === '') return null;
  const pem = raw.includes('\n') ? raw : raw.split(String.fromCharCode(92) + 'n').join('\n');
  const blocks = pem.match(PEM_BLOCK);
  if (!blocks) throw new DbSslConfigError('DB_SSL_CA no contiene un certificado en formato PEM.');
  try { for (const block of blocks) new X509Certificate(block); } catch { throw new DbSslConfigError('DB_SSL_CA contiene un certificado que no se puede leer.'); }
  if (env.DB_SSL === 'false') throw new DbSslConfigError('DB_SSL_CA y DB_SSL=false se contradicen: quite una de las dos.');
  return blocks.join('\n');
}

const hostOfUrl = (url) => { try { return new URL(url).hostname.replace(/^\[|\]$/g, ''); } catch { return ''; } };

// Opciones `ssl` para pg cuando hay CA; null cuando no lo hay (cada llamador conserva entonces lo que hacía antes).
// pg solo fija `servername` si el host NO es una IP; para una IP, sin `host` Node compararía el certificado con «localhost».
function verifiedSsl({ url, host, env = process.env } = {}) {
  const ca = readCa(env);
  if (!ca) return null;
  const target = host || (url ? hostOfUrl(url) : '');
  return { require: true, rejectUnauthorized: true, ca, ...(net.isIP(target) ? { host: target } : {}) };
}

const SSL_PARAMS = new Set(['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']);

// Con CA, los parámetros TLS de la URL se QUITAN: en pg y en Sequelize pisan el objeto `ssl` (p. ej. sslmode=no-verify anularía la validación sin avisar).
// Sin CA la URL se devuelve tal cual. Solo se toca la parte de la consulta; el resto de la cadena queda byte a byte.
function connectionUrl(url, env = process.env) {
  if (!url || !readCa(env)) return url;
  const at = url.indexOf('?');
  if (at === -1) return url;
  const kept = url.slice(at + 1).split('&').filter((part) => {
    let name = part.split('=')[0];
    try { name = decodeURIComponent(name.split('+').join(' ')); } catch { /* nombre mal codificado: se compara tal cual */ }
    return part !== '' && !SSL_PARAMS.has(name.toLowerCase());
  });
  return kept.length ? `${url.slice(0, at)}?${kept.join('&')}` : url.slice(0, at);
}

module.exports = { readCa, verifiedSsl, connectionUrl, DbSslConfigError };
