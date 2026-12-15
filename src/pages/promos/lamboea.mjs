// /{lang}/lamboea (LamboEA landing) + /{lang}/lamboea/<bot> (5 bot pages). Copy: src/data/promos/lamboea.json (extracted from backcom.io).
// Interactive: feature tabs (LamboFeatures) + 5-step Agent stepper (LamboAgent) — vanilla ports in promos.js.
import { loadData, esc, attr, icon, ic3d, heroBand, crumbs, pageCss, pageJs, finish, seoCrumbs, promoLangs, altsFor, branch, metaOf, ui, tryLang, isNewLang } from './_shared.mjs';
import { hrefFor } from '../../lib/i18n.mjs';
import { itemList, faqPage, softwareApplication } from '../../lib/seo.mjs';
import { EA_NAME } from '../../config/brand.mjs';

const brandLockup = `<span class="lb-lockup"><img src="/assets/img/brand/logo-mark.svg" alt="" width="18" height="18"><span>${esc(EA_NAME)}</span></span>`;

const data = loadData('lamboea.json');

// Muse 3D icons (docs/brand/muse/MAPPING.md) for the 40 px+ feature slots, by item order in lamboea.json
const I3 = {
  tabs: { terminal: 'bc-ic-platform', tracker: 'bc-ic-transparency', accounts: 'bc-ic-account-check' },
  brakes: ['bc-ic-risk', 'bc-ic-fear-greed', 'bc-ic-economic-calendar', 'bc-ic-market-hours', 'bc-ic-lots'], pause: 'bc-ic-security',
  needs: ['bc-ic-platform', 'bc-ic-chart-tool', 'bc-ic-account-check'], modes: ['bc-ic-academy', 'bc-ic-security'],
  support: ['bc-ic-support', 'bc-ic-community'],
};
const box3d = (name, cls = '') => `<span class="lb-ibox lb-ibox--3d${cls}" aria-hidden="true">${ic3d(name, 48)}</span>`;

// icon set from the source component (module 33598)
const P = {
  check: 'M8 12l3 3 5-6', plus: 'M12 5v14M5 12h14', download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14', arrowDown: 'M12 5v14M6 13l6 6 6-6',
  external: 'M7 17 17 7M8.5 7H17v8.5', warn: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9.5v4M12 17h.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v5.5M12 7.8h.01',
  terminal: 'M3 12h4l3-8 4 16 3-8h4', tracker: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6',
  accounts: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5ZM16 14h.01',
};
const ic = (d, cls = '', sw = 1.8) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${cls ? ` class="${cls}"` : ''}>${String(d).split('|').map((x) => `<path d="${x}"/>`).join('')}</svg>`;
const checkCircle = (cls = 'lb-chk') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${cls}"><circle cx="12" cy="12" r="9"/><path d="${P.check}"/></svg>`;
const checkList = (items, cls = '') => `<ul class="lb-checks ${cls}">${items.map((t) => `<li>${checkCircle()}<span>${esc(t)}</span></li>`).join('')}</ul>`;
const eyebrow = (e) => `<p class="tb-eyebrow"><span class="tb-eyebrow__n">${esc(e.n)}</span><span class="tb-eyebrow__rule" aria-hidden="true"></span>${esc(e.t)}</p>`;
const pill = (p) => p ? `<span class="lb-pill lb-pill--${p.kind}"><span class="lb-pill__dot"></span>${esc(p.text)}</span>` : '';
const shotImg = (s, alt, sizes, eager, cls = '') => `<img class="${cls}" src="${attr(s.src)}"${s.srcSet ? ` srcset="${attr(s.srcSet)}" sizes="${attr(sizes)}"` : ''} width="${s.width}" height="${s.height}" alt="${attr(alt)}" decoding="async"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
const publishedDownload = process.env.NAM_ANH_EA_DOWNLOAD_URL;
if (publishedDownload && new URL(publishedDownload).protocol !== 'https:') {
  throw new Error('NAM_ANH_EA_DOWNLOAD_URL must use HTTPS.');
}
// Unpublished build: the EA is free for partners only (docs/DECISIONS.md "Bot EA partner rule"), so every download CTA
// opens the app's Bot EA page (/vi/app/bot-ea, /app/bot-ea); signed-out visitors get the app's login redirect.
const botEaUrl = (lang) => (lang === 'vi' ? '/vi/app/bot-ea' : hrefFor(lang, '/app/bot-ea'));
const dlCta = (c, lang, cls = '', id = '') => {
  const label = publishedDownload ? c.text : ui(lang, 'lamboea:ui.dlPartner');
  const trackId = publishedDownload && id ? id : 'nam_anh_ea_app';
  return `<a class="tb-cta lb-dl ${cls}" href="${attr(publishedDownload || botEaUrl(lang))}" data-track="cta_click" data-track-id="${trackId}">${ic(P.download, 'lb-dl__ic', 2.2)}${esc(label)}</a>`;
};
const riskBox = (r, id) => `<aside class="lb-riskbox" aria-labelledby="${id}"><h2 id="${id}">${ic(P.warn)}${esc(r.h)}</h2>${r.ps.map((p) => `<p>${esc(p)}</p>`).join('')}</aside>`;
const homeShot = (lang) => ({ src: `/assets/img/promos/lamboea/lamboea-home-${lang}-1440.webp`, srcSet: `/assets/img/promos/lamboea/lamboea-home-${lang}-960.webp 960w, /assets/img/promos/lamboea/lamboea-home-${lang}-1440.webp 1440w`, width: 1440, height: 900 });
const guardShot = (lang) => ({ src: `/assets/img/promos/lamboea/lamboea-risk-guard-${lang}-1440.webp`, srcSet: `/assets/img/promos/lamboea/lamboea-risk-guard-${lang}-960.webp 960w, /assets/img/promos/lamboea/lamboea-risk-guard-${lang}-1440.webp 1440w`, width: 1440, height: 900 });

function landing(lang, langs) {
  const t = branch(lang, data.landing, 'lamboea', ['landing']);
  const shotLang = lang === 'vi' ? 'vi' : 'en'; // screenshots exist in vi and en only
  const crop = t.missed.crop; // CSS vars that crop the home screenshot to the "rebates you're missing" card
  const body = `<main id="main" tabindex="-1" class="pr pr-lamboea"><div class="pr-wrap lb">
