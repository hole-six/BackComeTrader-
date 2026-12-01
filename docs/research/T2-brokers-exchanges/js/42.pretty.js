(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,8038,e=>{"use strict";
var t=e.i(71645),s=e.i(9752),a=e.i(3466),l=e.i(51622);
let n={vi:{ok:"Đã nhận đánh giá, đang chờ duyệt.",fail:"Chưa gửi được đánh giá. Vui lòng thử lại.",fast:"Bạn gửi hơi nhanh — vui lòng đợi vài giây rồi gửi lại.",limit:"Bạn đã gửi quá nhiều đánh giá. Vui lòng thử lại sau.",invalid:"Đánh giá chưa hợp lệ: tên 1–40 ký tự, nội dung 10–4000 ký tự, tối đa 1 đường dẫn.",verifying:"Đang xác minh bạn không phải máy…",captcha:"Chưa xác minh được bạn không phải máy. Vui lòng thử lại."},en:{ok:"Review received — pending moderation.",fail:"Could not submit your review. Please try again.",fast:"That was a bit fast — please wait a few seconds and try again.",limit:"Too many reviews submitted. Please try again later.",invalid:"Review not valid: name 1–40 characters, review 10–4000 characters, at most 1 link.",verifying:"Verifying you are human…",captcha:"Human verification failed. Please try again."},ko:{ok:"리뷰가 접수되었습니다 — 검토 후 게시됩니다.",fail:"리뷰를 등록하지 못했습니다. 다시 시도해 주세요.",fast:"너무 빨리 등록했습니다 — 몇 초 후 다시 시도해 주세요.",limit:"리뷰를 너무 많이 등록했습니다. 잠시 후 다시 시도해 주세요.",invalid:"리뷰 형식이 올바르지 않습니다: 이름 1–40자, 내용 10–4000자, 링크는 최대 1개입니다.",verifying:"사람인지 확인하는 중…",captcha:"사람 확인에 실패했습니다. 다시 시도해 주세요."}};
e.s(["BrokerPageClient",0,function({locale:e,tx:i,lang:r}){return(0,t.useEffect)(()=>{let t=new AbortController,c={signal:t.signal},o=[];
document.querySelectorAll(".bk2 [data-copy]").forEach(e=>e.addEventListener("click",()=>{let t=e.dataset.copy??"",a=e.querySelector(".bk2-copy-lbl span");
if(e.classList.contains("is-done"))return;
let l=a?.textContent??"";
(0,s.copyText)(t).then(t=>{t&&(a&&(a.textContent=e.dataset.done??l),e.classList.add("is-done"),window.setTimeout(()=>{a&&(a.textContent=l),e.classList.remove("is-done")},s.COPIED_MS))})},c)),document.querySelectorAll(".bk2 [data-tab]").forEach(e=>e.addEventListener("click",()=>{let t=document.getElementById(e.dataset.tab??"");
t instanceof HTMLInputElement&&(t.checked=!0)},c));
let d=decodeURIComponent(window.location.hash.slice(1));
if(("da-co-tai-khoan"===d||"existing-account"===d)&&!document.getElementById(d)){let e=document.getElementById("bk2g2");
e instanceof HTMLInputElement&&(e.checked=!0,e.closest("section")?.scrollIntoView({block:"start"}))}let m=document.querySelector(".bk2 .bk2-more"),x=m?.querySelector(".bk2-more-t"),p=m?.querySelector(".bk2-more-body");
if(m&&x&&p){p.scrollHeight<=p.clientHeight+24&&m.classList.add("is-short");
let e=e=>{let t=e?document.getElementById(e):null;
return!!t&&!!p.contains(t)&&!x.checked&&(x.checked=!0,!0)};
document.addEventListener("click",t=>{let s=t.target?.closest?.('a[href^="#"]');
s&&e(decodeURIComponent((s.getAttribute("href")??"").slice(1)))},{...c,capture:!0}),window.addEventListener("hashchange",()=>e(decodeURIComponent(window.location.hash.slice(1))),c),e(d)&&document.getElementById(d)?.scrollIntoView({block:"start"}),x.addEventListener("change",()=>{!x.checked&&m.getBoundingClientRect().top<0&&m.closest("section")?.scrollIntoView({block:"start"})},c)}let h=[...document.querySelectorAll(".bk2 [data-spy]")],u=h.map(e=>document.getElementById(e.dataset.spy??"")).filter(e=>!!e),b=document.querySelector(".bk2-toc-sub[data-prog]"),j=b?[...b.querySelectorAll(":scope > li")]:[],f=j.map(e=>e.dataset.id??""),g=b?.dataset.tocSub??"",k=-1,N=!1;
if(u.length&&"IntersectionObserver"in window){let e=new IntersectionObserver(e=>{let t,s=!1;
for(let t of e)if(b&&t.target.id===g)k=(N=t.isIntersecting)?Math.max(k,0):-1,s=!0;
else if(b&&t.isIntersecting){let e=f.indexOf(t.target.id);
e>=0&&(N=!0,k=Math.max(k,e),s=!0)}for(let a of(s&&(t=N?k:-1,j.forEach((e,s)=>e.classList.toggle("is-open",s<=t)),b?.toggleAttribute("data-any",t>=0)),e))if(a.isIntersecting)for(let e of(h.forEach(e=>e.classList.toggle("is-on",e.dataset.spy===a.target.id)),h.filter(e=>e.classList.contains("is-on")&&null!==e.offsetParent))){let t=e.closest(".bk2-toc-list");
if(!t){e.scrollIntoView({block:"nearest",inline:"center"});
continue}let s=t.getBoundingClientRect(),a=e.getBoundingClientRect();
a.top<s.top?t.scrollTop-=s.top-a.top+8:a.bottom>s.bottom&&(t.scrollTop+=a.bottom-s.bottom+8)}},{rootMargin:"-35% 0px -55% 0px"});
u.forEach(t=>e.observe(t)),o.push(()=>e.disconnect())}let v=document.getElementById("bk2-body"),y=[...document.querySelectorAll(".bk2 [data-read-fill]")],w=[...document.querySelectorAll(".bk2 [data-read-pct]")];
if(v&&y.length+w.length>0){let e=0,t=-1,s=()=>{e=0;
let s=v.getBoundingClientRect(),a=s.height-.6*window.innerHeight,l=a<=0?1:Math.min(1,Math.max(0,-s.top/a)),n=Math.round(100*l);
if(n!==t){for(let e of(t=n,y))e.style.transform=`scaleX(${l})`;
for(let e of w)e.textContent=`${n}%`}},a=()=>{e||(e=requestAnimationFrame(s))};
s(),window.addEventListener("scroll",a,{passive:!0,...c}),window.addEventListener("resize",a,{passive:!0,...c}),o.push(()=>{e&&cancelAnimationFrame(e)})}let $=document.getElementById("bk2-cta"),C=document.getElementById("bk2-mbar");
if($&&C&&"IntersectionObserver"in window){let e=document.documentElement,t=t=>{t&&C.offsetHeight>0?(e.setAttribute("data-bk-mbar",""),e.style.setProperty("--bk-mbar-h",`${C.offsetHeight}px`)):(e.removeAttribute("data-bk-mbar"),e.style.removeProperty("--bk-mbar-h"))},s=new IntersectionObserver(([e])=>{e&&(C.hidden=e.isIntersecting||e.boundingClientRect.top>0,t(!C.hidden))});
s.observe($),o.push(()=>{s.disconnect(),t(!1)})}let S=Date.now(),L=void 0!==i?(0,a.overlayText)(n.en,i):n[e];
return document.querySelectorAll(".bk2-rvform").forEach(t=>{let s=null,a=!1,n=t.querySelector("[data-captcha]"),i=()=>{!a&&n&&(a=!0,s=(0,l.createReviewCaptcha)(n,r??e))};
t.addEventListener("focusin",i,c),t.addEventListener("pointerdown",i,c),o.push(()=>s?.remove()),t.addEventListener("submit",async e=>{e.preventDefault();
let a=t.querySelector(".bk2-rvnote"),l=t.querySelector("button[type=submit]"),n=new FormData(t),r=e=>Number(n.get(`r_${e}`))||void 0,c={exchange:t.dataset.exchange,authorName:String(n.get("author")??"").trim(),body:String(n.get("comment")??"").trim(),categoryRatings:{management:r("management"),spread:r("spread"),platform:r("platform"),withdrawal:r("withdrawal")},fillMs:Date.now()-S,website:String(n.get("website")??"")};
l&&(l.disabled=!0);
let o=L.fail,d=!1;
i();
let m=s,x=null;
if(m&&(a&&(a.textContent=L.verifying,a.classList.remove("text-accent","text-down")),x=await m.token().catch(()=>null)),m&&!x)o=L.captcha;
else{x&&(c.captchaToken=x);
try{let e=await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(c)});
if(d=201===e.status)o=L.ok;
else if(429===e.status)o=L.limit;
else if(422===e.status){let t=await e.json().catch(()=>({}));
o=t.errors?.captcha?L.captcha:t.errors?.fillMs?.includes("too_fast")?L.fast:L.invalid}}catch{o=L.fail}}m?.reset(),a&&(a.textContent=o,a.classList.toggle("text-accent",d),a.classList.toggle("text-down",!d)),d&&t.reset(),l&&(l.disabled=d)},c)}),document.querySelectorAll(".bk2 [data-slider]").forEach(e=>{let t=e.querySelector("[data-acct-track]");
if(!t)return;
let s=e.querySelector("[data-snav]"),a=e.querySelector("[data-prev]"),l=e.querySelector("[data-next]"),n=()=>{let e=t.scrollWidth-t.clientWidth,n=e>4,i=Math.abs(t.scrollLeft),r=n&&i>4,c=n&&i<e-4;
s&&(s.hidden=!n),t.toggleAttribute("data-l",r),t.toggleAttribute("data-r",c),a&&(a.disabled=!r),l&&(l.disabled=!c)},i=e=>{let s=t.querySelector(":scope > li"),a=Number.parseFloat(getComputedStyle(t).columnGap)||16,l=s?s.offsetWidth+a:.8*t.clientWidth,n=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
t.scrollBy({left:e*l,behavior:n?"auto":"smooth"})};
a?.addEventListener("click",()=>i(-1),c),l?.addEventListener("click",()=>i(1),c);
let r=null,d=!1;
t.addEventListener("pointerdown",e=>{"mouse"===e.pointerType&&0===e.button&&(r={x:e.clientX,left:t.scrollLeft,moved:!1,id:e.pointerId})},c),t.addEventListener("pointermove",e=>{if(!r||e.pointerId!==r.id)return;
let s=e.clientX-r.x;
!r.moved&&4>Math.abs(s)||(r.moved||(r.moved=!0,t.setPointerCapture(e.pointerId),t.classList.add("is-drag")),t.scrollLeft=r.left-s,e.preventDefault())},c);
let m=e=>{r&&e.pointerId===r.id&&(r.moved&&(d=!0,t.classList.remove("is-drag"),t.hasPointerCapture(e.pointerId)&&t.releasePointerCapture(e.pointerId),window.setTimeout(()=>d=!1,0)),r=null)};
t.addEventListener("pointerup",m,c),t.addEventListener("pointercancel",m,c),t.addEventListener("click",e=>{d&&(e.preventDefault(),e.stopPropagation())},{...c,capture:!0}),t.addEventListener("dragstart",e=>e.preventDefault(),c),t.addEventListener("scroll",n,{...c,passive:!0});
let x=new ResizeObserver(n);
x.observe(t),o.push(()=>x.disconnect()),n()}),()=>{t.abort(),o.forEach(e=>e())}},[e,i,r]),null},"brokerClientUiBase",0,()=>n.en])},17868,e=>{"use strict";
var t=e.i(43476),s=e.i(71645),a=e.i(9752);
let l=["FCA","ASIC"],n=["partner","score","gold","dep","az"],i=["daily","dep","top"],r=(e,t)=>e.name.localeCompare(t.name,"en"),c={instant:0,hourly:1,daily:2,weekly:3,monthly:4},o=["score","total","fast","az"],d=["auto","two","bc"],m=e=>Math.min(e.ex?c[e.ex.cadence]:9,e.bc?c[e.bc.cadence]:9);
function x(e){return`$${Number(e.toFixed(2)).toString()}`}function p(e){return e>=1e3?`$${Math.round(e).toLocaleString("en-US")}`:`$${(Math.round(100*e)/100).toLocaleString("en-US")}`}let h=(e,t)=>e.replace(/\{(\w+)\}/g,(e,s)=>s in t?String(t[s]):e);
function u(e,t,s,a){return"weekly"===e.cadence&&e.day?h(s,{day:a[e.day]??""}):t[e.cadence].toLowerCase()}var b=e.i(59496);
let j={target:"_blank",rel:"nofollow noopener sponsored"},f=(0,s.createContext)(null);
function g(){let e=(0,s.useContext)(f);
if(!e)throw Error("HubClient: thiếu <HubProvider>");
return e}function k(e){requestAnimationFrame(()=>document.getElementById(e)?.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"}))}function N({src:e,name:s}){return(0,t.jsx)("span",{className:"grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-hairline bg-surface-2 text-micro font-semibold text-ink-3",children:e?(0,t.jsx)("img",{src:e,alt:"","aria-hidden":!0,width:40,height:40,loading:"lazy",className:"size-full object-cover"}):s.slice(0,2).toUpperCase()})}function v({on:e,disabled:s,label:a,onClick:l}){return(0,t.jsx)("button",{type:"button",className:"bkh-check","aria-pressed":e,"aria-label":a,title:a,disabled:s,onClick:l,children:(0,t.jsx)(b.Tick,{})})}function y({code:e,prefix:l,label:n,done:i}){let[r,c]=(0,s.useState)(!1),o=h(n,{code:e});
return(0,t.jsxs)("button",{type:"button",className:"bkh-code","data-done":r?"":void 0,"aria-label":o,title:o,onClick:()=>{r||(0,a.copyText)(e).then(e=>{e&&(c(!0),window.setTimeout(()=>c(!1),a.COPIED_MS))})},children:[r?(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)(b.CopyOk,{}),i]}):(0,t.jsxs)(t.Fragment,{children:[l&&(0,t.jsx)("span",{className:"text-ink-4 xl:hidden",children:l}),
  (0,t.jsx)("span",{className:"truncate font-mono text-ink-2",children:e}),
  (0,t.jsx)(b.Copy,{})]}),
  (0,t.jsx)("span",{className:"sr-only","aria-live":"polite",children:r?i:""})]})}function w({value:e,label:s,none:a}){return null===e?(0,t.jsx)("span",{className:"shrink-0 text-caption text-ink-4",children:a}):(0,t.jsxs)("span",{className:"bkh-score shrink-0",title:s,children:[(0,t.jsxs)("span",{className:"sr-only",children:[s,": "]}),
  (0,t.jsx)(b.Star,{}),e.toFixed(1)]})}function $({label:e,keys:s,names:a,on:l,pick:n}){return(0,t.jsxs)("div",{role:"group","aria-label":e,className:"bkh-chips flex min-w-0 items-center gap-1.5 overflow-x-auto",children:[(0,t.jsx)("span",{className:"shrink-0 pr-0.5 text-caption text-ink-4",children:e}),s.map(e=>(0,t.jsx)("button",{type:"button","aria-pressed":l(e),onClick:()=>n(e),className:"bk4-chip-btn shrink-0 whitespace-nowrap",children:a[e]},e))]})}function C({label:e,ph:s,value:a,set:l}){return(0,t.jsxs)("label",{className:"relative block w-full sm:w-52",children:[(0,t.jsx)("span",{className:"sr-only",children:e}),
  (0,t.jsx)("span",{className:"pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-4",children:(0,t.jsx)(b.Search,{})}),
  (0,t.jsx)("input",{type:"search",className:"bkh-q",placeholder:s,value:a,onChange:e=>l(e.target.value),autoComplete:"off"})]})}function S({text:e,reset:s,onReset:a}){return(0,t.jsxs)("div",{className:"rounded-2xl border border-dashed border-edge bg-surface-1 p-8 text-center",children:[(0,t.jsx)("p",{className:"text-small text-ink-3",children:e}),
  (0,t.jsx)("button",{type:"button",onClick:a,className:"mt-3 rounded-xl border border-edge px-4 py-2 text-small font-semibold text-ink hover:border-accent-edge",children:s})]})}function L({names:e,t:s}){let{sel:a,open:l,setOpen:n,clear:i}=g();
return 0===a.length?null:(0,t.jsxs)("div",{className:"bkh-cmpbar flex items-center gap-3 px-4 py-3",role:"region","aria-label":s.picked,children:[(0,t.jsxs)("p",{className:"min-w-0 flex-1 truncate text-small text-ink-3",children:[s.picked,": ",
  (0,t.jsx)("b",{className:"font-semibold text-ink",children:e})]}),
  (0,t.jsx)("button",{type:"button",onClick:()=>{n(!l),l||k("hub-cmp")},className:"bk2-cta shrink-0 rounded-xl bg-cta px-4 py-2.5 text-small font-semibold text-cta-ink",children:l?s.hide:h(s.compare,{n:a.length})}),
  (0,t.jsx)("button",{type:"button",onClick:i,className:"shrink-0 rounded-xl border border-edge px-3 py-2.5 text-small text-ink-3 hover:text-ink",children:s.clear})]})}function M({title:e,href:s,rows:a}){return(0,t.jsxs)("div",{className:"flex flex-col gap-2 rounded-2xl border border-hairline bg-surface-1 p-5 text-small",children:[(0,t.jsx)("a",{href:s,className:"text-title font-semibold text-ink hover:text-accent",children:e}),
  (0,t.jsx)("dl",{className:"mt-1 space-y-2",children:a.map(([e,s])=>(0,t.jsxs)("div",{className:"flex items-baseline justify-between gap-3 border-t border-hairline pt-2 first:border-t-0 first:pt-0",children:[(0,t.jsx)("dt",{className:"text-ink-4",children:e}),
  (0,t.jsx)("dd",{className:"text-right font-medium text-ink-2 tabular-nums",children:s})]},e))})]})}let E=[1e4,25e3,5e4,1e5,25e4,5e5,1e6,25e5,5e6,1e7,25e6,5e7],I=[0,3,6,9,11],T=[{key:"taker",pct:.05},{key:"maker",pct:.02},{key:"spot",pct:.1}];
