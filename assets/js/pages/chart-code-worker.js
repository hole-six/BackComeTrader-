/* BackComTrader chart — sandbox worker for custom-code indicators.
 * Runs one user program at a time (BCPine.runProgram) on the bars it is sent. The worker has no DOM and no access to
 * the page's storage; network and storage APIs are removed before any user code runs. The page kills and recreates
 * the worker when a run exceeds its time limit (the only way to stop a runaway loop).
 * Protocol: worker → page {ready:true}; page → worker {id, code, bars, params, lang}; worker → page {id, resp} | {id, error:{message, stack}}.
 */
'use strict';
importScripts('chart-indicators.js', 'chart-pine.js');
(function () {
  const IND = self.BCIndicators, X = self.BCPine;
  const post = self.postMessage.bind(self);
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator', 'location']) {
    try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch (e) { try { self[k] = undefined; } catch (e2) { /* read-only */ } }
  }
  self.onmessage = (e) => {
    const d = e.data || {}; if (d.id == null) return;
    try {
      const resp = X.runProgram(String(d.code || ''), Array.isArray(d.bars) ? d.bars : [], { IND, params: d.params || null, lang: d.lang || 'vi' });
      post({ id: d.id, resp });
    } catch (err) {
      post({ id: d.id, error: { message: String((err && err.message) || err), stack: String((err && err.stack) || '') } });
    }
  };
  post({ ready: true });
})();
