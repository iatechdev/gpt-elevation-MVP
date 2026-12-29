const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-540: el objetivo de «Hablar» y desde qué experiencia confirmada empieza la persona. Una fila por persona. `goalText` va cifrado v2 (texto libre); el resto son etiquetas fijas e ids.
module.exports = sequelize.define('TalkPlan', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  goalKind: { type: DataTypes.STRING(20), allowNull: true },
  goalText: { type: DataTypes.TEXT, allowNull: true },
  contextKind: { type: DataTypes.STRING(12), allowNull: true },
  contextFactId: { type: DataTypes.INTEGER, allowNull: true },
}, {
  indexes: [{ unique: true, name: 'talk_plans_user_unique', fields: ['UserId'] }],
});
