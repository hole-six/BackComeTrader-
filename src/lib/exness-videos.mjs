import { esc } from './seo.mjs';

const VIDEOS = [
  { id: 'H6g1tkgvbqg', vi: 'Mở tài khoản Exness nhận hoàn phí với mã bc1000', en: 'Open an Exness trading account for rebates with bc1000' },
  { id: 'Wrn13rCg8dk', vi: 'Chuyển đối tác Exness để nhận hoàn phí với mã bc1000', en: 'Switch your Exness partner to receive rebates with bc1000' },
  { id: 'KmlZz_2G_8U', vi: 'Mở tài khoản đối tác IB Exness', en: 'Open an Exness IB partner account', ib: true },
  { id: 'DimWeVRkeBY', vi: 'Chuyển đối tác IB Exness', en: 'Switch Exness IB partner', ib: true },
  { id: 'dsexE9yrZks', vi: 'Nạp tiền vào tài khoản Exness', en: 'Deposit to your Exness account' },
  { id: 'IxT7Qvn8fDs', vi: 'Rút tiền từ tài khoản Exness', en: 'Withdraw from your Exness account' },
  { id: 'HwzJhi_Xo-g', vi: 'Đăng nhập tài khoản Exness trên MT4 và MT5', en: 'Sign in to your Exness account on MT4 and MT5' },
];

export function exnessVideos(lang, { partnersOnly = false } = {}) {
  const vi = lang === 'vi';
  const id = partnersOnly ? 'exness-ib-videos' : 'exness-videos';
  const heading = partnersOnly ? 'h2' : 'h3';
  const title = partnersOnly
    ? (vi ? 'Video hướng dẫn đối tác IB Exness' : 'Exness IB partner video guides')
    : (vi ? 'Video hướng dẫn Exness' : 'Exness video guides');
  const videos = partnersOnly ? VIDEOS.filter((video) => video.ib) : VIDEOS;
  return `<section id="${id}" class="exness-videos v3-panel" aria-labelledby="${id}-title">
    <${heading} id="${id}-title">${title}</${heading}>
    <p>${vi ? 'Một số video có thể yêu cầu quyền xem trên YouTube.' : 'Some videos may require viewing permission on YouTube.'}</p>
    <ul role="list">${videos.map((video) => `<li><a href="https://youtu.be/${video.id}" target="_blank" rel="noopener">
      <span class="exness-videos__play" aria-hidden="true"></span>
      <span>${esc(video[lang])}<small>YouTube</small></span>
    </a></li>`).join('')}</ul>
  </section>`;
}
