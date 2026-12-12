const express = require('express');
const path = require('node:path');
const { timingSafeEqual } = require('node:crypto');
const { openDatabase } = require('./database');

async function createApp() {
const token = process.env.ADMIN_TOKEN || '';
if (token.length < 24) throw new Error('ADMIN_TOKEN должен содержать минимум 24 символа.');
const origins = new Set((process.env.CORS_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean));
const database = await openDatabase();
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use('/api', (request, response, next) => {
  response.set('Cache-Control', 'no-store');
  response.vary('Origin');
  const origin = request.get('Origin');
  const ownOrigin = request.protocol + '://' + request.get('host');
  if (origin && origin !== ownOrigin && !origins.has(origin)) {
    return response.status(403).json({ error: 'Источник запроса не разрешён.' });
  }
  if (origin) {
    response.set('Access-Control-Allow-Origin', origin);
  }
  response.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  response.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Catalog-Key');
  if (request.method === 'OPTIONS') {
    return response.sendStatus(204);
  }
  next();
});
app.use('/api', express.json({ limit: '16kb' }));

function requireAdmin(request, response, next) {
  const expected = Buffer.from(token);
  const received = Buffer.from(request.get('X-Catalog-Key') || (request.get('Authorization') || '').replace(/^Bearer /, ''));
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    response.set('WWW-Authenticate', 'Bearer');
    return response.status(401).json({ error: 'Для изменения каталога нужен ключ администратора.' });
  }
  next();
}

function validateId(request, response, next) {
  const raw = request.params.id;
  const id = Number(raw);
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(id)) {
    return response.status(400).json({ error: 'ID должен быть положительным целым числом.' });
  }
  request.productId = id;
  next();
}

const selectProduct = `SELECT products.*, categories.name AS category_name,
  categories.slug AS category_slug FROM products
  JOIN categories ON categories.id = products.category_id`;
const allProducts = database.prepare(selectProduct + ' ORDER BY products.id');
const oneProduct = database.prepare(selectProduct + ' WHERE products.id = ?');
const categoryExists = database.prepare('SELECT id FROM categories WHERE id = ?');
const visuals = new Set(['watercolor', 'brushes', 'sketchbook', 'gouache', 'pencils', 'canvas']);

async function validateProduct(request, response, next) {
  if (!request.is('application/json')) {
    return response.status(415).json({ error: 'Используйте Content-Type: application/json.' });
  }
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return response.status(400).json({ error: 'Тело запроса должно быть JSON-объектом.' });
  }
  const fields = [['title', 1, 120], ['description', 1, 500], ['search_terms', 0, 200]];
  const product = {};
  for (const [name, minimum, maximum] of fields) {
    let value = body[name];
    if (name === 'search_terms' && value === undefined) {
      value = '';
    }
    if (typeof value !== 'string' || value.trim().length < minimum ||
        value.trim().length > maximum) {
      return response.status(400).json({ error: 'Неверное поле ' + name + '.' });
    }
    product[name] = value.trim();
  }
  if (!Number.isSafeInteger(body.category_id) || !(await categoryExists.get(body.category_id))) {
    return response.status(400).json({ error: 'Указана несуществующая категория.' });
  }
  if (!visuals.has(body.visual_key)) {
    return response.status(400).json({ error: 'Выберите существующий вариант оформления.' });
  }
  product.category_id = body.category_id;
  product.visual_key = body.visual_key;
  request.product = product;
  next();
}

app.get('/api/categories', async (request, response) => {
  response.json(await database.prepare('SELECT * FROM categories ORDER BY id').all());
});
app.get('/api/products', async (request, response) => {
  response.json(await allProducts.all());
});
app.get('/api/products/:id', validateId, async (request, response) => {
  const product = await oneProduct.get(request.productId);
  if (!product) {
    return response.status(404).json({ error: 'Материал не найден.' });
  }
  response.json(product);
});
app.post('/api/products', requireAdmin, validateProduct, async (request, response) => {
  const product = request.product;
  const result = await database.prepare(`INSERT INTO products
    (title, description, category_id, visual_key, search_terms)
    VALUES (?, ?, ?, ?, ?)`).run(product.title, product.description,
    product.category_id, product.visual_key, product.search_terms);
  const id = Number(result.lastInsertRowid);
  response.location('/api/products/' + id).status(201).json(await oneProduct.get(id));
});
app.put('/api/products/:id', requireAdmin, validateId, validateProduct,
  async (request, response) => {
    const product = request.product;
    const result = await database.prepare(`UPDATE products SET title = ?, description = ?,
      category_id = ?, visual_key = ?, search_terms = ?,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).run(
      product.title, product.description, product.category_id,
      product.visual_key, product.search_terms, request.productId);
    if (result.changes === 0) {
      return response.status(404).json({ error: 'Материал не найден.' });
    }
    response.json(await oneProduct.get(request.productId));
  });
app.delete('/api/products/:id', requireAdmin, validateId, async (request, response) => {
  const result = await database.prepare('DELETE FROM products WHERE id = ?').run(request.productId);
  if (result.changes === 0) {
    return response.status(404).json({ error: 'Материал не найден.' });
  }
  response.status(204).end();
});
app.use('/api', async (request, response) => {
  response.status(404).json({ error: 'Маршрут API не найден.' });
});
app.use(express.static(path.join(__dirname, 'public')));
app.use((error, request, response, next) => {
  if (error.type === 'entity.parse.failed') {
    return response.status(400).json({ error: 'Неверный формат JSON.' });
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ error: 'Тело запроса превышает 16 КБ.' });
  }
  console.error(error.message);
  response.status(500).json({ error: 'Внутренняя ошибка сервера.' });
});

return { app, database };
}
module.exports = { createApp };
