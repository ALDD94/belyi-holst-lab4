const serverless = require('serverless-http');
const { createApp } = require('../../app');
let handler;
exports.handler = async (event, context) => {
  try {
    if (!handler) handler = createApp().then(({app}) => serverless(app)).catch(error => { handler = null; throw error; });
    return await (await handler)(event, context);
  } catch (error) {
    console.error('API initialization failed:', error.message);
    return {statusCode: 503, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({error: 'Сервис временно недоступен. Проверьте настройки сервера.'})};
  }
};
