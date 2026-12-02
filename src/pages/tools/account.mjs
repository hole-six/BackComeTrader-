// T4-tools: /vi/tools/kiem-tra-tai-khoan + /en/tools/account-checker
import { readJSON, esc, titleCase, crumbs, faqHtml, jsonScript, ROUTES, alts, ICON, toolSeo, toolBand, museImg, kick } from './_shared.mjs';
// Layout v3 (docs/brand/LAYOUT-V3.md §12.6): idle state of the result hero before the first check (presentation copy only)
const IDLE = { vi: { t: 'Kết quả hiện ở đây', p: 'Chọn sàn, nhập email hoặc số tài khoản rồi bấm kiểm tra. Kết quả hiện ngay trong khung này.', k: ['Tìm ở đâu', 'Câu hỏi', 'Ứng dụng'] },
  en: { t: 'Your result appears here', p: 'Pick your broker, enter the email or account number and run the check. The answer shows up right in this panel.', k: ['Where to find it', 'Questions', 'App'] } };

import { filterBrokers, isSupported, venueOf, kindSupported } from '../../config/brokers.mjs';

const fx = (slug, name, input, mode = 'auto') => ({ slug, api: slug, name, kind: 'forex', mode, input });
const cx = (slug, name, mode = 'auto') => ({ slug, api: slug, name, kind: 'crypto', mode, input: mode === 'auto' ? 'uid' : 'manual' });
const ALL_BROKERS = [fx('exness', 'Exness', 'email'), fx('xm', 'XM', 'xm'), fx('vantage', 'Vantage', 'email'), fx('hfm', 'HFM', 'hfm'),
  fx('icmarkets', 'IC Markets', 'manual', 'manual'), fx('ecmarkets', 'EC Markets', 'manual', 'manual'), fx('vtmarkets', 'VT Markets', 'manual', 'manual'),
  fx('ultima', 'Ultima Markets', 'manual', 'manual'), fx('tickmill', 'Tickmill', 'manual', 'manual'), fx('tmgm', 'TMGM', 'manual', 'manual'),
  cx('okx', 'OKX'), cx('bybit', 'Bybit'), cx('binance', 'Binance'), cx('bingx', 'BingX'), cx('mexc', 'MEXC'), cx('kucoin', 'KuCoin'), cx('bitget', 'Bitget'), cx('gate-io', 'Gate.io'), cx('bitunix', 'Bitunix', 'manual')];
// Supported brokers only (docs/DECISIONS.md "Supported brokers" 2026-12-02; switch: src/config/brokers.mjs)
const BROKERS = filterBrokers(ALL_BROKERS, 'slug');
const CRYPTO = kindSupported('crypto');
const SUP_NAMES = BROKERS.filter((b) => b.kind === 'forex').map((b) => b.name);
// copy written for the full list ("Exness, XM, Vantage, HFM và sàn crypto", "email, UID hoặc số tài khoản") -> the supported list
function supportedCopy(s, lang) {
  if (typeof s !== 'string' || BROKERS.length === ALL_BROKERS.length) return s;
  const and = lang === 'vi' ? 'và' : 'and', list = SUP_NAMES.length < 2 ? SUP_NAMES.join('') : `${SUP_NAMES.slice(0, -1).join(', ')} ${and} ${SUP_NAMES[SUP_NAMES.length - 1]}`;
  let out = s.replace(/\bExness, XM, Vantage, HFM(?: (?:và|or|&) (?:sàn crypto|crypto exchange|Crypto))?(?= |$)/g, (m) => (lang === 'en' && / & Crypto$/.test(m) ? SUP_NAMES.join(', ').replace(/, ([^,]*)$/, ' & $1') : lang === 'en' && / or crypto exchange$/.test(m) ? list.replace(` ${and} `, ' or ') : list));
  if (!CRYPTO) out = out.replace(/email, UID hoặc số tài khoản/g, 'email hoặc số tài khoản').replace(/email, UID or account number/g, 'email or account number');
  return out;
}
const keepHowTo = (it) => { const v = venueOf(it.broker); return v ? isSupported(v) : CRYPTO || !/crypto/i.test(it.broker); };
const LOCK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
const SEARCH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

