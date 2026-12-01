(() => {
  const main = document.querySelector('main') || document.body;
  const sel = 'button, input, select, textarea, [role=tab], [role=button], a[href^="#"], details > summary';
  const out = [];
  main.querySelectorAll(sel).forEach((el, i) => {
    if (el.closest('header,footer,nav[aria-label]')) return;
    const r = el.getBoundingClientRect();
    out.push({ i, tag: el.tagName.toLowerCase(), type: el.type || null, id: el.id || null, name: el.name || null,
      text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60),
      aria: el.getAttribute('aria-label'), pressed: el.getAttribute('aria-pressed'), placeholder: el.getAttribute('placeholder'),
      hidden: r.width === 0 && r.height === 0, href: el.getAttribute('href') });
  });
  return { url: location.href, title: document.title, h1: document.querySelector('h1')?.innerText, count: out.length, controls: out.slice(0, 150) };
})()
