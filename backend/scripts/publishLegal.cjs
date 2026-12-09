// ES-452 · Publica una versión NUEVA de los documentos legales (backend/seeds/legalSeed.json) cuando ya hay una vigente, y permite volver a la anterior.
// seedLegal.cjs solo sirve para la primera publicación: con una vigente no hace nada.
//
//   node scripts/publishLegal.cjs                     publica la semilla del repo (la vigente pasa a «archivada»)
//   node scripts/publishLegal.cjs --restore <versión> vuelve al texto de una publicación archivada (como publicación nueva «<versión>-r1»)
//
// En staging o producción, solo con confirmación de Mauricio y con DATABASE_URL del entorno destino.
// TODO ocurre en una transacción con un candado: o queda publicada completa o no cambia nada, y dos ejecuciones a la vez no se cruzan.
// IDEMPOTENTE: repetirlo con lo mismo ya publicado no cambia nada. No toca Users.termsVersion/acceptedAt. No imprime contenido.
// Lo archivado es inmutable (disparadores de la migración ES-336): por eso «volver atrás» copia el texto anterior en una publicación nueva.
const { prepareDocuments, SeedError } = require('./seedLegal.cjs');

const SELECT = 'SELECT';
const lock = (sequelize, transaction) => sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('elevation_legal_publish'))`, { transaction });

const releases = (sequelize, transaction) => sequelize.query('SELECT "id", "version", "status", "changeKind" FROM "LegalReleases"', { type: SELECT, transaction });

const documentsOf = (sequelize, releaseId, transaction) => sequelize.query(
  'SELECT "docKey", "lang", "content", "contentHash" AS "hash" FROM "LegalDocumentVersions" WHERE "releaseId" = :id ORDER BY "docKey", "lang"',
  { replacements: { id: releaseId }, type: SELECT, transaction });

// ¿La publicación tiene ya exactamente estos textos (en las claves pedidas)?
const sameTexts = (stored, wanted) => wanted.every((doc) => stored.some((s) => s.docKey === doc.docKey && s.lang === doc.lang && s.hash === doc.hash));

// Archiva la vigente (si la hay) y publica `documents` como `version`. Los documentos de la vigente que no vengan en `documents` se copian tal cual, para no despublicar ninguno.
async function replacePublished(sequelize, transaction, { current, version, changeKind, notes, documents }) {
  const previous = current ? await documentsOf(sequelize, current.id, transaction) : [];
  const keys = new Set(documents.map((d) => d.docKey));
  const carried = previous.filter((d) => !keys.has(d.docKey));
  if (current) await sequelize.query(`UPDATE "LegalReleases" SET "status" = 'archived' WHERE "id" = :id`, { replacements: { id: current.id }, transaction });
  const [created] = await sequelize.query(
    `INSERT INTO "LegalReleases" ("version", "status", "changeKind", "effectiveFrom", "notes") VALUES (:version, 'draft', :changeKind, now(), :notes) RETURNING "id"`,
    { replacements: { version, changeKind, notes }, type: SELECT, transaction });
  for (const doc of [...documents, ...carried]) {
    await sequelize.query(
      `INSERT INTO "LegalDocumentVersions" ("releaseId", "docKey", "lang", "content", "contentHash") VALUES (:id, :docKey, :lang, CAST(:content AS jsonb), :hash)`,
      { replacements: { id: created.id, docKey: doc.docKey, lang: doc.lang, content: JSON.stringify(doc.content), hash: doc.hash }, transaction });
  }
  await sequelize.query(`UPDATE "LegalReleases" SET "status" = 'published', "publishedAt" = now() WHERE "id" = :id`, { replacements: { id: created.id }, transaction });
  return { published: true, version, replaced: current ? current.version : null, documents: documents.length + carried.length, carried: [...new Set(carried.map((d) => d.docKey))] };
}

async function publishLegal(sequelize, { seed = require('../seeds/legalSeed.json'), termsVersion = require('../utils/terms').TERMS.version } = {}) {
  const documents = prepareDocuments(seed, termsVersion);
  return sequelize.transaction(async (transaction) => {
    await lock(sequelize, transaction);
    const all = await releases(sequelize, transaction);
    const current = all.find((r) => r.status === 'published') ?? null;
    if (current && current.version === seed.version) {
      if (!sameTexts(await documentsOf(sequelize, current.id, transaction), documents)) {
        throw new SeedError('content_differs', `La versión ${seed.version} ya está publicada con otro texto: un cambio de texto necesita una versión nueva.`);
      }
      return { published: false, reason: 'already_published', version: current.version };
    }
    if (all.some((r) => r.version === seed.version)) throw new SeedError('version_exists', `La versión ${seed.version} ya existe y no está vigente: no se puede volver a usar.`);
    if (all.some((r) => r.status === 'draft')) throw new SeedError('draft_exists', 'Hay un borrador sin publicar en la base: revísalo antes (solo puede haber uno).');
    return replacePublished(sequelize, transaction, {
      current, version: seed.version, changeKind: seed.changeKind === 'minor' ? 'minor' : 'material', notes: `Publicación desde la semilla del repo (ES-452)`, documents,
    });
  });
}

async function restoreLegal(sequelize, version) {
  return sequelize.transaction(async (transaction) => {
    await lock(sequelize, transaction);
    const all = await releases(sequelize, transaction);
    const source = all.find((r) => r.version === version && r.status === 'archived');
    if (!source) throw new SeedError('not_archived', `No hay una publicación archivada con la versión ${version}.`);
    const current = all.find((r) => r.status === 'published') ?? null;
    const documents = await documentsOf(sequelize, source.id, transaction);
    if (current) {
      const now = await documentsOf(sequelize, current.id, transaction);
      if (now.length === documents.length && sameTexts(now, documents)) return { published: false, reason: 'already_published', version: current.version };
    }
    if (all.some((r) => r.status === 'draft')) throw new SeedError('draft_exists', 'Hay un borrador sin publicar en la base: revísalo antes (solo puede haber uno).');
    let n = 1;
    while (all.some((r) => r.version === `${version}-r${n}`)) n += 1;
    return replacePublished(sequelize, transaction, { current, version: `${version}-r${n}`, changeKind: source.changeKind, notes: `Vuelta al texto de ${version} (ES-452)`, documents });
  });
}

module.exports = { publishLegal, restoreLegal };

if (require.main === module) {
  const args = process.argv.slice(2);
  const restore = args[0] === '--restore' ? args[1] : null;
  if (args.length && !(restore && args.length === 2)) {
    console.error('Uso: node scripts/publishLegal.cjs [--restore <versión>]');
    process.exit(2);
  }
  const { sequelize } = require('../database');
  (async () => {
    await sequelize.authenticate();
    console.log(JSON.stringify(restore ? await restoreLegal(sequelize, restore) : await publishLegal(sequelize)));
  })().catch((error) => {
    console.error(error instanceof SeedError ? error.message : 'No se pudo publicar; no cambió nada.');
    process.exitCode = 1;
  }).finally(() => sequelize.close());
}
