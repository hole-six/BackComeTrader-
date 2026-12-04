// Device-level choices for Web Push in the installed app.
import { appUrl, esc, icon } from './_shell.mjs';

const UI = {
  vi: {
    title: 'Thông báo trên thiết bị', intro: 'Chọn thông báo muốn nhận từ BackComTrader trên thiết bị này, kể cả khi đã đóng ứng dụng.',
    pick: 'Tín hiệu Chart', select: 'Chọn mã từ bảng Signal. Hệ thống gửi khi có tín hiệu mới đã được cập nhật.',
    chart: ['Cảnh báo Chart đã đặt', 'Nhận khi giá chạm mức hoặc chỉ báo thỏa điều kiện đã đặt trong biểu đồ.'],
    gold: ['Bản tin giá vàng', 'Giá SJC, nhẫn 9999 và vàng thế giới lúc 08:30 và 15:30 giờ Việt Nam, khi có dữ liệu mới.'],
    announcement: ['Thông báo tổng', 'Cập nhật quan trọng và thông báo định kỳ theo lịch của admin.'],
    partner: ['Cơ hội đối tác', 'Lời mời hợp tác và thông tin dành cho đối tác BackComTrader.'],
    account: ['Cập nhật tài khoản', 'Thông tin xét duyệt, rút tiền hoặc hỗ trợ. Mở ứng dụng để đọc chi tiết.'],
    enable: 'Bật thông báo', save: 'Lưu lựa chọn', disable: 'Tắt trên thiết bị này', test: 'Gửi thử', install: 'Cách cài BackComTrader', openChart: 'Đặt cảnh báo trong Chart',
    loading: 'Đang kiểm tra thiết bị…',
  },
  en: {
    title: 'Device notifications', intro: 'Choose which BackComTrader notifications to receive on this device, even when the app is closed.',
    pick: 'Chart signals', select: 'Choose symbols from the Signal board. You’ll receive newly published signals.',
    chart: ['Your Chart alerts', 'Get notified when a price or indicator meets a condition you created in the chart.'],
    gold: ['Gold price digest', 'SJC bars, 9999 rings and world gold at 08:30 and 15:30 Vietnam time, when fresh prices are available.'],
    announcement: ['Announcements', 'Important news and recurring announcements scheduled by an admin.'],
    partner: ['Partner opportunities', 'Invitations and updates about partnering with BackComTrader.'],
    account: ['Account updates', 'Approvals, withdrawals and support updates. Open the app to read the details.'],
    enable: 'Enable notifications', save: 'Save choices', disable: 'Turn off on this device', test: 'Send test', install: 'Install BackComTrader', openChart: 'Set alerts in Chart',
    loading: 'Checking this device…',
  },
};

export const pushTitle = lang => UI[lang].title;
export function pushBody(lang) {
  const s = UI[lang];
  const check = (key) => `<label class="st-cat ap-push-choice"><input name="${key}" type="checkbox"${key === 'partner' ? '' : ' checked'}><span><strong>${esc(s[key][0])}</strong><small>${esc(s[key][1])}</small></span></label>`;
  return `<header class="st-head"><div><h1 class="pk-h1">${esc(s.title)}</h1><p class="pk-sub">${esc(s.intro)}</p></div></header>
  <section class="ap-card st-card" data-push>
    <p role="status" aria-live="polite" data-push-status>${esc(s.loading)}</p>
    <form data-push-form>
      <fieldset data-push-options disabled>
        <h2 class="pk-h2">${esc(s.pick)}</h2>
        <p class="pk-sub">${esc(s.select)}</p>
        <div class="ap-push-symbols" data-push-symbols></div>
        ${['chart','gold','announcement','partner','account'].map(check).join('')}
      </fieldset>
      <div class="st-actions ap-push-actions">
        <button type="submit" class="ap-btn" data-push-save disabled>${icon('bell')}<span data-push-enable>${esc(s.enable)}</span><span data-push-update hidden>${esc(s.save)}</span></button>
        <button type="button" class="ap-btn-ghost" data-push-test hidden>${esc(s.test)}</button>
        <button type="button" class="ap-btn-ghost" data-push-stop hidden>${esc(s.disable)}</button>
      </div>
    </form>
    <nav class="ap-push-links">
      <a href="${appUrl(lang, '/install')}">${esc(s.install)}</a>
      <a href="/${lang}/tools/chart?tab=signal" data-app-out>${esc(s.openChart)}</a>
    </nav>
  </section>`;
}

// This module is shared by Settings and has no routes of its own.
export default async () => [];
