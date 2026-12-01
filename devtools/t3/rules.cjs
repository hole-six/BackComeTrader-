const { chromium } = require('playwright');
(async () => {
  const [url, sel, prop] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
  const r = await p.evaluate(([sel, prop]) => {
    const el = document.querySelector(sel); const out = [];
    const walk = (rules, ctx) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { walk(r.cssRules, (r.conditionText || r.name || r.constructor.name)); continue; }
      if (r.selectorText && r.style && r.style.getPropertyValue(prop)) { try { if (el.matches(r.selectorText)) out.push(ctx + ' | ' + r.selectorText + ' -> ' + r.style.getPropertyValue(prop)); } catch (e) {} } } };
    for (const s of document.styleSheets) { try { walk(s.cssRules, ''); } catch (e) {} }
    return { out, tw: getComputedStyle(el).getPropertyValue('--tw-tracking'), ls: getComputedStyle(el).letterSpacing, v: getComputedStyle(el).getPropertyValue('--text-h1--letter-spacing') };
  }, [sel, prop]);
  console.log(JSON.stringify(r, null, 1)); await b.close();
})();
