const { mkdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

async function openDatabase() {
  if (process.env.TURSO_DATABASE_URL) {
    const { createClient } = require('@libsql/client/web');
    const client = createClient({url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN});
    // Schema and seed are applied once by scripts/init-cloud.js before deployment.
    return {
      prepare(sql) {
        return {
          async all(...args) { return (await client.execute({sql, args})).rows; },
          async get(...args) { return (await client.execute({sql, args})).rows[0]; },
          async run(...args) {
            const result = await client.execute({sql, args});
            return {changes: result.rowsAffected, lastInsertRowid: result.lastInsertRowid};
          }
        };
      },
      close() { client.close(); }
    };
  }
  if (process.env.NETLIFY) throw new Error('Для хостинга задайте TURSO_DATABASE_URL и TURSO_AUTH_TOKEN.');
  const { DatabaseSync } = require('node:sqlite');
  const filename = path.resolve(__dirname, process.env.DB_PATH || 'data/catalog.sqlite');
  mkdirSync(path.dirname(filename), { recursive: true });
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  database.exec(readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const initialized = database.prepare(
    'SELECT value FROM settings WHERE name = ?'
  ).get('seed_version');
  if (!initialized) {
    database.exec('BEGIN');
    try {
      database.exec(readFileSync(path.join(__dirname, 'seed.sql'), 'utf8'));
      database.prepare('INSERT INTO settings (name, value) VALUES (?, ?)')
        .run('seed_version', '1');
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      database.close();
      throw error;
    }
  }
  return database;
}

module.exports = { openDatabase };
