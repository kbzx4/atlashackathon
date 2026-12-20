// The on-device AI model behind Ask Crewcast. It loads only when someone turns it on, runs
// entirely in this browser (WebGPU when the device has it, otherwise the CPU), and answers from
// a snapshot of the live plan, so the team's data never leaves the device.
(function (root) {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
  const MODEL = 'onnx-community/Qwen2.5-0.5B-Instruct';
  const KEY = 'crewcast-ai';
  const AI = { state: 'off', progress: 0, device: '', note: '', listeners: new Set() };
  let gen = null, lib = null, loading = null, busy = Promise.resolve();
  const emit = () => AI.listeners.forEach(f => { try { f(AI); } catch (e) { /* a listener failing must not stop the model */ } });
  AI.on = f => { AI.listeners.add(f); f(AI); return () => AI.listeners.delete(f); };
  AI.remembered = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  async function pickDevice() {
    try {
      if (navigator.gpu) { const ad = await navigator.gpu.requestAdapter(); if (ad) return { device: 'webgpu', dtype: ad.features && ad.features.has('shader-f16') ? 'q4f16' : 'q4' }; }
    } catch (e) { /* no WebGPU here */ }
    return { device: 'wasm', dtype: 'q8' };
  }
  AI.load = function () {
    if (gen) return Promise.resolve(true);
    if (loading) return loading;
    AI.state = 'loading'; AI.progress = 0; emit();
    loading = (async () => {
      try {
        lib = lib || await import(LIB);
        const files = {};
        const progress_callback = p => {
          if (p && p.status === 'progress' && p.total) { files[p.file] = [p.loaded, p.total]; let a = 0, b = 0; for (const k in files) { a += files[k][0]; b += files[k][1]; } AI.progress = b ? a / b : 0; emit(); }
        };
        let pick = await pickDevice();
        try { gen = await lib.pipeline('text-generation', MODEL, { device: pick.device, dtype: pick.dtype, progress_callback }); }
        catch (e) { if (pick.device === 'wasm') throw e; pick = { device: 'wasm', dtype: 'q8' }; gen = await lib.pipeline('text-generation', MODEL, { device: 'wasm', dtype: 'q8', progress_callback }); }
        AI.device = pick.device === 'webgpu' ? 'WebGPU' : 'CPU'; AI.state = 'ready'; AI.progress = 1;
        try { localStorage.setItem(KEY, '1'); } catch (e) { /* storage may be blocked */ }
        emit(); return true;
      } catch (e) {
        console.error(e); AI.state = 'failed'; AI.note = String(e && e.message || e).slice(0, 160); gen = null; loading = null; emit(); return false;
      }
    })();
    return loading;
  };
  const SYSTEM = 'You are Ask Crewcast, the AI workload manager inside the Crewcast planner. You help a student project team balance work fairly and avoid overload. ' +
    'Answer the question using only the facts about this team\'s live plan given below. Be specific: use the names, tasks, dates, hours and percentages from the facts. ' +
    'Keep answers to 2 to 4 short sentences in plain English. If the facts do not answer the question, say what the plan does show. Never invent people, tasks or numbers. ' +
    'When a change would help, suggest it as an exact command the user can tap, written like: give "Task title" to Name, or: what if Name is out Tuesday, or: clear the storms.';
  // One question at a time; tokens stream to onToken as they are written.
  AI.ask = function (question, facts, onToken) {
    const run = async () => {
      if (!gen) throw new Error('The AI model is not loaded.');
      const messages = [{ role: 'system', content: SYSTEM + '\n\nFacts about the plan:\n' + facts }, { role: 'user', content: question }];
      let text = '';
      const streamer = new lib.TextStreamer(gen.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: t => { text += t; if (onToken) onToken(text); } });
      const out = await gen(messages, { max_new_tokens: 180, do_sample: false, repetition_penalty: 1.08, streamer });
      const g = out && out[0] && out[0].generated_text;
      const final = Array.isArray(g) ? (g[g.length - 1] || {}).content || text : text;
      return String(final).trim();
    };
    const p = busy.then(run, run); busy = p.catch(() => {}); return p;
  };
  root.CrewcastAI = AI;
})(typeof self !== 'undefined' ? self : this);
