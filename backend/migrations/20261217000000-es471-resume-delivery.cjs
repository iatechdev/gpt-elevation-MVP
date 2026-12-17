// ES-471 · Tabla ResumeDeliveries: una fila por persona con la fecha y el número de veces que generó su hoja de vida enriquecida (paso «Entrega» del camino).
// SIN contenido (ni PDF, ni contacto, ni textos). ADITIVA e idempotente (CREATE TABLE/INDEX IF NOT EXISTS). Debe coincidir con el modelo ResumeDelivery (db:drift lo comprueba).
// RLS desde su propia migración (ES-117, sin política). El down borra datos de la persona: solo con permiso explícito y nunca en producción (guarda común, ES-59).
// Contrato doble: la prueba la llama con up(sequelize); sequelize-cli con up(queryInterface).
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(`CREATE TABLE IF NOT EXISTS "ResumeDeliveries" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "lang" VARCHAR(2) NOT NULL, "factCount" INTEGER NOT NULL DEFAULT 0, "count" INTEGER NOT NULL DEFAULT 1,
      "generatedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`, { transaction });
    await sequelize.query('CREATE UNIQUE INDEX IF NOT EXISTS "resume_deliveries_user_unique" ON "ResumeDeliveries" ("UserId")', { transaction });
    await sequelize.query('ALTER TABLE "ResumeDeliveries" ENABLE ROW LEVEL SECURITY', { transaction });
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261217000000-es471-resume-delivery');
  await queryInterface.dropTable('ResumeDeliveries');
}

module.exports = { up, down };
