const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-470: «Lidero o enseño esto en situaciones complejas». Lo declara la persona y no se verifica; solo permite que el techo de nivel llegue a 4.
module.exports = sequelize.define('SkillLeadership', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  skillKey: { type: DataTypes.STRING(48), allowNull: false },
  declared: { type: DataTypes.BOOLEAN, allowNull: false },
  requestId: { type: DataTypes.STRING(64), allowNull: false },
}, {
  indexes: [{ unique: true, name: 'skill_leaderships_user_skill_unique', fields: ['UserId', 'skillKey'] }],
});
