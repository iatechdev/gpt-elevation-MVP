// ES-513 · «¿Hacia dónde apuntar tu hoja de vida?»: DirectionSuggestions guarda, por persona, las sugerencias de dirección que propuso la IA.
// ADITIVA e idempotente (CREATE TABLE/INDEX IF NOT EXISTS). Debe coincidir con el modelo DirectionSuggestion (db:drift). RLS desde esta migración (ES-117, sin política).
// Una fila por persona (UNIQUE UserId, FK con CASCADE). `payload` va cifrado v2 y trae citas de lo que la persona dijo: se borra al retirar insights_chat (consent.js) y con la cuenta.
// `decidedAt` = la persona DECIDIÓ (eligió una dirección o pulsó «Seguir sin dirección»): con él el paso «Dirección» del camino (ES-513) cuenta como hecho; sin IA ni permiso también se puede decidir.
// `payload` puede ser NULL mientras la primera generación está en curso (reclamo `pendingRequestId` + `pendingUntil`).
// El down borra datos personales: solo con permiso explícito y nunca en producción (guarda común, ES-59). Contrato doble: la prueba la llama con up(sequelize); sequelize-cli con up(queryInterface)
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    const q = (sql) => sequelize.query(sql, { transaction });
    await q(`CREATE TABLE IF NOT EXISTS "DirectionSuggestions" (
      "id" SERIAL PRIMARY KEY, "UserId" INTEGER NOT NULL REFERENCES "Users" ("id") ON DELETE CASCADE,
      "payload" TEXT, "sourceHash" VARCHAR(64), "locale" VARCHAR(2),
      "version" INTEGER NOT NULL DEFAULT 0, "lastRequestId" VARCHAR(64), "chosenId" VARCHAR(32),
      "pendingRequestId" VARCHAR(64), "pendingUntil" TIMESTAMP WITH TIME ZONE, "generatedAt" TIMESTAMP WITH TIME ZONE, "decidedAt" TIMESTAMP WITH TIME ZONE,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q('CREATE UNIQUE INDEX IF NOT EXISTS "direction_suggestions_user_unique" ON "DirectionSuggestions" ("UserId")');
    await q('ALTER TABLE "DirectionSuggestions" ENABLE ROW LEVEL SECURITY');
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261220000000-es513-direction-suggestions');
  await queryInterface.dropTable('DirectionSuggestions');
}

module.exports = { up, down };
