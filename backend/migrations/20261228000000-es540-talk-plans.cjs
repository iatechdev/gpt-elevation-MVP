// ES-540 · «Hablar»: TalkPlans guarda, por persona, el objetivo de la conversación (una opción fija y/o su texto en sus palabras) y desde qué experiencia confirmada empieza.
// `goalText` va CIFRADO v2 (como los mensajes): es texto libre de la persona. Una fila por persona (UNIQUE UserId, FK con CASCADE): se borra con la cuenta y entra en la exportación (personalData).
// `contextFactId` es un id de dato confirmado, sin texto. ADITIVA e idempotente (CREATE TABLE/INDEX IF NOT EXISTS). Debe coincidir con el modelo TalkPlan (db:drift). RLS desde esta migración (ES-117, sin política).
// El down borra datos de la persona: solo con permiso explícito y nunca en producción (guarda común, ES-59). Contrato doble: la prueba la llama con up(sequelize); sequelize-cli con up(queryInterface)
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    const q = (sql) => sequelize.query(sql, { transaction });
    await q(`CREATE TABLE IF NOT EXISTS "TalkPlans" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "goalKind" VARCHAR(20), "goalText" TEXT, "contextKind" VARCHAR(12), "contextFactId" INTEGER,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "talk_plans_user_unique" ON "TalkPlans" ("UserId")');
    await q('ALTER TABLE "TalkPlans" ENABLE ROW LEVEL SECURITY');
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261228000000-es540-talk-plans');
  await queryInterface.dropTable('TalkPlans');
}

module.exports = { up, down };
