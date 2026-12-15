import { readFileSync } from 'node:fs';

export const EVERYDAY_QUESTION_PATH = 'data/backcom-everyday-questions-vi.json';
export const normalizeQuestion = (value) => value.toLowerCase().normalize('NFD')
  .replace(/\p{Mark}/gu, '').replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, ' ').trim();

export function everydayQuestions() {
  const groups = JSON.parse(readFileSync(new URL('../../src/data/geo/everyday-questions-vi.json', import.meta.url), 'utf8'));
  const ids = new Set();
  const phrases = new Set();
  for (const group of groups) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(group.id) || ids.has(group.id) || !group.label?.trim()
      || !/^[a-z0-9-]+(?:#[a-z0-9-]+)?$/.test(group.target) || !group.queries?.length) {
      throw new Error(`Invalid Vietnamese question group: ${group.id}`);
    }
    ids.add(group.id);
    for (const phrase of group.queries) {
      const key = normalizeQuestion(phrase);
      if (!key || phrase !== phrase.trim() || phrases.has(key)) {
        throw new Error(`Invalid or duplicate Vietnamese query: ${phrase}`);
      }
      phrases.add(key);
    }
  }
  if (phrases.size < 1000) throw new Error(`Expected at least 1,000 everyday queries, found ${phrases.size}`);
  return groups;
}

export function attachEverydayQuestions(entries, groups, hubBase) {
  const lookup = new Map(entries.map((entry) => [entry.path, entry]));
  const rows = groups.map(({ id, label, target, queries }) => {
    const [slug, anchor] = target.split('#');
    const path = `../vi/guides/${slug}.html${anchor ? '#' + anchor : ''}`;
    const entry = lookup.get(path);
    if (!entry) throw new Error(`Everyday Vietnamese question group ${id} points to a missing search target: ${target}`);
    (entry.aliases ??= []).push(...queries);
    return { id, label, target: new URL(path, `${hubBase}/html/assets/`).href, queries };
  });
  return {
    language: 'vi',
    provenance: 'editorial-query-variants',
    counts: {
      groups: rows.length,
      phrases: rows.reduce((total, group) => total + group.queries.length, 0),
      targets: new Set(rows.map(({ target }) => target)).size,
    },
    groups: rows,
  };
}
