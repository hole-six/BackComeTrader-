// XM and Vantage partner programs: what can be automated and how (docs/research/broker-apis/XM-VANTAGE.md).
// Neither broker publishes a partner/IB reporting API. XM's partner help centre says API and Webhook integration are
// available on request (Partner Relations Manager); Vantage's IB portal has no API, its CPA / Hybrid affiliates use
// Cellxpert (S2S postbacks with the [afp] sub-ID). So the automation here is:
//   1. postbacks  (server/integrations/partner-postback.mjs): GET/POST /api/partner/postback/<broker>/<token> receives
//                 the broker's registration / FTD webhook, matches the BackComTrader user by sub-ID (the user's
//                 referral_code in a personal link) or by verified e-mail and creates the forex link (pending,
//                 "Đã xác minh"). Dormant until <BROKER>_POSTBACK_TOKEN is set (server/xm-setup.mjs, vantage-setup.mjs).
//   2. report inbox (server/integrations/report-inbox.mjs): the owner forwards (or the broker e-mails) the commission
//                 export to a dedicated mailbox; the server reads it over IMAP, previews it with the manual importer and
//                 asks the owner to confirm (same e-mailed root code as a manual import). Dormant until
//                 REPORT_INBOX_USER + REPORT_INBOX_APP_PASSWORD are set (same setup scripts).
// Credentials never leave the server; every module is a no-op without its keys.

export const BROKERS = Object.freeze({
  xm: Object.freeze({
    slug: 'xm',
    name: 'XM',
    postbackEnv: 'XM_POSTBACK_TOKEN',
    subIdParamEnv: 'XM_SUBID_PARAM', // the tracking-link parameter XM echoes back in its webhook (ask the Partner Relations Manager)
    // sender domains of XM report / notification mail (Trading Point group); forwarded mail is matched by the subject tag
    senders: ['xm.com', 'xmglobal.com', 'trading-point.com', 'xmpartners.com', 'xm-partners.com'],
    words: /(?<![a-z0-9])xm(?![a-z0-9])|xmglobal|trading[\s_-]?point/i,
    report: 'Partners Platform → Reports → Lot Rebate Statistics (or Trader Transactions) → time frame → RUN REPORT → export',
  }),
  vantage: Object.freeze({
    slug: 'vantage',
    name: 'Vantage',
    postbackEnv: 'VANTAGE_POSTBACK_TOKEN',
    subIdParamEnv: 'VANTAGE_SUBID_PARAM', // Cellxpert links: afp (echoed as [afp]); IB-portal links: ask the IB account manager
    senders: ['vantagemarkets.com', 'vantagefx.com', 'vantagemarkets.co.uk', 'vantagemarkets.com.au', 'vantage-partner.com', 'cellxpert.com'],
    words: /(?<![a-z0-9])vantage|vantagemarkets|vantagefx/i,
    report: 'IB Portal → Rebate Report → account number(s) + dates → Apply → export',
  }),
});

export const SLUGS = Object.keys(BROKERS);

/** Broker slug for a mail (subject tag first, then filename, sender domain, forwarded sender, body). */
export function detectBroker({ subject = '', filename = '', fromAddress = '', forwardedFrom = [], text = '' } = {}) {
  const tag = /\[(xm|vantage)\]/i.exec(subject);
  if (tag) return tag[1].toLowerCase();
  for (const s of [subject, filename]) for (const b of SLUGS) if (BROKERS[b].words.test(s)) return b;
  const domainOf = (a) => String(a || '').toLowerCase().split('@')[1] || '';
  for (const a of [fromAddress, ...forwardedFrom]) {
    const d = domainOf(a);
    for (const b of SLUGS) if (BROKERS[b].senders.some((x) => d === x || d.endsWith('.' + x))) return b;
  }
  for (const b of SLUGS) if (BROKERS[b].words.test(String(text).slice(0, 4000))) return b;
  return null;
}

const pad = (n) => String(n).padStart(2, '0');
const validDay = (y, m, d) => {
  if (y < 2015 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const s = `${y}-${pad(m)}-${pad(d)}`;
  return new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s ? s : null;
};

/**
 * Report period from text (subject, then filename): "2026-12-01 2026-12-07", "20261201-20261207", "01/12/2026 - 07/12/2026"
 * (day first, as written in Vietnam), "2026.12.01". Two dates -> {from, to} sorted; one date -> that day; none -> null.
 */
export function detectPeriod(...texts) {
  for (const t of texts) {
    const s = String(t || '');
    const found = [];
    const re = /(?<!\d)(?:(\d{4})[-./_]?(\d{2})[-./_]?(\d{2})|(\d{1,2})[-./](\d{1,2})[-./](\d{4}))(?!\d)/g;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const day = m[1] ? validDay(+m[1], +m[2], +m[3]) : validDay(+m[6], +m[5], +m[4]);
      if (day) found.push(day);
    }
    if (found.length) {
      const sorted = [...new Set(found)].sort();
      return { from: sorted[0], to: sorted.length > 1 ? sorted[sorted.length - 1] : sorted[0] };
    }
  }
  return null;
}

/** Personal referral link for a user: the broker link + `<param>=<referral_code>` when the sub-ID parameter is configured. */
export function personalLink(baseUrl, param, code) {
  if (!baseUrl || !param || !code || !/^[A-Za-z0-9_.-]{1,40}$/.test(param)) return null;
  try {
    const u = new URL(baseUrl);
    u.searchParams.set(param, String(code));
    return u.toString();
  } catch { return null; }
}
