// /{lang}/bonus listing + /{lang}/bonus/<slug> detail pages. Data: src/data/promos/bonus.json (extracted from backcom.io SSR).
import { loadData, esc, attr, icon, ic3d, heroBand, crumbs, extAttrs, pageCss, pageJs, finish, seoCrumbs, period, brokerSeller, promoLangs, altsFor, branch, metaOf, ui, tryLang, isNewLang } from './_shared.mjs';
import { itemList, faqPage, promotion } from '../../lib/seo.mjs';

const data = loadData('bonus.json');
// Muse 3D icons for the three 'Bonus And Rebates' cells: broker pays the bonus / rebate via BackComTrader / both add up
const CELL_IC = ['bc-ic-promo', 'bc-ic-rebate', 'bc-ic-coins'];

// Layout v3 "Gold Vault" (docs/brand/LAYOUT-V3.md): promo cards become event tickets. Cover on top with the broker and badge
// as overlay chips, the copy in the middle, and a perforated stub at the bottom with the validity date and the CTA. The whole
// ticket is one link (the title anchor is stretched). Hooks kept: .bn-spot, .bn-brand b, .bn-ended li p, .bn-cells li, .bn-stats.
const spotCard = (s, eager) => `<article class="bn-spot ev3" data-spot>
  <span class="pr-media ev3__media"><img src="${attr(s.img)}" alt="" width="1024" height="576" loading="${eager ? 'eager' : 'lazy'}" decoding="async"${eager ? ' fetchpriority="high"' : ''}>
    <span class="ev3__over"><span class="bn-brand ev3__brand"><img class="bn-logo" src="${attr(s.logo)}" alt="" width="24" height="24" loading="lazy" decoding="async"><span><b>${esc(s.broker)}</b><span aria-hidden="true"> · </span>${esc(s.category)}</span></span>${s.badge ? `<span class="pr-badge">${esc(s.badge)}</span>` : ''}</span></span>
  <div class="bn-spot__body ev3__body">
    <p class="bn-spot__headline pr-t-h2 pr-balance">${esc(s.headline)}</p>
    <h3 class="bn-spot__title pr-t-title"><a href="${attr(s.href)}" class="ev3__link">${esc(s.title)}</a></h3>
    <p class="bn-spot__excerpt pr-t-small pr-pretty">${esc(s.excerpt)}</p>
  </div>
  <div class="bn-spot__foot ev3__stub">
    <span class="bn-until ev3__date">${icon.cal()}${esc(s.until)}</span>
    <span class="pr-btn pr-btn--cta ev3__cta" aria-hidden="true" data-md-skip>${esc(s.cta)} ${icon.arrow()}</span>
  </div>
</article>`;

// Ended programmes: an index list (S10) of rows with a small cover, title + broker · end date, and an arrow.
const miniCard = (e) => `<li><article class="bn-mini ev3-row">
  <span class="pr-media ev3-row__media"><img src="${attr(e.img)}" alt="" width="1024" height="576" loading="lazy" decoding="async"></span>
  <div class="bn-mini__body">
    <h3><a href="${attr(e.href)}" class="ev3__link">${esc(e.title)}</a></h3>
    <p>${esc(e.broker)}<span aria-hidden="true"> · </span>${esc(e.end)}</p>
  </div>
  <span class="ev3-row__go" aria-hidden="true">${icon.arrow()}</span>
</article></li>`;

const risk = (text, cls = '') => `<p class="pr-risk ${cls}"><span class="pr-risk__ic" aria-hidden="true">${icon.warn()}</span>${esc(text)}</p>`;
const kick = (n, label) => `<p class="v3-kicker"><span class="v3-kicker__n">${String(n).padStart(2, '0')} /</span>${esc(label)}</p>`;

