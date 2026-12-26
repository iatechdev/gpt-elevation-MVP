// ES-534 · «Entrega»: DeliverySelections guarda, por persona, QUÉ dejó fuera de su hoja de vida (claves e{id} logro, f{id} línea, k{palabra clave}) y qué logros ya había visto al guardar.
// SOLO CLAVES (JSON en texto): ningún texto de la persona, ni de logros, ni contacto. Una fila por persona (UNIQUE UserId, FK con CASCADE): se borra con la cuenta y entra en la exportación (personalData).
// ADITIVA e idempotente (CREATE TABLE/INDEX IF NOT EXISTS). Debe coincidir con el modelo DeliverySelection (db:drift). RLS desde esta migración (ES-117, sin política).
// El down borra datos de la persona: solo con permiso explícito y nunca en producción (guarda común, ES-59). Contrato doble: la prueba la llama con up(sequelize); sequelize-cli con up(queryInterface)
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    const q = (sql) => sequelize.query(sql, { transaction });
    await q(`CREATE TABLE IF NOT EXISTS "DeliverySelections" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "excluded" TEXT NOT NULL DEFAULT '[]', "seen" TEXT NOT NULL DEFAULT '[]',
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "delivery_selections_user_unique" ON "DeliverySelections" ("UserId")');
    await q('ALTER TABLE "DeliverySelections" ENABLE ROW LEVEL SECURITY');
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261226000000-es534-delivery-selection');
  await queryInterface.dropTable('DeliverySelections');
}

module.exports = { up, down };