e.s(["CxCalc",0,function({rows:e,t:a,cad:l,every:n,days:i}){let[r,c]=(0,s.useState)(6),[o,d]=(0,s.useState)("taker"),m=E[r],x=m*T.find(e=>e.key===o).pct/100,b=[...e].sort((e,t)=>t.total-e.total||e.name.localeCompare(t.name,"en")),j=b[0]?.total??0,f=b.filter(e=>e.total===j),g=f.some(e=>e.upTo)?a.upTo:"",k=x*j/100,N=e=>p(x*e/100);
return(0,t.jsxs)("div",{className:"rounded-3xl border border-hairline bg-surface-1 p-5 sm:p-7",children:[(0,t.jsxs)("div",{className:"grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10",children:[(0,t.jsxs)("div",{children:[(0,t.jsxs)("div",{className:"flex items-baseline justify-between gap-3",children:[(0,t.jsx)("label",{htmlFor:"cx-vol",className:"text-small font-semibold text-ink",children:a.vol}),
  (0,t.jsxs)("output",{htmlFor:"cx-vol",className:"text-title font-semibold text-ink tabular-nums",children:[p(m),
  (0,t.jsx)("span",{className:"text-small font-normal text-ink-3",children:a.perMonth})]})]}),
  (0,t.jsx)("input",{id:"cx-vol",type:"range",min:0,max:E.length-1,step:1,value:r,onChange:e=>c(Number(e.target.value)),"aria-valuetext":`${p(m)}${a.perMonth}`,className:"bkh-range mt-3 w-full"}),
  (0,t.jsx)("div",{className:"mt-1 flex justify-between text-micro text-ink-4 tabular-nums","aria-hidden":!0,children:I.map(e=>{let s;
return(0,t.jsx)("span",{children:(s=E[e])>=1e6?`$${s/1e6}M`:`$${s/1e3}K`},e)})})]}),
  (0,t.jsxs)("div",{children:[(0,t.jsx)("p",{className:"text-small font-semibold text-ink",children:a.rate}),
  (0,t.jsx)("div",{role:"group","aria-label":a.rate,className:"mt-3 flex flex-wrap gap-2",children:T.map(e=>(0,t.jsxs)("button",{type:"button","aria-pressed":o===e.key,onClick:()=>d(e.key),className:"bk4-chip-btn",children:[a.rates[e.key]," ",
  (0,t.jsxs)("span",{className:"font-normal opacity-70",children:[e.pct,"%"]})]},e.key))})]})]}),
  (0,t.jsxs)("dl",{className:"mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-hairline bg-hairline sm:grid-cols-3","aria-live":"polite",children:[(0,t.jsxs)("div",{className:"flex flex-col gap-1 bg-surface-2 p-4 sm:p-5",children:[(0,t.jsx)("dt",{className:"text-caption text-ink-4",children:a.youPay}),
  (0,t.jsxs)("dd",{className:"text-h4 font-semibold text-ink tabular-nums",children:[p(x),
  (0,t.jsx)("span",{className:"text-small font-normal text-ink-3",children:a.perMonth})]})]}),
  (0,t.jsxs)("div",{className:"flex flex-col gap-1 bg-surface-2 p-4 sm:p-5",children:[(0,t.jsx)("dt",{className:"text-caption text-ink-4",children:a.youGet}),
  (0,t.jsxs)("dd",{className:"text-h4 font-semibold text-accent tabular-nums",children:[g,p(k),
  (0,t.jsx)("span",{className:"text-small font-normal text-ink-3",children:a.perMonth})]}),
  (0,t.jsx)("dd",{className:"text-caption text-ink-3",children:h(a.bestOn,{p:j,names:((e,t=" & ")=>e.length<=1?e[0]??"":`${e.slice(0,-1).join(", ")}${t}${e[e.length-1]}`)(f.map(e=>e.name),a.and)})})]}),
  (0,t.jsxs)("div",{className:"col-span-2 flex flex-col gap-1 bg-surface-2 p-4 sm:col-span-1 sm:p-5",children:[(0,t.jsx)("dt",{className:"text-caption text-ink-4",children:a.perYear}),
  (0,t.jsxs)("dd",{className:"text-h4 font-semibold text-ink tabular-nums",children:["≈ ",g,p(12*k)]})]})]}),
  (0,t.jsxs)("div",{className:"mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-caption text-ink-3",children:[(0,t.jsxs)("span",{className:"inline-flex items-center gap-1.5",children:[(0,t.jsx)("span",{className:"bkh-dot is-ex","aria-hidden":!0}),a.legendEx]}),
  (0,t.jsxs)("span",{className:"inline-flex items-center gap-1.5",children:[(0,t.jsx)("span",{className:"bkh-dot is-bc","aria-hidden":!0}),a.legendBc]}),
  (0,t.jsxs)("span",{className:"inline-flex items-center gap-1.5",children:[(0,t.jsx)("span",{className:"bkh-dot is-rest","aria-hidden":!0}),a.legendRest]})]}),
  (0,t.jsx)("ol",{className:"mt-4 space-y-4",children:b.map(e=>{let s=e.upTo?a.upTo:"",r=[e.ex?h(a.exAmt,{v:N(e.ex.pct),name:e.name,cad:u(e.ex,l,n,i)}):null,e.bc?h(a.bcAmt,{v:`${s}${N(e.bc.pct)}`,cad:u(e.bc,l,n,i)}):null].filter(Boolean);
return(0,t.jsxs)("li",{className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[140px_minmax(0,1fr)_128px]",children:[(0,t.jsx)("p",{className:"truncate text-small font-semibold text-ink",children:e.name}),
  (0,t.jsxs)("p",{className:"text-right text-small font-semibold text-ink tabular-nums sm:order-last",children:[s,N(e.total),
  (0,t.jsx)("span",{className:"font-normal text-ink-4",children:a.perMonth})]}),
  (0,t.jsxs)("div",{className:"col-span-2 min-w-0 sm:col-span-1",children:[(0,t.jsxs)("div",{className:"bkh-track is-fees","aria-hidden":!0,children:[e.ex&&(0,t.jsx)("span",{className:"is-ex",style:{width:`${e.ex.pct}%`}}),e.bc&&(0,t.jsx)("span",{className:"is-bc",style:{width:`${e.bc.pct}%`}})]}),
  (0,t.jsxs)("p",{className:"mt-1.5 text-caption leading-snug text-ink-4",children:[(0,t.jsx)("span",{className:"font-semibold text-ink-3",children:h(a.share,{p:`${s}${e.total}`})})," — ",r.join(" + ")]})]})]},e.slug)})}),
  (0,t.jsxs)("div",{className:"mt-3 hidden grid-cols-[140px_minmax(0,1fr)_128px] gap-x-4 sm:grid","aria-hidden":!0,children:[(0,t.jsx)("span",{}),
  (0,t.jsxs)("div",{className:"flex justify-between text-micro text-ink-4 tabular-nums",children:[(0,t.jsx)("span",{children:"0%"}),
  (0,t.jsx)("span",{children:"25%"}),
  (0,t.jsx)("span",{children:"50%"}),
  (0,t.jsx)("span",{children:"75%"}),
  (0,t.jsx)("span",{children:h(a.axis,{p:100})})]}),
  (0,t.jsx)("span",{})]}),
  (0,t.jsx)("p",{className:"mt-5 border-t border-hairline pt-4 text-caption leading-relaxed text-ink-4",children:a.note})]})},"CxTable",0,function({rows:e,t:a,cad:l,every:n,days:i,base:c="/en/exchange"}){let{sel:x,toggle:p,open:b}=g(),[f,k]=(0,s.useState)("score"),[E,I]=(0,s.useState)(new Set),[T,F]=(0,s.useState)(""),q=(0,s.useMemo)(()=>{let t;
return t=T.trim().toLowerCase(),[...e.filter(e=>(!t||e.name.toLowerCase().includes(t)||e.slug.includes(t))&&(!E.has("auto")||!!e.ex)&&(!E.has("two")||!!e.ex&&!!e.bc)&&(!E.has("bc")||!!e.bc))].sort({score:(e,t)=>(t.score??-1)-(e.score??-1)||t.total-e.total||(t.joined??0)-(e.joined??0)||r(e,t),total:(e,t)=>t.total-e.total||(t.score??-1)-(e.score??-1)||r(e,t),fast:(e,t)=>m(e)-m(t)||t.total-e.total||r(e,t),az:r}[f])},[e,E,T,f]),A=e.filter(e=>x.includes(e.slug));
return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)("div",{className:"bkh-bar rounded-2xl border border-hairline p-3",children:(0,t.jsxs)("div",{className:"flex flex-wrap items-center gap-x-4 gap-y-3",children:[(0,t.jsx)(C,{label:a.q,ph:a.qPh,value:T,set:F}),
  (0,t.jsx)($,{label:a.sortBy,keys:o,names:a.sorts,on:e=>f===e,pick:k}),
  (0,t.jsx)($,{label:a.filterBy,keys:d,names:a.filters,on:e=>E.has(e),pick:e=>I(t=>new Set(t.has(e)?[...t].filter(t=>t!==e):[...t,e]))}),
  (0,t.jsx)("span",{className:"text-caption text-ink-4 tabular-nums xl:ml-auto","aria-live":"polite",children:h(a.count,{n:q.length,total:e.length})})]})}),
  (0,t.jsxs)("div",{className:"bkh-table mt-3",children:[(0,t.jsxs)("div",{className:"bkh-head bkh-cx","aria-hidden":!0,children:[(0,t.jsx)("span",{"data-a":"sel",children:a.cols.sel}),
  (0,t.jsx)("span",{"data-a":"name",children:a.cols.name}),
  (0,t.jsx)("span",{"data-a":"total",children:a.cols.total}),
  (0,t.jsx)("span",{"data-a":"split",children:a.cols.split}),
  (0,t.jsx)("span",{"data-a":"joined",children:a.cols.joined}),
  (0,t.jsx)("span",{"data-a":"code",children:a.cols.code}),
  (0,t.jsx)("span",{"data-a":"act"})]}),0===q.length?(0,t.jsx)(S,{text:a.empty,reset:a.reset,onReset:()=>{I(new Set),F("")}}):(0,t.jsx)("ul",{className:"bkh-list","aria-label":a.label,children:q.map(e=>{let s=x.includes(e.slug),r=`${c}/${e.slug}`,o=e.upTo?a.upTo:"";
return(0,t.jsxs)("li",{className:`bkh-row bkh-cx${s?" is-sel":""}`,children:[(0,t.jsx)("div",{"data-a":"sel",children:(0,t.jsx)(v,{on:s,disabled:!s&&x.length>=3,label:!s&&x.length>=3?a.full:h(a.sel,{name:e.name}),onClick:()=>p(e.slug)})}),
  (0,t.jsxs)("div",{"data-a":"name",className:"flex items-center gap-3",children:[(0,t.jsx)(N,{src:e.logo,name:e.name}),
  (0,t.jsxs)("div",{className:"min-w-0",children:[(0,t.jsxs)("div",{className:"flex min-w-0 items-center gap-2",children:[(0,t.jsx)("a",{href:r,className:"truncate text-body font-semibold text-ink hover:text-accent",children:e.name}),
  (0,t.jsx)(w,{value:e.score,label:a.scoreLabel,none:a.noScore})]}),
  (0,t.jsx)("p",{className:"text-caption leading-snug text-ink-4",children:[e.since?h(a.since,{y:e.since}):null,e.hq].filter(Boolean).join(" · ")})]})]}),
  (0,t.jsxs)("div",{"data-a":"total",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:a.cols.total}),
  (0,t.jsxs)("p",{className:"flex items-baseline gap-1 tabular-nums",children:[o&&(0,t.jsx)("span",{className:"text-caption text-ink-3",children:o}),
  (0,t.jsxs)("span",{className:"text-h4 leading-tight font-semibold text-accent",children:[e.total,"%"]})]}),
  (0,t.jsx)("p",{className:"text-caption text-ink-4",children:a.ofFees})]}),
  (0,t.jsxs)("div",{"data-a":"split",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:a.cols.split}),
  (0,t.jsxs)("span",{className:"bkh-split mt-1","aria-hidden":!0,children:[e.ex&&(0,t.jsx)("span",{className:"is-ex",style:{flexGrow:e.ex.pct}}),e.bc&&(0,t.jsx)("span",{className:"is-bc",style:{flexGrow:e.bc.pct}})]}),
  (0,t.jsxs)("ul",{className:"mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2",children:[e.ex&&(0,t.jsxs)("li",{className:"inline-flex items-center gap-1.5",children:[(0,t.jsx)("span",{className:"bkh-dot is-ex","aria-hidden":!0}),h(a.exTxt,{p:e.ex.pct,name:e.name,cad:u(e.ex,l,n,i)})]}),e.bc&&(0,t.jsxs)("li",{className:"inline-flex items-center gap-1.5",children:[(0,t.jsx)("span",{className:"bkh-dot is-bc","aria-hidden":!0}),h(a.bcTxt,{p:e.bc.pct,cad:u(e.bc,l,n,i)})]})]})]}),
  (0,t.jsxs)("div",{"data-a":"joined",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:a.cols.joined}),
  (0,t.jsx)("p",{className:"text-small text-ink-2 tabular-nums",children:null===e.joined?a.none:`${e.joined.toLocaleString("en-US")}+`})]}),
  (0,t.jsxs)("div",{"data-a":"code",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:a.cols.code}),e.go?.code?(0,t.jsx)("div",{className:"flex",children:(0,t.jsx)(y,{code:e.go.code,label:a.copy,done:a.copied})}):(0,t.jsx)("p",{className:"text-caption text-ink-4",children:a.none})]}),
  (0,t.jsxs)("div",{"data-a":"act",className:"flex flex-col gap-2",children:[e.go&&(0,t.jsx)("a",{href:e.go.url,...j,className:"bk2-cta flex min-h-10 items-center justify-center rounded-xl bg-cta px-3 text-small font-semibold text-cta-ink",children:h(a.cta,{pre:o,p:e.total})}),
  (0,t.jsxs)("span",{className:"flex items-center justify-between gap-2 text-caption whitespace-nowrap",children:[(0,t.jsx)("a",{href:r,className:"font-semibold text-accent hover:underline",children:a.detail}),
  (0,t.jsx)("a",{href:e.guide,className:"text-ink-3 hover:text-ink",children:a.guide})]})]})]},e.slug)})})]}),
  (0,t.jsxs)("div",{className:"mt-3 space-y-1 text-caption leading-relaxed text-ink-4",children:[(0,t.jsx)("p",{children:h(a.sortLine,{sort:a.sorts[f]})}),
  (0,t.jsx)("p",{children:a.foot})]}),b&&A.length>0&&(0,t.jsxs)("div",{id:"hub-cmp",className:"bkh-hub-sec mt-5",children:[(0,t.jsx)("p",{className:"text-micro font-semibold tracking-wider text-ink-3 uppercase",children:a.cmpTitle}),
  (0,t.jsx)("div",{className:"mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3",children:A.map(e=>(0,t.jsx)(M,{title:e.name,href:`${c}/${e.slug}`,rows:[[a.cols.total,
  (0,t.jsx)("span",{className:"text-accent",children:`${e.upTo?a.upTo:""}${e.total}%`},"t")],[a.exPays,e.ex?`${e.ex.pct}% \xb7 ${u(e.ex,l,n,i)}`:a.none],[a.bcPays,e.bc?`${e.bc.pct}% \xb7 ${u(e.bc,l,n,i)}`:a.none],[a.cols.score,null===e.score?a.noScore:e.score.toFixed(1)],[a.cols.joined,null===e.joined?a.none:`${e.joined.toLocaleString("en-US")}+`],[a.cols.code,e.go?.code?(0,t.jsx)(y,{code:e.go.code,label:a.copy,done:a.copied},"c"):a.none]]},e.slug))})]}),
  (0,t.jsx)(L,{names:A.map(e=>e.name).join(", "),t:a})]})},"FxCalc",0,function({rows:e,t:a}){let{normal:l}=g(),[n,i]=(0,s.useState)(10),r=e.map(e=>{let t=l?e.goldN:e.gold;
return{r:e,g:t,v:t&&"unknown"!==t?t.amount*n:null}}).sort((e,t)=>(t.v??-1)-(e.v??-1)||e.r.name.localeCompare(t.r.name,"en")),c=r[0]?.v||1;
return(0,t.jsxs)("div",{className:"rounded-3xl border border-hairline bg-surface-1 p-5 sm:p-7",children:[(0,t.jsxs)("div",{className:"flex flex-wrap items-center gap-x-4 gap-y-3",children:[(0,t.jsxs)("div",{role:"group","aria-label":a.lots,className:"flex flex-wrap items-center gap-2",children:[(0,t.jsx)("span",{className:"pr-1 text-small text-ink-3",children:a.lots}),[10,50,200].map(e=>(0,t.jsxs)("button",{type:"button","aria-pressed":n===e,onClick:()=>i(e),className:"bk4-chip-btn",children:[e," ",a.lot]},e))]}),
  (0,t.jsx)("span",{className:"text-caption text-ink-4 sm:ml-auto",children:l?a.modeOn:a.modeOff})]}),
  (0,t.jsx)("ol",{className:"mt-6 space-y-3.5","aria-live":"polite",children:r.map(({r:e,g:s,v:l},n)=>(0,t.jsxs)("li",{className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[200px_minmax(0,1fr)_120px]",children:[(0,t.jsxs)("div",{className:"min-w-0",children:[(0,t.jsx)("p",{className:"truncate text-small font-semibold text-ink",children:e.name}),
  (0,t.jsx)("p",{className:"truncate text-micro text-ink-4",children:"unknown"===s?a.unknown:s?.tier??""})]}),
  (0,t.jsx)("p",{className:"text-right text-small font-semibold text-ink tabular-nums sm:order-last",children:null===l?(0,t.jsx)("span",{className:"font-normal text-ink-4",children:"unknown"===s?a.unknown:"—"}):`${s&&"unknown"!==s&&s.est?"≈":""}${p(l)}${a.perMonth}`}),
  (0,t.jsx)("div",{className:"bkh-track col-span-2 sm:col-span-1","aria-hidden":!0,children:(0,t.jsx)("span",{className:0===n?"is-top":"is-on",style:{width:null===l?"0%":`${Math.max(2,Math.round(l/c*100))}%`}})})]},e.slug))}),
  (0,t.jsx)("p",{className:"mt-5 border-t border-hairline pt-4 text-caption leading-relaxed text-ink-4",children:a.note})]})},"FxTable",0,function({rows:e,locale:a,t:c,base:o}){let{normal:d,setNormal:m,sel:p,toggle:u,open:b}=g(),[f,k]=(0,s.useState)("partner"),[E,I]=(0,s.useState)(new Set),[T,F]=(0,s.useState)(""),q=(0,s.useMemo)(()=>{var t;
let s,a,l;
return s=T.trim().toLowerCase(),t=e.filter(e=>(!s||e.name.toLowerCase().includes(s)||e.slug.includes(s))&&(!E.has("daily")||e.daily)&&(!E.has("dep")||null!==e.dep&&e.dep<=10)&&(!E.has("top")||e.top)),a=e=>{let t;
return(t=d?e.goldN:e.gold)&&"unknown"!==t?t.amount:-1},[...t].sort({partner:(e,t)=>Number(t.partner)-Number(e.partner)||l(e,t),score:l=(e,t)=>(t.score??-1)-(e.score??-1)||a(t)-a(e)||r(e,t),gold:(e,t)=>a(t)-a(e)||(t.score??-1)-(e.score??-1)||r(e,t),dep:(e,t)=>(e.dep??1/0)-(t.dep??1/0)||(t.score??-1)-(e.score??-1)||r(e,t),az:r}[f])},[e,E,T,f,d]),A=o??`/${a}/broker`,B="vi"===a?"da-co-tai-khoan":"existing-account",P=e.filter(e=>p.includes(e.slug)),R=e=>d?e.goldN:e.gold,U=e=>d?e.maxN:e.max,D="partner"===f&&q.some(e=>e.partner)?[{key:"pin",label:c.sorts.partner,rows:q.filter(e=>e.partner)},{key:"rest",label:c.others,rows:q.filter(e=>!e.partner)}].filter(e=>e.rows.length>0):[{key:"all",label:null,rows:q}],z=e=>{let a=p.includes(e.slug),n=R(e),i=U(e),r=d?e.goN:e.go,o=`${A}/${e.slug}`;
return(0,t.jsxs)("li",{className:`bkh-row bkh-fx${a?" is-sel":""}`,children:[(0,t.jsx)("div",{"data-a":"sel",children:(0,t.jsx)(v,{on:a,disabled:!a&&p.length>=3,label:!a&&p.length>=3?c.full:h(c.sel,{name:e.name}),onClick:()=>u(e.slug)})}),
  (0,t.jsxs)("div",{"data-a":"name",className:"flex items-center gap-3",children:[(0,t.jsx)(N,{src:e.logo,name:e.name}),
  (0,t.jsxs)("div",{className:"min-w-0",children:[(0,t.jsxs)("div",{className:"flex min-w-0 items-center gap-2",children:[(0,t.jsx)("a",{href:o,className:"truncate text-body font-semibold text-ink hover:text-accent",children:e.name}),
  (0,t.jsx)(w,{value:e.score,label:c.scoreLabel,none:c.none})]}),r?.code&&(0,t.jsx)("div",{className:"mt-1 flex",children:(0,t.jsx)(y,{code:r.code,prefix:c.code,label:c.copy,done:c.copied})})]})]}),
  (0,t.jsxs)("div",{"data-a":"gold",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:c.cols.gold}),"unknown"===n?(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)("p",{className:"text-title font-semibold text-ink-3",children:c.unknown}),
  (0,t.jsx)("p",{className:"truncate text-caption text-ink-4",title:c.unknownTier,children:c.unknownTier})]}):n?(0,t.jsxs)(t.Fragment,{children:[(0,t.jsxs)("p",{className:"flex items-baseline gap-1 tabular-nums",children:[(0,t.jsxs)("span",{className:"text-h4 leading-tight font-semibold text-accent",children:[n.est?"≈":"",x(n.amount)]}),
  (0,t.jsx)("span",{className:"text-small text-ink-3",children:c.perLot})]}),
  (0,t.jsx)("p",{className:"line-clamp-2 text-caption leading-snug text-ink-3",title:n.tier,children:n.tier})]}):(0,t.jsx)("p",{className:"text-body text-ink-4",children:c.none})]}),
  (0,t.jsxs)("div",{"data-a":"max",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:c.cols.max}),i&&"unknown"!==i?(0,t.jsxs)(t.Fragment,{children:[(0,t.jsxs)("p",{className:"text-small font-semibold text-ink-2 tabular-nums",children:[i.est?"≈":"",x(i.amount)]}),
  (0,t.jsx)("p",{className:"line-clamp-2 text-caption leading-snug text-ink-4",title:i.label,children:i.label})]}):(0,t.jsx)("p",{className:"text-small text-ink-4",children:"unknown"===i?c.unknown:c.none})]}),
  (0,t.jsxs)("div",{"data-a":"ib",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:c.cols.ib}),
  (0,t.jsx)("p",{className:"text-small font-semibold text-ink tabular-nums",children:e.ib??c.none})]}),
  (0,t.jsxs)("div",{"data-a":"pay",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:c.cols.pay}),
  (0,t.jsx)("p",{className:"text-small text-ink-2",children:e.pay??c.none}),e.payT&&(0,t.jsx)("p",{className:"line-clamp-2 text-caption leading-snug text-ink-4",children:e.payT})]}),
  (0,t.jsxs)("div",{"data-a":"lic",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:c.cols.lic}),
  (0,t.jsx)("p",{className:`line-clamp-2 text-caption leading-snug ${e.lic.length?"text-ink-3":"text-ink-4"}`,title:e.lic.length?e.lic.join(" · "):void 0,children:e.lic.length?e.lic.map((e,a)=>(0,t.jsxs)(s.Fragment,{children:[a>0&&" · ",
  (0,t.jsx)("span",{className:l.includes(e)?"font-semibold text-ink":void 0,children:e})]},e)):c.noLic})]}),
  (0,t.jsxs)("div",{"data-a":"dep",children:[(0,t.jsx)("span",{className:"bkh-lbl",children:c.cols.dep}),
  (0,t.jsx)("p",{className:"text-small text-ink-2 tabular-nums",children:null===e.dep?c.none:`$${e.dep.toLocaleString("en-US")}`})]}),
  (0,t.jsxs)("div",{"data-a":"act",className:"flex flex-col gap-2",children:[r&&(0,t.jsx)("a",{href:r.ext?r.url:`${o}${r.url}`,...r.ext?j:{},className:"bk2-cta flex min-h-10 items-center justify-center rounded-xl bg-cta px-3 text-small font-semibold text-cta-ink",children:c.cta}),
  (0,t.jsxs)("span",{className:"flex items-center justify-between gap-2 text-caption whitespace-nowrap",children:[(0,t.jsx)("a",{href:o,className:"font-semibold text-accent hover:underline",children:c.detail}),
  (0,t.jsx)("a",{href:`${o}#${B}`,className:"text-ink-3 hover:text-ink",children:c.existing})]})]})]},e.slug)};
