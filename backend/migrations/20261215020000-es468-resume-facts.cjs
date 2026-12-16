// ES-468 · Tabla ResumeFacts: «Lo que entendimos» de la hoja de vida, con estado por dato (sugerido / confirmado / corregido / quitado).
// ADITIVA e idempotente (CREATE TABLE/INDEX IF NOT EXISTS). Debe coincidir con el modelo ResumeFact (db:drift lo comprueba). RLS desde su propia migración (ES-117, sin política).
// El down borra datos personales: solo con permiso explícito y nunca en producción (guarda común, ES-59).
// Contrato doble: la prueba la llama con up(sequelize); sequelize-cli con up(queryInterface).
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(`CREATE TABLE IF NOT EXISTS "ResumeFacts" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "kind" VARCHAR(16) NOT NULL, "origin" VARCHAR(8) NOT NULL, "status" VARCHAR(10) NOT NULL, "fingerprint" VARCHAR(64) NOT NULL,
      "payload" TEXT NOT NULL, "original" TEXT, "resumeVersion" INTEGER, "sourceRevokedAt" TIMESTAMP WITH TIME ZONE,
      "version" INTEGER NOT NULL DEFAULT 1, "requestId" VARCHAR(64),
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`, { transaction });
    await sequelize.query('CREATE UNIQUE INDEX IF NOT EXISTS "resume_facts_user_fingerprint_unique" ON "ResumeFacts" ("UserId", "fingerprint")', { transaction });
    await sequelize.query('CREATE UNIQUE INDEX IF NOT EXISTS "resume_facts_user_request_unique" ON "ResumeFacts" ("UserId", "requestId") WHERE "requestId" IS NOT NULL', { transaction });
    await sequelize.query('CREATE INDEX IF NOT EXISTS "resume_facts_user_status" ON "ResumeFacts" ("UserId", "status")', { transaction });
    await sequelize.query('ALTER TABLE "ResumeFacts" ENABLE ROW LEVEL SECURITY', { transaction });
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261215020000-es468-resume-facts');
  await queryInterface.dropTable('ResumeFacts');
}

module.exports = { up, down };
