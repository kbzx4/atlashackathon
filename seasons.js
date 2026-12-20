/* Crewcast seasons: the page's weather follows the plan.
   A light, even week reads as spring, a busy but healthy one as summer, a crowded one as autumn with rain,
   and an overloaded or late one as winter with snow. In Crew mode it follows your own week. */
(function () {
  'use strict';
  const app = window.CrewcastApp; if (!app) return;
  const I = app.internal, $ = id => document.getElementById(id);
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const KFX = 'crewcast-fx';
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  const SEASONS = {
    spring: { name: 'Spring', why: 'a light, easy week' },
    summer: { name: 'Summer', why: 'busy, but everyone has room' },
    autumn: { name: 'Autumn', why: 'a crowded week, with some tight days' },
    winter: { name: 'Winter', why: 'someone is overloaded or a task runs late' },
  };

  // Numbers that decide the season, for the whole crew or one person.
  function measure(plan, S, who) {
    if (!plan || !plan.sc) return null;
    const people = S.members.filter(m => !m.away && (!who || m.id === who));
    if (!people.length) return null;
    let util = 0, maxUtil = 0, storms = 0, rain = 0, cloud = 0, cells = 0;
    for (const m of people) {
      const r = plan.sim.members[m.id] || {}, u = Math.min(3, r.util || 0);
      util += u; maxUtil = Math.max(maxUtil, u);
      for (const c of plan.sc.people[m.id] || []) {
        if (c.weather === 'off') continue;
        cells++;
        if (c.weather === 'storm') storms++; else if (c.weather === 'rain') rain++; else if (c.weather === 'cloud') cloud++;
      }
    }
    const ids = new Set(people.map(m => m.id));
    const late = S.tasks.filter(t => { const r = plan.sim.tasks[t.id]; return r && ids.has(r.member) && r.late > 0; }).length;
    return { util: util / people.length, maxUtil, storms, rain, cloud, cells: Math.max(1, cells), late, who: who || '' };
  }

  function seasonOf(x) {
    if (!x) return 'spring';
    if (x.late > 0 || x.storms >= 3 || x.maxUtil > 1) return 'winter';
    if (x.storms >= 1 || x.util > 0.75 || (x.rain + x.storms) / x.cells > 0.2) return 'autumn';
    if (x.util >= 0.45) return 'summer';
    return 'spring';
  }
  // 0 to 1: how hard it rains. Tight days bring showers, storms bring a downpour.
  function rainOf(x) { return x ? Math.min(1, (x.rain * 1 + x.storms * 3) / (x.cells * 0.35)) : 0; }

  let state = { season: 'spring', rain: 0, storms: 0, who: '' };
  function scope() {
    const M = window.CrewcastModes;
    return M && M.role === 'crew' && M.me ? M.me : '';
  }
  function update() {
    const plan = I.plan, S = I.S, who = scope();
    const x = measure(plan, S, who);
    const season = seasonOf(x);
    state = { season, rain: rainOf(x), storms: x ? x.storms : 0, who, x };
    document.documentElement.dataset.season = season;
    renderChip();
    fx.set(state);
  }

  function renderChip() {
    const el = $('season'); if (!el) return;
    const s = SEASONS[state.season], name = state.who ? I.nameOf(state.who) : '';
    const fxOn = fx.on();
    el.dataset.season = state.season;
    el.innerHTML = `<span class="se-ic" aria-hidden="true">${glyph(state.season)}</span><span class="se-t"><b>${s.name}</b> ${I.esc(name ? `for ${name}: ` : '')}${s.why}${state.rain > 0.05 ? ', with rain' : ''}</span>`;
    el.title = (fxOn ? 'Weather effects are on. ' : 'Weather effects are off. ') + 'Tap to turn them ' + (fxOn ? 'off.' : 'on.');
    el.setAttribute('aria-pressed', String(fxOn));
    el.setAttribute('aria-label', `Season: ${s.name}, ${s.why}. Weather effects ${fxOn ? 'on' : 'off'}. Tap to turn them ${fxOn ? 'off' : 'on'}.`);
  }
  function glyph(k) {
    if (k === 'spring') return '<svg viewBox="0 0 24 24"><g fill="#e98aa6" stroke="var(--ic-line)" stroke-width="1.2">' + [0, 72, 144, 216, 288].map(a => `<ellipse cx="12" cy="6.5" rx="3" ry="4.4" transform="rotate(${a} 12 12)"/>`).join('') + '</g><circle cx="12" cy="12" r="2.6" fill="var(--ic-sun)" stroke="var(--ic-line)" stroke-width="1.2"/></svg>';
    if (k === 'summer') return '<svg viewBox="0 0 24 24"><g stroke="var(--ic-sun)" stroke-width="2" stroke-linecap="round">' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M12 2.5v2.8" transform="rotate(${a} 12 12)"/>`).join('') + '</g><circle cx="12" cy="12" r="5" fill="var(--ic-sun)" stroke="var(--ic-line)" stroke-width="1.3"/></svg>';
    if (k === 'autumn') return '<svg viewBox="0 0 24 24"><path d="M12 2.5c3.5 3 7 5.6 7 10.2A7 7 0 0 1 12 19.5a7 7 0 0 1-7-6.8C5 8.1 8.5 5.5 12 2.5z" fill="#d9822b" stroke="var(--ic-line)" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 6v15.5" stroke="var(--ic-line)" stroke-width="1.3" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 24 24"><g stroke="var(--rain)" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.6 4.2 12 6.4l2.4-2.2M9.6 19.8 12 17.6l2.4 2.2"/></g></svg>';
  }

  // ---------- the weather layer: one canvas behind the page ----------
  const fx = (function () {
    let cv = null, ctx = null, w = 0, h = 0, dpr = 1, parts = [], drops = [], flash = 0, want = { season: 'spring', rain: 0, storms: 0 }, raf = 0, last = 0;
    const on = () => get(KFX) !== 'off';
    function ensure() {
      if (cv) return !!ctx;
      cv = document.createElement('canvas'); cv.id = 'weatherfx'; cv.setAttribute('aria-hidden', 'true');
      document.body.prepend(cv);
      ctx = cv.getContext ? cv.getContext('2d') : null;
      if (!ctx) return false;
      size(); window.addEventListener('resize', size);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
      return true;
    }
    function size() { if (!cv) return; dpr = Math.min(2, window.devicePixelRatio || 1); w = window.innerWidth; h = window.innerHeight; cv.width = w * dpr; cv.height = h * dpr; ctx && ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    const R = Math.random;
    function spawn(kind, top) {
      const y = top ? -20 - R() * h * 0.3 : R() * h;
      if (kind === 'snow') return { k: kind, x: R() * w, y, r: 1.6 + R() * 2.6, v: 0.35 + R() * 0.6, s: R() * 6.28 };
      if (kind === 'leaf') return { k: kind, x: R() * w, y, r: 5 + R() * 4, v: 0.6 + R() * 0.7, s: R() * 6.28, a: R() * 6.28, c: ['#d9822b', '#c4561f', '#b9892c', '#9c5b2e'][Math.floor(R() * 4)] };
      if (kind === 'petal') return { k: kind, x: R() * w, y, r: 3 + R() * 2.5, v: 0.35 + R() * 0.45, s: R() * 6.28, a: R() * 6.28, c: ['#eaa3b8', '#f2c1cf', '#f6d7a8'][Math.floor(R() * 3)] };
      return { k: 'mote', x: R() * w, y: R() * h, r: 1 + R() * 1.6, v: 0.12 + R() * 0.2, s: R() * 6.28 };
    }
    function target() {
      const area = Math.max(0.4, Math.min(1.6, (w * h) / (1440 * 900)));
      const k = { spring: ['petal', 18], summer: ['mote', 22], autumn: ['leaf', 16], winter: ['snow', 70] }[want.season];
      return { kind: k[0], n: Math.round(k[1] * area), rain: Math.round(want.rain * 120 * area) };
    }
    function draw(t) {
      raf = 0;
      if (!ctx || !on() || calm() || document.hidden) { ctx && ctx.clearRect(0, 0, w, h); return; }
      const dt = Math.min(3, (t - (last || t)) / 16.7 || 1); last = t;
      ctx.clearRect(0, 0, w, h);
      const tg = target(), light = document.documentElement.classList.contains('light');
      parts = parts.filter(p => p.k === tg.kind || p.y < h + 30);
      const mine = parts.filter(p => p.k === tg.kind).length;
      for (let i = mine; i < tg.n; i++) parts.push(spawn(tg.kind, parts.length > 0));
      if (mine > tg.n) { let drop = mine - tg.n; parts = parts.filter(p => !(p.k === tg.kind && drop-- > 0)); }
      for (const p of parts) {
        p.s += 0.02 * dt;
        if (p.k === 'mote') {
          p.y -= p.v * dt * 0.6; p.x += Math.sin(p.s) * 0.3 * dt; if (p.y < -10) { p.y = h + 10; p.x = R() * w; }
          ctx.fillStyle = light ? 'rgba(214,150,30,.35)' : 'rgba(244,183,64,.35)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); continue;
        }
        p.y += p.v * dt; p.x += Math.sin(p.s) * (p.k === 'snow' ? 0.5 : 1.1) * dt;
        if (p.y > h + 20) { if (p.k === tg.kind) Object.assign(p, spawn(p.k, true)); else continue; }
        if (p.k === 'snow') {
          ctx.fillStyle = light ? 'rgba(255,255,255,.95)' : 'rgba(235,240,248,.85)'; ctx.strokeStyle = light ? 'rgba(90,110,140,.45)' : 'rgba(0,0,0,.3)'; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); ctx.stroke(); continue;
        }
        p.a += 0.02 * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a + Math.sin(p.s) * 0.6); ctx.globalAlpha = 0.85;
        ctx.fillStyle = p.c; ctx.strokeStyle = light ? 'rgba(29,27,23,.55)' : 'rgba(0,0,0,.5)'; ctx.lineWidth = 0.8;
        ctx.beginPath();
        if (p.k === 'leaf') { ctx.moveTo(0, -p.r); ctx.quadraticCurveTo(p.r * 0.9, 0, 0, p.r); ctx.quadraticCurveTo(-p.r * 0.9, 0, 0, -p.r); }
        else ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, 6.283);
        ctx.fill(); ctx.stroke();
        if (p.k === 'leaf') { ctx.beginPath(); ctx.moveTo(0, -p.r * 0.8); ctx.lineTo(0, p.r * 0.9); ctx.stroke(); }
        ctx.restore();
      }
      // rain: thin slanted ink-blue streaks, heavier with storms
      while (drops.length < tg.rain) drops.push({ x: R() * w * 1.1, y: R() * -h, v: 7 + R() * 5, l: 9 + R() * 8 });
      if (drops.length > tg.rain) drops.length = tg.rain;
      if (drops.length) {
        ctx.strokeStyle = light ? 'rgba(43,108,176,.38)' : 'rgba(120,180,240,.35)'; ctx.lineWidth = 1.1; ctx.beginPath();
        for (const d of drops) {
          d.y += d.v * dt; d.x -= d.v * 0.18 * dt;
          if (d.y > h) { d.y = -10 - R() * 40; d.x = R() * w * 1.15; }
          ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.18, d.y - d.l);
        }
        ctx.stroke();
      }
      if (want.storms > 0 && R() < 0.0025 * Math.min(3, want.storms)) flash = 1;
      if (flash > 0) { ctx.fillStyle = light ? `rgba(255,250,235,${flash * 0.35})` : `rgba(255,240,210,${flash * 0.12})`; ctx.fillRect(0, 0, w, h); flash -= 0.06 * dt; }
      kick();
    }
    function kick() { if (!raf && ctx) raf = (window.requestAnimationFrame || (f => setTimeout(() => f(Date.now()), 16)))(draw); }
    return {
      on,
      set(s) { want = s; if (!ensure()) return; if (on() && !calm()) kick(); else if (ctx) ctx.clearRect(0, 0, w, h); },
      toggle() { put(KFX, on() ? 'off' : 'on'); renderChip(); if (on()) kick(); else if (ctx) ctx.clearRect(0, 0, w, h); I.toast(on() ? 'Weather effects on.' : 'Weather effects off. The colours still follow the season.'); },
      state: () => ({ parts: parts.length, drops: drops.length, want }),
    };
  })();

  document.addEventListener('click', e => { if (e.target.closest('#season')) fx.toggle(); });
  update();
  window.CrewcastSeasons = { update, measure, seasonOf, rainOf, get state() { return state; }, fx, SEASONS };
})();
