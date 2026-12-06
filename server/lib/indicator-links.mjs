// MetaTrader download links + broker platform pages + support contacts shown on the MT4 / MT5 indicator pages
// (owner 2026-12-05). Editable in Admin → Chỉ Báo → "Link tải MetaTrader" (setting "indicators.links"); these are the
// defaults. Checked 2026-12-05: MetaQuotes pages / installers / stores answer 200 (206 for ranged installer requests);
// metatraderweb.app answers 403 to scripts, so the MT4 web button opens MetaQuotes' web-trading page. Exness pages could
// not be opened from Vietnamese networks, so the Exness buttons use our partner link (/go/exness, the Exness site where
// the terminal is downloaded after sign-up). Vantage redirects Vietnamese visitors to its MT4 / MT5 guides (used here).
// A value starting with "/" is a path on our site; the page adds the language prefix (/vi or /en).
export const LINKS_SETTING = 'indicators.links';

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
/** YouTube URL (watch, youtu.be, embed, shorts, live; playlist / tracking params ignored) or a bare id -> id, '' for empty, null if invalid. */
export function youtubeId(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '';
  if (YT_ID.test(s)) return s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v');
    const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
    if (!id && m) id = m[1];
  }
  return id && YT_ID.test(id) ? id : null;
}

export const DEFAULT_LINKS = Object.freeze({
  mt5: {
    official: 'https://www.metatrader5.com/en/download',
    windows: 'https://download.mql5.com/cdn/web/metaquotes.software.corp/mt5/mt5setup.exe',
    mac: 'https://download.mql5.com/cdn/web/metaquotes.software.corp/mt5/MetaTrader5.pkg.zip',
    android: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader5',
    ios: 'https://apps.apple.com/app/metatrader-5/id413251709',
    web: 'https://web.metatrader.app/terminal',
    // owner's install-guide video (Nam Anh Investor, checked with YouTube oEmbed 2026-12-06: "…R6Z-0lZDpao" with a zero and a lower-case L)
    video: 'https://www.youtube.com/watch?v=R6Z-0lZDpao',
    custom: '', custom_label: '', // optional extra download (e.g. a broker installer the owner hosts): shown as a button when set
  },
  mt4: {
    official: 'https://www.metatrader4.com/en/download',
    windows: 'https://download.mql5.com/cdn/web/metaquotes.software.corp/mt4/mt4setup.exe',
    mac: 'https://download.mql5.com/cdn/web/metaquotes.software.corp/mt4/MetaTrader4.pkg.zip',
    android: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader4',
    ios: 'https://apps.apple.com/app/metatrader-4/id496212596',
    web: 'https://www.metatrader4.com/en/trading-platform/web-trading',
    video: 'https://www.youtube.com/watch?v=uQlZrspgfRM', // lower-case L: "uQIZrspgfRM" (capital I) does not exist
    custom: '', custom_label: '',
  },
  brokers: {
    exness: { mt5: '/go/exness', mt4: '/go/exness' },
    xm: { mt5: 'https://www.xm.com/mt5', mt4: 'https://www.xm.com/mt4' },
    vantage: { mt5: 'https://www.vantagemarkets.com/vi/academy/metatrader-5-tutorial/', mt4: 'https://www.vantagemarkets.com/vi/academy/how-to-use-metatrader-4/' },
  },
  support: { telegram: 'https://t.me/backcomtrader16666', zalo: '0826.016.666', email: 'backcomtrader.vn@gmail.com' },
});

const PF_KEYS = ['official', 'windows', 'mac', 'android', 'ios', 'web', 'custom'];
export const BROKER_KEYS = ['exness', 'xm', 'vantage'];
const okUrl = (v) => typeof v === 'string' && v.length <= 500 && (/^https:\/\/[^\s"'<>]+$/i.test(v) || /^\/(?!\/)[\w\-./?=&%#~]*$/.test(v));

/** Stored value merged onto the defaults, field by field (bad values fall back to the default). */
export function mergeLinks(stored) {
  const s = stored && typeof stored === 'object' ? stored : {};
  const pick = (v, d) => (okUrl(v) ? v.trim() : d);
  const out = {};
  for (const pf of ['mt5', 'mt4']) {
    out[pf] = Object.fromEntries(PF_KEYS.map((k) => [k, k === 'custom' ? (okUrl(s[pf]?.custom) ? s[pf].custom.trim() : '') : pick(s[pf]?.[k], DEFAULT_LINKS[pf][k])]));
    out[pf].video = youtubeId(s[pf]?.video) ? s[pf].video.trim() : DEFAULT_LINKS[pf].video;
    out[pf].custom_label = typeof s[pf]?.custom_label === 'string' ? s[pf].custom_label.trim().slice(0, 60) : '';
  }
  out.brokers = Object.fromEntries(BROKER_KEYS.map((b) => [b, { mt5: pick(s.brokers?.[b]?.mt5, DEFAULT_LINKS.brokers[b].mt5), mt4: pick(s.brokers?.[b]?.mt4, DEFAULT_LINKS.brokers[b].mt4) }]));
  const sp = s.support || {};
  out.support = {
    telegram: pick(sp.telegram, DEFAULT_LINKS.support.telegram),
    zalo: typeof sp.zalo === 'string' && /^[0-9 .+]{8,20}$/.test(sp.zalo.trim()) ? sp.zalo.trim() : DEFAULT_LINKS.support.zalo,
    email: typeof sp.email === 'string' && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(sp.email.trim()) ? sp.email.trim() : DEFAULT_LINKS.support.email,
  };
  return out;
}

/** Validate an admin PUT: returns { value, errors }. Only known keys; every URL https:// or a site path. */
export function validateLinks(input) {
  const errors = {};
  const value = { mt5: {}, mt4: {}, brokers: {}, support: {} };
  const take = (path, v, target, key) => {
    if (v === undefined || v === null || v === '') return;
    if (!okUrl(String(v))) errors[path] = ['invalid'];
    else target[key] = String(v).trim();
  };
  for (const pf of ['mt5', 'mt4']) {
    for (const k of PF_KEYS) take(`${pf}.${k}`, input?.[pf]?.[k], value[pf], k);
    const v = input?.[pf]?.video;
    if (v) { if (youtubeId(String(v))) value[pf].video = String(v).trim(); else errors[`${pf}.video`] = ['invalid']; }
    const cl = input?.[pf]?.custom_label; if (typeof cl === 'string' && cl.trim()) value[pf].custom_label = cl.trim().slice(0, 60);
  }
  for (const b of BROKER_KEYS) { value.brokers[b] = {}; for (const pf of ['mt5', 'mt4']) take(`brokers.${b}.${pf}`, input?.brokers?.[b]?.[pf], value.brokers[b], pf); }
  take('support.telegram', input?.support?.telegram, value.support, 'telegram');
  const zalo = input?.support?.zalo; if (zalo) { if (/^[0-9 .+]{8,20}$/.test(String(zalo).trim())) value.support.zalo = String(zalo).trim(); else errors['support.zalo'] = ['invalid']; }
  const email = input?.support?.email; if (email) { if (/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(String(email).trim())) value.support.email = String(email).trim(); else errors['support.email'] = ['invalid']; }
  return { value, errors };
}
