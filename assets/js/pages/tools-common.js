/* T4-tools: shared behaviour for tool pages — table-of-contents scroll spy (port of backcom.io TocSpy). */
(function () {
  'use strict';
  function tocSpy() {
    var links = [].slice.call(document.querySelectorAll('a[data-tocl]'));
    if (!links.length || !('IntersectionObserver' in window)) return;
    var byId = new Map();
    links.forEach(function (a) { byId.set(decodeURIComponent(a.hash.slice(1)), a); });
    var targets = [];
    byId.forEach(function (_, id) { var el = document.getElementById(id); if (el) targets.push(el); });
    if (!targets.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('is-on'); });
        var a = byId.get(e.target.id);
        if (a) a.classList.add('is-on');
      });
    }, { rootMargin: '-15% 0px -70% 0px' });
    targets.forEach(function (t) { io.observe(t); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tocSpy); else tocSpy();
})();
