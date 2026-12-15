/* Browser-side UI strings for the translated site languages (every language except vi and en).
 *
 * core.js owns the API: BC.t(key, vi, en, vars)  -> text for the page language (vi / en text is inline at the call site),
 *                       BC.i18n.ready(fn)        -> run fn once the dictionary is in (immediately for vi and en),
 *                       BC.i18n.set(obj)         -> merge a { "key": "text" } dictionary.
 * This file is only added by src/layout/layout.mjs to pages whose <html lang> is NOT vi / en, so vi and en pages never load it.
 * It fetches /assets/i18n/<code>.json (build output of src/data/<code>/ui-js.json merged over the English file, content hashed
 * through the <link rel="preload" as="fetch" data-bc-i18n> tag in <head>) and hands it to BC.i18n.set(). Never blocks rendering:
 * the request is started early by the preload, and when it fails or takes more than 4 s every BC.t call keeps its English text.
 */
(function () {
  'use strict';
  var w = window, d = document, BC = w.BC;
  if (!BC || !BC.i18n || BC.i18n.loaded) return;
  var code = BC.i18n.lang;
  var link = d.querySelector('link[data-bc-i18n]');
  var url = (link && link.getAttribute('href')) || '/assets/i18n/' + code + '.json';
  var done = false;
  var finish = function (o) { if (done) return; done = true; BC.i18n.set(o && typeof o === 'object' ? o : {}); };
  setTimeout(function () { finish({}); }, 4000);
  if (!w.fetch) return finish({});
  w.fetch(url, { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(finish, function () { finish({}); });
})();
