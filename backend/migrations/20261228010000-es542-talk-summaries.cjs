// ES-542 · «Hablar»: confirmar o corregir los resúmenes de la IA. Dos cambios ADITIVOS e idempotentes:
//  - "Messages": `summary` (la frase que la IA marcó como resumen, CIFRADA como el mensaje) y `TurnId` (el turno del chat que la produjo; sin FK: solo sirve para anclar la corrección a la respuesta que resume).
//  - "TalkCorrections": una fila por persona y mensaje con `status` (confirmed|corrected) y `text` CIFRADO v2 (lo que la persona escribió). FK con CASCADE a la persona y al mensaje; RLS (ES-117).
// Debe coincidir con los modelos Message y TalkCorrection (db:drift). El down borra datos de la persona: solo con permiso explícito y nunca en producción (guarda común, ES-59).
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    const q = (sql) => sequelize.query(sql, { transaction });
    await q('ALTER TABLE "Messages" ADD COLUMN IF NOT EXISTS "summary" TEXT');
    await q('ALTER TABLE "Messages" ADD COLUMN IF NOT EXISTS "TurnId" INTEGER');
    await q(`CREATE TABLE IF NOT EXISTS "TalkCorrections" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "MessageId" INTEGER NOT NULL REFERENCES "Messages" ("id") ON DELETE CASCADE,
      "status" VARCHAR(10) NOT NULL, "text" TEXT,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "talk_corrections_user_message_unique" ON "TalkCorrections" ("UserId", "MessageId")');
    await q('ALTER TABLE "TalkCorrections" ENABLE ROW LEVEL SECURITY');
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261228010000-es542-talk-summaries');
  await queryInterface.dropTable('TalkCorrections');
  await queryInterface.removeColumn('Messages', 'TurnId');
  await queryInterface.removeColumn('Messages', 'summary');
}

module.exports = { up, down };
