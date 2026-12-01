(() => {
  const main = document.querySelector('main');
  const svgs = [...main.querySelectorAll('svg')].filter(s => s.getBoundingClientRect().width > 120).map(s => ({ vb: s.getAttribute('viewBox'), w: s.getBoundingClientRect().width, aria: s.getAttribute('aria-label'), role: s.getAttribute('role'), html: s.outerHTML.slice(0, 2500) }));
  const tables = [...main.querySelectorAll('table')].map(t => ({ head: [...t.querySelectorAll('thead th')].map(x => x.innerText), rows: [...t.querySelectorAll('tbody tr')].slice(0, 40).map(r => [...r.children].map(c => c.innerText.trim())) }));
  return { text: main.innerText.slice(0, 6000), svgs: svgs.slice(0, 6), tables };
})()
