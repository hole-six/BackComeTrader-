(async () => { const out = {}; for (const slug of ['bua', 'sao-mai', 'hai-day', 'doji', 'tam-phap-tang']) {
  const btn = document.querySelector(`#nen-${slug} > button`); btn.click(); await new Promise(r => setTimeout(r, 400));
  const dlg = document.querySelector(`#nen-${slug} [role=dialog]`); out[slug] = { svg: dlg.querySelector('svg.bc-cs-big')?.outerHTML || null, cardSvg: btn.querySelector('svg')?.outerHTML || null };
  dlg.querySelector('button[data-cs-close]').click(); await new Promise(r => setTimeout(r, 200)); }
  return out; })()
