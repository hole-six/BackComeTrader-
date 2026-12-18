import { esc } from './seo.mjs';
import { PARTNER_GO, PARTNER_CODES } from '../config/brand.mjs';
import { hrefFor } from './i18n.mjs';
import { bt } from './broker-i18n.mjs';

// Owner's YouTube guides per broker (Hà Vi, 2026-12-10/11). Customers (Backcom: rebates on the client link) and IB
// partners (partner link) are kept apart, each group with its own signup link. The video TITLES live in
// src/data/<code>/ui-brokers.json ("video.<broker>.<client|ib>.<id>"); sw = the "switch your IB partner" video.
const GUIDES = {
  exness: {
    // + owner 2026-12-18: "check BackCom received" and "check the account was registered / moved under the BackComTrader code"
    client: [{ id: 'f8z331KGI2Q' }, { id: 'Wrn13rCg8dk' }, { id: 'Ir0pWv_klh0' }, { id: 'S8U-6lkg_qE' }, { id: '-zed6CAAxt4' }, { id: 'IxT7Qvn8fDs' }, { id: 'HwzJhi_Xo-g' }],
    ib: [{ id: 'KmlZz_2G_8U' }, { id: 'DimWeVRkeBY', sw: true }],
  },
  xm: {
    // + owner 2026-12-18: check the account was registered / moved under the BackComTrader code
    client: [{ id: 'tHps9eGJyqU' }, { id: 'P61A0EHDvlM' }, { id: 'VaCmZQ5ypGs' }, { id: '4ogZRPx44I4' }],
    ib: [],
  },
  // owner's list 2026-12-13: the first two cover customers (Backcom) and IB partners alike
  vantage: {
    client: [{ id: 'lrePtq8dmB0' }, { id: 'ZP9GRbduGj8' }, { id: 'PziUbWnD8ww' }, { id: 'u0StdOHTv98' }, { id: 'FEwQ9xln4Tg' }, { id: 'J1w_HStp4ik' }, { id: 'VbZnadw0nRE' }, { id: 'D8NozES1ZS0' }],
    ib: [{ id: 'lrePtq8dmB0' }, { id: 'ZP9GRbduGj8', sw: true }],
  },
};
export const BROKERS_WITH_GUIDES = Object.keys(GUIDES);

const article = (name) => (/^[AEIOUX]/i.test(name) ? 'an' : 'a'); // an Exness, an XM, a Vantage
const list = (videos, lang, slug, kind) => `<ul role="list">${videos.map((video) => `<li><a href="https://youtu.be/${video.id}" target="_blank" rel="noopener">
      <span class="exness-videos__play" aria-hidden="true"></span>
      <span>${esc(bt(lang)(`video.${slug}.${kind}.${video.id}`))}<small>YouTube</small></span>
    </a></li>`).join('')}</ul>`;

function group(slug, lang, kind, heading) {
  const t = bt(lang);
  const client = kind === 'client';
  const name = PARTNER_GO[slug].name;
  const codes = PARTNER_CODES[slug];
  const a = article(name);
  const title = client ? t('video.groupClient') : t('video.groupIb', { name });
  const signup = client
    ? { href: PARTNER_GO[slug].href, label: t('video.signupClient', { name, code: codes.code, article: a }) }
    : { href: codes.ibUrl, label: codes.ib ? t('video.signupIb', { name, code: codes.ib, article: a }) : t('video.signupIbNoCode', { name, article: a }) };
  const videos = GUIDES[slug][kind];
  return `<div class="exness-videos__group" id="${slug}-${client ? 'client' : 'ib'}-guides">
    <${heading}>${title}</${heading}>
    <p class="exness-videos__cta"><a class="v3-btn v3-btn--gold" href="${esc(signup.href)}" target="_blank" rel="nofollow noopener sponsored" data-track="cta_click" data-track-id="${slug}_videos_${kind}_signup">${esc(signup.label)}</a></p>
    ${videos.length ? list(videos, lang, slug, kind) : ''}
  </div>`;
}

