const { DataTypes } = require('sequelize');
const { sequelize } = require('./database');

// ES-471: «Entrega» (paso 4 del camino). Una fila por persona: cuándo y cuántas veces se generó su hoja de vida enriquecida. SIN contenido: ni el PDF, ni el contacto,
// ni el texto de los datos, ni el nombre del archivo. Solo sirve para marcar el paso como listo (al menos un PDF generado sin error). Se purga con la cuenta (personalData.CORE).
module.exports = sequelize.define('ResumeDelivery', {
  UserId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE',
  },
  lang: { type: DataTypes.STRING(2), allowNull: false },
  factCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  generatedAt: { type: DataTypes.DATE, allowNull: false },
}, {
  indexes: [{ unique: true, name: 'resume_deliveries_user_unique', fields: ['UserId'] }],
});
