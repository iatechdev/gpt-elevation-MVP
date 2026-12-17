'use strict';
// ES-469 · Columna `mode` en Messages y ChatTurns: null = chat de siempre; 'guided' = la conversación del paso 2 «Hablar», que tiene su propio historial
// (el chat de siempre puede llevar entradas del diario y no debe entrar en ella). ADITIVA e idempotente; debe coincidir con los modelos message y ChatTurn (db:drift).
// El down quita la columna: los mensajes guiados volverían a verse como chat de siempre. Guarda común de ES-59.
const TABLES = ['Messages', 'ChatTurns'];

async function up(arg) {
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    for (const table of TABLES) await sequelize.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "mode" VARCHAR(10)`, { transaction });
  });
}

async function down(arg) {
  require('../scripts/guard-down.cjs')('20261216010000-es469-guided-chat');
  const sequelize = arg.sequelize || arg;
  await sequelize.transaction(async (transaction) => {
    for (const table of TABLES) await sequelize.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "mode"`, { transaction });
  });
}

module.exports = { up, down };
