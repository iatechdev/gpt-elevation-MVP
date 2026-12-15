const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-468: «Lo que entendimos» — cada dato leído de la hoja de vida (o dicho por la persona) con su estado. Una fila por dato.
// `payload` (el valor vigente) y `original` (lo que decía la hoja, solo si la persona lo corrigió) van cifrados v2. Solo `confirmed` y `corrected`
// pasan adelante (chat, mapa, hoja final): lo lee únicamente utils/resumeFacts.getConfirmedFacts. `removed` es una marca para no volver a sugerir lo descartado.
// `fingerprint` = identidad del dato (hash), única por persona: reanalizar la misma hoja no duplica ni resucita lo descartado.
module.exports = sequelize.define('ResumeFact', {
  UserId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE',
  },
  kind: { type: DataTypes.STRING(16), allowNull: false },
  origin: { type: DataTypes.STRING(8), allowNull: false },
  status: { type: DataTypes.STRING(10), allowNull: false },
  fingerprint: { type: DataTypes.STRING(64), allowNull: false },
  payload: { type: DataTypes.TEXT, allowNull: false },
  original: { type: DataTypes.TEXT, allowNull: true },
  resumeVersion: { type: DataTypes.INTEGER, allowNull: true },
  sourceRevokedAt: { type: DataTypes.DATE, allowNull: true },
  version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  requestId: { type: DataTypes.STRING(64), allowNull: true },
}, {
  indexes: [
    { unique: true, name: 'resume_facts_user_fingerprint_unique', fields: ['UserId', 'fingerprint'] },
    { unique: true, name: 'resume_facts_user_request_unique', fields: ['UserId', 'requestId'], where: { requestId: { [require('sequelize').Op.ne]: null } } },
    { name: 'resume_facts_user_status', fields: ['UserId', 'status'] },
  ],
});
