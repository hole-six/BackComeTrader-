const MAX_FILES = 3;
const FILE_LIMIT = 3 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,application/pdf';

const paperclip = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 16 7-7a2 2 0 0 0-3-3l-8 8a4 4 0 0 0 6 6L21 10a6 6 0 0 0-8-8L4 11"/></svg>';

export function messageFiles(message, esc, eager = false) {
  if (!message.attachments?.length) return '';
  return '<div class="sc-files">' + message.attachments.map(file => {
    const href = esc(file.url);
    const image = file.mime.startsWith('image/');
    return `<a class="sc-file" href="${href}" target="_blank" rel="noopener noreferrer">${image
      ? `<img src="${href}" alt="${esc(file.name)}" width="320" height="200" loading="${eager ? 'eager' : 'lazy'}" decoding="async">` : paperclip}<span>${esc(file.name)}</span></a>`;
  }).join('') + '</div>';
}

export function composeAttachments(form, { label, change }) {
  const kit = document.createElement('div');
  kit.className = 'sc-attach';
  kit.innerHTML = `<label class="sc-pick">${paperclip}<span></span><input type="file" multiple accept="${ACCEPT}"></label>
    <span class="sc-hint"></span><div class="sc-selected"></div><p class="sc-file-error" role="status"></p>`;
  form.querySelector('textarea').after(kit);
  const input = kit.querySelector('input');
  kit.querySelector('.sc-pick span').textContent = label('Đính kèm', 'Attach files');
  kit.querySelector('.sc-hint').textContent = label('Ảnh hoặc PDF · 3 tệp, 3 MB mỗi tệp', 'Images or PDF · 3 files, 3 MB each');
  const picked = kit.querySelector('.sc-selected');
  const error = kit.querySelector('.sc-file-error');
  let files = [];

  function render() {
    picked.replaceChildren(...files.map((file, index) => {
      const item = document.createElement('span');
      const text = document.createElement('span');
      text.textContent = file.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', label('Bỏ tệp ', 'Remove ') + file.name);
      remove.onclick = () => {
        files.splice(index, 1);
        error.textContent = '';
        render();
        (picked.querySelectorAll('button')[index] || input).focus();
      };
      item.append(text, remove);
      return item;
    }));
    change(files.length);
  }

  function add(incoming) {
    const next = [...incoming];
    if (!next.length) return;
    if (files.length + next.length > MAX_FILES || next.some(file => file.size > FILE_LIMIT)) {
      error.textContent = label('Chọn tối đa 3 tệp, mỗi tệp không quá 3 MB.', 'Choose up to 3 files, at most 3 MB each.');
      return;
    }
    if (next.some(file => !ACCEPT.split(',').includes(file.type))) {
      error.textContent = label('Chọn ảnh JPG, PNG, WebP, GIF hoặc tệp PDF.', 'Choose JPG, PNG, WebP, GIF or PDF files.');
      return;
    }
    error.textContent = '';
    files.push(...next);
    render();
  }
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  form.querySelector('textarea').addEventListener('paste', e => {
    if (e.clipboardData?.files.length) add(e.clipboardData.files);
  });
  return {
    get count() { return files.length; },
    request(fields) {
      if (!files.length) return { body: fields };
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) form.set(key, value);
      for (const file of files) form.append('files', file, file.name);
      return { form };
    },
    clear() { files = []; render(); },
    lock(value) { kit.inert = value; form.querySelector('textarea').readOnly = value; },
  };
}

export function supportSendError(result, label) {
  if (result.status === 413) return result.message === 'support_ticket_storage_limit'
    ? label('Cuộc trò chuyện đã đạt giới hạn tệp. Bạn vẫn có thể gửi văn bản.', 'This conversation reached its attachment limit. You can still send text.')
    : label('Tệp đính kèm vượt quá giới hạn dung lượng.', 'The attachment exceeds the size limit.');
  if (result.status === 415) return label('Định dạng tệp chưa được hỗ trợ.', 'This file type is unsupported.');
  if (result.status === 429) return label('Bạn đã gửi nhiều tin nhắn. Vui lòng thử lại sau.', 'You have sent several messages. Try again later.');
  return label('Chưa gửi được. Tin nhắn vẫn ở đây để bạn thử lại.', 'Could not send. Your message is here so you can retry.');
}

export function watchSupport(update, { ms = 8000 } = {}) {
  let running = false;
  const check = async () => {
    if (running || document.hidden) return;
    running = true;
    try { await update(); } finally { running = false; }
  };
  const timer = setInterval(check, ms);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('focus', check);
  };
}
