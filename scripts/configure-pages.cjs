const fs = require('node:fs');
const base = (process.env.API_BASE || '').trim().replace(/\/$/, '');
let url;
try { url = new URL(base); } catch { throw new Error('Задайте переменную репозитория API_BASE: HTTPS-адрес сервера.'); }
if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
  throw new Error('API_BASE должен быть HTTPS-адресом корня сервера без паролей, параметров и пути.');
}
fs.writeFileSync('public/js/config.js', 'window.HOLST_CONFIG = ' + JSON.stringify({apiBase: url.origin}) + ';\n');
console.log('Адрес API добавлен в конфигурацию клиентской части.');
