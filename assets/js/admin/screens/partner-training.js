import { $, esc, L } from '../core.js';
import { api } from '../api.js';
import { badge, confirm, errorBox, openDialog, pageHeader, toast, toastErr } from '../ui.js';

const endpoint = '/api/admin/partner-training';
const brokers = { exness: 'Exness', xm: 'XM', vantage: 'Vantage' };
const general = L('Hướng dẫn chung', 'General guides');
const language = (key) => key === 'en' ? 'English' : 'Tiếng Việt';

function editor(video, maxBytes) {
  const editing = Boolean(video);
  const field = (label, input) => `<label class="ad-field"><span class="ad-label">${label}</span>${input}</label>`;
  const mb = maxBytes / 1024 ** 2;
  const select = (name, choices) => `<select class="ad-input" name="${name}">${Object.entries(choices).map(([key, label]) =>
    `<option value="${key}"${video?.[name] === key ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
  const body = `<form class="ad-form">
    ${field(L('Tiêu đề', 'Title'), `<input class="ad-input" name="title" maxlength="160" required value="${esc(video?.title)}">`)}
    ${field(L('Mô tả', 'Description'), `<textarea class="ad-textarea" name="description" rows="3" maxlength="2500">${esc(video?.description)}</textarea>`)}
    ${field(L('Sàn hoặc chủ đề', 'Broker or topic'), select('broker', { '': general, ...brokers }))}
    ${field(L('Ngôn ngữ video', 'Video language'), select('language', { vi: 'Tiếng Việt', en: 'English' }))}
    ${field(L('Thứ tự hiển thị (số nhỏ đứng trước)', 'Display order (lowest first)'), `<input class="ad-input" type="number" min="0" max="9999" step="1" name="sort_order" required value="${video?.sort_order ?? 0}">`)}
    ${editing && !video.youtube_id ? '' : field(L('Link YouTube', 'YouTube link'), `<input class="ad-input" name="youtube" maxlength="200" placeholder="https://youtu.be/…" value="${video?.youtube_id ? 'https://youtu.be/' + esc(video.youtube_id) : ''}">`)}
    ${editing ? '' : field(L(`Hoặc tải video MP4 (tối đa ${mb} MB)`, `Or upload an MP4 (up to ${mb} MB)`), '<input class="ad-input" type="file" name="video" accept="video/mp4,.mp4">')}
    <p role="alert" class="ad-err" data-message></p>
    <div class="ad-row"><button type="submit" class="ad-btn">${editing ? L('Lưu thay đổi', 'Save changes') : L('Lưu bản nháp', 'Save draft')}</button></div>
  </form>`;
  const dialog = openDialog({ title: editing ? L('Sửa bài học', 'Edit lesson') : L('Thêm video đào tạo', 'Add a training video'), body });
  $('form', dialog.body).addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const button = $('button[type="submit"]', form);
    const status = $('[data-message]', form);
    if (!editing && data.get('video')?.size > maxBytes) {
      status.textContent = L(`Vui lòng chọn video tối đa ${mb} MB.`, `Choose a video up to ${mb} MB.`);
      return;
    }
    if (!editing && !String(data.get('youtube') || '').trim() && !data.get('video')?.size) {
      status.textContent = L('Dán link YouTube hoặc chọn một tệp MP4.', 'Paste a YouTube link or choose an MP4 file.');
      return;
    }
    const label = button.textContent;
    button.disabled = true;
    button.textContent = editing ? L('Đang lưu…', 'Saving…') : L('Đang tải video…', 'Uploading video…');
    status.textContent = '';
    try {
      const result = editing
        ? await api.put(`${endpoint}/${video.id}`, Object.fromEntries(data))
        : await api.post(endpoint, undefined, { form: data });
      if (result.ok && !result.demo) {
        dialog.close(true);
        return;
      }
      status.textContent = result.status === 415 ? L('Tệp cần có định dạng MP4.', 'The file must be an MP4.')
        : result.status === 413 ? L('Video vượt giới hạn tải lên.', 'The video is too large.')
          : L('Chưa lưu được video. Kiểm tra link YouTube và thông tin rồi thử lại.', 'Could not save the lesson. Check the YouTube link and the form.');
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });
  return dialog;
}