function listing(lang, langs) {
  const d = branch(lang, data.listing, 'bonus', ['listing']);
  const sec = Object.fromEntries(d.sections.map((s) => [s.id, s]));
  const live = sec['bnp-live'], combo = sec['bnp-combo'], ended = sec['bnp-ended'];
  const K = [0, 1, 2, 3].map((i) => ui(lang, `bonus:ui.kick.${i}`));
  // v3: centred hero over a Muse scene with the stats as a band, ticket cards, frameless numbered explainer, ended index list
  const body = `<main id="main" tabindex="-1" class="pr pr-bonus pr3"><div class="pr-rel">
<section class="pr3-hero"><div class="pr3-hero__fx" aria-hidden="true">${ic3d('bc-ic-promo', 200, 'pr3-hero__a')}${ic3d('bc-ic-event', 160, 'pr3-hero__b')}</div>
<div class="pr-wrap pr3-hero__in">
  ${crumbs(d.crumbs)}
  <header class="bn-hero pr3-head">
    ${kick(0, K[0])}
    <h1 class="pr-t-h1 pr-balance pr3-h1">${esc(d.h1)}</h1>
    <p class="bn-hero__lead pr-t-lead pr-pretty">${esc(d.lead)}</p>
    <dl class="bn-stats pr3-stats">${d.stats.map((s) => `<div><dd class="pr-t-h2 pr-num">${esc(s.v)}</dd><dt class="pr-t-caption">${esc(s.l)}</dt></div>`).join('')}</dl>
  </header>
</div></section>
<div class="pr-wrap">
  <section class="bn-live pr3-sec" aria-labelledby="bnp-live">
    ${kick(1, K[1])}<h2 id="bnp-live" class="pr-h2 pr3-h2">${esc(live.h2)}</h2>
    <div class="bn-list ev3-grid">${live.spots.map((s) => spotCard(s, true)).join('')}</div>
  </section>
  <section class="bn-block pr3-sec pr3-combo" aria-labelledby="bnp-combo">
    ${kick(2, K[2])}<div class="pr-sec__head"><h2 id="bnp-combo" class="pr-h2 pr3-h2">${esc(combo.h2)}</h2><a class="pr-link" href="${attr(combo.more.href)}">${esc(combo.more.text)} ${icon.arrow()}</a></div>
    <ol class="bn-cells pr3-tl">${combo.cells.map((c, i) => `<li class="bn-cell"><div class="bn-cell__head"><span class="bn-num">${esc(c.n)}</span>${ic3d(CELL_IC[i] || 'bc-ic-promo', 64, 'bn-cell__ic')}</div><h3>${esc(c.h)}</h3><p>${esc(c.p)}</p></li>`).join('')}</ol>
  </section>
  <section class="bn-block pr3-sec" aria-labelledby="bnp-ended">
    ${kick(3, K[3])}<h2 id="bnp-ended" class="pr-h2 pr3-h2">${esc(ended.h2)}</h2>
    <p class="bn-sub">${esc(ended.sub)}</p>
    <ul class="bn-ended ev3-index" role="list">${ended.ended.map(miniCard).join('')}</ul>
  </section>
  ${risk(d.risk)}
</div></div></main>`;
  const url = `/${lang}/bonus`;
  const m = metaOf(lang, url);
  const promos = [...live.spots.map((s) => ({ name: s.title, url: s.href, image: s.img })), ...ended.ended.map((e) => ({ name: e.title, url: e.href, image: e.img }))];
  return { url, page: { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-bonus',
    alternates: altsFor(langs, '/bonus') },
  seo: { meta: m, pageType: 'CollectionPage', breadcrumbs: seoCrumbs(d.crumbs, url), schema: [itemList(promos, { url, name: d.h1 })] } };
}

function chip(c) {
  if (c.raw.includes('bg-cta')) return `<span class="pr-badge pr-badge--lg">${esc(c.text)}</span>`;
  if (c.raw.includes('text-accent')) return `<span class="pr-pill pr-pill--live"><span class="pr-pill__dot"></span>${esc(c.text)}</span>`;
  if (c.raw.includes('text-ink-4')) return `<span class="pr-pill pr-pill--ended"><span class="pr-pill__dot"></span>${esc(c.text)}</span>`;
  return `<span class="pr-pill">${esc(c.text)}</span>`;
}

function section(s) {
  let inner = '';
  if (s.kind === 'steps') inner = `<div class="bn-box"><ol class="pr-steps">${s.items.map((h) => `<li>${h}</li>`).join('')}</ol></div>`;
  else if (s.kind === 'faq') inner = `<div class="pr-faq">${s.items.map((f) => `<details${f.open ? ' open' : ''}><summary><span>${esc(f.q)}</span>${icon.chevD()}</summary><div class="pr-faq__a">${f.a}</div></details>`).join('')}</div>`;
  else inner = `<div class="pr-prose">${s.html}</div>`;
  return `<section class="pr-sec" id="${attr(s.id)}"><h2 class="pr-h2">${esc(s.h2)}</h2>${inner}</section>`;
}