${heroBand()}
<section class="lb-hero">
  <div class="lb-hero__main">
    ${crumbs(t.crumbs, 'slash', t.navLabel).replace('pr-crumbs pr-crumbs--slash', 'pr-crumbs pr-crumbs--slash tb-crumbs')}
    <div class="lb-tags">${brandLockup}<p class="lb-lux"><span class="lb-lux__ic"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="${attr(t.luxIcon)}"/></svg></span><span class="lb-lux__t">${esc(t.lux)}</span></p></div>
    <h1 id="lb-h1" class="lb-h1 pr-t-h1">${esc(t.h1.a)}<span class="lb-accent">${esc(t.h1.b)}</span> ${esc(t.h1.c)}</h1>
    <p class="lb-lead">${esc(t.lead)}</p>
    ${checkList(t.points, 'lb-checks--hero')}
    <div class="lb-ctas" data-md-skip>${dlCta(t.ctas[0], lang, 'tb-cta--lg', 'lamboea_download_hero')}<a class="tb-cta-ghost lb-ghost" href="${attr(t.ctas[1].href)}">${esc(t.ctas[1].text)}</a></div>
    <p class="lb-meta">${esc(t.meta)}</p>
    <p class="lb-smart">${ic('M12 3l7.5 3v5.2c0 4.6-3.1 8.3-7.5 9.8-4.4-1.5-7.5-5.2-7.5-9.8V6L12 3ZM12 8.5v4M12 15.5h.01', 'lb-smart__ic')}<span>${esc(t.smartscreen)}</span></p>
  </div>
  <div class="lb-hero__shot">
    <div class="lb-hero__glow" aria-hidden="true"></div>
    <figure><div class="lb-frame">${shotImg(homeShot(shotLang), t.heroShot.alt, '(min-width: 1280px) 680px, (min-width: 1024px) 52vw, calc(100vw - 48px)', true)}</div><figcaption class="lb-cap">${esc(t.heroShot.cap)}</figcaption></figure>
  </div>
</section>

<section class="tb-sec" aria-labelledby="lb-missed">
  <div class="lb-split">
    <div style="min-width:0">${eyebrow(t.missed.eyebrow)}<h2 id="lb-missed" class="tb-h2 pr-t-h2">${esc(t.missed.h2)}</h2><p class="lb-sub">${esc(t.missed.sub)}</p></div>
    ${checkList(t.missed.points)}
  </div>
  <figure class="lb-missed-fig"><div class="lb-frame lb-frame--lg"><div class="lb-crop" style="${attr(crop)}">${shotImg(homeShot(shotLang), t.missed.alt, '(min-width: 1280px) 1240px, calc(100vw - 48px)', false)}</div></div><figcaption class="lb-cap">${esc(t.missed.cap)}</figcaption></figure>
  <p class="lb-note">${ic(P.info, 'lb-note__ic lb-note__ic--info')}<span>${esc(t.missed.note)}</span></p>
