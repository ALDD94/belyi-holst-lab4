CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK(length(description) BETWEEN 1 AND 500),
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  visual_key TEXT NOT NULL CHECK(visual_key IN
    ('watercolor', 'brushes', 'sketchbook', 'gouache', 'pencils', 'canvas')),
  search_terms TEXT NOT NULL DEFAULT '' CHECK(length(search_terms) <= 200),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS products_category_id ON products(category_id);

CREATE TABLE IF NOT EXISTS settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
