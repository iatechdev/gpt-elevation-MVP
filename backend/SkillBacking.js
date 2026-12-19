const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-470: a qué habilidad respalda cada evidencia que la persona confirmó en el paso «Mapa». Solo ids propios: nunca texto ni citas (eso vive en la evidencia, cifrado).
module.exports = sequelize.define('SkillBacking', {
  UserId: { type: DataTypes.INTEGER, allowNull: false, references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
  skillKey: { type: DataTypes.STRING(48), allowNull: false },
  EvidenceId: { type: DataTypes.INTEGER, allowNull: false },
}, {
  indexes: [
    { unique: true, name: 'skill_backings_user_skill_evidence_unique', fields: ['UserId', 'skillKey', 'EvidenceId'] },
    { name: 'skill_backings_user_skill', fields: ['UserId', 'skillKey'] },
  ],
});