export async function partnerTraining(ctx) {
  const { el } = ctx;
  const title = L('Đào tạo đối tác', 'Partner training');
  const create = L('Thêm video', 'Add video');
  el.innerHTML = pageHeader({ title,
    desc: L('Thêm link YouTube hoặc tệp MP4 làm bản nháp, xem trước rồi xuất bản cho đối tác đã được duyệt.', 'Add a YouTube link or an MP4 as a draft, preview it and publish it for approved partners.'),
    actions: `<button class="ad-btn" type="button" data-training-create disabled>${create}</button>`,
  }) + `<section class="ad-card ad-pad"><div data-training-list aria-live="polite">${L('Đang tải…', 'Loading…')}</div></section>`;
  const list = $('[data-training-list]', el);
  const upload = $('[data-training-create]', el);
  let videos = [];
  let maxBytes = 0;

  async function load() {
    const result = await api.get(endpoint);
    if (!ctx.alive()) return;
    if (!result.ok || !Array.isArray(result.data?.videos)) {
      upload.disabled = true;
      list.innerHTML = errorBox(L('Chưa tải được danh sách video.', 'Could not load training videos.'));
      return;
    }
    videos = result.data.videos;
    maxBytes = result.data.max_bytes;
    upload.disabled = false;
    list.innerHTML = videos.length ? `<ul class="ad-list">${videos.map((video) =>
      `<li class="ad-row sb"><div><strong>${esc(video.title)}</strong>
         <p class="ad-muted">${esc(brokers[video.broker] || general)} · ${language(video.language)} · ${L('Thứ tự', 'Order')} ${video.sort_order}</p></div>
         <div class="ad-row">
           ${video.published ? badge('published', L('Đã xuất bản', 'Published'), 'ok') : badge('draft', L('Bản nháp', 'Draft'), 'muted')}
           <button type="button" class="ad-btn-2" data-training-action="preview" data-id="${video.id}">${L('Xem trước', 'Preview')}</button>
           <button type="button" class="ad-btn-2" data-training-action="edit" data-id="${video.id}">${L('Sửa', 'Edit')}</button>
           <button type="button" class="ad-btn-2" data-training-action="toggle" data-id="${video.id}">${video.published ? L('Ẩn video', 'Unpublish') : L('Xuất bản', 'Publish')}</button>
           <button type="button" class="ad-btn-2" data-training-action="delete" data-id="${video.id}">${L('Xóa', 'Delete')}</button>
         </div></li>`).join('')}</ul>` : `<p class="ad-muted">${L('Chưa có video. Chọn “Tải video” để thêm bài học đầu tiên.', 'No videos yet. Select “Upload video” to add the first lesson.')}</p>`;
  }

  async function edit(video) {
    const dialog = editor(video, maxBytes);
    ctx.onCleanup(() => dialog.close(false));
    if (await dialog.result && ctx.alive()) {
      toast(video ? L('Đã lưu bài học', 'Lesson saved') : L('Đã tải lên bản nháp', 'Draft uploaded'));
      await load();
    }
  }
  upload.addEventListener('click', () => edit());
  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-training-action]');
    if (!button) return;
    const video = videos.find((item) => item.id === Number(button.dataset.id));
    if (!video) return;
    switch (button.dataset.trainingAction) {
      case 'preview': {
        const dialog = openDialog({ title: video.title, size: 'lg',
          body: video.youtube_id
            ? `<iframe style="display:block;width:100%;aspect-ratio:16/9;border:0" src="https://www.youtube-nocookie.com/embed/${esc(video.youtube_id)}?rel=0" title="${esc(video.title)}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
            : `<video controls playsinline preload="metadata" style="display:block;width:100%;max-height:65vh" src="${endpoint}/${video.id}/video"></video>`,
        });
        ctx.onCleanup(() => dialog.close(false));
        break;
      }
      case 'edit':
        await edit(video);
        break;
      case 'toggle': {
        button.disabled = true;
        const result = await api.put(`${endpoint}/${video.id}`, { published: !video.published });
        if (!ctx.alive()) return;
        if (!result.ok || result.demo) { button.disabled = false; toastErr(result); return; }
        toast(video.published ? L('Đã ẩn video', 'Video unpublished') : L('Đã xuất bản video', 'Video published'));
        await load();
        break;
      }
      case 'delete': {
        const removed = await confirm({
          title: L('Xóa video đào tạo?', 'Delete this training video?'),
          desc: esc(video.title) + ' · ' + (video.youtube_id ? L('Bài học sẽ bị gỡ; video trên YouTube vẫn còn.', 'The lesson is removed; the video stays on YouTube.') : L('Tệp sẽ bị xóa vĩnh viễn.', 'The file will be permanently removed.')),
          confirmLabel: L('Xóa video', 'Delete video'), tone: 'danger',
          run: () => api.del(`${endpoint}/${video.id}`),
        });
        if (removed && ctx.alive()) {
          toast(L('Đã xóa video', 'Video deleted'));
          await load();
        }
        break;
      }
    }
  });
  await load();
}
