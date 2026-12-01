// Flow: /vi/dang-ky-hoan-phi ConsultForm client validation (never submits valid data) + one invalid API probe.
const LANG = process.env.FLOW_LANG || 'vi';
const SLUG = LANG === 'vi' ? 'dang-ky-hoan-phi' : 'rebate-signup';
const state = `JSON.stringify({errors: [...document.querySelectorAll('form.bcf-form .bcf-msg')].map(p=>p.id+'='+p.textContent), invalid: [...document.querySelectorAll('form.bcf-form [aria-invalid=true]')].map(e=>e.name), focus: document.activeElement?.name || document.activeElement?.tagName, alert: document.querySelector('form.bcf-form [role=alert]')?.textContent || null, busy: document.querySelector('form.bcf-form')?.getAttribute('aria-busy'), url: location.pathname})`;
const F = n => `form.bcf-form [name=${n}]`;
module.exports = {
  viewport: { width: 1440, height: 900 },
  steps: [
    { id: 'load', do: 'goto', url: `https://backcom.io/${LANG}/${SLUG}`, ms: 1500, read: { form: `JSON.stringify({ids: [...document.querySelectorAll('form.bcf-form input, form.bcf-form select')].map(e=>e.id+'|'+e.name+'|'+e.type+'|'+(e.required?'req':'')+'|'+(e.getAttribute('autocomplete')||'')+'|'+(e.getAttribute('inputmode')||'')+'|'+(e.placeholder||'')), opts: [...document.querySelectorAll('form.bcf-form select option, form.bcf-form select optgroup')].map(o=>o.tagName==='OPTGROUP'?'['+o.label+']':o.value), hpHidden: getComputedStyle(document.querySelector('.bcf-hp')).position+'/'+getComputedStyle(document.querySelector('.bcf-hp')).left, novalidate: document.querySelector('form.bcf-form')?.noValidate})`, ls: `JSON.stringify({...localStorage})` } },
    { id: 'submit-empty', do: 'click', sel: 'form.bcf-form button[type=submit]', ms: 300, read: { state } },
    { id: 'type-name-clears-error', do: 'fill', sel: F('name'), value: 'Test', ms: 200, read: { state } },
    { id: 'name-with-link', do: 'fill', sel: F('name'), value: 'visit www.example.com', ms: 100 },
    { id: 'bad-email', do: 'fill', sel: F('email'), value: 'abc@def', ms: 100 },
    { id: 'short-phone', do: 'fill', sel: F('phone'), value: '12345', ms: 100 },
    { id: 'tg-link', do: 'fill', sel: F('telegram'), value: 'https://t.me/' + 'a'.repeat(65), ms: 100 },
    { id: 'submit-invalid', do: 'click', sel: 'form.bcf-form button[type=submit]', ms: 300, read: { state } },
    { id: 'name-81', do: 'fill', sel: F('name'), value: 'A'.repeat(81), ms: 100 },
    { id: 'phone-letters', do: 'fill', sel: F('phone'), value: '09a1234567', ms: 100 },
    { id: 'tg-ok-url', do: 'fill', sel: F('telegram'), value: 'https://t.me/someuser', ms: 100 },
    { id: 'email-ok', do: 'fill', sel: F('email'), value: 'x@y.co', ms: 100 },
    { id: 'submit-invalid-2', do: 'click', sel: 'form.bcf-form button[type=submit]', ms: 300, read: { state } },
    { id: 'phone-16-digits', do: 'fill', sel: F('phone'), value: '+84 1234 5678 901234', ms: 100 },
    { id: 'name-still-invalid', do: 'fill', sel: F('name'), value: 'see <b>', ms: 100 }, // SAFETY: keep one field invalid so the form can never submit
    { id: 'submit-invalid-3', do: 'click', sel: 'form.bcf-form button[type=submit]', ms: 300, read: { state } },
    { id: 'api-probe-invalid', do: 'eval', js: `(async()=>{const r=await fetch('/api/consult',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'',email:'',phone:'',telegram:'',exchange:'',website:'',locale:'${LANG}',source:'page',page:location.pathname,fillMs:0})});return {status:r.status, ct:r.headers.get('content-type'), body:(await r.text()).slice(0,1500)}})()` },
    { id: 'api-probe-bad-exchange', do: 'eval', js: `(async()=>{const r=await fetch('/api/consult',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'x',email:'bad',phone:'1',telegram:'http://a',exchange:'NotAnExchange',website:'',locale:'${LANG}',source:'page',page:location.pathname,fillMs:100})});return {status:r.status, ct:r.headers.get('content-type'), body:(await r.text()).slice(0,1500)}})()` },
    { id: 'api-probe-get', do: 'eval', js: `(async()=>{const r=await fetch('/api/consult');return {status:r.status, ct:r.headers.get('content-type'), allow:r.headers.get('allow'), body:(await r.text()).slice(0,300)}})()` },
    { id: 'api-probe-malformed', do: 'eval', js: `(async()=>{const r=await fetch('/api/consult',{method:'POST',headers:{'Content-Type':'application/json'},body:'{not json'});return {status:r.status, ct:r.headers.get('content-type'), body:(await r.text()).slice(0,500)}})()` }
  ]
};
