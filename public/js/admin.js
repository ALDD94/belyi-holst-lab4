document.addEventListener('DOMContentLoaded', async () => {
  const form = document.querySelector('#product-form');
  const status = document.querySelector('#admin-status');
  const list = document.querySelector('#admin-list');
  const key = document.querySelector('#admin-token');
  const loader = document.querySelector('#admin-loader');
  const retry = document.querySelector('#retry-admin');
  let busy = false;
  let ready = false;
  let products = [];

  async function api(url, method = 'GET', body) {
    const options = { method, headers: {} };
    if (method !== 'GET') options.headers.Authorization = 'Bearer ' + key.value.trim();
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return HolstNetwork.request(url, options);
  }
  function lock(value, message = 'Загрузка каталога…') {
    busy = value;
    loader.hidden = !value;
    document.querySelector('#admin-loading-text').textContent = message;
    form.setAttribute('aria-busy', String(value));
    for (const control of form.elements) control.disabled = value || !ready;
    for (const control of list.querySelectorAll('button')) control.disabled = value;
    key.disabled = value;
    retry.disabled = value;
  }
  function failure(error, mutation = false) {
    let message = error.message;
    if (mutation && /связи|15 секунд|неверный ответ/.test(message)) {
      message += ' Результат операции неизвестен. Сначала обновите список, чтобы избежать повторного добавления.';
      retry.hidden = false;
    }
    status.textContent = message;
    HolstNetwork.toast(message, true);
  }
  function resetForm() {
    form.reset();
    document.querySelector('#product-id').value = '';
    document.querySelector('#form-title').textContent = 'Добавить материал';
  }
  function render() {
    list.replaceChildren();
    for (const product of products) {
      const item = document.createElement('article');
      item.className = 'admin-item';
      const title = document.createElement('h3');
      title.textContent = '#' + product.id + ' ' + product.title;
      const category = document.createElement('p');
      category.textContent = product.category_name;
      const actions = document.createElement('div');
      actions.className = 'admin-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'button button-outline';
      edit.textContent = 'Изменить';
      edit.addEventListener('click', async () => {
        if (busy) return;
        lock(true, 'Загрузка материала…');
        try {
          const current = await api('/api/products/' + product.id);
          document.querySelector('#product-id').value = current.id;
          document.querySelector('#title').value = current.title;
          document.querySelector('#description').value = current.description;
          document.querySelector('#category-id').value = current.category_id;
          document.querySelector('#visual-key').value = current.visual_key;
          document.querySelector('#search-terms').value = current.search_terms;
          document.querySelector('#form-title').textContent = 'Изменить материал #' + current.id;
          form.scrollIntoView({ behavior: 'smooth' });
        } catch (error) { failure(error); }
        finally { lock(false); }
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button button-outline';
      remove.textContent = 'Удалить';
      remove.addEventListener('click', async () => {
        if (busy || !confirm('Удалить материал «' + product.title + '»?')) return;
        lock(true, 'Удаление материала…');
        try {
          await api('/api/products/' + product.id, 'DELETE');
          products = products.filter(current => current.id !== product.id);
          if (document.querySelector('#product-id').value === String(product.id)) resetForm();
          render();
          status.textContent = 'Материал удалён.';
          HolstNetwork.toast(status.textContent);
        } catch (error) { failure(error, true); }
        finally { lock(false); }
      });
      actions.append(edit, remove);
      item.append(title, category, actions);
      list.append(item);
    }
    if (!products.length) list.textContent = 'В каталоге пока нет материалов.';
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !ready || !form.reportValidity()) return;
    if (!key.value.trim()) {
      failure(new Error('Для сохранения введите ключ администратора.'));
      key.focus();
      return;
    }
    const product = {
      title: document.querySelector('#title').value,
      description: document.querySelector('#description').value,
      category_id: Number(document.querySelector('#category-id').value),
      visual_key: document.querySelector('#visual-key').value,
      search_terms: document.querySelector('#search-terms').value
    };
    const id = document.querySelector('#product-id').value;
    lock(true, 'Сохранение материала…');
    try {
      const saved = await api('/api/products' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', product);
      const position = products.findIndex(current => current.id === saved.id);
      if (position === -1) products.push(saved);
      else products[position] = saved;
      render();
      resetForm();
      status.textContent = 'Материал #' + saved.id + ' сохранён.';
      HolstNetwork.toast(status.textContent);
    } catch (error) { failure(error, true); }
    finally { lock(false); }
  });
  document.querySelector('#cancel-edit').addEventListener('click', resetForm);
  async function load() {
    if (busy) return;
    lock(true);
    retry.hidden = true;
    try {
      const [categories, current] = await Promise.all([api('/api/categories'), api('/api/products')]);
      const select = document.querySelector('#category-id');
      const selected = select.value;
      select.replaceChildren();
      for (const category of categories) {
        const option = document.createElement('option');
        option.value = category.id;
        option.textContent = category.name;
        select.append(option);
      }
      if (selected) select.value = selected;
      products = current;
      ready = true;
      render();
      status.textContent = 'Каталог загружен. Для сохранения введите ключ администратора.';
    } catch (error) {
      failure(error);
      retry.hidden = false;
    } finally { lock(false); }
  }
  retry.addEventListener('click', load);
  await load();
});
