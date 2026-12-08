const toggle = document.querySelector('#knowledge-search-toggle');
const dialog = document.querySelector('#knowledge-search');
const field = dialog.querySelector('input');
const list = dialog.querySelector('ol');
const status = dialog.querySelector('[role="status"]');
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '').replaceAll('\u0111', 'd');
let entries;

async function openSearch() {
  dialog.showModal();
  field.focus();
  if (!entries) {
    try {
      const response = await fetch(dialog.dataset.index);
      if (!response.ok) throw new Error('Search index unavailable');
      entries = (await response.json()).map((entry) => ({
        ...entry, name: normalize(entry.title), terms: normalize([entry.title, entry.parent, entry.summary].join(' ')),
      }));
    } catch {
      status.textContent = dialog.dataset.error;
      return;
    }
  }
  renderResults();
}

function renderResults() {
  if (!entries) return;
  const query = normalize(field.value).trim().split(/\s+/).filter(Boolean);
  const matches = query.length
    ? entries.filter((entry) => query.every((part) => entry.terms.includes(part)))
    : entries.filter((entry) => !entry.parent);
  const phrase = query.join(' ');
  const score = (entry) => entry.name.includes(phrase) ? 2 : query.every((part) => entry.name.includes(part)) ? 1 : 0;
  const visible = matches.sort((a, b) => score(b) - score(a)).slice(0, 8);
  list.replaceChildren(...visible.map((entry) => {
    const item = document.createElement('li');
    const a = document.createElement('a');
    a.href = new URL(entry.path, new URL(dialog.dataset.index, document.baseURI));
    a.textContent = entry.title;
    item.append(a);
    return item;
  }));
  status.textContent = matches.length ? '' : dialog.dataset.empty;
}

toggle.addEventListener('click', openSearch);
field.addEventListener('input', renderResults);
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!dialog.open) openSearch();
  }
});

// the copy button only appears where copying can work
for (const button of document.querySelectorAll('[data-copy-link]')) {
  if (!navigator.clipboard) continue;
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copyLink);
      button.textContent = button.dataset.done;
    } catch {
      button.textContent = button.dataset.fail;
    }
  });
}