</section>

<section class="tb-sec" aria-labelledby="lb-features">
  ${eyebrow(t.features.eyebrow)}
  <h2 id="lb-features" class="tb-h2 pr-t-h2">${esc(t.features.h2)}</h2>
  <p class="lb-sub">${esc(t.features.sub)}</p>
  <div class="lb-feat" data-lb-tabs>
    <div class="lb-feat__tabs" role="tablist" aria-label="${attr(t.featureLabel)}">${t.featureTabs.map((f, i) => `<button id="lb-tab-${f.id}" type="button" role="tab" class="lb-ftab${i === 0 ? ' is-on' : ''}" aria-selected="${i === 0}" aria-controls="lb-panel-${f.id}" tabindex="${i === 0 ? 0 : -1}" data-tab="${f.id}"><span class="lb-ftab__ic lb-ftab__ic--3d" aria-hidden="true">${ic3d(I3.tabs[f.id] || 'bc-ic-platform', 48)}</span><span class="lb-ftab__t">${esc(f.label)}</span></button>`).join('')}</div>
    ${t.featureTabs.map((f, i) => `<div id="lb-panel-${f.id}" role="tabpanel" aria-labelledby="lb-tab-${f.id}" class="lb-fpanel"${i ? ' hidden' : ''}><div class="lb-fpanel__grid"><div style="min-width:0"><h3 class="pr-t-h4">${esc(f.title)}</h3><p class="lb-fpanel__p">${esc(f.body)}</p>${checkList(f.points, 'lb-checks--panel')}</div><figure style="min-width:0"><div class="lb-shot">${shotImg(t.featureShots[f.id], t.featureAlts[f.id], '(min-width: 1280px) 700px, (min-width: 1024px) 56vw, calc(100vw - 72px)', false)}</div><figcaption class="lb-cap">${esc(t.featureNote)}</figcaption></figure></div></div>`).join('')}
  </div>
</section>

<section class="tb-sec" aria-labelledby="lb-guard">
  ${eyebrow(t.guard.eyebrow)}
  <h2 id="lb-guard" class="tb-h2 pr-t-h2">${esc(t.guard.h2)}</h2>
  <p class="lb-sub">${esc(t.guard.sub)}</p>
  <div class="lb-guard">
    <div style="min-width:0">
      <ol class="lb-brakes">${t.guard.brakes.map((b, i) => `<li>${box3d(I3.brakes[i] || 'bc-ic-security')}<div style="min-width:0"><h3>${esc(b.h)}</h3><p>${esc(b.p)}</p></div></li>`).join('')}</ol>
      <div class="lb-pause">${box3d(I3.pause)}<div style="min-width:0"><h3>${esc(t.guard.pause.h)}</h3><p>${esc(t.guard.pause.p)}</p></div></div>
    </div>
    <div class="lb-guard__shot">
      <figure><div class="lb-frame">${shotImg(guardShot(shotLang), t.guard.alt, '(min-width: 1280px) 620px, (min-width: 1024px) 48vw, calc(100vw - 48px)', false)}</div><figcaption class="lb-cap">${esc(t.guard.cap)}</figcaption></figure>
      <p class="lb-note lb-note--warn">${ic(P.warn, 'lb-note__ic lb-note__ic--warn')}<span>${esc(t.guard.warn)}</span></p>
    </div>
  </div>
</section>

<section class="tb-sec" aria-labelledby="lb-bots">
  ${eyebrow(t.bots.eyebrow)}
  <h2 id="lb-bots" class="tb-h2 pr-t-h2">${esc(t.bots.h2)}</h2>
  <p class="lb-sub">${esc(t.bots.sub)}</p>
  <div class="lb-bots">${t.bots.cards.map((c) => `<article class="lb-bot${c.hi ? ' is-hi' : ''}"><div class="lb-bot__head"><span class="lb-bot__logo"><img src="${attr(c.logo)}" alt="" width="28" height="28"></span><div class="lb-bot__name"><h3>${esc(c.name)}</h3><p>${esc(c.ver)}</p></div>${pill(c.pill)}</div><p class="lb-bot__p">${esc(c.p)}</p>${c.live ? `<p class="lb-bot__live">${esc(c.live)}</p>` : ''}<a class="lb-bot__more" href="${attr(c.more.href)}">${esc(c.more.text)} ${icon.arrow()}</a></article>`).join('')}</div>
  <div class="lb-notes">${t.bots.notes.map((n) => `<p class="lb-note${n.warn ? ' lb-note--warn' : ''}">${ic(n.icon, 'lb-note__ic ' + (n.warn ? 'lb-note__ic--warn' : 'lb-note__ic--info'))}<span>${esc(n.text)}</span></p>`).join('')}</div>