// featureList computed from the broker data (never typed by hand)
function accountFeatures(lang) {
  const auto = (k) => BROKERS.filter((b) => b.kind === k && b.mode === 'auto');
  const manual = BROKERS.filter((b) => b.mode === 'manual').length;
  const fxNames = auto('forex').map((b) => b.name).join(', ');
  const cx = auto('crypto').length;
  return (lang === 'vi'
    ? ['Kiểm tra tài khoản sàn đã nằm dưới mã đối tác BackComTrader hay chưa', cx ? `Tự động: ${fxNames} và ${cx} sàn crypto` : `Tự động: ${fxNames}`, manual ? `${manual} sàn còn lại kiểm tra qua đội hỗ trợ` : '', cx ? 'Không cần mật khẩu, chỉ email, số tài khoản hoặc UID' : 'Không cần mật khẩu, chỉ email hoặc số tài khoản']
    : ['Checks whether a broker account sits under the BackComTrader partner code', cx ? `Automatic: ${fxNames} and ${cx} crypto exchanges` : `Automatic: ${fxNames}`, manual ? `The other ${manual} brokers are checked by the support team` : '', cx ? 'No password needed, only the email, account number or UID' : 'No password needed, only the email or account number']).filter(Boolean);
}

export default async function (ctx) {
  const out = [];
  for (const lang of ctx.langs) {
    const t0 = readJSON(ctx, `src/data/tools/account.${lang}.json`);
    const d0 = readJSON(ctx, `src/data/tools/pages/${lang}.account.json`);
    const sc = (s) => supportedCopy(s, lang);
    const t = { ...t0, seo: Object.fromEntries(Object.entries(t0.seo).map(([k, v]) => [k, sc(v)])), howTo: { ...t0.howTo, items: t0.howTo.items.filter(keepHowTo) },
      faq: { ...t0.faq, items: t0.faq.items.map((it) => ({ ...it, a: sc(it.a) })) } };
    const d = { ...d0, title: sc(d0.title), description: sc(d0.description), lead: sc(d0.lead) };
    // strings only a hidden broker / exchange uses stay out of the page config
    const form = { ...t0.form };
    if (!BROKERS.some((b) => b.input === 'hfm')) { delete form.labelHfm; delete form.hintHfm; }
    if (!BROKERS.some((b) => b.kind === 'crypto')) delete form.viCryptoNote;
    t.form = form;
    const url = ROUTES.account[lang];
    const brokers = { forex: BROKERS.filter((b) => b.kind === 'forex'), crypto: BROKERS.filter((b) => b.kind === 'crypto') };
    const whereId = lang === 'vi' ? 'tim-o-dau' : 'where-to-find';
    const app = lang === 'vi' ? '/vi/app' : '/app'; // BackComTrader App on our own domain (old app subdomain retired)
    const faq = { id: 'cau-hoi-thuong-gap', h2: t.faq.h2, items: t.faq.items.map((it) => ({ q: titleCase(it.q), a: esc(it.a) })) };
    const I = IDLE[lang];
    // v3: header band → instrument panel with the form as the control rail and the result as the hero → numbered sections
    const body = `<main id="main" class="tl-main tl3 tl3--account">
${toolBand({ lang, key: 'account', crumbsHtml: crumbs(d.crumbs, d.crumbAria), h1: t.seo.h1, lead: t.seo.lead, kicker: t.seo.badge })}
<div class="v3-wrap--wide tl3-stage" data-tool="account-check">
<section class="bct-tool ac-tool" data-md-skip aria-label="${esc(t.seo.menuLabel)}"><div class="ac-col ac3" data-ac-root>
<form novalidate aria-busy="false" class="ac-form">
 ${brokers.crypto.length && brokers.forex.length ? `<div role="group" aria-label="${esc(t.form.forex)} / ${esc(t.form.crypto)}" class="ac-kinds">${['forex', 'crypto'].map((k) => `<button type="button" data-kind="${k}" aria-pressed="${k === 'forex'}">${esc(t.form[k])}<span>${brokers[k].length}</span></button>`).join('')}</div>` : ''}
 <fieldset class="ac-fs"><legend>${esc(t.form.pickBroker)}</legend><div class="ac-brokers" data-ac="brokers"></div>${t.form.viCryptoNote ? `<p class="ac-vinote" data-ac="vinote" hidden>${esc(t.form.viCryptoNote)}</p>` : ''}</fieldset>
 <div class="ac-field"><label for="ac-value" data-ac="label">${esc(t.form.labelEmail.replace('{broker}', 'Exness'))}</label>
  <input id="ac-value" data-ac="value" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search" maxlength="254" placeholder="${esc(t.form.phEmail)}" aria-describedby="ac-hint">
  <p id="ac-error" role="alert" class="ac-error" data-ac="error" hidden></p>
  <p id="ac-hint" class="ac-hint" data-ac="hint">${esc(t.form.hintExness)} <a href="#${whereId}">${esc(t.form.where)}</a></p></div>
 <div class="ac-submitrow"><div class="ac-cap" data-ac="captcha"></div><button type="submit" class="tl-cta ac-submit" data-ac="submit">${SEARCH}<span>${esc(t.form.submit)}</span></button></div>
 <div role="status" aria-live="polite" class="tl-sr" data-ac="status"></div>
 <p class="ac-privacy"><span class="ac-privacy-l"><span class="ac-lock">${LOCK}</span>${esc(t.form.privacy)}</span><span class="ac-remaining" data-ac="remaining" hidden></span></p>
</form>
<div class="ac3-hero"><div class="ac-idle" aria-hidden="true">${museImg('account-check', 120, 'ac-idle__img')}<p class="ac-idle__t">${esc(I.t)}</p><p class="ac-idle__p">${esc(I.p)}</p></div><div aria-live="polite" class="ac-out" data-ac="result"></div></div>
</div></section>
</div>
<section class="v3-sec ac-howto" aria-labelledby="${whereId}"><div class="v3-wrap"><div class="v3-head">${kick(1, I.k[0])}<div class="v3-head__row"><h2 id="${whereId}" class="v3-h2">${esc(t.howTo.h2)}</h2></div></div><ul>${t.howTo.items.map((it) => `<li class="v3-panel"><h3>${esc(titleCase(it.broker))}</h3><p class="ac-what v3-inset">${esc(it.what)}</p><p class="ac-where">${esc(it.where)}</p></li>`).join('')}</ul></div></section>
<section class="v3-sec v3-band ac-faqwrap"><div class="v3-wrap">${kick(2, I.k[1])}${faqHtml(faq)}</div></section>
<section class="v3-sec ac-app3" aria-labelledby="backcom-app" data-md-skip><div class="v3-wrap"><div class="ac-app v3-panel v3-panel--gold"><div class="ac-app-grid"><div class="tl-minw0">${kick(3, I.k[2])}<p class="tl-eyebrow">BackComTrader App</p><h2 id="backcom-app">${esc(t.appCta.h2)}</h2><p>${esc(t.appCta.text)}</p></div>
<div class="ac-app-btns"><a href="${app}/register" target="_blank" rel="noopener" class="tl-cta ac-app-pri v3-btn v3-btn--gold v3-btn--lg">${esc(t.appCta.register)}${ICON.arrow}</a><a href="${app}/login" target="_blank" rel="noopener" class="ac-app-sec v3-btn v3-btn--line v3-btn--lg">${esc(t.appCta.login)}</a></div>${museImg('app', 160, 'ac-app__img')}</div></div></div></section>
</main>${jsonScript('ac-config', { lang, t, brokers })}`;
    const title = d.title || t.seo.title, description = d.description || t.seo.description;
    const html = ctx.renderPage({ lang, url, title, description, body, css: ['/assets/css/pages/tools.css'],
      js: ['/assets/js/pages/tools-account.js'], bodyClass: 'page-tools page-tool-account', chrome: 'full', alternates: alts('account') });
    out.push({ url, html: toolSeo(html, { lang, url, key: 'account', d: { ...d, h1: t.seo.h1 }, title, description, features: accountFeatures(lang), faq: faq.items }) });
  }
  return out;
}
