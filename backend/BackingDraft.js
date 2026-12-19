const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-470: respaldos propuestos que la persona aún no confirmó. Una fila por persona (reemplaza la anterior) y vence a los 7 días. `payload` (propuestas con sus citas) va cifrado v2.
module.exports = sequelize.define('BackingDraft', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  payload: { type: DataTypes.TEXT, allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
}, {
  indexes: [{ unique: true, name: 'backing_drafts_user_unique', fields: ['UserId'] }],
});
