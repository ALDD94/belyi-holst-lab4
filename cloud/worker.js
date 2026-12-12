const seed = {"categories": [{"id": 1, "name": "Краски", "slug": "paint"}, {"id": 2, "name": "Инструменты", "slug": "tools"}, {"id": 3, "name": "Бумага и холсты", "slug": "paper"}], "products": [{"id": 1, "title": "Акварельная палитра", "description": "Для прозрачных слоёв и лёгких цветовых переходов.", "category_id": 1, "visual_key": "watercolor", "search_terms": "акварель краски цвет", "created_at": "2026-12-12T14:14:57.676Z", "updated_at": "2026-12-12T14:14:57.676Z"}, {"id": 2, "title": "Набор кистей", "description": "Разные формы для деталей, заливок и фактурных мазков.", "category_id": 2, "visual_key": "brushes", "search_terms": "кисти набор рисование", "created_at": "2026-12-12T14:14:57.676Z", "updated_at": "2026-12-12T14:14:57.676Z"}, {"id": 3, "title": "Скетчбук для идей", "description": "Место для набросков, наблюдений и быстрых зарисовок.", "category_id": 3, "visual_key": "sketchbook", "search_terms": "скетчбук бумага блокнот", "created_at": "2026-12-12T14:14:57.676Z", "updated_at": "2026-12-12T14:14:57.676Z"}, {"id": 4, "title": "Цветная гуашь", "description": "Плотный цвет для смелых форм и выразительных работ.", "category_id": 1, "visual_key": "gouache", "search_terms": "гуашь краски набор", "created_at": "2026-12-12T14:14:57.676Z", "updated_at": "2026-12-12T14:14:57.676Z"}, {"id": 5, "title": "Графитные карандаши", "description": "Для лёгких линий, штриховки и тональных этюдов.", "category_id": 2, "visual_key": "pencils", "search_terms": "карандаши графит скетч", "created_at": "2026-12-12T14:14:57.676Z", "updated_at": "2026-12-12T14:14:57.676Z"}, {"id": 6, "title": "Холст для живописи", "description": "Чистая поверхность, с которой начинается новая история.", "category_id": 3, "visual_key": "canvas", "search_terms": "холст подрамник живопись", "created_at": "2026-12-12T14:14:57.676Z", "updated_at": "2026-12-12T14:14:57.676Z"}]};
let initialized;
async function initialize(db) {
  if (!initialized) {
    initialized = (async () => {
      const guard = " NOT EXISTS (SELECT 1 FROM settings WHERE name='seed_version')";
      const commands = [];
      for (const category of seed.categories) {
        commands.push(db.prepare('INSERT INTO categories(id,name,slug) SELECT ?,?,? WHERE' + guard)
          .bind(category.id, category.name, category.slug));
      }
      for (const product of seed.products) {
        commands.push(db.prepare('INSERT INTO products(title,description,category_id,visual_key,search_terms) SELECT ?,?,?,?,? WHERE' + guard)
          .bind(product.title, product.description, product.category_id, product.visual_key, product.search_terms));
      }
      commands.push(db.prepare("INSERT OR IGNORE INTO settings(name,value) VALUES('seed_version','1')"));
      await db.batch(commands);
    })().catch(error => { initialized = null; throw error; });
  }
  await initialized;
}
const select = `SELECT products.*, categories.name AS category_name, categories.slug AS category_slug
  FROM products JOIN categories ON categories.id=products.category_id`;
