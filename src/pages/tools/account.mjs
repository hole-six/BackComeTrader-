// T4-tools: /vi/tools/kiem-tra-tai-khoan + /en/tools/account-checker
import { readJSON, esc, titleCase, band, crumbs, faqHtml, jsonScript, ROUTES, alts, ICON, toolSeo } from './_shared.mjs';

const fx = (slug, name, input, mode = 'auto') => ({ slug, api: slug, name, kind: 'forex', mode, input });
const cx = (slug, name, mode = 'auto') => ({ slug, api: slug, name, kind: 'crypto', mode, input: mode === 'auto' ? 'uid' : 'manual' });
const BROKERS = [fx('exness', 'Exness', 'email'), fx('xm', 'XM', 'xm'), fx('vantage', 'Vantage', 'email'), fx('hfm', 'HFM', 'hfm'),
  fx('icmarkets', 'IC Markets', 'manual', 'manual'), fx('ecmarkets', 'EC Markets', 'manual', 'manual'), fx('vtmarkets', 'VT Markets', 'manual', 'manual'),
  fx('ultima', 'Ultima Markets', 'manual', 'manual'), fx('tickmill', 'Tickmill', 'manual', 'manual'), fx('tmgm', 'TMGM', 'manual', 'manual'),
  cx('okx', 'OKX'), cx('bybit', 'Bybit'), cx('binance', 'Binance'), cx('bingx', 'BingX'), cx('mexc', 'MEXC'), cx('kucoin', 'KuCoin'), cx('bitget', 'Bitget'), cx('gate-io', 'Gate.io'), cx('bitunix', 'Bitunix', 'manual')];
const LOCK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
const SEARCH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

// featureList computed from the broker data (never typed by hand)
function accountFeatures(lang) {
  const auto = (k) => BROKERS.filter((b) => b.kind === k && b.mode === 'auto');
  const manual = BROKERS.filter((b) => b.mode === 'manual').length;
  const fxNames = auto('forex').map((b) => b.name).join(', ');
  return lang === 'vi'
    ? ['Kiểm tra tài khoản sàn đã nằm dưới mã đối tác BackComTrader hay chưa', `Tự động: ${fxNames} và ${auto('crypto').length} sàn crypto`, `${manual} sàn còn lại kiểm tra qua đội hỗ trợ`, 'Không cần mật khẩu, chỉ email, số tài khoản hoặc UID']
    : ['Checks whether a broker account sits under the BackComTrader partner code', `Automatic: ${fxNames} and ${auto('crypto').length} crypto exchanges`, `The other ${manual} brokers are checked by the support team`, 'No password needed, only the email, account number or UID'];
}