/** The broker page shows customer guides. The partner page shows IB guides. */
export function brokerVideos(slug, lang, { partnersOnly = false } = {}) {
  if (!GUIDES[slug]) return '';
  const kind = partnersOnly ? 'ib' : 'client';
  if (!GUIDES[slug][kind].length) return '';
  const t = bt(lang);
  const name = PARTNER_GO[slug].name;
  const id = partnersOnly ? `${slug}-ib-videos` : `${slug}-videos`;
  const heading = partnersOnly ? 'h2' : 'h3';
  const title = partnersOnly ? t('video.titleIb', { name }) : t('video.title', { name });
  const sub = partnersOnly ? 'h3' : 'h4';
  return `<section id="${id}" class="exness-videos v3-panel" aria-labelledby="${id}-title">
    <${heading} id="${id}-title">${title}</${heading}>
    <p>${t('video.note')}</p>
    ${group(slug, lang, kind, sub)}
  </section>`;
}

export const exnessVideos = (lang, options) => brokerVideos('exness', lang, options);

// IB landing blocks on the partner page (owner's copy, 2026-12-11), one per broker; the menu "Đối tác > <broker>" opens
// each one (#ib-exness, #ib-vantage, #ib-xm). `more` gets the IB training page and the broker's IB videos, if any.
// Owner's IB copy per broker: ui-brokers.json "ib.<broker>.kicker|title|chip0..2|body|more|about|cta" ({code}, {training}, {videos}, {sw} placeholders).
const IB_COPY = { exness: true, vantage: true, xm: true };
export const IB_BLOCK_BROKERS = Object.keys(IB_COPY);
/** One broker's IB block (owner's copy, the signup button, the IB code to copy if the broker has one, the link). */
export function ibBlock(slug, lang) {
  const t = bt(lang), k = (f, vars) => t(`ib.${slug}.${f}`, vars);
  const name = PARTNER_GO[slug].name;
  const { ib: code, ibUrl } = PARTNER_CODES[slug];
  const training = lang === 'vi' ? '/vi/app/partner-training' : hrefFor(lang, '/app/partner-training');
  const ibVideos = GUIDES[slug]?.ib || [];
  const switchVideo = ibVideos.find((v) => v.sw);
  const more = k('more', { training, videos: ibVideos.length ? `#${slug}-ib-videos` : null, sw: switchVideo ? `https://youtu.be/${switchVideo.id}` : null });
  const copy = code ? `<button type="button" class="v3-btn v3-btn--line" data-copy="${esc(code)}" aria-label="${esc(t('ib.label.copy', { name, code }))}">${esc(t('ib.label.code'))}: <strong>${esc(code)}</strong></button>` : '';
  return `<div id="ib-${slug}" class="ib-broker ib-broker--${slug} v3-panel v3-panel--gold" aria-labelledby="ib-${slug}-title">
    <p class="v3-kicker">${esc(k('kicker'))}</p>
    <h2 id="ib-${slug}-title">${esc(k('title'))}</h2>
    <ul class="ib-broker__chips" role="list">${[0, 1, 2].map((n) => `<li class="v3-chip">${esc(k(`chip${n}`))}</li>`).join('')}</ul>
    <p>${k('body', { code: esc(code || '') })}</p>
    <p>${more}</p>
    <p class="ib-broker__about">${esc(k('about'))}</p>
    <p class="ib-broker__cta"><a class="v3-btn v3-btn--gold" href="${esc(ibUrl)}" target="_blank" rel="nofollow noopener sponsored" data-track="cta_click" data-track-id="partner_ib_${slug}_signup">${esc(k('cta'))}</a>${copy}</p>
    <p class="ib-broker__link">${esc(t('ib.label.link'))}: <a href="${esc(ibUrl)}" target="_blank" rel="nofollow noopener sponsored">${esc(ibUrl)}</a></p>
  </div>`;
}

export const exnessIbBlock = (lang) => ibBlock('exness', lang);
