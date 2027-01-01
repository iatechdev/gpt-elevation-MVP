const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-513: sugerencias de dirección para la hoja de vida (una fila por persona; reemplaza la anterior). `payload` (direcciones con citas literales de lo que la persona dijo en «Hablar») va cifrado v2.
// NULL solo mientras la primera generación está en curso. `sourceHash` = huella de lo que se leyó (respuestas y capacidades): si cambia, las sugerencias quedan «para revisión».
module.exports = sequelize.define('DirectionSuggestion', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  payload: { type: DataTypes.TEXT, allowNull: true },
  sourceHash: { type: DataTypes.STRING(64), allowNull: true },
  locale: { type: DataTypes.STRING(2), allowNull: true },
  version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastRequestId: { type: DataTypes.STRING(64), allowNull: true },
  chosenId: { type: DataTypes.STRING(32), allowNull: true },
  pendingRequestId: { type: DataTypes.STRING(64), allowNull: true },
  pendingUntil: { type: DataTypes.DATE, allowNull: true },
  generatedAt: { type: DataTypes.DATE, allowNull: true },
  // ES-559: qué se leyó (cifrado v2: ids y huellas, nunca texto), la confirmación (dirección, fecha y huella de las fuentes revisadas) y las descartadas ([{id, at}]).
  sourceSnapshot: { type: DataTypes.TEXT, allowNull: true },
  confirmedId: { type: DataTypes.STRING(32), allowNull: true },
  confirmedAt: { type: DataTypes.DATE, allowNull: true },
  confirmedHash: { type: DataTypes.STRING(64), allowNull: true },
  discarded: { type: DataTypes.TEXT, allowNull: true },
  decidedAt: { type: DataTypes.DATE, allowNull: true }, // eligió una dirección o siguió sin dirección: el paso «Dirección» del camino cuenta como hecho
}, {
  indexes: [{ unique: true, name: 'direction_suggestions_user_unique', fields: ['UserId'] }],
});
