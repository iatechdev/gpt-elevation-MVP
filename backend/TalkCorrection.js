const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-542: la persona confirmó («confirmed») o corrigió («corrected») el resumen que hizo la IA en un mensaje de «Hablar». `text` va cifrado v2 (texto libre de la persona).
module.exports = sequelize.define('TalkCorrection', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  MessageId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Messages', key: 'id' }, onDelete: 'CASCADE' },
  status: { type: DataTypes.STRING(10), allowNull: false },
  text: { type: DataTypes.TEXT, allowNull: true },
}, {
  indexes: [{ unique: true, name: 'talk_corrections_user_message_unique', fields: ['UserId', 'MessageId'] }],
});