return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)("div",{className:"bkh-bar rounded-2xl border border-hairline p-3",children:(0,t.jsxs)("div",{className:"flex flex-wrap items-center gap-x-4 gap-y-3",children:[(0,t.jsx)(C,{label:c.q,ph:c.qPh,value:T,set:F}),
  (0,t.jsx)($,{label:c.sortBy,keys:n,names:c.sorts,on:e=>f===e,pick:k}),
  (0,t.jsx)($,{label:c.filterBy,keys:i,names:c.filters,on:e=>E.has(e),pick:e=>I(t=>new Set(t.has(e)?[...t].filter(t=>t!==e):[...t,e]))}),
  (0,t.jsxs)("button",{type:"button","aria-pressed":d,onClick:()=>m(!d),className:"bkh-toggle inline-flex min-h-10 items-center gap-2.5 text-small font-semibold text-ink xl:ml-auto",children:[(0,t.jsx)("span",{className:"bkh-switch","aria-hidden":!0}),c.normal]}),
  (0,t.jsx)("span",{className:"text-caption text-ink-4 tabular-nums","aria-live":"polite",children:h(c.count,{n:q.length,total:e.length})})]})}),
  (0,t.jsxs)("div",{className:"bkh-table mt-3",children:[(0,t.jsxs)("div",{className:"bkh-head bkh-fx","aria-hidden":!0,children:[(0,t.jsx)("span",{"data-a":"sel",children:c.cols.sel}),
  (0,t.jsx)("span",{"data-a":"name",children:c.cols.nameCode}),
  (0,t.jsx)("span",{"data-a":"gold",children:c.cols.gold}),
  (0,t.jsx)("span",{"data-a":"max",children:c.cols.max}),
  (0,t.jsx)("span",{"data-a":"ib",children:c.cols.ib}),
  (0,t.jsx)("span",{"data-a":"pay",children:c.cols.pay}),
  (0,t.jsx)("span",{"data-a":"lic",children:c.cols.lic}),
  (0,t.jsx)("span",{"data-a":"dep",children:c.cols.dep}),
  (0,t.jsx)("span",{"data-a":"act"})]}),0===q.length?(0,t.jsx)(S,{text:c.empty,reset:c.reset,onReset:()=>{I(new Set),F("")}}):D.map(e=>(0,t.jsxs)(s.Fragment,{children:[e.label&&(0,t.jsx)("p",{className:`bkh-group${"pin"===e.key?" is-pin":""}`,children:e.label}),
  (0,t.jsx)("ul",{className:"bkh-list","aria-label":e.label?`${c.label} \xb7 ${e.label}`:c.label,children:e.rows.map(z)})]},e.key))]}),
  (0,t.jsxs)("div",{className:"mt-3 space-y-1 text-caption leading-relaxed text-ink-4",children:[(0,t.jsxs)("p",{children:["partner"===f?c.partnerLine:h(c.sortLine,{sort:c.sorts[f]})," · ",d?c.onlyNormal:c.withMarkup]}),
  (0,t.jsx)("p",{children:c.foot})]}),b&&P.length>0&&(0,t.jsxs)("div",{id:"hub-cmp",className:"bkh-hub-sec mt-5",children:[(0,t.jsx)("p",{className:"text-micro font-semibold tracking-wider text-ink-3 uppercase",children:c.cmpTitle}),
  (0,t.jsx)("div",{className:"mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3",children:P.map(e=>{let s=R(e),a=U(e);
return(0,t.jsx)(M,{title:e.name,href:`${A}/${e.slug}`,rows:[[c.cols.gold,"unknown"===s?c.unknown:s?(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)("span",{className:"text-accent",children:`${s.est?"≈":""}${x(s.amount)}${c.perLot}`}),
  (0,t.jsx)("span",{className:"block text-caption font-normal text-ink-4",children:s.tier})]}):c.none],[c.cols.max,"unknown"===a?c.unknown:a?`${x(a.amount)} \xb7 ${a.label}`:c.none],[c.cols.ib,e.ib??c.none],[c.cols.pay,[e.pay,e.payT].filter(Boolean).join(" · ")||c.none],[c.cols.lic,e.lic.length?e.lic.join(" · "):c.noLic],[c.cols.dep,null===e.dep?c.none:`$${e.dep.toLocaleString("en-US")}`],[c.cols.score,null===e.score?c.none:e.score.toFixed(1)]]},e.slug)})})]}),
  (0,t.jsx)(L,{names:P.map(e=>e.name).join(", "),t:c})]})},"HubProvider",0,function({children:e}){let[a,l]=(0,s.useState)(!1),[n,i]=(0,s.useState)([]),[r,c]=(0,s.useState)(!1),o=(0,s.useCallback)(e=>i(t=>{let s=t.includes(e)?t.filter(t=>t!==e):t.length>=3?t:[...t,e];
return 0===s.length&&c(!1),s}),[]),d=(0,s.useCallback)(e=>i(e.slice(0,3)),[]),m=(0,s.useCallback)(()=>{i([]),c(!1)},[]),x=(0,s.useMemo)(()=>({normal:a,setNormal:l,sel:n,toggle:o,pickMany:d,clear:m,open:r,setOpen:c}),[a,n,o,d,m,r]);
return(0,t.jsx)(f.Provider,{value:x,children:e})},"PickCompare",0,function({slugs:e,label:s}){let{pickMany:a,setOpen:l}=g();
return(0,t.jsxs)("button",{type:"button",onClick:()=>{a(e),l(!0),k("hub-cmp")},className:"mt-auto inline-flex items-center gap-1.5 self-start pt-1 text-caption font-semibold text-accent hover:underline",children:[s,
  (0,t.jsx)(b.Arrow,{})]})}],17868)},12297,e=>{"use strict";
var t=e.i(43476),s=e.i(71645);
let a={USD:"us",EUR:"eu",GBP:"gb",JPY:"jp",AUD:"au",CAD:"ca",CHF:"ch",NZD:"nz",CNY:"cn"},l=new Set(["btc","eth","bnb","ltc","doge","bch","ada","xtz","eos","uni","dash"]),n={dsh:"dash"};
function i({src:e,className:s=""}){return(0,t.jsx)("span",{className:`bk2-sym-pic block rounded-full bg-cover bg-center ${s}`,style:{backgroundImage:`url(${e})`}})}function r({bg:e,children:s}){return(0,t.jsx)("span",{className:"bk2-sym-pic grid size-[22px] place-items-center rounded-full",style:{background:e},children:(0,t.jsx)("svg",{viewBox:"0 0 24 24",width:"14",height:"14",fill:"#fff","aria-hidden":"true",children:s})})}let c=(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)("path",{d:"M8.2 5h7.6l1.3 5.2H6.9z"}),
  (0,t.jsx)("path",{d:"M3.3 12.2h7.4l1.1 5.6H2z"}),
  (0,t.jsx)("path",{d:"M13.3 12.2h7.4l1.3 5.6h-9.8z"})]}),o=(0,t.jsx)("path",{d:"M12 3c3.6 4.4 5.6 7.6 5.6 10.4a5.6 5.6 0 0 1-11.2 0C6.4 10.6 8.4 7.4 12 3Zm-2.6 10.3a.9.9 0 0 0-.9.9 3.5 3.5 0 0 0 3.5 3.5.9.9 0 0 0 0-1.8 1.7 1.7 0 0 1-1.7-1.7.9.9 0 0 0-.9-.9Z",fillRule:"evenodd"}),d=(0,t.jsx)("path",{d:"M6 3.5h12a1 1 0 0 1 0 2h-.6v4.8h.6a1 1 0 0 1 0 2h-.6v4.9h.6a1 1 0 0 1 0 2H6a1 1 0 0 1 0-2h.6v-4.9H6a1 1 0 0 1 0-2h.6V5.5H6a1 1 0 0 1 0-2Zm6 5.2c-1.5 1.9-2.3 3.1-2.3 4.1a2.3 2.3 0 0 0 4.6 0c0-1-.8-2.2-2.3-4.1Z",fillRule:"evenodd"}),m=(0,t.jsx)("path",{d:"M4 18.5h16a1 1 0 0 1 0 2H4a1 1 0 0 1-1-1v-15a1 1 0 0 1 2 0v14Zm3.3-4.2 3.4-3.6 2.6 2.2 4.6-5.3a1 1 0 1 1 1.5 1.3l-5.2 6a1 1 0 0 1-1.4.1L10.8 13l-2.1 2.3a1 1 0 0 1-1.4-1Z"});
