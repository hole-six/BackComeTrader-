/* BackComTrader admin: inactive customers (owner + team 2026-12-24). The admin reminds a customer who no longer trades
 * by e-mail (2–3 times), pauses all their perks only after that, and reopens them when they trade again. Used by
 * /admin/bot-ea (tab "Không giao dịch") and the customer detail dialog. API: server/routes/bot-ea.mjs. OWNER: bot-ea. */
import { esc, L, rel, userName } from './core.js';
import { api } from './api.js';
import { toast, confirm, badge } from './ui.js';

const url = (id, what) => `/api/admin/users/${id}/ecosystem/${what}`;

/** Badge for a hold (null when the customer was never reminded nor paused). */
export function holdBadge(h) {
  if (!h) return '';
  if (h.paused) return badge('rejected', L('Đang tạm khoá', 'Paused'), 'danger') + (h.resume_requested_at ? ' ' + badge('pending', L('Khách xin mở lại', 'Asks to reopen'), 'warn') : '');
  if (h.reminders) return badge('pending', L(`Đã nhắc ${h.reminders} lần`, `Reminded ${h.reminders}×`), 'warn');
  return '';
}

/** One-line history of the hold for tables and the detail dialog. */
export function holdText(h) {
  if (!h) return L('Chưa nhắc lần nào', 'Never reminded');
  if (h.paused) return L(`Khoá ${rel(h.paused_at)}`, `Paused ${rel(h.paused_at)}`) + (h.resume_requested_at ? L(` · xin mở lại ${rel(h.resume_requested_at)}`, ` · asked ${rel(h.resume_requested_at)}`) + (h.resume_note ? ` (${esc(h.resume_note)})` : '') : '');
  if (h.reminders) return L(`Nhắc lần cuối ${rel(h.last_reminded_at)}`, `Last reminded ${rel(h.last_reminded_at)}`);
  return L('Chưa nhắc lần nào', 'Never reminded');
}

export async function remindCustomer(user, h, { idleDays = null } = {}) {
  const n = (h && h.reminders) || 0;
  const desc = L(`Gửi email nhắc lần <b>${n + 1}</b> cho <b>${esc(userName(user))}</b> (${esc(user.email)}). Email báo tài khoản liên kết chưa có giao dịch${idleDays ? ` trong ${idleDays} ngày` : ''}, nhắc kiểm tra tài khoản đã liên kết đúng chưa, và báo quyền lợi sẽ tạm khoá nếu vẫn không giao dịch. Email không ghi số lot hay số tiền.`,
    `Send reminder <b>${n + 1}</b> to <b>${esc(userName(user))}</b> (${esc(user.email)}). It says the linked account has had no trades${idleDays ? ` in ${idleDays} days` : ''}, asks them to check the linked account and says the perks will be paused if it stays inactive. No lots or amounts are mentioned.`);
  const ok = await confirm({ title: L('Gửi email nhắc khách?', 'Send a reminder e-mail?'), desc, confirmLabel: L('Gửi email nhắc', 'Send reminder'), run: () => api.post(url(user.id, 'remind'), {}) });
  if (ok) toast(L('Đã gửi email nhắc', 'Reminder sent'));
  return Boolean(ok);
}

export async function pauseCustomer(user, h, { botEaAccount = null } = {}) {
  const n = (h && h.reminders) || 0;
  const warn = n < 2 ? `<span class="ad-xs t-warn" style="display:block;margin-bottom:.5rem">${L(`Khách mới được nhắc ${n} lần. Nhóm đã thống nhất nhắc 2–3 lần rồi mới khoá.`, `Only ${n} reminder(s) so far. The team agreed on 2–3 reminders before pausing.`)}</span>` : '';
  const sheet = botEaAccount ? `<span class="ad-xs" style="display:block;margin-bottom:.5rem">${L(`Nhớ xoá số MT5 <b>${esc(botEaAccount)}</b> khỏi trang tính kích hoạt để bot ngừng chạy.`, `Remember to remove MT5 <b>${esc(botEaAccount)}</b> from the activation sheet so the bot stops.`)}</span>` : '';
  const desc = `${warn}${sheet}<span class="ad-xs ad-muted" style="display:block">${L('Khoá Bot EA, indicator, tài nguyên và Đào tạo đối tác. Tài khoản App và hoàn phí vẫn chạy bình thường. Khách nhận email báo và cách xin mở lại.', 'Closes the Bot EA, indicators, resources and Partner Training. The app account and rebates keep working. The customer gets an e-mail saying how to ask to reopen.')}</span>`;
  const ok = await confirm({
    title: L(`Tạm khoá quyền lợi của ${userName(user)}?`, `Pause ${userName(user)}'s perks?`), desc, tone: 'danger', confirmLabel: L('Tạm khoá', 'Pause'),
    input: { label: L('Ghi chú nội bộ (khách không thấy)', 'Internal note (not shown to the customer)'), textarea: true, max: 500, presets: [L('Đã nhắc 2–3 lần, không giao dịch lại', 'Reminded 2–3 times, no trades'), L('Mở tài khoản để lấy quyền lợi rồi không giao dịch', 'Opened an account for the perks, never traded')] },
    run: (reason) => api.post(url(user.id, 'pause'), { reason }),
  });
  if (ok) toast(L('Đã tạm khoá', 'Paused'));
  return Boolean(ok);
}

export async function resumeCustomer(user, h, { botEaAccount = null } = {}) {
  const sheet = botEaAccount ? L(` Nhớ thêm lại số MT5 <b>${esc(botEaAccount)}</b> vào trang tính kích hoạt nếu đã xoá.`, ` Add MT5 <b>${esc(botEaAccount)}</b> back to the activation sheet if you removed it.`) : '';
  const asked = h && h.resume_requested_at ? L(' Khách đã báo giao dịch lại' + (h.resume_note ? ` (${esc(h.resume_note)})` : '') + '.', ' The customer says they trade again' + (h.resume_note ? ` (${esc(h.resume_note)})` : '') + '.') : '';
  const ok = await confirm({ title: L('Mở lại quyền lợi?', 'Reopen the perks?'), desc: L(`Mở lại Bot EA, indicator, tài nguyên cho <b>${esc(userName(user))}</b>.`, `Reopen the Bot EA, indicators and resources for <b>${esc(userName(user))}</b>.`) + asked + sheet, tone: 'ok', confirmLabel: L('Mở lại', 'Reopen'), run: () => api.post(url(user.id, 'resume'), {}) });
  if (ok) toast(L('Đã mở lại', 'Reopened'));
  return Boolean(ok);
}
