// Configuración de sequelize-cli (ES-59): la conexión sale solo de DATABASE_URL; no hay secretos en el repo.
// DB_SSL=false solo para una base local sin SSL (misma convención que backend/database.js).
require('dotenv').config();
const { verifiedSsl } = require('../utils/dbSsl');

// ES-414: con DB_SSL_CA se valida el certificado. sequelize-cli descarta los parámetros TLS de la URL (arma la conexión por partes), así que mandan estas opciones.
const verified = verifiedSsl({ url: process.env.DATABASE_URL });
const dialectOptions = verified ? { ssl: verified } : process.env.DB_SSL === 'false'
  ? {}
  : { ssl: { require: true, rejectUnauthorized: false } };

const entorno = { use_env_variable: 'DATABASE_URL', dialect: 'postgres', dialectOptions, logging: false };

module.exports = { development: entorno, test: entorno, staging: entorno, production: entorno };