export default async function (ctx) {
  const out = [];
  for (const lang of ctx.langs) {
    const t = readJSON(ctx, `src/data/tools/account.${lang}.json`);
    const d = readJSON(ctx, `src/data/tools/pages/${lang}.account.json`);
    const url = ROUTES.account[lang];
    const brokers = { forex: BROKERS.filter((b) => b.kind === 'forex'), crypto: BROKERS.filter((b) => b.kind === 'crypto') };
    const whereId = lang === 'vi' ? 'tim-o-dau' : 'where-to-find';
    const app = lang === 'vi' ? 'https://app.backcom.io/vi' : 'https://app.backcom.io';
    const faq = { id: 'cau-hoi-thuong-gap', h2: t.faq.h2, items: t.faq.items.map((it) => ({ q: titleCase(it.q), a: esc(it.a) })) };
    const body = `<main id="main" class="tl-main"><div class="tl-wrap" data-tool="account-check">${band()}<div class="ac-col">
${crumbs(d.crumbs, d.crumbAria)}
<header class="ac-head"><div aria-hidden="true" class="tl-aurora"></div><p class="ac-badge"><span></span>${esc(t.seo.badge)}</p><h1>${esc(t.seo.h1)}</h1><p class="ac-lead">${esc(t.seo.lead)}</p></header>
<section class="bct-tool ac-tool" data-md-skip aria-label="${esc(t.seo.menuLabel)}"><div class="ac-col" data-ac-root>
<form novalidate aria-busy="false" class="ac-form">
 <div role="group" aria-label="${esc(t.form.forex)} / ${esc(t.form.crypto)}" class="ac-kinds">${['forex', 'crypto'].map((k) => `<button type="button" data-kind="${k}" aria-pressed="${k === 'forex'}">${esc(t.form[k])}<span>${brokers[k].length}</span></button>`).join('')}</div>
 <fieldset class="ac-fs"><legend>${esc(t.form.pickBroker)}</legend><div class="ac-brokers" data-ac="brokers"></div>${t.form.viCryptoNote ? `<p class="ac-vinote" data-ac="vinote" hidden>${esc(t.form.viCryptoNote)}</p>` : ''}</fieldset>
 <div class="ac-field"><label for="ac-value" data-ac="label">${esc(t.form.labelEmail.replace('{broker}', 'Exness'))}</label>
  <input id="ac-value" data-ac="value" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search" maxlength="254" placeholder="${esc(t.form.phEmail)}" aria-describedby="ac-hint">
  <p id="ac-error" role="alert" class="ac-error" data-ac="error" hidden></p>
  <p id="ac-hint" class="ac-hint" data-ac="hint">${esc(t.form.hintExness)} <a href="#${whereId}">${esc(t.form.where)}</a></p></div>
 <div class="ac-submitrow"><div class="ac-cap" data-ac="captcha"></div><button type="submit" class="tl-cta ac-submit" data-ac="submit">${SEARCH}<span>${esc(t.form.submit)}</span></button></div>
 <div role="status" aria-live="polite" class="tl-sr" data-ac="status"></div>
 <p class="ac-privacy"><span class="ac-privacy-l"><span class="ac-lock">${LOCK}</span>${esc(t.form.privacy)}</span><span class="ac-remaining" data-ac="remaining" hidden></span></p>
</form>
<div aria-live="polite" class="ac-out" data-ac="result"></div>
</div></section>
<section class="ac-howto" aria-labelledby="${whereId}"><h2 id="${whereId}">${esc(t.howTo.h2)}</h2><ul>${t.howTo.items.map((it) => `<li><h3>${esc(titleCase(it.broker))}</h3><p class="ac-what">${esc(it.what)}</p><p class="ac-where">${esc(it.where)}</p></li>`).join('')}</ul></section>
<div class="ac-faqwrap">${faqHtml(faq)}</div>
<section class="ac-app" aria-labelledby="backcom-app" data-md-skip><div class="ac-app-grid"><div class="tl-minw0"><p class="tl-eyebrow">BackComTrader App</p><h2 id="backcom-app">${esc(t.appCta.h2)}</h2><p>${esc(t.appCta.text)}</p></div>
<div class="ac-app-btns"><a href="${app}/register" target="_blank" rel="noopener" class="tl-cta ac-app-pri">${esc(t.appCta.register)}${ICON.arrow}</a><a href="${app}/login" target="_blank" rel="noopener" class="ac-app-sec">${esc(t.appCta.login)}</a></div></div></section>
</div></div></main>${jsonScript('ac-config', { lang, t, brokers })}`;
    const title = d.title || t.seo.title, description = d.description || t.seo.description;
    const html = ctx.renderPage({ lang, url, title, description, body, css: ['/assets/css/pages/tools.css'],
      js: ['/assets/js/pages/tools-account.js'], bodyClass: 'page-tools page-tool-account', chrome: 'full', alternates: alts('account') });
    out.push({ url, html: toolSeo(html, { lang, url, key: 'account', d: { ...d, h1: t.seo.h1 }, title, description, features: accountFeatures(lang), faq: faq.items }) });
  }
  return out;
}