</section>

<section class="tb-sec" id="bat-dau" aria-labelledby="lb-steps">
  ${eyebrow(t.start.eyebrow)}
  <h2 id="lb-steps" class="tb-h2 pr-t-h2">${esc(t.start.h2)}</h2>
  <ol class="tb-how">${t.start.steps.map((s, i) => `<li class="${s.hi ? 'is-hi' : ''}">${i < t.start.steps.length - 1 ? `<span class="tb-how__arrow" aria-hidden="true">${icon.arrow({ size: 14 })}</span>` : ''}<span class="tb-how__n">${esc(s.n)}</span><h3 class="pr-t-title">${esc(s.h)}</h3><p>${esc(s.p)}</p>${s.cta ? dlCta(s.cta, lang, 'lb-dl--sm', 'lamboea_download_steps') : ''}</li>`).join('')}</ol>
  <div class="lb-agent" data-lb-agent>
    <div class="lb-agent__head"><h3 class="pr-t-h4">${esc(t.agent.title)}</h3><p>${esc(t.agent.sub)}</p></div>
    <div class="lb-agent__list" role="tablist" aria-label="${attr(t.agent.title)}" aria-orientation="vertical">${t.agent.steps.map((s, i) => `<button id="lb-step-${i}" type="button" role="tab" class="lb-astep${i === 0 ? ' is-on' : ''}" aria-selected="${i === 0}" aria-controls="lb-agent-shot" tabindex="${i === 0 ? 0 : -1}" data-step="${i}"><span class="lb-astep__n">${i + 1}</span><span class="lb-astep__t">${esc(s)}</span></button>`).join('')}</div>
    <figure class="lb-agent__shot"><div id="lb-agent-shot" role="tabpanel" aria-labelledby="lb-step-0" class="lb-agent__stack">${t.agent.shots.map((s, i) => shotImg(s, i === 0 ? (t.agent.alts[i] || '') : '', '(min-width: 1280px) 640px, (min-width: 1024px) 50vw, calc(100vw - 72px)', false, i === 0 ? 'is-on' : '').replace('<img ', `<img data-shot="${i}" data-alt="${attr(t.agent.alts[i] || '')}"${i ? ' aria-hidden="true"' : ''} `)).join('')}</div></figure>
    <p class="lb-agent__note">${esc(t.agent.note)}</p>
  </div>
</section>

<section class="tb-sec" aria-labelledby="lb-req">
  ${eyebrow(t.req.eyebrow)}
  <h2 id="lb-req" class="tb-h2 pr-t-h2">${esc(t.req.h2)}</h2>
  <div class="lb-req">
    <h3 class="pr-t-title">${esc(t.req.needH)}</h3>
    <ul class="lb-req__list">${t.req.needs.map((n, i) => `<li>${box3d(I3.needs[i] || 'bc-ic-platform')}<div style="min-width:0"><p class="lb-req__h">${esc(n.h)}</p><p class="lb-req__p">${esc(n.p)}</p></div></li>`).join('')}</ul>
    <div class="lb-req__no"><h3>${ic(t.req.noIcon, 'lb-req__noic')}${esc(t.req.noH)}</h3><p>${esc(t.req.no)}</p></div>
  </div>
  <div class="lb-modes">${t.req.modes.map((m, i) => `<div class="lb-mode${m.live ? ' is-live' : ''}">${box3d(I3.modes[i] || 'bc-ic-security')}<div style="min-width:0"><h3 class="pr-t-title">${esc(m.h)}</h3><p>${esc(m.p)}</p></div></div>`).join('')}</div>
</section>

<section class="tb-sec tb-faq-sec" aria-labelledby="lb-faq">
  ${eyebrow(t.faq.eyebrow)}
  <h2 id="lb-faq" class="tb-h2 pr-t-h2">${esc(t.faq.h2)}</h2>
  ${t.faq.items.map((f) => `<details class="tb-faq"${f.open ? ' open' : ''}><summary><h3>${esc(f.q)}</h3><span class="tb-faq__plus lb-plus" aria-hidden="true">${ic(P.plus, '', 2)}</span></summary><p>${esc(f.a)}</p></details>`).join('')}
