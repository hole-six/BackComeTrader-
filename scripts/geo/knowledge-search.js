const toggle = document.querySelector('#knowledge-search-toggle');
const dialog = document.querySelector('#knowledge-search');
const field = dialog.querySelector('input');
const list = dialog.querySelector('ol');
const status = dialog.querySelector('[role="status"]');
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '')
  .replaceAll('\u0111', 'd').replace(/[^a-z0-9]+/g, ' ').trim();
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
        aliases: (entry.aliases ?? []).map(normalize),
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
  const phrase = normalize(field.value);
  const words = phrase.split(' ');
  const includesAll = (text) => words.every((word) => text.includes(word));
  const matches = phrase ? entries.flatMap((entry) => {
    if (entry.aliases.includes(phrase)) return [{ entry, score: 4 }];
    if (entry.name.includes(phrase)) return [{ entry, score: 3 }];
    if (entry.aliases.some(includesAll)) return [{ entry, score: 2 }];
    if (includesAll(entry.terms)) return [{ entry, score: includesAll(entry.name) ? 1 : 0 }];
    return [];
  }) : entries.filter((entry) => !entry.parent).map((entry) => ({ entry, score: 0 }));
  const visible = matches.sort((a, b) => b.score - a.score).slice(0, 8);
  list.replaceChildren(...visible.map(({ entry }) => {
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
