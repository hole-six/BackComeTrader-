import { api, lang } from './api.js';
import { ready } from './shell.js';

const l = (vi, en) => lang === 'vi' ? vi : en;
const endpoint = '/api/user/partner-training';

async function init(root) {
  const field = (name) => root.querySelector(`[data-pt-${name}]`);
  const status = field('status');
  const retry = field('retry');
  const apply = field('apply');
  const content = field('content');
  const broker = field('broker');
  const language = field('language');
  const player = field('player');
  const media = player.querySelector('video');
  const tube = player.querySelector('iframe');
  const list = field('list');
  let lessons = [];
  let activeId = null;

  function select(lesson) {
    if ((lesson?.id ?? null) === activeId) return;
    activeId = lesson?.id ?? null;
    media.pause();
    tube.removeAttribute('src');   // stops a YouTube lesson that was playing
    tube.hidden = true;
    media.hidden = false;
    player.hidden = !lesson;
    field('play-error').hidden = true;
    if (!lesson) {
      media.removeAttribute('src');
      media.load();
      return;
    }
    player.querySelector('h3').textContent = lesson.title;
    const description = field('description');
    description.textContent = lesson.description;
    description.hidden = !lesson.description;
    if (lesson.youtube_id) {
      media.removeAttribute('src');
      media.load();
      media.hidden = true;
      tube.hidden = false;
      tube.title = lesson.title;
      tube.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(lesson.youtube_id)}?rel=0`;
    } else media.src = `${endpoint}/${lesson.id}/video`;
    for (const item of list.querySelectorAll('button')) item.setAttribute('aria-pressed', String(Number(item.dataset.id) === activeId));
  }

  function render() {
    const visible = lessons.filter((item) => (!broker.value || (item.broker || 'general') === broker.value)
      && (!language.value || item.language === language.value));
    list.replaceChildren();
    status.hidden = visible.length > 0;
    status.textContent = l('Không có bài học phù hợp với bộ lọc.', 'No lessons match these filters.');
    const current = visible.find((item) => item.id === activeId) || visible[0];
    for (const item of visible) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      const title = document.createElement('strong');
      const meta = document.createElement('span');
      title.textContent = item.title;
      meta.textContent = [
        item.broker ? [...broker.options].find((o) => o.value === item.broker)?.textContent : l('Hướng dẫn chung', 'General guides'),
        item.language === 'vi' ? 'Tiếng Việt' : 'English',
      ].filter(Boolean).join(' · ');
      button.type = 'button';
      button.dataset.id = item.id;
      button.setAttribute('aria-pressed', String(item.id === current?.id));
      button.append(title, meta);
      button.addEventListener('click', () => select(item));
      row.append(button);
      list.append(row);
    }
    select(current);
  }

  async function load() {
    status.hidden = false;
    status.textContent = l('Đang tải bài học…', 'Loading lessons…');
    retry.hidden = true;
    apply.hidden = true;
    content.hidden = true;
    const result = await api.get(endpoint);
    if (!root.isConnected) return;
    if (!result.ok || typeof result.data?.eligible !== 'boolean' || !Array.isArray(result.data.videos)) {
      status.textContent = l('Không tải được danh sách bài học.', 'The lesson list could not be loaded.');
      retry.hidden = false;
      return;
    }
    if (!result.data.eligible) {
      status.textContent = l('Video đào tạo dành cho IB đã được duyệt. Gửi yêu cầu xác minh IB để mở quyền xem.', 'Training videos are available to approved IBs. Submit your IB registration for verification.');
      apply.hidden = false;
      return;
    }
    lessons = result.data.videos;
    if (!lessons.length) {
      status.textContent = l('Chưa có video được xuất bản.', 'No videos have been published yet.');
      return;
    }
    content.hidden = false;
    render();
  }

  broker.addEventListener('change', render);
  language.addEventListener('change', render);
  retry.addEventListener('click', load);
  media.addEventListener('error', () => { if (activeId !== null) field('play-error').hidden = false; });
  await load();
}

ready.then((user) => {
  const root = document.querySelector('[data-partner-training]');
  if (user && root && !root.dataset.ready) {
    root.dataset.ready = 'true';
    init(root).catch(console.error);
  }
});