</section>

<section class="tb-sec" aria-labelledby="lb-support">
  ${eyebrow(t.support.eyebrow)}
  <h2 id="lb-support" class="tb-h2 pr-t-h2">${esc(t.support.h2)}</h2>
  <p class="lb-sub">${esc(t.support.sub)}</p>
  <ul class="lb-support">${t.support.links.map((l, i) => `<li><a href="${attr(l.href)}" target="_blank" rel="nofollow noopener" data-track="cta_click">${box3d(I3.support[i] || 'bc-ic-support')}<span class="lb-support__txt"><span class="lb-support__t">${esc(l.t)}</span><span class="lb-support__s">${esc(l.s)}</span></span>${ic(l.arrow || P.external, 'lb-support__go')}</a></li>`).join('')}</ul>
</section>

<section class="tb-sec" aria-labelledby="lb-band">
  <div class="tb-band">
    <div class="tb-band__txt">${brandLockup}<h2 id="lb-band" class="pr-t-h3">${esc(t.band.h2)}</h2><p>${esc(t.band.p)}</p></div>
    <div class="lb-band__cta" data-md-skip>${dlCta(t.band.cta, lang, 'tb-cta--lg', 'lamboea_download_band')}<p>${esc(t.band.meta)}</p></div>
  </div>
</section>
${riskBox(t.risk, 'lb-risk')}
</div></main>`;
  const url = `/${lang}/lamboea`;
  const m = metaOf(lang, url);
  const bots = t.bots.cards.map((c) => ({ name: c.name, url: c.more.href, image: c.logo }));
  return { url, page: { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-lamboea', alternates: altsFor(langs, '/lamboea') },
    seo: { meta: m, pageType: 'CollectionPage', breadcrumbs: seoCrumbs(t.crumbs, url), schema: [itemList(bots, { url, name: t.bots.h2 }), faqPage(t.faq.items, { url })] } };
}

function botCard(c, slug, lang) {
  let inner = '';
  if (c.log) inner = `<ol class="lbb-log">${c.log.map((l) => `<li><span class="lbb-log__v">${esc(l.v)}</span><span class="lbb-log__t">${esc(l.t)}${l.date ? `<span class="lbb-log__d">${esc(l.date)}</span>` : ''}</span></li>`).join('')}</ol>`;
  else if (c.items) inner = `<ul class="lbb-items">${c.items.map((it) => {
    const tone = it.tone.includes('text-warn') ? 'warn' : it.tone.includes('text-down') ? 'down' : it.tone.includes('text-info') ? 'info' : 'ok';
    const head = `<span class="lbb-items__h">${ic(it.icon, 'lbb-items__ic is-' + tone)}<span>${esc(it.t)}</span></span>`;
    return `<li>${it.d ? `<details><summary>${head}${ic(P.plus, 'lbb-items__plus')}</summary><p>${esc(it.d)}</p></details>` : head}</li>`;
  }).join('')}</ul>`;
  else if (c.level) inner = `<span class="lbb-level is-${c.level.cls}">${c.level.icon ? ic(c.level.icon) : ''}${esc(c.level.text)}</span>${c.ps.map((p) => `<p class="lbb-p${p.strong ? ' is-strong' : ''}">${esc(p.t)}</p>`).join('')}`;
  else inner = `${c.ps.map((p, i) => `<p class="${p.boxed ? 'lbb-boxed' : (c.cta ? 'lbb-small' : 'lbb-body')}${i && !p.boxed ? ' lbb-mt' : ''}">${esc(p.t)}</p>`).join('')}${c.cta ? dlCta(c.cta, lang, 'lb-dl--sm lbb-install', `lamboea_download_bot_${slug}_install`) : ''}`;
  return `<section class="lbb-card" aria-labelledby="${attr(c.id)}"><h2 id="${attr(c.id)}" class="pr-t-title">${esc(c.h2)}</h2><div class="lbb-card__body">${inner}</div></section>`;
}

function bot(slug, lang, langs) {
  const b = branch(lang, data.bots[slug], 'lamboea', ['bots', slug]);
  const F = lang === 'vi' ? b : data.bots[slug].en; // version fact is matched on the English (or vi) label
  const col = (list) => list.map((c) => c.mobile ? `<div class="lbb-mobile">${botCard(c, slug, lang)}</div>` : c.desktop ? `<div class="lbb-desktop">${botCard(c, slug, lang)}</div>` : botCard(c, slug, lang)).join('');
  const body = `<main id="main" tabindex="-1" class="pr pr-lamboea"><div class="pr-wrap lb">
