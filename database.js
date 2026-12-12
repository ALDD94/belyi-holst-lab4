const { DatabaseSync } = require('node:sqlite');
const { mkdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

async function openDatabase() {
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
