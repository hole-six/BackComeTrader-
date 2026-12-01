// Flow: home broker picker dialogs (link-type picker, video guide, why-app) on /vi.
const dlg = `JSON.stringify([...document.querySelectorAll('#san dialog')].filter(d=>d.open).map(d=>({label: d.getAttribute('aria-label')||d.getAttribute('aria-labelledby'), text: d.innerText.slice(0,1500), iframe: d.querySelector('iframe')?.src || null, links: [...d.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')+'|'+(a.dataset.trackLink||''))})))`;
module.exports = {
  viewport: { width: 1440, height: 900 },
  steps: [
    { id: 'load', do: process.env.NO_GOTO ? 'wait' : 'goto', url: 'https://backcom.io/vi', ms: 2500 },
    { id: 'close-disclaimer', do: 'eval', js: `(()=>{const b=document.getElementById('bcdc-ok');if(b&&!document.getElementById('bcdc').hidden)b.click();return true})()`, ms: 400 },
    { id: 'picker-ecm', do: 'click', sel: '#san [role=tablist][aria-orientation=vertical] [role=tab] >> nth=4', ms: 400, read: { s: `JSON.stringify({card: document.querySelector('#san article:not([hidden])')?.innerText.slice(0,900), haspopup: [...document.querySelectorAll('#san article:not([hidden]) [aria-haspopup=dialog]')].map(b=>b.textContent)})` } },
    { id: 'link-picker-open', do: 'click', sel: '#san article:not([hidden]) [aria-haspopup=dialog] >> nth=0', ms: 400, read: { dlg } },
    { id: 'link-picker-copy', do: 'click', sel: '#san dialog[open] [data-track=copy_code] >> nth=0', ms: 200, read: { s: `JSON.stringify([...document.querySelectorAll('#san dialog[open] [data-track=copy_code]')].map(b=>b.textContent))` } },
    { id: 'link-picker-close', do: 'click', sel: '#san dialog[open] button[aria-label]', ms: 300, read: { dlg } },
    { id: 'picker-ecm-have', do: 'click', sel: '#san article:not([hidden]) [role=tab] >> nth=1', ms: 400, read: { s: `JSON.stringify({card: document.querySelector('#san article:not([hidden])')?.innerText.slice(0,1600), radios: [...document.querySelectorAll('#san article:not([hidden]) [role=radio]')].map(b=>b.textContent+':'+b.getAttribute('aria-checked'))})` } },
    { id: 'picker-ecm-have-radio3', do: 'click', sel: '#san article:not([hidden]) [role=radio] >> nth=2', ms: 400, read: { s: `JSON.stringify({codes: [...document.querySelectorAll('#san article:not([hidden]) [data-track=copy_code]')].map(b=>b.dataset.trackCode), radios: [...document.querySelectorAll('#san article:not([hidden]) [role=radio]')].map(b=>b.textContent+':'+b.getAttribute('aria-checked')), text: document.querySelector('#san article:not([hidden])')?.innerText.slice(0,1400)})` } },
    { id: 'picker-exness', do: 'click', sel: '#san [role=tablist][aria-orientation=vertical] [role=tab] >> nth=0', ms: 400 },
    { id: 'video-open', do: 'click', sel: '#san article:not([hidden]) button:has-text("Video hướng dẫn")', ms: 600, read: { dlg } },
    { id: 'video-close-backdrop', do: 'eval', js: `(()=>{const d=document.querySelector('#san dialog[open]');d&&d.dispatchEvent(new MouseEvent('click',{bubbles:true}));return !!d})()`, ms: 300, read: { dlg } },
    { id: 'have-tab', do: 'click', sel: '#san article:not([hidden]) [role=tab] >> nth=1', ms: 300 },
    { id: 'why-app-open', do: 'click', sel: '#san article:not([hidden]) button:has-text("Vì sao cần Backcom App?")', ms: 400, read: { dlg } },
    { id: 'why-app-esc', do: 'press', sel: '#san dialog[open]', key: 'Escape', ms: 300, read: { dlg } }
  ]
};
