// ES-465 · Catálogo de cargos y competencias de Colombia (tablas esm_*, 15 tablas, SOLO LECTURA). Borrador editorial: origen = respaldo de Alejo del 23-nov-2026.
// ADITIVA e idempotente: CREATE TABLE/INDEX IF NOT EXISTS y carga con ON CONFLICT DO NOTHING por clave primaria (una segunda ejecución no duplica ni pisa ediciones).
// No toca ninguna tabla existente. Sin salary_* ni nombre de empleador. Los anuncios son una muestra intencional, no mercado.
// Contrato doble: la prueba la llama con up(sequelize); sequelize-cli (ES-59) con up(queryInterface).
const path = require('node:path');
const fs = require('node:fs');
const { TABLES, SQL_TYPE, createSql, indexSql } = require('../seeds/esm/schema.cjs');

const SEED = path.join(__dirname, 'data', 'es465-esm-catalog.json');

async function up(arg) {
  const sequelize = arg.sequelize || arg;
  const seed = JSON.parse(fs.readFileSync(SEED, 'utf8'));
  await sequelize.transaction(async (transaction) => {
    for (const t of TABLES) {
      await sequelize.query(createSql(t), { transaction });
      for (const sql of indexSql(t)) await sequelize.query(sql, { transaction });
      // ES-117: toda tabla nueva activa RLS en su propia migración (sin política: la API pública de Supabase no la lee ni escribe). ENABLE es idempotente.
      await sequelize.query(`ALTER TABLE "${t.name}" ENABLE ROW LEVEL SECURITY`, { transaction });
    }
    for (const t of TABLES) {
      const cols = t.columns.map(([c]) => `"${c}"`).join(', ');
      const values = t.columns.map(([, kind], i) => `$${i + 1}::${SQL_TYPE[kind]}`).join(', ');
      const sql = `INSERT INTO "${t.name}" (${cols}) VALUES (${values}) ON CONFLICT DO NOTHING`;
      for (const row of seed.tables[t.name]) {
        const bind = row.map((v, i) => (t.columns[i][1] === 'j' && v !== null ? JSON.stringify(v) : v));
        await sequelize.query(sql, { bind, transaction });
      }
    }
  });
}

// Destructiva (quita el catálogo importado): exige ALLOW_DESTRUCTIVE_MIGRATION=true (ES-59). El catálogo se vuelve a cargar con `up`.
async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261215010000-es465-esm-catalog');
  await queryInterface.sequelize.transaction(async (transaction) => {
    for (const t of [...TABLES].reverse()) await queryInterface.sequelize.query(`DROP TABLE IF EXISTS "${t.name}"`, { transaction });
  });
}

module.exports = { up, down };
