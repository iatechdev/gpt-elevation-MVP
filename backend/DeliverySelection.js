const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-534: la selección de la hoja de vida (qué queda fuera) y los logros que la persona ya había visto. Una fila por persona. Solo claves (JSON en texto), sin contenido.
module.exports = sequelize.define('DeliverySelection', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  excluded: { type: DataTypes.TEXT, allowNull: false, defaultValue: '[]' },
  seen: { type: DataTypes.TEXT, allowNull: false, defaultValue: '[]' },
}, {
  indexes: [{ unique: true, name: 'delivery_selections_user_unique', fields: ['UserId'] }],
});
