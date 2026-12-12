const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
(async () => {
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    throw new Error('Добавьте TURSO_DATABASE_URL и TURSO_AUTH_TOKEN в .env.');
  }
  const { createClient } = require('@libsql/client/web');
  const db = createClient({url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN});
  try {
    const statements = readFileSync(path.join(root, 'schema.sql'), 'utf8').split(';').map(sql => sql.trim()).filter(Boolean);
    await db.batch(statements, 'write');
    const transaction = await db.transaction('write');
    try {
      const result = await transaction.execute("SELECT value FROM settings WHERE name = 'seed_version'");
      if (!result.rows.length) {
        const seeds = readFileSync(path.join(root, 'seed.sql'), 'utf8').split(';').map(sql => sql.trim()).filter(Boolean);
        for (const sql of seeds) await transaction.execute(sql);
        await transaction.execute("INSERT INTO settings VALUES ('seed_version', '1')");
      }
      await transaction.commit();
    } catch (error) { await transaction.rollback(); throw error; }
    finally { transaction.close(); }
    console.log('Облачная база подготовлена. Повторный запуск не дублирует записи.');
  } finally { db.close(); }
})().catch(error => { console.error(error.message); process.exit(1); });
