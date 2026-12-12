(() => {
  function toast(message, failure = false) {
    const region = document.querySelector('#toast-region');
    if (!region) return;
    const box = document.createElement('div');
    box.className = 'toast' + (failure ? ' toast-error' : '');
    box.setAttribute('role', failure ? 'alert' : 'status');
    const text = document.createElement('span');
    text.textContent = message;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Закрыть уведомление');
    close.addEventListener('click', () => box.remove());
    box.append(text, close);
    while (region.children.length >= 3) region.firstElementChild.remove();
    region.append(box);
    setTimeout(() => box.remove(), failure ? 12000 : 6000);
  }
  async function request(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const base = (window.HOLST_CONFIG?.apiBase || '').replace(/\/$/, '');
      if (!base && location.hostname.endsWith('.github.io')) {
        throw new Error('API ещё не подключён. Укажите адрес сервера в настройках публикации.');
      }
      const response = await fetch(base + url, { ...options, signal: controller.signal });
      if (response.status === 204) return null;
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error('Сервер вернул неверный ответ. Повторите попытку позже.');
      }
      if (!response.ok) {
        throw new Error(data.error || 'Ошибка сервера: ' + response.status + '.');
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('Сервер не ответил за 15 секунд. Проверьте соединение.');
      }
      if (error instanceof TypeError) {
        throw new Error('Нет связи с сервером. Проверьте интернет и попробуйте снова.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  window.HolstNetwork = { request, toast };
})();
