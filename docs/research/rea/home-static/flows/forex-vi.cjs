// Flow: /vi/forex (migrated Elementor page) popups + carousel via ElementorRuntime.
const pop = `JSON.stringify([...document.querySelectorAll('.elementor-popup-modal')].map(m=>m.id+':'+getComputedStyle(m).display+':'+(getComputedStyle(m).display!=='none'?m.innerText.slice(0,600):'')))`;
const car = `JSON.stringify((()=>{const w=document.querySelector('.elementor-widget-n-carousel, .elementor-widget-loop-carousel');const l=w&&w.querySelector('.swiper-wrapper');return w&&{settings:w.dataset.settings,scrollLeft:Math.round(l.scrollLeft),clientWidth:l.clientWidth,slides:l.children.length,slideW:l.children[0]&&l.children[0].style.width,gap:l.style.gap,bullets:[...w.querySelectorAll('.swiper-pagination-bullet')].map(b=>b.classList.contains('swiper-pagination-bullet-active')?1:0).join(''),prev:!!w.querySelector('.elementor-swiper-button-prev'),next:!!w.querySelector('.elementor-swiper-button-next')}})())`;
module.exports = {
  viewport: { width: 1440, height: 900 },
  steps: [
    { id: 'load', do: 'goto', url: 'https://backcom.io/vi/forex', ms: 2500, read: { pop, car, main: `document.getElementById('main')?.style.zIndex` } },
    { id: 'popup-1-open', do: 'click', sel: 'a[href^="#elementor-action"] >> nth=0', ms: 500, read: { pop, main: `document.getElementById('main')?.style.zIndex`, focus: `document.activeElement?.className?.toString().slice(0,80)` } },
    { id: 'popup-1-esc', do: 'press', sel: 'body', key: 'Escape', ms: 400, read: { pop, main: `document.getElementById('main')?.style.zIndex` } },
    { id: 'popup-2-open', do: 'click', sel: 'a[href^="#elementor-action"] >> nth=1', ms: 500, read: { pop } },
    { id: 'popup-2-close-btn', do: 'click', sel: '.elementor-popup-modal .dialog-close-button:visible', ms: 400, read: { pop } },
    { id: 'popup-3-open', do: 'click', sel: 'a[href^="#elementor-action"] >> nth=2', ms: 500, read: { pop } },
    { id: 'popup-3-scrim', do: 'eval', js: `(()=>{const m=[...document.querySelectorAll('.elementor-popup-modal')].find(m=>getComputedStyle(m).display!=='none');m&&m.dispatchEvent(new MouseEvent('click',{bubbles:true}));return !!m})()`, ms: 400, read: { pop } },
    { id: 'carousel-next', do: 'click', sel: '.elementor-swiper-button-next', ms: 900, read: { car } },
    { id: 'carousel-prev', do: 'click', sel: '.elementor-swiper-button-prev', ms: 900, read: { car } },
    { id: 'carousel-prev-wrap', do: 'click', sel: '.elementor-swiper-button-prev', ms: 900, read: { car } },
    { id: 'carousel-mobile', do: 'viewport', value: { width: 390, height: 844 }, ms: 800, read: { car } },
    { id: 'desktop', do: 'viewport', value: { width: 1440, height: 900 }, ms: 500 }
  ]
};
