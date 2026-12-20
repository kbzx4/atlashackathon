// Runs Ask Crewcast's on-device AI model in a background thread, so the planner never stutters.
// The model (a 23 MB sentence-embedding network) is fetched once from the Hugging Face hub and kept
// by the browser. Questions are only ever handed to this worker, on this device.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
let lib = null, fe = null, kinds = [], E = [];
const post = m => self.postMessage(m);
const embed = async texts => (await fe(texts, { pooling: 'mean', normalize: true })).tolist();

async function load(model, catalog) {
  lib = lib || await import(LIB);
  lib.env.allowLocalModels = false;
  const files = {};
  const progress_callback = p => {
    if (!p || p.status !== 'progress' || !p.total) return;
    files[p.file] = [p.loaded, p.total];
    let a = 0, b = 0; for (const k in files) { a += files[k][0]; b += files[k][1]; }
    post({ type: 'progress', loaded: a, total: b });
  };
  fe = await lib.pipeline('feature-extraction', model.id, { dtype: model.dtype, device: 'wasm', progress_callback });
  // Read every example question once, so each new question is a single quick pass.
  kinds = []; const texts = [];
  for (const k of Object.keys(catalog || {})) for (const t of catalog[k]) { kinds.push(k); texts.push(t); }
  E = texts.length ? await embed(texts) : [];
  post({ type: 'ready' });
}

async function scores(id, text) {
  const [v] = await embed([String(text).slice(0, 300)]);
  const best = {};
  for (let j = 0; j < E.length; j++) {
    let s = 0; const e = E[j]; for (let i = 0; i < v.length; i++) s += v[i] * e[i];
    if (!(kinds[j] in best) || s > best[kinds[j]]) best[kinds[j]] = s;
  }
  post({ type: 'scores', id, scores: Object.entries(best).sort((a, b) => b[1] - a[1]) });
}

let queue = Promise.resolve();
self.onmessage = e => {
  const m = e.data || {};
  if (m.type === 'load') load(m.model, m.catalog).catch(err => post({ type: 'failed', text: String(err && err.message || err).slice(0, 200) }));
  else if (m.type === 'scores') queue = queue.then(() => scores(m.id, m.text)).catch(err => post({ type: 'error', id: m.id, text: String(err && err.message || err).slice(0, 200) }));
};
