const path = require('node:path');
const { existsSync, writeFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const environmentFile = path.join(__dirname, '.env');
if (!existsSync(environmentFile)) {
  writeFileSync(environmentFile,
    'HOST=127.0.0.1\nPORT=3000\nDB_PATH=./data/catalog.sqlite\n' +
    'CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000\nADMIN_TOKEN=' +
    randomBytes(24).toString('hex') + '\n', {mode: 0o600});
}
process.loadEnvFile(environmentFile);
const { createApp } = require('./app');
(async () => {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Неверный PORT.');
  const { app, database } = await createApp();
  const server = app.listen(port, host, () => {
    console.log('Белый холст: http://' + host + ':' + server.address().port);
    console.log('Управление: /admin.html. Ключ администратора находится в .env.');
  });
  function stop() { server.close(() => { database.close(); process.exit(0); }); }
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
})().catch(error => { console.error(error.message); process.exit(1); });
