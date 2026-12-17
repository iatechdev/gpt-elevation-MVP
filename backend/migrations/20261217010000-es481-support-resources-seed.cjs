// ES-481 · Siembra las líneas de ayuda verificadas del piloto (CO y DK) en ContactEntries (ES-193). Los datos están en migrations/data/es481-support-resources.json.
// ADITIVA e idempotente: no inserta una fila si ya hay una del mismo país y contacto (activa o no, editada o no), y no toca ninguna otra fila.
// Cada fila sembrada deja su registro en ContactEntryAudits (acción «create», actor «ES-481 migración»). Una fila editada después desde Contenido pasa a ser de quien la editó.
// Reversible: el down borra SOLO las filas que esta migración sembró y que nadie editó (updatedBy sigue siendo la marca de la siembra), con su auditoría; exige ALLOW_DESTRUCTIVE_MIGRATION=true (ES-59).
// Contrato doble: la prueba la llama con up(sequelize); sequelize-cli (ES-59) con up(queryInterface).
const path = require('node:path');
const fs = require('node:fs');

const SEED = path.join(__dirname, 'data', 'es481-support-resources.json');
const load = () => JSON.parse(fs.readFileSync(SEED, 'utf8'));

async function up(arg) {
  const sequelize = arg.sequelize || arg;
  const seed = load();
  await sequelize.transaction(async (transaction) => {
    for (const entry of seed.entries) {
      const [found] = await sequelize.query('SELECT 1 FROM "ContactEntries" WHERE "country" = :country AND "contact" = :contact LIMIT 1',
        { replacements: { country: entry.country, contact: entry.contact }, type: 'SELECT', transaction });
      if (found) continue;
      const [row] = await sequelize.query(`INSERT INTO "ContactEntries"
        ("country", "name", "contact", "descriptionEs", "descriptionEn", "position", "active", "source", "verifiedBy", "verifiedAt", "version", "updatedBy", "createdAt", "updatedAt")
        VALUES (:country, :name, :contact, :descriptionEs, :descriptionEn, :position, true, :source, :verifiedBy, :verifiedAt, 1, :seededBy, now(), now()) RETURNING *`,
      { replacements: { ...entry, verifiedBy: seed.verifiedBy, verifiedAt: seed.verifiedAt, seededBy: seed.seededBy }, type: 'SELECT', transaction });
      const snapshot = JSON.stringify({ id: row.id, country: row.country, name: row.name, contact: row.contact, active: row.active, position: row.position, verifiedAt: seed.verifiedAt, version: 1 });
      await sequelize.query('INSERT INTO "ContactEntryAudits" ("entryId", "action", "actorId", "actorName", "snapshot", "createdAt") VALUES (:id, \'create\', NULL, :seededBy, :snapshot, now())',
        { replacements: { id: row.id, seededBy: seed.seededBy, snapshot }, transaction });
    }
  });
}

async function down(queryInterface) {
  require('../scripts/guard-down.cjs')('20261217010000-es481-support-resources-seed');
  const seed = load();
  await queryInterface.sequelize.transaction(async (transaction) => {
    for (const entry of seed.entries) {
      const rows = await queryInterface.sequelize.query('SELECT "id" FROM "ContactEntries" WHERE "country" = :country AND "contact" = :contact AND "updatedBy" = :seededBy',
        { replacements: { country: entry.country, contact: entry.contact, seededBy: seed.seededBy }, type: 'SELECT', transaction });
      for (const { id } of rows) {
        await queryInterface.sequelize.query('DELETE FROM "ContactEntryAudits" WHERE "entryId" = :id', { replacements: { id }, transaction });
        await queryInterface.sequelize.query('DELETE FROM "ContactEntries" WHERE "id" = :id', { replacements: { id }, transaction });
      }
    }
  });
}

module.exports = { up, down };
