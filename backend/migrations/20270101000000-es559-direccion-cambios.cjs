// ES-559 · «Dirección»: decir qué cambió y guardar la confirmación y el descarte. Cinco columnas ADITIVAS (todas NULL) en "DirectionSuggestions"; las filas existentes no cambian.
//  - "sourceSnapshot": lo que se leyó al generar/elegir/confirmar ({a: [[idDeRespuesta, huellaDelTexto]…], s: [claveDeCapacidad…]}); ids y huellas, nunca texto. CIFRADO v2 porque deriva de la conversación.
//  - "confirmedId" / "confirmedAt" / "confirmedHash": la dirección que la persona confirmó, cuándo y la huella de las fuentes que revisó.
//  - "discarded": JSON [{id, at}] de las direcciones que la persona marcó «No me representa» (ids d-… y fecha; sin texto libre).
// Debe coincidir con el modelo DirectionSuggestion (db:drift). El down borra decisiones de la persona: solo con permiso explícito y nunca en producción (guarda común, ES-59).
async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    const q = (sql) => sequelize.query(sql, { transaction });
    await q('ALTER TABLE "DirectionSuggestions" ADD COLUMN IF NOT EXISTS "sourceSnapshot" TEXT');
    await q('ALTER TABLE "DirectionSuggestions" ADD COLUMN IF NOT EXISTS "confirmedId" VARCHAR(32)');
    await q('ALTER TABLE "DirectionSuggestions" ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMP WITH TIME ZONE');
    await q('ALTER TABLE "DirectionSuggestions" ADD COLUMN IF NOT EXISTS "confirmedHash" VARCHAR(64)');
    await q('ALTER TABLE "DirectionSuggestions" ADD COLUMN IF NOT EXISTS "discarded" TEXT');
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20270101000000-es559-direccion-cambios');
  for (const column of ['discarded', 'confirmedHash', 'confirmedAt', 'confirmedId', 'sourceSnapshot']) await queryInterface.removeColumn('DirectionSuggestions', column);
}

module.exports = { up, down };
