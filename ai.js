// The on-device AI behind Ask Crewcast. A small sentence-embedding model (all-MiniLM-L6-v2, 23 MB)
// reads each question in any wording and matches it to what the planning engine can answer. It runs
// in a background thread in this browser, so questions and the team's plan stay on the device.
(function (root) {
  'use strict';
  const MODEL = { id: 'Xenova/all-MiniLM-L6-v2', dtype: 'q8' };
  const AI = { state: 'off', progress: 0, loaded: 0, total: 0, note: '', model: 'MiniLM', mb: 23, listeners: new Set() };
  const here = (root.document && root.document.currentScript && root.document.currentScript.src) || '';
  const emit = () => AI.listeners.forEach(f => { try { f(AI); } catch (e) { /* a listener failing must not stop the model */ } });
  AI.on = f => { AI.listeners.add(f); f(AI); return () => AI.listeners.delete(f); };

  let worker = null, loading = null, seq = 0;
  const waiting = new Map();
  const fail = text => {
    AI.state = 'failed'; AI.note = String(text || '').slice(0, 200); emit();
    if (loading) loading.res(false); loading = null;
    for (const w of waiting.values()) w.rej(new Error('The AI model stopped.')); waiting.clear();
    try { if (worker) worker.terminate(); } catch (e) { /* already gone */ } worker = null;
  };
  function start() {
    worker = new Worker(new URL('ai-worker.js?v=15', here || root.location.href), { type: 'module' });
    worker.onmessage = e => {
      const m = e.data || {};
      if (m.type === 'progress') { AI.loaded = m.loaded; AI.total = m.total; AI.progress = m.total ? m.loaded / m.total : 0; emit(); }
      else if (m.type === 'ready') { AI.state = 'ready'; AI.progress = 1; emit(); if (loading) loading.res(true); loading = null; }
      else if (m.type === 'failed') fail(m.text);
      else if (m.type === 'scores' || m.type === 'error') {
        const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id);
        if (m.type === 'scores') w.res(m.scores); else w.rej(new Error(m.text));
      }
    };
    worker.onerror = e => fail(e && e.message || 'The AI model could not start.');
  }
  // catalog: { kind: [example questions] } from the chat.
  AI.load = function (catalog) {
    if (AI.state === 'ready') return Promise.resolve(true);
    if (loading) return loading.p;
    AI.state = 'loading'; AI.progress = 0; AI.loaded = 0; AI.total = 0; AI.note = ''; emit();
    let res; const p = new Promise(r => { res = r; }); loading = { p, res };
    try { start(); worker.postMessage({ type: 'load', model: MODEL, catalog: catalog || {} }); }
    catch (e) { fail(e && e.message || e); return Promise.resolve(false); }
    return p;
  };
  // Resolves to [[kind, similarity], ...], best first.
  AI.scores = function (text) {
    if (AI.state !== 'ready' || !worker) return Promise.reject(new Error('The AI model is not loaded.'));
    const id = ++seq;
    return new Promise((res, rej) => {
      waiting.set(id, { res, rej }); worker.postMessage({ type: 'scores', id, text });
      setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); rej(new Error('The AI model took too long.')); } }, 8000);
    });
  };
  root.CrewcastAI = AI;
})(typeof self !== 'undefined' ? self : this);
