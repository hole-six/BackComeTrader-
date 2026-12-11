import { esc } from './seo.mjs';
import { PARTNER_GO, PARTNER_CODES } from '../config/brand.mjs';

// Owner's YouTube guides per broker (Hà Vi, 2026-12-10/11). Customers (Backcom: rebates on the client link) and IB
// partners (partner link) are kept apart, each group with its own signup link.
const GUIDES = {
  exness: {
    client: [
      { id: 'f8z331KGI2Q', vi: 'Mở tài khoản Exness nhận hoàn phí với mã bc1000', en: 'Open an Exness trading account for rebates with bc1000' },
      { id: 'Wrn13rCg8dk', vi: 'Chuyển đối tác Exness để nhận hoàn phí với mã bc1000', en: 'Switch your Exness partner to receive rebates with bc1000' },
      { id: '-zed6CAAxt4', vi: 'Nạp tiền vào tài khoản Exness', en: 'Deposit to your Exness account' },
      { id: 'IxT7Qvn8fDs', vi: 'Rút tiền từ tài khoản Exness', en: 'Withdraw from your Exness account' },
      { id: 'HwzJhi_Xo-g', vi: 'Đăng nhập tài khoản Exness trên MT4 và MT5', en: 'Sign in to your Exness account on MT4 and MT5' },
    ],
    ib: [
      { id: 'KmlZz_2G_8U', vi: 'Mở tài khoản đối tác IB Exness', en: 'Open an Exness IB partner account' },
      { id: 'DimWeVRkeBY', vi: 'Chuyển đối tác IB Exness', en: 'Switch Exness IB partner' },
    ],
  },
  xm: {
    client: [
      { id: 'tHps9eGJyqU', vi: 'Mở tài khoản XM mới và xác thực tài khoản', en: 'Open a new XM account and verify it' },
      { id: 'P61A0EHDvlM', vi: 'Mở thêm tài khoản XM khi đã có tài khoản', en: 'Open an additional XM account when you already have one' },
      { id: '4ogZRPx44l4', vi: 'Nạp và rút tiền tài khoản XM', en: 'Deposit to and withdraw from your XM account' },
    ],
    ib: [],
  },
};
export const BROKERS_WITH_GUIDES = Object.keys(GUIDES);

const article = (name) => (/^[AEIOUX]/i.test(name) ? 'an' : 'a'); // an Exness, an XM, a Vantage
const list = (videos, lang) => `<ul role="list">${videos.map((video) => `<li><a href="https://youtu.be/${video.id}" target="_blank" rel="noopener">
      <span class="exness-videos__play" aria-hidden="true"></span>
      <span>${esc(video[lang])}<small>YouTube</small></span>
    </a></li>`).join('')}</ul>`;

function group(slug, lang, kind, heading) {
  const vi = lang === 'vi';
  const client = kind === 'client';
  const name = PARTNER_GO[slug].name;
  const codes = PARTNER_CODES[slug];
  const title = client ? (vi ? 'Backcom: dành cho khách hàng' : 'Backcom: for traders') : (vi ? `Đối tác IB ${name}` : `${name} IB partners`);
  const signup = client
    ? { href: PARTNER_GO[slug].href, label: vi ? `Mở tài khoản ${name} (mã ${codes.code})` : `Open ${article(name)} ${name} account (code ${codes.code})` }
    : { href: codes.ibUrl, label: codes.ib ? (vi ? `Đăng ký đối tác IB ${name} (mã ${codes.ib})` : `Join as ${article(name)} ${name} IB (code ${codes.ib})`) : (vi ? `Đăng ký đối tác IB ${name}` : `Join as ${article(name)} ${name} IB`) };
  const videos = GUIDES[slug][kind];
  return `<div class="exness-videos__group" id="${slug}-${client ? 'client' : 'ib'}-guides">
    <${heading}>${title}</${heading}>
    <p class="exness-videos__cta"><a class="v3-btn v3-btn--gold" href="${esc(signup.href)}" target="_blank" rel="nofollow noopener sponsored" data-track="cta_click" data-track-id="${slug}_videos_${kind}_signup">${esc(signup.label)}</a></p>
    ${videos.length ? list(videos, lang) : ''}
  </div>`;
}

/** Broker page: customer and IB groups. Partner page (partnersOnly): the IB group only. */
export function brokerVideos(slug, lang, { partnersOnly = false } = {}) {
  if (!GUIDES[slug]) return '';
  const vi = lang === 'vi';
  const name = PARTNER_GO[slug].name;
  const id = partnersOnly ? `${slug}-ib-videos` : `${slug}-videos`;
  const heading = partnersOnly ? 'h2' : 'h3';
  const title = partnersOnly
    ? (vi ? `Video hướng dẫn đối tác IB ${name}` : `${name} IB partner video guides`)
    : (vi ? `Video hướng dẫn ${name}` : `${name} video guides`);
  const sub = partnersOnly ? 'h3' : 'h4';
  return `<section id="${id}" class="exness-videos v3-panel" aria-labelledby="${id}-title">
    <${heading} id="${id}-title">${title}</${heading}>
    <p>${vi ? 'Một số video có thể yêu cầu quyền xem trên YouTube.' : 'Some videos may require viewing permission on YouTube.'}</p>
    ${partnersOnly ? group(slug, lang, 'ib', sub) : group(slug, lang, 'client', sub) + group(slug, lang, 'ib', sub)}
  </section>`;
}

export const exnessVideos = (lang, options) => brokerVideos('exness', lang, options);
