// Tiny dependency-free scanner: finds calls `name(arg1, arg2, ...)` in JavaScript source and returns the arguments that are
// plain string literals ('..', "..", or `..` without ${}). Used by scripts/i18n-export-admin.mjs to list the strings of the
// admin UI (L(vi, en) calls). Comments and string contents are skipped correctly; regex literals are not parsed (the admin
// code never has an `L(` inside one).

/** Reads one JS string literal starting at s[i] (quote char). Returns { value, end, dynamic } or null. */
export function readString(s, i) {
  const q = s[i];
  if (q !== "'" && q !== '"' && q !== '`') return null;
  let j = i + 1, out = '', dynamic = false;
  const parts = []; // literal text / ${expression} pieces, in order
  while (j < s.length) {
    const c = s[j];
    if (c === '\\') {
      const n = s[j + 1];
      const map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
      if (n === 'u') {
        if (s[j + 2] === '{') { const k = s.indexOf('}', j); out += String.fromCodePoint(parseInt(s.slice(j + 3, k), 16)); j = k + 1; }
        else { out += String.fromCharCode(parseInt(s.slice(j + 2, j + 6), 16)); j += 6; }
      } else if (n === 'x') { out += String.fromCharCode(parseInt(s.slice(j + 2, j + 4), 16)); j += 4; }
      else if (n === '\n') j += 2;
      else { out += map[n] !== undefined ? map[n] : n; j += 2; }
      continue;
    }
    if (c === q) { if (out || !parts.length) parts.push({ t: out }); return { value: parts.map((p) => (p.e !== undefined ? '${…}' : p.t)).join(''), parts, end: j + 1, dynamic }; }
    if (q === '`' && c === '$' && s[j + 1] === '{') { dynamic = true; let d = 1; const st = j + 2; j += 2; while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } if (out) parts.push({ t: out }); out = ''; parts.push({ e: s.slice(st, j - 1).trim() }); continue; }
    out += c; j++;
  }
  return null;
}

/** Skip whitespace and comments. */
function skip(s, i) {
  for (;;) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (s[i] === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (s[i] === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2) + 2; continue; }
    return i;
  }
}

/**
 * calls(src, 'L') -> [{ pos, line, args: [ {value, dynamic} | null, ... ] }] where an argument that is not a plain string
 * literal (an expression, a variable, a concatenation) is null; `n` = number of top-level arguments.
 */
export function calls(src, name) {
  const out = [];
  const re = new RegExp(`(?<![\\w$.])${name.replace(/[$]/g, '\\$')}\\(`, 'g');
  let m;
  while ((m = re.exec(src))) {
    // not inside a comment / string: cheap check — count preceding quotes on the line is unreliable, so only skip `//` lines
    const ls = src.lastIndexOf('\n', m.index) + 1;
    if (/^\s*(\/\/|\*)/.test(src.slice(ls, m.index + 1))) continue;
    let i = m.index + m[0].length;
    const args = [];
    let depth = 0;
    for (;;) {
      i = skip(src, i);
      if (src[i] === ')') break;
      const start = i;
      const str = readString(src, i);
      let argEnd;
      if (str) {
        argEnd = skip(src, str.end);
        if (src[argEnd] === ',' || src[argEnd] === ')') args.push({ value: str.value, dynamic: str.dynamic, parts: str.parts });
        else { args.push(null); argEnd = scanExpr(src, start); }
      } else { args.push(null); argEnd = scanExpr(src, start); }
      i = skip(src, argEnd);
      if (src[i] === ',') { i++; continue; }
      break;
    }
    out.push({ pos: m.index, line: src.slice(0, m.index).split('\n').length, args, n: args.length });
    void depth;
  }
  return out;
}

/** Index of the end of the expression starting at i (stops at a top-level `,` or `)`). */
function scanExpr(s, i) {
  let d = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"' || c === '`') { const r = readString(s, i); if (!r) return s.length; i = r.end; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2) + 2; continue; }
    if (c === '(' || c === '[' || c === '{') d++;
    else if (c === ')' || c === ']' || c === '}') { if (d === 0) return i; d--; }
    else if (c === ',' && d === 0) return i;
    i++;
  }
  return i;
}

/** Stable short id of a source string (FNV-1a 32 bit, base 36). */
export function strId(text) {
  let h = 0x811c9dc5;
  for (const ch of Buffer.from(String(text), 'utf8')) { h ^= ch; h = Math.imul(h, 0x01000193) >>> 0; }
  return 'a' + h.toString(36);
}

/**
 * Renders the parts of a string argument with numbered placeholders: ${expr} -> {n}, n = index of that expression text in
 * `map` (a Map shared between the EN and the VI string of one call, EN first, so both use the same numbers).
 */
export function withPlaceholders(arg, map) {
  return arg.parts.map((p) => {
    if (p.e === undefined) return p.t;
    if (!map.has(p.e)) map.set(p.e, map.size);
    return `{${map.get(p.e)}}`;
  }).join('');
}
