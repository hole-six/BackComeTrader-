import { appPage, appUrl, both, esc, icon } from './_shell.mjs';
import { muse } from './tools-kit.mjs';
import { SUPPORTED, VENUES } from '../../config/brokers.mjs';

const body = (lang) => {
  const vi = lang === 'vi';
  const l = (a, b) => vi ? a : b;
  const brokers = SUPPORTED.filter((slug) => VENUES[slug].kind === 'forex');
  const title = l('Đào tạo đối tác', 'Partner training');
  return `<div class="ptn">
<header class="ap-card ptn-hero">
  <div><h1>${title}</h1><p>${l('Xem thông tin sàn và video hướng dẫn của BackComTrader.', 'Find broker information and training videos from BackComTrader.')}</p></div>
  ${muse('bc-ic-academy', 120)}
</header>
<section aria-labelledby="ptn-broker-title">
  <h2 id="ptn-broker-title">${l('Sàn đối tác', 'Broker partners')}</h2>
  <ul class="ptn-brokers">${brokers.map((slug) => {
    const name = esc(VENUES[slug].name);
    return `<li><a class="ap-card ptn-broker" href="/${lang}/broker/${slug}"><span><img src="/assets/img/brand/brokers/${slug}.webp" alt="" width="32" height="32" loading="lazy"><strong>${name}</strong></span>${icon('external')}</a></li>`;
  }).join('')}</ul>
</section>
<section data-partner-training aria-labelledby="ptn-video-title">
  <h2 id="ptn-video-title">${l('Video đào tạo', 'Training videos')}</h2>
  <p data-pt-status role="status">${l('Đang tải bài học…', 'Loading lessons…')}</p>
  <button class="ap-btn-ghost" type="button" data-pt-retry hidden>${l('Thử lại', 'Retry')}</button>
  <a class="ap-btn" data-pt-apply href="${appUrl(lang, '/bot-ea#check-ib')}" hidden>${l('Xác minh đăng ký IB', 'Verify IB registration')}</a>
  <div data-pt-content hidden>
    <div class="ptn-filters">
      <label>${l('Sàn hoặc chủ đề', 'Broker or topic')}<select data-pt-broker><option value="">${l('Tất cả', 'All')}</option><option value="general">${l('Hướng dẫn chung', 'General guides')}</option>${brokers.map((slug) => `<option value="${slug}">${esc(VENUES[slug].name)}</option>`).join('')}</select></label>
      <label>${l('Ngôn ngữ video', 'Video language')}<select data-pt-language><option value="">${l('Tất cả', 'All')}</option><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
    </div>
    <div class="ptn-grid">
      <article class="ap-card ptn-player" data-pt-player hidden>
        <video controls playsinline preload="none" aria-labelledby="ptn-current-title"></video>
        <iframe hidden title="" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
        <div class="ptn-detail"><h3 id="ptn-current-title"></h3><p data-pt-description></p><p data-pt-play-error role="status" hidden>${l('Chưa phát được video. Tải lại danh sách rồi thử mở bài học lần nữa.', 'The video could not be played. Reload the list and select the lesson again.')}</p></div>
      </article>
      <ul class="ptn-lessons" data-pt-list aria-label="${l('Danh sách bài học', 'Lesson list')}"></ul>
    </div>
  </div>
</section></div>`;
};

export default async (ctx) => both((lang) => appPage(ctx, {
  lang, path: '/partner-training', title: lang === 'vi' ? 'Đào tạo đối tác' : 'Partner training', body: body(lang),
  css: ['/assets/css/app/partner-training.css'], modules: ['/assets/js/app/partner-training.js'],
}));