${heroBand()}
<section class="lbb-hero">
  ${crumbs(b.crumbs, 'slash', b.navLabel).replace('pr-crumbs pr-crumbs--slash', 'pr-crumbs pr-crumbs--slash tb-crumbs')}
  <div class="lbb-head">
    <div class="lbb-id"><span class="lbb-logo"><img src="${attr(b.logo)}" alt="" width="64" height="64"></span><div style="min-width:0"><div class="lbb-title"><h1 id="lbb-h1" class="pr-t-h1">${esc(b.h1)}</h1>${pill(b.pill)}</div><p class="lbb-tag">${esc(b.tagline)}</p></div></div>
    <div class="lbb-ctas" data-md-skip>${b.ctas.map((c) => c.primary ? dlCta(c, lang, 'tb-cta--lg', `lamboea_download_bot_${slug}`) : `<a class="tb-cta-ghost lb-ghost" href="${attr(c.href)}">${esc(c.text)}</a>`).join('')}</div>
  </div>
  <dl class="lbb-facts">${b.facts.map((f) => `<div><dt>${esc(f.dt)}</dt><dd>${esc(f.dd)}</dd></div>`).join('')}</dl>
  ${b.note ? `<p class="lb-note lbb-note">${ic(b.note.icon || P.info, 'lb-note__ic lb-note__ic--info')}<span>${esc(b.note.text)}</span></p>` : ''}
</section>
<div class="lbb-grid"><div class="lbb-col">${col(b.left)}</div><div class="lbb-col">${col(b.right)}</div></div>
<section class="lbb-others" aria-labelledby="lbb-others"><h2 id="lbb-others" class="pr-t-h3">${esc(b.othersH)}</h2>
  <ul class="lbb-others__list">${b.others.map((o) => `<li><a href="${attr(o.href)}"><span class="lbb-others__logo"><img src="${attr(o.logo)}" alt="" width="64" height="64"></span><span class="lbb-others__txt"><span class="lbb-others__n">${esc(o.name)}</span><span class="lbb-others__s">${esc(o.status)}</span></span>${ic(P.arrowDown, 'lbb-others__go')}</a></li>`).join('')}</ul>
</section>
${riskBox(b.risk, 'lbb-riskbox')}
</div></main>`;
  const url = `/${lang}/lamboea/${slug}`;
  const m = metaOf(lang, url);
  // An MT5 Expert Advisor installed through the LamboEA Windows app: SoftwareApplication (not a web app). Price 0 is factual
  // (hub FAQ: "không phải trả phí cho app" / "no fee for the app"). No performance or return figures: the page says they live only in the app.
  const app = softwareApplication({ url, lang, name: b.h1, description: m.description || b.tagline, category: 'FinanceApplication', subCategory: 'Expert Advisor (MT5)',
    features: b.facts.map((f) => `${f.dt}: ${f.dd}`) });
  const node = { ...app, '@type': 'SoftwareApplication', operatingSystem: 'Windows 10/11 64-bit (MetaTrader 5)', browserRequirements: undefined, softwareVersion: (F.facts.find((f) => /^(Bản|Version)$/.test(f.dt)) || {}).dd };
  return { url, page: { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-lamboea-bot', alternates: Object.fromEntries([...Object.keys(data.bots[slug]), ...(data.bots[slug].en ? langs.filter(isNewLang) : [])].map((l) => [l, `/${l}/lamboea/${slug}`])) },
    seo: { meta: m, pageType: 'ItemPage', breadcrumbs: seoCrumbs(b.crumbs, url), schema: [node] } };
}

export default async (ctx) => {
  const out = [], langs = promoLangs(ctx);
  const add = ({ page, seo }) => out.push(finish(ctx, page, seo));
  for (const l of ['vi', 'en']) add(landing(l, langs));
  for (const s of Object.keys(data.bots)) for (const l of Object.keys(data.bots[s])) add(bot(s, l, langs));
  for (const l of langs.filter(isNewLang)) { // other languages: English structure + src/data/<code>/promos-ui.json
    tryLang(l, 'lamboea', () => add(landing(l, langs)));
    for (const s of Object.keys(data.bots)) if (data.bots[s].en) tryLang(l, `lamboea/${s}`, () => add(bot(s, l, langs)));
  }
  return out;
};
