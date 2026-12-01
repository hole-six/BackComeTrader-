// Injected into the page by rea-tools-drive.cjs before each read step. Defines window.__R readers.
window.__R = {
  txt: (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : null),
  econ() {
    const q = (s) => document.querySelector(s);
    const main = q('main');
    const strip = [...main.querySelectorAll('button[aria-pressed]')].filter((b) => /\d\d\/\d\d/.test(b.innerText))
      .map((b) => b.innerText.replace(/\s+/g, ' ') + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join('|');
    const days = [...document.querySelectorAll('.ec-d')].filter((d) => !d.hidden)
      .map((d) => this.txt(d.querySelector('.ec-h')) + ' rows=' + [...d.querySelectorAll('.ec-r')].filter((r) => !r.hidden).length);
    const firstRow = [...document.querySelectorAll('.ec-r')].find((r) => !r.hidden && !r.closest('.ec-d').hidden);
    const pAll = [...main.querySelectorAll('p')];
    const from = q('input[type=date]');
    const dates = [...main.querySelectorAll('input[type=date]')].map((i) => ({ v: i.value, min: i.min, max: i.max }));
    const pressed = [...main.querySelectorAll('button')].filter((b) => /bg-cta\/\[0\.14\]/.test(b.className)).map((b) => b.innerText.trim());
    return {
      strip, days, firstRow: firstRow ? this.txt(firstRow) : null,
      range: (main.innerText.match(/\d\d\/\d\d\/\d{4} → \d\d\/\d\d\/\d{4}/) || [null])[0],
      viewing: this.txt([...main.querySelectorAll('span')].find((s) => /Viewing|Đang xem/.test(s.innerText))),
      tz: this.txt(pAll.find((p) => /time zone|múi giờ/i.test(p.innerText))),
      noMatchVisible: pAll.some((p) => !p.hidden && /No events match|Không có sự kiện/.test(p.innerText)),
      prevDisabled: main.querySelector('button[aria-label]')?.disabled,
      arrows: [...main.querySelectorAll('button[aria-label]')].filter((b) => /week|tuần/i.test(b.getAttribute('aria-label'))).map((b) => b.getAttribute('aria-label') + ':' + (b.disabled ? 'disabled' : 'enabled')),
      activeButtons: pressed, dates,
      curPressed: [...main.querySelectorAll('button[aria-pressed=true]')].map((b) => b.innerText.trim()).filter((t) => !/\d\d\/\d\d/.test(t)),
    };
  },
  fxh() {
    const main = document.querySelector('main');
    const sel = main.querySelector('select');
    const cards = [...main.querySelectorAll('.bcs-card')].map((c) => this.txt(c));
    const rows = [...main.querySelectorAll('table tbody tr')].map((r) => this.txt(r));
    const segs = [...main.querySelectorAll('[title]')].filter((e) => /–/.test(e.title) && e.style.left).map((e) => e.title + ' @' + e.style.left + ' w' + e.style.width);
    const bars = [...main.querySelectorAll('span[data-n]')];
    const now = bars.findIndex((b) => b.classList.contains('is-now'));
    const ps = [...main.querySelectorAll('p')].map((p) => this.txt(p)).filter((t) => /closed for the weekend|nghỉ cuối tuần/.test(t || ''));
    return {
      tz: sel?.value, tzOptions: sel ? [...sel.options].map((o) => o.textContent) : [], h24: main.querySelector('input[type=checkbox]')?.checked,
      cards, rows, segs, barsCount: bars.length, nowIndex: now,
      barSample: bars.slice(0, 96).map((b) => b.dataset.n + ':' + b.style.height + ':' + (b.title || '')).filter((_, i) => i % 8 === 0),
      overlapAria: main.querySelector('[role=img][aria-label]')?.getAttribute('aria-label'), weekend: ps,
    };
  },
  candle() {
    const main = document.querySelector('main');
    const cards = [...main.querySelectorAll('[id^="nen-"]')];
    const vis = cards.filter((c) => !c.hidden).map((c) => c.id.slice(4));
    const groups = [...main.querySelectorAll('button[aria-pressed]')].map((b) => this.txt(b) + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''));
    const dlg = [...main.querySelectorAll('[role=dialog]')].find((d) => !d.hidden);
    const empty = [...main.querySelectorAll('p[aria-live]')].find((p) => !p.hidden);
    return { total: cards.length, visibleCount: vis.length, visible: vis, groups, dialog: dlg ? this.txt(dlg).slice(0, 600) : null, dialogSvg: dlg ? (dlg.querySelector('svg.bc-cs-big')?.outerHTML.length || 0) : 0, hash: location.hash, bodyOverflow: document.body.style.overflow, empty: empty ? this.txt(empty) : null };
  },
  acc() {
    const main = document.querySelector('main');
    const form = main.querySelector('form');
    const res = main.querySelector('section[data-state]');
    return {
      pressed: [...form.querySelectorAll('button[aria-pressed=true]')].map((b) => this.txt(b)),
      brokers: [...form.querySelectorAll('fieldset button')].map((b) => this.txt(b)),
      label: this.txt(form.querySelector('label')), input: (() => { const i = form.querySelector('input'); return i ? { type: i.type, inputMode: i.inputMode, maxLength: i.maxLength, placeholder: i.placeholder, value: i.value, invalid: i.getAttribute('aria-invalid') } : null; })(),
      error: this.txt(form.querySelector('[role=alert]')), status: this.txt(form.querySelector('[role=status]')),
      submit: this.txt(form.querySelector('button[type=submit]')), submitDisabled: form.querySelector('button[type=submit]')?.disabled,
      hint: this.txt(form.querySelector('input + p, input ~ p:last-of-type')),
      result: res ? { state: res.dataset.state, text: this.txt(res).slice(0, 900), links: [...res.querySelectorAll('a')].map((a) => a.getAttribute('href') + ' [' + this.txt(a) + ']') } : null,
    };
  },
};
