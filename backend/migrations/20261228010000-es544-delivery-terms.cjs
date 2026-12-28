// ES-544 · «Entrega»: el cargo que busca la persona y los términos que marcó se guardan junto a su selección (DeliverySelections.terms).
// `terms` es un JSON cifrado v2 (texto que escribe la persona + referencias a catálogo): se entrega descifrado en la exportación y se borra con la fila / la cuenta.
// ADITIVA e idempotente (ADD COLUMN IF NOT EXISTS, nullable: las filas de ES-534 no cambian). Debe coincidir con el modelo DeliverySelection (db:drift).
// El down borra datos de la persona: solo con permiso explícito y nunca en producción (guarda común, ES-59). Contrato doble: up(sequelize) o up(queryInterface, Sequelize).
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.query('ALTER TABLE "DeliverySelections" ADD COLUMN IF NOT EXISTS "terms" TEXT');
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261228010000-es544-delivery-terms');
  await queryInterface.removeColumn('DeliverySelections', 'terms');
}

module.exports = { up, down };