function x({base:e,quote:s}){return(0,t.jsxs)("span",{className:"relative block size-[22px]",children:[(0,t.jsx)(i,{src:`/symbols/flags/${e}.svg`,className:"absolute top-0 left-0 size-[15px]"}),
  (0,t.jsx)(i,{src:`/symbols/flags/${s}.svg`,className:"bk2-sym-q absolute right-0 bottom-0 size-[15px]"})]})}function p({symbol:e}){let s=e.toUpperCase(),h=null;
if("XAUUSD"===s)h=(0,t.jsx)(r,{bg:"#f2c12e",children:c});
else if("XAGUSD"===s)h=(0,t.jsx)(r,{bg:"#b9bec5",children:c});
else if("USOIL"===s||"OIL"===s)h=(0,t.jsx)(r,{bg:"#4a2420",children:o});
else if("UKOIL"===s)h=(0,t.jsx)(r,{bg:"#2c3138",children:d});
else if("INDICES"===s)h=(0,t.jsx)(r,{bg:"#2f5bd3",children:m});
else if("FX_ALL"===s||"FX_MAJORS"===s)h=(0,t.jsx)(x,{base:"eu",quote:"us"});
else if("CRYPTO_ALL"===s)h=(0,t.jsx)(i,{src:"/symbols/crypto/btc.svg",className:"size-[22px]"});
else if(/^[A-Z]{6}$/.test(s)&&a[s.slice(0,3)]&&a[s.slice(3)])h=(0,t.jsx)(x,{base:a[s.slice(0,3)],quote:a[s.slice(3)]});
else if(/USD$/.test(s)){let e=s.slice(0,-3).toLowerCase(),a=n[e]??e;
l.has(a)&&(h=(0,t.jsx)(i,{src:`/symbols/crypto/${a}.svg`,className:"size-[22px]"}))}return h?(0,t.jsx)("span",{"aria-hidden":"true",className:"bk2-sym inline-block shrink-0",children:h}):(0,t.jsx)("span",{"aria-hidden":"true",className:"inline-block w-[22px] shrink-0"})}let h=[10,50,200],u=[1e5,1e6,1e7],b=[.02,.05,.1];
function j({tiers:e,rows:a,tier:l,symbol:n,s:i,cta:r}){let c=(0,s.useId)(),[o,d]=(0,s.useState)(l),[m,x]=(0,s.useState)(n),[u,b]=(0,s.useState)(10),f=a.find(e=>e.symbol===m)??a[0],$=f?.cells[o],C=void 0===$?0:u*$,S=N(C),L=N(12*C),M=e.length<=3&&e.every(e=>e.label.length<=24),E=(Math.min(Math.max(u,1),500)-1)/499,I=f?e.flatMap(e=>void 0===f.cells[e.key]?[]:[{...e,rate:f.cells[e.key]}]):[],T=I.reduce((e,t)=>Math.max(e,t.rate),0);
return(0,t.jsxs)("div",{className:"bk4-calc mt-6 grid rounded-3xl border border-hairline bg-surface-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]",children:[(0,t.jsxs)("div",{className:"space-y-6 p-5 sm:p-7",children:[(0,t.jsxs)("div",{children:[(0,t.jsx)("p",{id:`${c}-tl`,className:"text-small font-medium text-ink-3",children:i.tier}),M?(0,t.jsx)("div",{className:"bk4-seg mt-2.5",role:"group","aria-labelledby":`${c}-tl`,children:e.map(e=>(0,t.jsxs)("button",{type:"button","aria-pressed":e.key===o,onClick:()=>d(e.key),className:"bk4-seg-btn inline-flex items-center justify-center gap-1.5",children:[(0,t.jsx)(g,{t:e}),e.label]},e.key))}):(0,t.jsx)(k,{id:`${c}-t`,labelId:`${c}-tl`,value:o,onChange:d,opts:e.map(e=>{let s=f?.cells[e.key];
return{key:e.key,label:e.label,lead:(0,t.jsx)(g,{t:e,lg:!0}),meta:void 0===s?"—":`${y(s)}${i.perLot}`,hot:void 0!==s&&s===T}})})]}),
  (0,t.jsxs)("div",{children:[(0,t.jsx)("p",{id:`${c}-sl`,className:"text-small font-medium text-ink-3",children:i.symbol}),
  (0,t.jsx)(k,{id:`${c}-s`,labelId:`${c}-sl`,value:m,onChange:x,opts:a.map(e=>{let s=e.cells[o];
return{key:e.symbol,label:e.label,lead:(0,t.jsx)("span",{className:"bk4-tile bk4-tile--sym",children:(0,t.jsx)(p,{symbol:e.symbol})}),meta:void 0===s?"—":`${y(s)}${i.perLot}`}})})]}),
  (0,t.jsxs)("div",{children:[(0,t.jsxs)("div",{className:"flex items-baseline justify-between gap-3",children:[(0,t.jsx)("label",{htmlFor:`${c}-lots`,className:"text-small font-medium text-ink-3",children:i.lots}),
  (0,t.jsx)("input",{type:"number",inputMode:"decimal",min:0,max:1e5,step:1,value:u,"aria-label":i.lots,onChange:e=>b(v(Number(e.target.value),0,1e5)),className:"bk4-num w-24 text-right"})]}),
  (0,t.jsxs)("div",{className:"bk4-rangewrap relative mt-4",style:{"--p":`${100*E}%`,"--pn":E},children:[(0,t.jsx)("input",{id:`${c}-lots`,type:"range",min:1,max:500,step:1,value:Math.min(u,500),onChange:e=>b(Number(e.target.value)),className:"bk4-range w-full"}),
  (0,t.jsxs)("span",{"aria-hidden":!0,className:"bk4-bubble",children:[w(u)," ",i.lot??"lot"]})]}),
  (0,t.jsxs)("div",{"aria-hidden":!0,className:"mt-1 flex justify-between text-micro text-ink-4 tabular-nums",children:[(0,t.jsx)("span",{children:"1"}),
  (0,t.jsx)("span",{children:"500+"})]}),
  (0,t.jsxs)("div",{className:"mt-3 flex flex-wrap items-center gap-2",children:[(0,t.jsx)("span",{className:"text-caption text-ink-4",children:i.quick}),h.map(e=>(0,t.jsxs)("button",{type:"button","aria-pressed":u===e,onClick:()=>b(e),className:"bk4-chip-btn",children:[e," ",i.lot??"lot"]},e))]})]})]}),
  (0,t.jsxs)("div",{className:"bk4-calc-out flex flex-col justify-between gap-6 border-t border-hairline p-5 sm:p-7 md:rounded-tr-[calc(1.5rem-1px)] md:border-t-0 md:border-l","aria-live":"polite",children:[(0,t.jsxs)("div",{children:[(0,t.jsx)("p",{className:"text-small font-medium text-ink-3",children:i.result}),void 0===$?(0,t.jsx)("p",{className:"mt-3 text-body text-ink-3",children:i.none}):(0,t.jsxs)(t.Fragment,{children:[(0,t.jsxs)("p",{className:"mt-2 flex flex-wrap items-baseline gap-x-2",children:[(0,t.jsx)("span",{className:"bk4-big text-h1 font-semibold text-accent tabular-nums",children:y(S)}),
  (0,t.jsx)("span",{className:"text-body text-ink-3",children:i.month})]}),
  (0,t.jsxs)("p",{className:"mt-1 text-lead font-semibold text-ink tabular-nums",children:["≈ ",y(L)," ",
  (0,t.jsx)("span",{className:"text-body font-normal text-ink-3",children:i.year})]}),
  (0,t.jsxs)("p",{className:"bk4-formula mt-4 inline-flex flex-wrap items-center gap-x-2 rounded-lg px-3 py-1.5 text-caption text-ink-3 tabular-nums",children:[(0,t.jsxs)("span",{children:[w(u)," ",i.lot??"lot"]}),
  (0,t.jsx)("span",{"aria-hidden":!0,children:"×"}),
  (0,t.jsxs)("span",{children:[y($),i.perLot]}),
  (0,t.jsxs)("span",{className:"text-ink-4",children:["· ",f?.label]})]})]})]}),i.cmp&&I.length>1&&(0,t.jsxs)("div",{children:[(0,t.jsx)("p",{className:"text-caption font-medium text-ink-4",children:i.cmp}),
  (0,t.jsx)("ul",{className:"mt-2 space-y-1",children:I.map(e=>(0,t.jsx)("li",{children:(0,t.jsxs)("button",{type:"button","aria-pressed":e.key===o,onClick:()=>d(e.key),className:"bk4-cmpbar",children:[(0,t.jsxs)("span",{className:"flex items-center justify-between gap-3",children:[(0,t.jsxs)("span",{className:"flex min-w-0 items-center gap-2",children:[(0,t.jsx)(g,{t:e}),
  (0,t.jsx)("span",{className:"truncate",children:e.label})]}),
  (0,t.jsx)("span",{className:"shrink-0 font-semibold tabular-nums",children:y(u*e.rate)})]}),
  (0,t.jsx)("span",{"aria-hidden":!0,className:"bk4-track",children:(0,t.jsx)("span",{className:"bk4-fill",style:{transform:`scaleX(${T>0?e.rate/T:0})`}})})]})},e.key))})]}),r&&(0,t.jsxs)("a",{href:r.href,...r.target?{target:r.target}:{},...r.rel?{rel:r.rel}:{},className:"bk2-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cta px-5 text-small font-semibold text-cta-ink",children:[r.label,
  (0,t.jsx)("svg",{"aria-hidden":!0,viewBox:"0 0 24 24",width:"18",height:"18",fill:"none",stroke:"currentColor",strokeWidth:"2.2",strokeLinecap:"round",strokeLinejoin:"round",children:(0,t.jsx)("path",{d:"M5 12h14M13 6l6 6-6 6"})})]})]}),
  (0,t.jsx)("div",{className:"bk4-calc-foot border-t border-hairline px-5 py-4 sm:px-7 md:col-span-2",children:(0,t.jsxs)("p",{className:"text-caption leading-relaxed text-ink-4",children:[i.note," ",i.risk]})})]})}function f({total:e,upTo:a,split:l,s:n}){let i=(0,s.useId)(),[r,c]=(0,s.useState)(1e6),[o,d]=(0,s.useState)(.05),m=r*o/100,x=m*e/100,p=N(m),h=N(x),j=N(12*x);
return(0,t.jsxs)("div",{className:"bk4-calc mt-6 grid overflow-hidden rounded-3xl border border-hairline bg-surface-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]",children:[(0,t.jsxs)("div",{className:"space-y-6 p-5 sm:p-7",children:[(0,t.jsxs)("div",{children:[(0,t.jsx)("label",{htmlFor:`${i}-vol`,className:"text-small font-medium text-ink-3",children:n.volume}),
  (0,t.jsx)("input",{id:`${i}-vol`,type:"number",inputMode:"decimal",min:0,step:1e3,value:r,onChange:e=>c(v(Number(e.target.value),0,1e12)),className:"bk4-num mt-2.5 w-full"}),
  (0,t.jsxs)("div",{className:"mt-3 flex flex-wrap items-center gap-2",children:[(0,t.jsx)("span",{className:"text-caption text-ink-4",children:n.quick}),u.map(e=>{var s;
return(0,t.jsx)("button",{type:"button","aria-pressed":r===e,onClick:()=>c(e),className:"bk4-chip-btn",children:(s=e)>=1e6?`$${s/1e6}M`:`$${s/1e3}K`},e)})]})]}),
  (0,t.jsxs)("div",{children:[(0,t.jsx)("label",{htmlFor:`${i}-rate`,className:"text-small font-medium text-ink-3",children:n.rate}),
  (0,t.jsxs)("div",{className:"relative mt-2.5",children:[(0,t.jsx)("input",{id:`${i}-rate`,type:"number",inputMode:"decimal",min:0,max:1,step:.005,value:o,onChange:e=>d(v(Number(e.target.value),0,1)),className:"bk4-num w-full pr-10"}),
  (0,t.jsx)("span",{"aria-hidden":!0,className:"pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-small text-ink-4",children:"%"})]}),
  (0,t.jsxs)("div",{className:"mt-3 flex flex-wrap items-center gap-2",children:[(0,t.jsx)("span",{className:"text-caption text-ink-4",children:n.quick}),b.map(e=>(0,t.jsxs)("button",{type:"button","aria-pressed":o===e,onClick:()=>d(e),className:"bk4-chip-btn",children:[e.toFixed(2),"%"]},e))]}),
  (0,t.jsx)("p",{className:"mt-2.5 text-caption text-ink-4",children:n.rateHint})]})]}),
  (0,t.jsx)("div",{className:"bk4-calc-out flex flex-col justify-between gap-6 border-t border-hairline p-5 sm:p-7 md:border-t-0 md:border-l","aria-live":"polite",children:(0,t.jsxs)("div",{children:[(0,t.jsxs)("p",{className:"flex items-baseline justify-between gap-3 text-small text-ink-3",children:[(0,t.jsx)("span",{children:n.fees}),
  (0,t.jsxs)("span",{className:"font-semibold text-ink tabular-nums",children:[y(p)," ",n.month]})]}),
  (0,t.jsx)("p",{className:"mt-5 text-small font-medium text-ink-3",children:n.result}),
  (0,t.jsxs)("p",{className:"mt-2 flex flex-wrap items-baseline gap-x-2",children:[(0,t.jsx)("span",{className:"bk4-big text-h1 font-semibold text-accent tabular-nums",children:y(h)}),
  (0,t.jsx)("span",{className:"text-body text-ink-3",children:n.month})]}),
  (0,t.jsxs)("ul",{className:"mt-4 divide-y divide-hairline border-y border-hairline",children:[l.map(e=>(0,t.jsxs)("li",{className:"flex items-center justify-between gap-3 py-2.5 text-small tabular-nums",children:[(0,t.jsxs)("span",{className:"flex min-w-0 items-center gap-2.5 text-ink-3",children:[(0,t.jsx)("span",{"aria-hidden":!0,className:`size-2.5 shrink-0 rounded-[3px] ${e.backcom?"bg-accent":"bg-ink-4"}`}),
  (0,t.jsxs)("span",{className:"truncate",children:[e.percent,"% ",e.label]})]}),
  (0,t.jsx)("span",{className:"font-semibold text-ink",children:y(m*e.percent/100)})]},e.label)),
  (0,t.jsxs)("li",{className:"flex items-center justify-between gap-3 py-2.5 text-small tabular-nums",children:[(0,t.jsx)("span",{className:"text-ink-3",children:n.year}),
  (0,t.jsxs)("span",{className:"font-semibold text-ink",children:[a?"≤ ":"",y(j)]})]})]})]})}),
  (0,t.jsx)("div",{className:"bk4-calc-foot border-t border-hairline px-5 py-4 sm:px-7 md:col-span-2",children:(0,t.jsx)("p",{className:"text-caption leading-relaxed text-ink-4",children:n.risk})})]})}function g({t:e,lg:s}){let a=e.hue?{"--k":e.hue}:void 0;
return e.art?.length?(0,t.jsx)("span",{"aria-hidden":!0,className:s?"bk4-tiles":"bk4-tiles bk4-tiles--sm",children:e.art.map(e=>(0,t.jsx)("span",{className:s?"bk4-tile":"bk4-tile bk4-tile--sm",style:a,children:(0,t.jsx)("span",{className:"bk4-art",style:{backgroundImage:`url(${e})`}})},e))}):e.icon?(0,t.jsx)("span",{"aria-hidden":!0,className:s?"bk4-tic bk4-tic--lg":"bk4-tic",style:a,children:e.icon}):null}function k({id:e,labelId:a,value:l,opts:n,onChange:i}){let[r,c]=(0,s.useState)(!1),[o,d]=(0,s.useState)(!1),[m,x]=(0,s.useState)(0),p=(0,s.useRef)(null),h=(0,s.useRef)(null),u=(0,s.useRef)({s:"",t:0}),b=Math.max(0,n.findIndex(e=>e.key===l)),j=n[b],f=n.length-1,g=e=>{let t=p.current?.getBoundingClientRect();
if(t){let e=Math.min(340,52*n.length+14),s=window.innerHeight-t.bottom;
d(s<e+12&&t.top>s)}x(v(e,0,f)),c(!0)},N=e=>{let t=n[e];
t&&i(t.key),c(!1)};
return(0,s.useEffect)(()=>{if(!r)return;
let e=e=>{p.current?.contains(e.target)||c(!1)};
return document.addEventListener("pointerdown",e),()=>document.removeEventListener("pointerdown",e)},[r]),(0,s.useEffect)(()=>{r&&h.current?.querySelector(`[data-i="${m}"]`)?.scrollIntoView({block:"nearest"})},[r,m]),
  (0,t.jsxs)("div",{ref:p,className:"relative mt-2.5",children:[(0,t.jsxs)("button",{type:"button",id:e,role:"combobox","aria-haspopup":"listbox","aria-expanded":r,"aria-controls":`${e}-lb`,"aria-labelledby":`${a} ${e}`,"aria-activedescendant":r?`${e}-o${m}`:void 0,onClick:()=>r?c(!1):g(b),onKeyDown:e=>{let t=e.key,s=t=>{e.preventDefault(),r?x(v(t,0,f)):g(t)};
if("ArrowDown"===t)return r&&e.altKey?void 0:s(r?m+1:b);
if("ArrowUp"===t)return r&&e.altKey?(e.preventDefault(),N(m)):s(r?m-1:b);
if("Home"===t)return s(0);
if("End"===t)return s(f);
if("PageDown"===t&&r)return s(m+10);
if("PageUp"===t&&r)return s(m-10);
if("Enter"===t||" "===t)return e.preventDefault(),r?N(m):g(b);
if("Escape"===t&&r)return e.preventDefault(),c(!1);
if("Tab"===t&&r)return N(m);
if(1===t.length&&!e.ctrlKey&&!e.metaKey&&!e.altKey){let e=Date.now(),a=u.current;
a.s=e-a.t>700?t.toLowerCase():a.s+t.toLowerCase(),a.t=e;
let l=r?m:b;
for(let e=0;
e<n.length;
e++){let t=(l+(a.s.length>1?e:e+1))%n.length;
if(n[t].label.toLowerCase().startsWith(a.s))return s(t)}}},className:"bk4-pick",children:[j?.lead,
  (0,t.jsx)("span",{className:"min-w-0 flex-1 truncate",children:j?.label}),
  (0,t.jsx)("svg",{"aria-hidden":!0,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:"bk4-chev",children:(0,t.jsx)("path",{d:"m6 9 6 6 6-6"})})]}),
  (0,t.jsx)("ul",{ref:h,id:`${e}-lb`,role:"listbox","aria-labelledby":a,tabIndex:-1,"data-open":r?"":void 0,"data-up":o?"":void 0,className:"bk4-menu",children:n.map((s,a)=>(0,t.jsxs)("li",{id:`${e}-o${a}`,"data-i":a,role:"option","aria-selected":a===b,"data-act":r&&a===m?"":void 0,onPointerMove:()=>m!==a&&x(a),onClick:()=>N(a),className:"bk4-opt",children:[s.lead,
  (0,t.jsx)("span",{className:"min-w-0 flex-1 truncate",children:s.label}),s.meta&&(0,t.jsx)("span",{className:s.hot?"bk4-opt-meta is-hot":"bk4-opt-meta",children:s.meta}),
  (0,t.jsx)("svg",{"aria-hidden":!0,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round",strokeLinejoin:"round",className:"bk4-opt-check",children:(0,t.jsx)("path",{d:"m5 12.5 4.5 4.5L19 7.5"})})]},s.key))})]})}function N(e,t=380){let[a,l]=(0,s.useState)(e),n=(0,s.useRef)(e);
return(0,s.useEffect)(()=>{let s=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?0:t,a=n.current,i=performance.now(),r=0,c=t=>{let o=0===s?1:Math.min(1,(t-i)/s),d=a+(e-a)*(1-Math.pow(1-o,3));
n.current=d,l(d),o<1&&(r=requestAnimationFrame(c))};
return r=requestAnimationFrame(c),()=>cancelAnimationFrame(r)},[e,t]),a}function v(e,t,s){return Number.isFinite(e)?Math.min(s,Math.max(t,e)):t}function y(e){return e>=1e3?`$${Math.round(e).toLocaleString("en-US")}`:e>=1?`$${(Math.round(100*e)/100).toLocaleString("en-US",{maximumFractionDigits:2})}`:`$${e.toFixed(2)}`}function w(e){return e.toLocaleString("en-US",{maximumFractionDigits:2})}e.s(["RebateCalc",0,function(e){return"forex"===e.kind?(0,t.jsx)(j,{...e}):(0,t.jsx)(f,{...e})}],12297)}]);