function detail(slug, lang, langs) {
  const d = branch(lang, data.details[slug], 'bonus', ['details', slug]);
  const F = lang === 'vi' ? d : data.details[slug].en; // facts / category are matched on the English (or vi) source text, never on a translation
  const ctaBtn = (c) => `<a class="pr-btn ${c.primary ? 'pr-btn--cta' : 'pr-btn--line'}${c.desktopOnly ? ' is-desk' : ''}" href="${attr(c.href)}"${extAttrs(c.href)}>${esc(c.text)}${c.primary ? ' ' + icon.arrow() : ''}</a>`;
  const faq = d.sections.find((s) => s.kind === 'faq');
  const body = `<main id="main" tabindex="-1" class="pr pr-bonus"><div class="pr-rel">
${heroBand()}
<div class="pr-wrap">
  ${crumbs(d.crumbs)}
  ${d.statusNote ? `<p class="bn-status" role="status"><span class="bn-status__ic" aria-hidden="true">${icon.warn()}</span>${d.statusNote.replace(/^<span><\/span>/, '')}</p>` : ''}
  <header class="bn-dhero">
    <div style="min-width:0">
      <div class="bn-chips">${d.chips.map(chip).join('')}</div>
      <h1 class="pr-t-article pr-balance">${esc(d.h1)}</h1>
      <p class="bn-dhero__lead pr-t-lead pr-pretty">${esc(d.lead)}</p>
      <div class="bn-ctas" data-md-skip>${d.ctas.map(ctaBtn).join('')}</div>
      ${d.note ? `<p class="bn-note">${icon.shield()}${esc(d.note)}</p>` : ''}
    </div>
    <span class="pr-media"><img src="${attr(d.hero.src)}" alt="${attr(d.hero.alt)}" width="1024" height="576" loading="eager" fetchpriority="high" decoding="async"></span>
  </header>
  <dl class="bn-facts">${d.stats.map((s) => `<div${s.wide ? ' class="is-wide"' : ''}><dt>${esc(s.dt)}</dt><dd class="${s.accent ? 'is-accent' : ''}${s.body ? ' is-body' : ''}">${s.dd}</dd></div>`).join('')}</dl>
  <div class="bn-layout">
    <div class="bn-main">${d.sections.map(section).join('')}</div>
    <aside class="bn-aside"><div class="bn-side">
      <h2>${esc(d.aside.h)}</h2>
      <p class="bn-side__headline pr-t-h4 pr-balance">${esc(d.aside.headline)}</p>
      ${d.aside.cta ? `<a class="pr-btn pr-btn--cta" href="${attr(d.aside.cta.href)}"${extAttrs(d.aside.cta.href)}>${esc(d.aside.cta.text)} ${icon.arrow()}</a>` : ''}
      <dl>${d.aside.rows.map((r) => `<div><dt>${esc(r.dt)}</dt><dd>${r.dd}</dd></div>`).join('')}</dl>
      ${d.aside.link ? `<a class="pr-link" href="${attr(d.aside.link.href)}">${esc(d.aside.link.text)} ${icon.arrow()}</a>` : ''}
    </div></aside>
  </div>
  ${d.other ? `<section class="pr-sec bn-other" id="uu-dai-khac">
    <div class="pr-sec__head"><h2 class="pr-h2">${esc(d.other.h2)}</h2><a class="pr-link" href="${attr(d.other.more.href)}">${esc(d.other.more.text)} ${icon.arrow()}</a></div>
    ${d.other.spots.length ? `<div class="bn-list ev3-grid">${d.other.spots.map((s) => spotCard(s, false)).join('')}</div>` : ''}
    ${d.other.ended.length ? `<ul class="bn-ended bn-ended--tight ev3-index" role="list">${d.other.ended.map(miniCard).join('')}</ul>` : ''}
  </section>` : ''}
  ${risk(d.risk, 'bn-risk-desk')}
  ${d.mbar ? `<div class="bn-mbar" id="bnp-mbar" data-md-skip><div class="bn-mbar__row"><div class="bn-mbar__txt"><p class="bn-mbar__k">${esc(d.mbar.kicker)}</p><p class="bn-mbar__h">${esc(d.mbar.headline)}</p></div>${d.mbar.cta ? `<a class="pr-btn pr-btn--cta" href="${attr(d.mbar.cta.href)}"${extAttrs(d.mbar.cta.href)}>${esc(d.mbar.cta.text)} ${icon.arrow()}</a>` : ''}</div><p class="bn-mbar__risk">${icon.warn()}${esc(d.risk)}</p></div>` : ''}
</div></div></main>`;
  const url = `/${lang}/bonus/${slug}`;
  const m = metaOf(lang, url);
  const alternates = Object.fromEntries([...Object.keys(data.details[slug]), ...(data.details[slug].en ? langs.filter(isNewLang) : [])].map((l) => [l, `/${l}/bonus/${slug}`]));
  // Factual offer markup: validity window and seller come from the facts the page shows (no rating, no invented numbers).
  const fact = (re) => (F.stats.find((s) => re.test(s.dt)) || {}).dd || '';
  const win = period(fact(/^(Thời gian|Period)$/));
  const broker = fact(/^(Sàn|Broker)$/).replace(/<[^>]+>/g, '').trim();
  const category = F.chips.map((c) => c.text).find((t) => !/diễn ra|kết thúc|live|ended/i.test(t));
  const offer = promotion({ url, name: d.h1, description: m.description || d.lead, image: d.hero.src, ...win, seller: brokerSeller(broker, lang), category });
  return { url, page: { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-bonus-detail', alternates },
    seo: { meta: m, pageType: 'WebPage', breadcrumbs: seoCrumbs(d.crumbs, url), schema: [offer, faq ? faqPage(faq.items, { url }) : null] } };
}

export default async (ctx) => {
  const out = [], langs = promoLangs(ctx);
  const add = ({ page, seo }) => out.push(finish(ctx, page, seo));
  for (const lang of ['vi', 'en']) if (data.listing[lang]) add(listing(lang, langs));
  for (const slug of Object.keys(data.details)) for (const lang of Object.keys(data.details[slug])) add(detail(slug, lang, langs));
  // other languages: the English structure with src/data/<code>/promos-ui.json laid over it (details only where an English page exists)
  for (const lang of langs.filter(isNewLang)) {
    tryLang(lang, 'bonus', () => add(listing(lang, langs)));
    for (const slug of Object.keys(data.details)) if (data.details[slug].en) tryLang(lang, `bonus/${slug}`, () => add(detail(slug, lang, langs)));
  }
  return out;
};
