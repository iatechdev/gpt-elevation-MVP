// ES-470 · Tablas del paso «Mapa»: SkillBackings (qué evidencia respalda qué habilidad), SkillLeaderships (declaración de liderazgo de la persona) y BackingDrafts (propuestas sin confirmar, 7 días).
// ADITIVA e idempotente (CREATE TABLE/INDEX IF NOT EXISTS). Debe coincidir con los modelos SkillBacking, SkillLeadership y BackingDraft (db:drift). RLS desde esta migración (ES-117, sin política).
// El down borra datos personales: solo con permiso explícito y nunca en producción (guarda común, ES-59). Contrato doble: la prueba la llama con up(sequelize); sequelize-cli con up(queryInterface).
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    const q = (sql) => sequelize.query(sql, { transaction });
    await q(`CREATE TABLE IF NOT EXISTS "SkillBackings" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "skillKey" VARCHAR(48) NOT NULL, "EvidenceId" INTEGER NOT NULL,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "skill_backings_user_skill_evidence_unique" ON "SkillBackings" ("UserId", "skillKey", "EvidenceId")');
    await q('CREATE INDEX IF NOT EXISTS "skill_backings_user_skill" ON "SkillBackings" ("UserId", "skillKey")');
    await q(`CREATE TABLE IF NOT EXISTS "SkillLeaderships" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "skillKey" VARCHAR(48) NOT NULL, "declared" BOOLEAN NOT NULL, "requestId" VARCHAR(64) NOT NULL,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "skill_leaderships_user_skill_unique" ON "SkillLeaderships" ("UserId", "skillKey")');
    await q(`CREATE TABLE IF NOT EXISTS "BackingDrafts" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "payload" TEXT NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "backing_drafts_user_unique" ON "BackingDrafts" ("UserId")');
    for (const table of ['SkillBackings', 'SkillLeaderships', 'BackingDrafts']) await q(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261219000000-es470-mapa-server');
  await queryInterface.dropTable('BackingDrafts');
  await queryInterface.dropTable('SkillLeaderships');
  await queryInterface.dropTable('SkillBackings');
}

module.exports = { up, down };
