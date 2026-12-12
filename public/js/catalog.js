document.addEventListener('DOMContentLoaded', async () => {
  const grid = document.querySelector('.product-grid');
  const search = document.querySelector('#product-search');
  const filters = [...document.querySelectorAll('[data-filter]')];
  const empty = document.querySelector('.empty-state');
  const status = document.querySelector('#interest-note');
  const templates = new Map();
  for (const card of grid.children) {
    const visual = card.querySelector('.product-visual');
    const key = [...visual.classList].find(name => name.startsWith('visual-')).slice(7);
    templates.set(key, card.cloneNode(true));
  }
  let activeFilter = 'all';
  let products = [];
  const selected = new Set();
  grid.replaceChildren();
  status.textContent = 'Загружаем материалы…';

  const request = window.HolstNetwork.request;
  const loader = document.querySelector('#catalog-loader');
  const retry = document.querySelector('#retry-catalog');
  const refresh = document.querySelector('#refresh-catalog');
  let loading = false;
  let loaded = false;

  function render() {
    const query = search.value.trim().toLocaleLowerCase('ru');
    grid.replaceChildren();
    for (const product of products) {
      const text = (product.title + ' ' + product.description + ' ' +
        product.search_terms).toLocaleLowerCase('ru');
      if ((activeFilter !== 'all' && product.category_slug !== activeFilter) ||
          !text.includes(query)) {
        continue;
      }
      const card = templates.get(product.visual_key).cloneNode(true);
      card.dataset.id = product.id;
      card.querySelector('.product-type').textContent = product.category_name.toUpperCase();
      card.querySelector('h3').textContent = product.title;
      card.querySelector('.product-info p').textContent = product.description;
      const favorite = card.querySelector('.add-interest');
      favorite.textContent = 'В избранное ＋';
      if (selected.has(product.id)) {
        favorite.textContent = 'Добавлено ✓';
        favorite.classList.add('is-added');
      }
      favorite.addEventListener('click', () => {
        if (selected.has(product.id)) {
          selected.delete(product.id);
          status.textContent = 'Материал убран из избранного.';
        } else {
          selected.add(product.id);
          status.textContent = 'Материал добавлен в избранное на время просмотра страницы.';
        }
        render();
      });
      const details = document.createElement('button');
      details.className = 'text-link product-details';
      details.textContent = 'Подробнее';
      details.addEventListener('click', async () => {
        details.disabled = true;
        details.textContent = 'Загрузка…';
        try {
          const current = await request('/api/products/' + product.id);
          document.querySelector('#detail-title').textContent = current.title;
          document.querySelector('#detail-category').textContent = current.category_name;
          document.querySelector('#detail-description').textContent = current.description;
          document.querySelector('#product-dialog').showModal();
        } catch (error) {
          status.textContent = error.message;
          HolstNetwork.toast(error.message, true);
        } finally {
          details.disabled = false;
          details.textContent = 'Подробнее';
        }
      });
      card.querySelector('.product-info').append(details);
      grid.append(card);
    }
    empty.hidden = !loaded || grid.children.length !== 0;
  }

  search.addEventListener('input', render);
  for (const button of filters) {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.filter;
      for (const item of filters) {
        item.classList.toggle('selected', item === button);
      }
      render();
    });
  }
  document.querySelector('#close-details').addEventListener('click', () => {
    document.querySelector('#product-dialog').close();
  });
  async function load() {
    if (loading) return;
    loading = true;
    loader.hidden = false;
    retry.hidden = true;
    refresh.disabled = true;
    grid.setAttribute('aria-busy', 'true');
    status.textContent = 'Загружаем материалы…';
    try {
      const current = await request('/api/products');
      products = current;
      loaded = true;
      render();
      status.textContent = 'Загружено материалов: ' + products.length + '.';
    } catch (error) {
      status.textContent = error.message + ' Нажмите «Повторить загрузку».';
      retry.hidden = false;
      if (!loaded) empty.hidden = true;
      HolstNetwork.toast(error.message, true);
    } finally {
      loading = false;
      loader.hidden = true;
      refresh.disabled = false;
      grid.setAttribute('aria-busy', 'false');
    }
  }
  retry.addEventListener('click', load);
  refresh.addEventListener('click', load);
  await load();
});