const visuals = new Set(['watercolor','brushes','sketchbook','gouache','pencils','canvas']);
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {status, headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
}
async function authorized(request, env) {
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 24) return false;
  const encode = new TextEncoder();
  const actual = new Uint8Array(await crypto.subtle.digest('SHA-256', encode.encode(request.headers.get('Authorization') || '')));
  const expected = new Uint8Array(await crypto.subtle.digest('SHA-256', encode.encode('Bearer ' + env.ADMIN_TOKEN)));
  let difference = 0;
  for (let i=0;i<expected.length;i++) difference |= actual[i] ^ expected[i];
  return difference === 0;
}
async function validate(request, db) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return {error:'Используйте Content-Type: application/json.',status:415};
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > 16384) return {error:'Тело запроса превышает 16 КБ.',status:413};
  let body;
  try { body = JSON.parse(text); } catch { return {error:'Неверный формат JSON.',status:400}; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {error:'Тело запроса должно быть JSON-объектом.',status:400};
  const product = {};
  for (const [name,min,max] of [['title',1,120],['description',1,500],['search_terms',0,200]]) {
    const value = name==='search_terms' && body[name]===undefined ? '' : body[name];
    if (typeof value !== 'string' || value.trim().length<min || value.trim().length>max) return {error:'Неверное поле '+name+'.',status:400};
    product[name] = value.trim();
  }
  if (!Number.isSafeInteger(body.category_id) || !(await db.prepare('SELECT id FROM categories WHERE id=?').bind(body.category_id).first())) {
    return {error:'Указана несуществующая категория.',status:400};
  }
  if (!visuals.has(body.visual_key)) return {error:'Выберите существующий вариант оформления.',status:400};
  product.category_id=body.category_id; product.visual_key=body.visual_key;
  return {product};
}
async function api(request,env) {
  const url=new URL(request.url), method=request.method, db=env.DB;
  if (url.pathname === '/' || url.pathname === '/health') {
    return json({service:'Белый холст — API каталога',status:'ok',catalog:'https://aldd94.github.io/belyi-holst-lab4/catalog.html'});
  }
  await initialize(db);
  if (url.pathname==='/api/categories' && method==='GET') {
    return json((await db.prepare('SELECT * FROM categories ORDER BY id').all()).results);
  }
  const route=url.pathname.match(/^\/api\/products(?:\/([^/]+))?$/);
  if (!route) return json({error:'Маршрут API не найден.'},404);
  let id;
  if (route[1]) {
    id=Number(route[1]);
    if (!/^[1-9]\d*$/.test(route[1]) || !Number.isSafeInteger(id)) return json({error:'ID должен быть положительным целым числом.'},400);
  }
  if (method==='GET') {
    if (!id) return json((await db.prepare(select+' ORDER BY products.id').all()).results);
    const product=await db.prepare(select+' WHERE products.id=?').bind(id).first();
    return product ? json(product) : json({error:'Материал не найден.'},404);
  }
  if (!['POST','PUT','DELETE'].includes(method) || (method==='POST' && id) || (method!=='POST' && !id)) {
    return json({error:'Метод не поддерживается для этого адреса.'},405);
  }
  if (!(await authorized(request,env))) return json({error:'Для изменения каталога нужен ключ администратора.'},401,{'WWW-Authenticate':'Bearer'});
  if (method==='DELETE') {
    const result=await db.prepare('DELETE FROM products WHERE id=?').bind(id).run();
    return result.meta.changes ? new Response(null,{status:204}) : json({error:'Материал не найден.'},404);
  }
  const result=await validate(request,db);
  if (result.error) return json({error:result.error},result.status);
  const p=result.product;
  if (method==='POST') {
    const created=await db.prepare('INSERT INTO products(title,description,category_id,visual_key,search_terms) VALUES(?,?,?,?,?) RETURNING *')
      .bind(p.title,p.description,p.category_id,p.visual_key,p.search_terms).first();
    const category=await db.prepare('SELECT name,slug FROM categories WHERE id=?').bind(created.category_id).first();
    return json({...created,category_name:category.name,category_slug:category.slug},201,{'Location':'/api/products/'+created.id});
  }
  const updated=await db.prepare("UPDATE products SET title=?,description=?,category_id=?,visual_key=?,search_terms=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? RETURNING *")
    .bind(p.title,p.description,p.category_id,p.visual_key,p.search_terms,id).first();
  if (!updated) return json({error:'Материал не найден.'},404);
  const category=await db.prepare('SELECT name,slug FROM categories WHERE id=?').bind(updated.category_id).first();
  return json({...updated,category_name:category.name,category_slug:category.slug});
}
export default {
  async fetch(request,env) {
    const origin=request.headers.get('Origin');
    const allowed=new Set((env.CORS_ORIGINS || 'https://aldd94.github.io').split(',').map(value=>value.trim()));
    const headers={'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Cache-Control':'no-store'};
    if (origin && !allowed.has(origin)) return json({error:'Источник запроса не разрешён.'},403,headers);
    if (origin) headers['Access-Control-Allow-Origin']=origin;
    if (request.method==='OPTIONS') return new Response(null,{status:204,headers});
    try {
      const response=await api(request,env);
      const responseHeaders=new Headers(response.headers);
      for (const [name,value] of Object.entries(headers)) responseHeaders.set(name,value);
      return new Response(response.body,{status:response.status,headers:responseHeaders});
    } catch(error) {
      console.error('Catalog API:',error.message);
      return json({error:'Сервис временно недоступен. Повторите попытку позже.'},500,headers);
    }
  }
};
