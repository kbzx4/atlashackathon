/* Crewcast page logic. The planning and forecasting maths lives in engine.js. */
{
  const FL = self.Crewcast;
  const TPL = self.CREWCAST_TEMPLATES || [];
  const SKILLS = FL.SKILLS;
  const LEVELS = ['None', 'Learning', 'Good', 'Strong'];
  const LEVEL_WORD = ['none', 'learning', 'good', 'strong'];
  const COLORS = ['#22d3ee', '#a78bfa', '#fbbf24', '#34d399', '#fb7185', '#60a5fa', '#f472b6', '#a3e635'];
  const KEY = 'crewcast-v1';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => FL.ymd(new Date());
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let uid = 1;
  const newId = p => p + Date.now().toString(36) + (uid++);

  // ---------- sample crews (all names made up) ----------
  const SAMPLES = {
    science: () => {
      const s = today(), D = n => FL.addDays(s, n);
      return {
        project: 'Science fair: smart water-level alarm', start: s, deadline: D(10), factor: 1.3,
        members: [
          { id: 'a', name: 'Aarav', weekday: 2, weekend: 4, skills: { research: 1, writing: 1, design: 0, coding: 3, data: 2, presenting: 1, building: 1 } },
          { id: 'd', name: 'Diya', weekday: 1.5, weekend: 3, skills: { research: 1, writing: 2, design: 3, coding: 0, data: 0, presenting: 2, building: 0 }, learn: 'coding' },
          { id: 'k', name: 'Kabir', weekday: 2, weekend: 2, skills: { research: 2, writing: 0, design: 1, coding: 1, data: 0, presenting: 1, building: 3 } },
          { id: 'm', name: 'Meera', weekday: 1, weekend: 3, skills: { research: 3, writing: 3, design: 1, coding: 0, data: 1, presenting: 3, building: 0 } },
        ],
        tasks: [
          { id: 't1', title: 'Research how water sensors work', skill: 'research', hours: 6, due: D(3), after: [] },
          { id: 't2', title: 'Code the buzzer alarm', skill: 'coding', hours: 6, due: D(7), after: ['t1'] },
          { id: 't3', title: 'Build the tank model', skill: 'building', hours: 8, due: D(8), after: [] },
          { id: 't4', title: 'Design the display board', skill: 'design', hours: 4, due: D(9), after: [] },
          { id: 't5', title: 'Write the project report', skill: 'writing', hours: 5, due: D(9), after: ['t1'] },
          { id: 't8', title: 'Write the explanation chart', skill: 'writing', hours: 3, due: D(8), after: ['t1'] },
          { id: 't7', title: 'Graph the test readings', skill: 'data', hours: 2, due: D(8), after: ['t2'] },
          { id: 't6', title: 'Rehearse the 3-minute pitch', skill: 'presenting', hours: 2, due: D(10), after: ['t4', 't5'] },
        ],
      };
    },
    hackathon: () => {
      const s = today(), D = n => FL.addDays(s, n);
      return {
        project: 'Weekend hackathon: canteen queue app', start: s, deadline: D(2), factor: 1.2,
        members: [
          { id: 'i', name: 'Ishaan', weekday: 6, weekend: 9, skills: { coding: 3, data: 2, research: 1, design: 0, writing: 0, presenting: 1, building: 0 } },
          { id: 'r', name: 'Riya', weekday: 5, weekend: 8, skills: { design: 3, presenting: 2, writing: 1, coding: 1, research: 1, data: 0, building: 0 } },
          { id: 'n', name: 'Neel', weekday: 4, weekend: 6, skills: { research: 2, writing: 2, data: 2, presenting: 3, coding: 1, design: 0, building: 0 }, learn: 'coding' },
        ],
        tasks: [
          { id: 'h1', title: 'Interview 5 students in the queue', skill: 'research', hours: 2, due: D(0), after: [] },
          { id: 'h2', title: 'Sketch the screens', skill: 'design', hours: 3, due: D(0), after: ['h1'] },
          { id: 'h3', title: 'Build the token-booking screen', skill: 'coding', hours: 7, due: D(1), after: ['h2'] },
          { id: 'h4', title: 'Build the canteen dashboard', skill: 'coding', hours: 5, due: D(1), after: ['h2'] },
          { id: 'h5', title: 'Estimate wait times from data', skill: 'data', hours: 3, due: D(1), after: ['h1'] },
          { id: 'h6', title: 'Make the pitch deck', skill: 'design', hours: 3, due: D(2), after: ['h3'] },
          { id: 'h7', title: 'Write the project report', skill: 'writing', hours: 3, due: D(2), after: ['h5'] },
          { id: 'h8', title: 'Record the 90-second demo', skill: 'presenting', hours: 2, due: D(2), after: ['h3', 'h6'] },
        ],
      };
    },
    magazine: () => {
      const s = today(), D = n => FL.addDays(s, n);
      return {
        project: 'Class magazine: 16-page annual issue', start: s, deadline: D(14), factor: 1.4,
        members: [
          { id: 'z', name: 'Zara', weekday: 1, weekend: 3, skills: { writing: 3, research: 2, presenting: 1 } },
          { id: 'v', name: 'Vihaan', weekday: 1.5, weekend: 2, skills: { design: 3, coding: 1 } },
          { id: 'p', name: 'Pooja', weekday: 1, weekend: 4, skills: { writing: 2, research: 3, data: 1 }, off: [D(5), D(6)] },
          { id: 'o', name: 'Om', weekday: 2, weekend: 2, skills: { coding: 2, design: 1, building: 2 }, learn: 'design' },
          { id: 's', name: 'Sana', weekday: 0.5, weekend: 3, skills: { presenting: 3, writing: 2, design: 1 } },
        ],
        tasks: [
          { id: 'g1', title: 'Collect story ideas and interviews', skill: 'research', hours: 5, due: D(4), after: [] },
          { id: 'g2', title: 'Write six articles', skill: 'writing', hours: 10, due: D(9), after: ['g1'] },
          { id: 'g3', title: 'Edit and proofread', skill: 'writing', hours: 4, due: D(11), after: ['g2'] },
          { id: 'g4', title: 'Photos and illustrations', skill: 'design', hours: 5, due: D(10), after: [] },
          { id: 'g5', title: 'Page layout', skill: 'design', hours: 6, due: D(13), after: ['g3'] },
          { id: 'g6', title: 'Class survey and fun-facts page', skill: 'data', hours: 3, due: D(10), after: [] },
          { id: 'g7', title: 'Publish the online version', skill: 'coding', hours: 3, due: D(14), after: ['g5'] },
          { id: 'g8', title: 'Launch speech at assembly', skill: 'presenting', hours: 1, due: D(14), after: ['g5'] },
        ],
      };
    },
  };
  function fresh(kind) { const s = SAMPLES[kind || 'science'](); return { ...s, sample: kind || 'science', tab: 'team', view: 'forecast', day: 0 }; }
  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && Array.isArray(s.members) && Array.isArray(s.tasks)) return s; } } catch (e) { /* storage may be blocked */ }
    return fresh('science');
  }
  let S = load();
  S.view = S.view || 'forecast';
  let plan = null, prevPlan = null, userChange = false, sel = null;
  const openCards = new Set();
  let remoteApplying = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
    if (!remoteApplying && window.CrewcastSync) window.CrewcastSync.localChange();
  }
  const colorOf = id => COLORS[Math.max(0, S.members.findIndex(m => m.id === id)) % COLORS.length];
  const nameOf = id => (S.members.find(m => m.id === id) || {}).name || 'nobody';
  const fmtDate = s => FL.parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtDay = d => fmtDate(FL.addDays(S.start, d));
  function say(msg) { $('note').textContent = msg; }

  // ---------- weather icons ----------
  const W_WORD = { sun: 'Clear', cloud: 'Busy', rain: 'Tight', storm: 'Storm', off: 'Off' };
  function icon(w) {
    const cloud = (fill, y = 0) => `<g class="cloudf"><path d="M14 ${34 + y}a8 8 0 0 1 1.2-15.9A11 11 0 0 1 36 21.5 6.5 6.5 0 0 1 35.5 ${34 + y}z" fill="${fill}"/></g>`;
    if (w === 'sun') return `<svg viewBox="0 0 48 48" aria-hidden="true"><g class="sunr">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="22.6" y="4" width="2.8" height="7" rx="1.4" fill="#fbbf24" transform="rotate(${a} 24 24)"/>`).join('')}</g><circle cx="24" cy="24" r="9" fill="url(#g-sun)"/></svg>`;
    if (w === 'cloud') return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="31" cy="17" r="7" fill="url(#g-sun)" opacity=".9"/>${cloud('url(#g-cloud)', 2)}</svg>`;
    if (w === 'rain') return `<svg viewBox="0 0 48 48" aria-hidden="true">${cloud('url(#g-rain)', -4)}<g>${[16, 24, 32].map(x => `<rect class="drop" x="${x}" y="33" width="2.4" height="6" rx="1.2" fill="#60a5fa"/>`).join('')}</g></svg>`;
    if (w === 'storm') return `<svg viewBox="0 0 48 48" aria-hidden="true">${cloud('url(#g-dark)', -4)}<path class="bolt" d="M25 27l-5 9h5l-2 8 8-11h-5l3-6z" fill="#facc15"/></svg>`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M30 12a12 12 0 1 0 6 20 10 10 0 0 1-6-20z" fill="#94a3b8" opacity=".7"/></svg>`;
  }

  // ---------- editors ----------
  function memberSummary(m) {
    const top = SKILLS.filter(k => (Number((m.skills || {})[k]) || 0) >= 2).sort((a, b) => (m.skills[b] || 0) - (m.skills[a] || 0)).slice(0, 3);
    return `${m.weekday} h school days · ${m.weekend} h weekends${top.length ? ' · ' + top.join(', ') : ''}${(m.off || []).length ? ' · ' + m.off.length + ' busy day' + (m.off.length > 1 ? 's' : '') : ''}`;
  }
  function renderTeam() {
    $('n-team').textContent = S.members.length;
    if (!S.members.length) {
      $('team').innerHTML = `<div class="empty"><b>No one in the crew yet.</b><p>Add each person with their free time and what they are good at. About 20 seconds each.</p><div class="actions"><button type="button" data-empty="add-member">Add the first teammate</button><button type="button" class="ghost" data-empty="sample">Load a sample crew</button></div></div>`;
      return;
    }
    $('team').innerHTML = S.members.map((m, i) => `
      <details class="card member${m.away ? ' away' : ''}" data-i="${i}" data-id="${esc(m.id)}" style="--mc:${colorOf(m.id)}"${openCards.has(m.id) ? ' open' : ''}>
        <summary><span class="av" aria-hidden="true">${esc((m.name || '?').trim().charAt(0).toUpperCase())}</span><span class="sname">${esc(m.name || 'Unnamed')}${m.away ? '<em>dropped out</em>' : ''}</span><span class="ssub">${esc(memberSummary(m))}</span><span class="chev" aria-hidden="true"></span></summary>
        <div class="body">
          <div class="row">
            <label class="grow">Name<input id="m-name-${m.id}" data-f="name" value="${esc(m.name)}" maxlength="30" autocomplete="off"></label>
            <label class="num">School day h<input id="m-wd-${m.id}" data-f="weekday" type="number" inputmode="decimal" min="0" max="12" step="0.5" value="${esc(m.weekday)}"></label>
            <label class="num">Weekend h<input id="m-we-${m.id}" data-f="weekend" type="number" inputmode="decimal" min="0" max="16" step="0.5" value="${esc(m.weekend)}"></label>
          </div>
          <div><span class="lab">Skills · tap to change</span>
            <div class="skills" role="group" aria-label="Skills of ${esc(m.name)}">${SKILLS.map(k => { const v = Number((m.skills || {})[k]) || 0; return `<button type="button" class="skill lv${v}" data-skill="${k}" aria-label="${k}: ${LEVEL_WORD[v]}. Tap to change." title="${LEVELS[v]}"><span>${k}</span><i aria-hidden="true">${[1, 2, 3].map(n => `<b class="${n <= v ? 'on' : ''}"></b>`).join('')}</i></button>`; }).join('')}</div>
          </div>
          <div class="row">
            <label class="grow">Wants to learn<select id="m-learn-${m.id}" data-f="learn"><option value="">nothing in particular</option>${SKILLS.map(k => `<option value="${k}"${m.learn === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
            <label class="grow">Add a busy day<input id="m-off-${m.id}" data-f="offadd" type="date"></label>
          </div>
          ${(m.off || []).length ? `<div class="chips">${m.off.map(d => `<button type="button" class="chip" data-unoff="${esc(d)}" aria-label="Remove busy day ${esc(d)}">${esc(fmtDate(d))} ✕</button>`).join('')}</div>` : ''}
          <div class="row end">
            <label class="check"><input type="checkbox" id="m-away-${m.id}" data-f="away"${m.away ? ' checked' : ''}> What if ${esc(m.name || 'they')} drops out?</label>
            <button class="ghost danger" data-del="${i}" type="button">Remove</button>
          </div>
        </div>
      </details>`).join('');
  }
  function taskSub(t) {
    const o = plan && plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member;
    return `${t.skill} · ${t.hours} h · due ${fmtDate(t.due)}${o ? ' · ' + nameOf(o) : ''}${t.lock ? ' (fixed)' : ''}${Number(t.done) > 0 ? ' · ' + t.done + ' h done' : ''}`;
  }
  function renderTasks() {
    $('n-tasks').textContent = S.tasks.length;
    if (!S.tasks.length) {
      $('tasks').innerHTML = `<div class="empty"><b>No tasks yet.</b><p>Paste your to-do list, start from a template, or add tasks one by one.</p><div class="actions"><button type="button" data-empty="add-task">Add a task</button><button type="button" class="ghost" data-empty="paste">Paste a list</button></div></div>`;
      return;
    }
    const opts = (cur, self) => '<option value="">nothing</option>' + S.tasks.filter(t => t.id !== self).map(t => `<option value="${esc(t.id)}"${cur === t.id ? ' selected' : ''}>${esc(t.title.slice(0, 32))}</option>`).join('');
    const who = cur => '<option value="">Let Crewcast choose</option>' + S.members.map(m => `<option value="${esc(m.id)}"${cur === m.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('');
    $('tasks').innerHTML = S.tasks.map((t, i) => { const o = plan && plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member; return `
      <details class="card task" data-i="${i}" data-id="${esc(t.id)}" style="--mc:${o ? colorOf(o) : 'rgba(255,255,255,.2)'}"${openCards.has(t.id) ? ' open' : ''}>
        <summary><span class="av" aria-hidden="true"></span><span class="sname">${esc(t.title || 'Untitled task')}</span><span class="ssub">${esc(taskSub(t))}</span><span class="chev" aria-hidden="true"></span></summary>
        <div class="body">
          <label>Task<input id="t-title-${t.id}" data-f="title" value="${esc(t.title)}" maxlength="60" autocomplete="off"></label>
          <div class="row">
            <label class="grow">Skill<select id="t-skill-${t.id}" data-f="skill">${SKILLS.map(k => `<option value="${k}"${k === t.skill ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
            <label class="num">Hours<input id="t-h-${t.id}" data-f="hours" type="number" inputmode="decimal" min="0.5" max="80" step="0.5" value="${esc(t.hours)}"></label>
            <label class="num">Done h<input id="t-done-${t.id}" data-f="done" type="number" inputmode="decimal" min="0" max="80" step="0.5" value="${esc(t.done || 0)}"></label>
            <label class="grow">Due<input id="t-due-${t.id}" data-f="due" type="date" value="${esc(t.due)}"></label>
          </div>
          <div class="row">
            <label class="grow">Starts after<select id="t-after-${t.id}" data-f="after">${opts((t.after || [])[0], t.id)}</select></label>
            <label class="grow">Who<select id="t-lock-${t.id}" data-f="lock">${who(t.lock)}</select></label>
            <button class="ghost danger" data-del="${i}" type="button">Remove</button>
          </div>
        </div>
      </details>`; }).join('');
  }
  function updateTaskSummaries() {
    for (const card of document.querySelectorAll('#tasks .task')) {
      const t = S.tasks[+card.dataset.i]; if (!t || !plan) continue;
      const o = plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member;
      card.style.setProperty('--mc', o ? colorOf(o) : 'rgba(255,255,255,.2)');
      card.querySelector('.ssub').textContent = taskSub(t);
      card.querySelector('.sname').textContent = t.title || 'Untitled task';
    }
  }
  function updateMemberSummary(card, m) {
    const nm = card.querySelector('.sname'); nm.textContent = m.name || 'Unnamed';
    if (m.away) { const em = document.createElement('em'); em.textContent = 'dropped out'; nm.appendChild(em); }
    card.querySelector('.ssub').textContent = memberSummary(m);
    card.querySelector('.av').textContent = (m.name || '?').trim().charAt(0).toUpperCase();
  }
  function renderProject() {
    $('p-name').value = S.project || '';
    $('p-start').value = S.start;
    $('p-deadline').value = S.deadline || FL.addDays(S.start, 10);
    $('p-factor').value = S.factor;
    $('p-factor-out').textContent = '×' + Number(S.factor).toFixed(1);
    $('p-tpl').innerHTML = TPL.map(t => `<option value="${t.key}">${esc(t.name)}</option>`).join('');
  }
  function setTab(name) {
    S.tab = name;
    for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false');
    for (const p of document.querySelectorAll('.pane')) p.hidden = p.id !== 'pane-' + name;
  }
  function setView(name) {
    S.view = name;
    for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-selected', b.dataset.view === name ? 'true' : 'false');
    for (const p of document.querySelectorAll('.view')) p.hidden = p.id !== 'view-' + name;
    save();
  }

  // ---------- plan ----------
  function engineState() {
    return { ...S, tasks: S.tasks.map(t => ({ ...t, hours: Number(t.hours) || 0, done: Number(t.done) || 0, after: (t.after || []).filter(Boolean) })), members: S.members.map(m => ({ ...m, weekday: Number(m.weekday) || 0, weekend: Number(m.weekend) || 0 })) };
  }
  function replan() {
    const st = engineState();
    const t0 = performance.now();
    const opt = FL.optimize(st);
    const sim = FL.simulate(st, opt.assign);
    const ms = Math.round(performance.now() - t0);
    const t1 = performance.now();
    const ready = S.tasks.length && S.members.some(m => !m.away);
    const risk = ready ? FL.forecast(st, opt.assign, 300, 11) : null;
    const sc = ready ? FL.stormcast(st, opt.assign, 300, 13) : null;
    const base = FL.skillOnly(st);
    const baseSc = ready ? FL.stormcast(st, base, 150, 13) : null;
    const msRisk = Math.round(performance.now() - t1);
    prevPlan = plan;
    plan = { st, assign: opt.assign, sim, risk, sc, flags: FL.flags(st, opt.assign, sim), why: FL.explain(st, opt.assign, sim), score: FL.fairnessScore(st, sim), base: { ...FL.evalPlan(st, base), storms: baseSc ? baseSc.stormDays : 0 }, ms, msRisk };
    plan.moved = prevPlan ? S.tasks.filter(t => prevPlan.assign[t.id] && plan.assign[t.id] && prevPlan.assign[t.id] !== plan.assign[t.id]).map(t => t.id) : [];
    if (sel && (!sc || !sc.people[sel.m] || !sc.people[sel.m][sel.d])) sel = null;
    renderPlan();
    updateTaskSummaries();
    if (prevPlan && userChange) {
      const bits = [];
      if (prevPlan.score !== plan.score) bits.push(`fairness ${prevPlan.score} → ${plan.score}`);
      const ps = prevPlan.sc ? prevPlan.sc.stormDays : 0, ns = plan.sc ? plan.sc.stormDays : 0;
      if (ps !== ns) bits.push(`storm days ${ps} → ${ns}`);
      if (plan.moved.length) bits.push(`${plan.moved.length} ${plan.moved.length === 1 ? 'task' : 'tasks'} moved`);
      if (bits.length) { const msg = 'Re-planned: ' + bits.join(', ') + '.'; if (undoFn && !$('toast').hidden) toast($('toast-msg').textContent.split(' Re-planned:')[0] + ' ' + msg, undoFn); else toast(msg); }
    }
    userChange = false;
  }
  const pct = x => Number.isFinite(x) ? Math.round(x * 100) : 999;
  let animTok = 0;
  function animateScore(from, to) {
    const tok = ++animTok, el = $('score'), ring = $('ring-fg'), C = 326.7;
    const setRing = v => { ring.style.strokeDashoffset = String(C - C * Math.max(0, Math.min(100, v)) / 100); };
    if (reduced() || !Number.isFinite(from) || from === to) { el.textContent = to; setRing(to); return; }
    const t0 = performance.now(), dur = 600;
    const step = now => { if (tok !== animTok) return; const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3), v = Math.round(from + (to - from) * e); el.textContent = v; setRing(v); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  function forecastGrid(sc, interactive, maxDays) {
    const H = Math.min(sc.horizon, maxDays || 99);
    const dueDays = new Set(S.tasks.map(t => FL.daysBetween(S.start, t.due)));
    let html = '<div></div>';
    for (let d = 0; d <= H; d++) { const dt = FL.parseYmd(FL.addDays(S.start, d)); html += `<div class="dh${dueDays.has(d) ? ' due' : ''}" title="${dueDays.has(d) ? 'A deadline falls on this day' : ''}">${dt.toLocaleDateString(undefined, { weekday: 'short' })}<b>${dt.getDate()}</b></div>`; }
    for (const m of S.members) {
      html += `<div class="who" style="--mc:${colorOf(m.id)}"><i></i>${esc(m.name)}</div>`;
      for (let d = 0; d <= H; d++) {
        const c = sc.people[m.id][d];
        const pctS = Math.round(c.storm * 100);
        const label = `${m.name}, ${fmtDay(d)}: ${W_WORD[c.weather]}${c.weather === 'off' ? '' : `, ${pctS}% storm chance`}`;
        const isSel = sel && sel.m === m.id && sel.d === d;
        if (interactive) html += `<button type="button" class="tile ${c.weather}${isSel ? ' sel' : ''}" data-m="${esc(m.id)}" data-d="${d}" aria-label="${esc(label)}">${icon(c.weather)}<small>${c.weather === 'off' ? '' : pctS + '%'}</small></button>`;
        else html += `<div class="tile ${c.weather}" role="img" aria-label="${esc(label)}">${icon(c.weather)}<small>${c.weather === 'off' ? '' : pctS + '%'}</small></div>`;
      }
    }
    return { html, n: H + 1 };
  }

  function renderPlan() {
    if (!plan) return;
    const { st, sim, flags, risk, sc } = plan;
    const ready = !!sc;
    $('plan-empty').hidden = ready;
    const late = S.tasks.filter(t => sim.tasks[t.id] && sim.tasks[t.id].late > 0).length;
    animateScore(prevPlan ? prevPlan.score : NaN, plan.score);
    $('pill-score').textContent = plan.score;
    $('pill-storms').textContent = sc ? sc.stormDays : 0;
    $('k-storms').textContent = sc ? sc.stormDays : 0;
    $('k-odds').textContent = risk ? Math.round(risk.project * 100) + '%' : '–';
    $('k-late').textContent = late;
    $('score-note').textContent = !ready ? 'Add your crew and tasks to see the forecast.' : sc.stormDays === 0 && plan.score >= 85 ? 'Fair split, clear skies ahead.' : sc.stormDays === 0 ? 'No storms, but the work is not shared evenly.' : `Fair split, with ${sc.stormDays} storm ${sc.stormDays === 1 ? 'day' : 'days'} to clear.`;
    $('compare').textContent = ready ? `Giving each task to whoever is best at it would score ${plan.base.score}, with ${plan.base.storms} storm ${plan.base.storms === 1 ? 'day' : 'days'} and ${plan.base.late} late ${plan.base.late === 1 ? 'task' : 'tasks'}.` : '';

    // forecast board
    if (ready) {
      const g = forecastGrid(sc, true);
      $('fc').style.setProperty('--n', g.n); $('fc').innerHTML = g.html;
      $('fc-note').textContent = `${sc.runs} replays with realistic overruns · tap a day for details`;
      $('legend').innerHTML = ['sun', 'cloud', 'rain', 'storm'].map(w => `<span>${icon(w)}${{ sun: 'Clear: plenty of free time', cloud: 'Busy: about half full', rain: 'Tight: little slack', storm: 'Storm: likely overloaded' }[w]}</span>`).join('');
    } else { $('fc').innerHTML = ''; $('legend').innerHTML = ''; $('fc-note').textContent = ''; }
    renderStorm();
    renderHero();

    // warnings
    const fl = [];
    if (ready) for (const m of S.members) {
      if (m.away) continue;
      const days = sc.people[m.id].filter(x => x.weather === 'storm');
      if (days.length) fl.push({ level: 'storm', text: `Storm for ${m.name} on ${days.slice(0, 3).map(x => `${fmtDay(x.day)} (${Math.round(x.storm * 100)}%)`).join(', ')}${days.length > 3 ? ' and more' : ''}. Tap the storm in the forecast for a fix.` });
    }
    fl.push(...flags);
    if (risk) {
      const risky = S.tasks.filter(t => { const p = risk.tasks[t.id], r = sim.tasks[t.id]; return p < 0.6 && r && r.late === 0 && Number.isFinite(r.finish); }).sort((a, b) => risk.tasks[a.id] - risk.tasks[b.id]);
      if (risky.length) fl.push({ level: 'warn', text: `${risky.length === 1 ? 'One task fits' : risky.length + ' tasks fit'} on paper but often ${risky.length === 1 ? 'runs' : 'run'} late: ${risky.map(t => `"${t.title}" (${Math.round(risk.tasks[t.id] * 100)}% on time)`).join(', ')}. Start ${risky.length === 1 ? 'it' : 'these'} first.` });
    }
    $('flags').innerHTML = fl.length ? fl.map(f => `<li class="${f.level}">${esc(f.text)}</li>`).join('') : (ready ? '<li>Clear skies: nobody is overloaded and every task finishes on time, even with the safety buffer.</li>' : '');

    // loads
    $('loads').innerHTML = S.members.map(m => {
      const r = sim.members[m.id];
      if (m.away) return `<div class="load" style="--mc:${colorOf(m.id)}"><div class="lname"><i></i>${esc(m.name)}</div><div class="bar"><span class="fill off" style="width:100%"></span></div><div class="lval">dropped out</div></div>`;
      const p = pct(r.util), cls = p > 100 ? 'bad' : p > 85 ? 'warn' : '';
      return `<div class="load" style="--mc:${colorOf(m.id)}"><div class="lname"><i></i>${esc(m.name)}</div><div class="bar" role="img" aria-label="${esc(m.name)} ${p}% loaded"><span class="fill ${cls}" style="width:${Math.min(p, 100)}%"></span></div><div class="lval">${r.hours} of ${r.capacity} h · <b>${p > 998 ? '∞' : p}%</b></div></div>`;
    }).join('');

    // table
    $('assign').innerHTML = FL.orderTasks(st.tasks).map(t => {
      const r = sim.tasks[t.id];
      const fin = r && Number.isFinite(r.finish) ? FL.addDays(S.start, r.finish) : null;
      const bad = !r || !r.member || !fin || r.late > 0;
      const odds = risk ? Math.round(risk.tasks[t.id] * 100) : null;
      return `<tr class="${bad ? 'bad' : ''}${plan.moved.includes(t.id) ? ' moved' : ''}"><td>${esc(t.title)}</td><td><b style="color:${r && r.member ? colorOf(r.member) : 'inherit'}">${esc(r && r.member ? nameOf(r.member) : 'nobody')}</b>${t.lock ? '<span class="pin">fixed</span>' : ''}</td><td>${esc(r ? r.hours : 0)} h</td><td>${fin ? 'by ' + esc(fmtDate(fin)) : 'cannot finish'}<br><span class="dim">due ${esc(fmtDate(t.due))}</span></td><td>${odds === null ? '' : `<span class="odds ${odds >= 80 ? 'ok' : odds >= 50 ? 'warn' : 'bad'}">${odds}%</span>`}</td><td class="why">${esc(plan.why[t.id] || '')}</td></tr>`;
    }).join('');
    $('plan-time').textContent = ready ? `Planned ${S.tasks.length} tasks for ${S.members.filter(m => !m.away).length} people in ${plan.ms} ms, then ran ${sc.runs + risk.runs} replays in ${plan.msRisk} ms, on this device.` : '';
    renderTimeline(); renderToday();
  }

  function renderHero() {
    const sc = plan && plan.sc;
    if (!sc) { $('hero-fc').innerHTML = ''; $('hc-badge').textContent = ''; return; }
    const g = forecastGrid(sc, false, 6);
    $('hero-fc').style.setProperty('--n', g.n); $('hero-fc').innerHTML = g.html;
    $('hc-title').textContent = S.project || 'Your crew forecast';
    $('hc-sub').textContent = S.sample ? 'Sample crew · next ' + g.n + ' days' : 'Next ' + g.n + ' days';
    $('hc-badge').textContent = sc.stormDays ? `${sc.stormDays} storm ${sc.stormDays === 1 ? 'day' : 'days'} ahead` : 'Clear skies';
    $('hc-badge').className = 'badge' + (sc.stormDays ? '' : ' calm');
    sky.storms = sc.stormDays;
  }

  function renderStorm() {
    const box = $('storm');
    if (!sel || !plan || !plan.sc) { box.hidden = true; return; }
    const m = S.members.find(x => x.id === sel.m); if (!m) { box.hidden = true; return; }
    const c = plan.sc.people[m.id][sel.d];
    const pm = FL.pressureMap(plan.st, plan.sim, plan.sc.horizon)[m.id][sel.d];
    const free = [0, 1, 2].reduce((a, k) => a + FL.capacityOn(m, S.start, sel.d + k), 0);
    const due = S.tasks.filter(t => plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member === m.id && FL.daysBetween(S.start, t.due) >= sel.d && FL.daysBetween(S.start, t.due) <= sel.d + 2);
    const title = `${W_WORD[c.weather]} for ${m.name} on ${fmtDay(sel.d)}`;
    let why = c.weather === 'off' ? `${m.name} is not available.` : `${Math.round(c.storm * 100)}% storm chance across ${plan.sc.runs} replays. ${m.name} has ${free} free ${free === 1 ? 'hour' : 'hours'} over the next three days`;
    if (c.weather !== 'off') why += due.length ? `, with ${due.map(t => `"${t.title}"`).join(' and ')} due.` : ', and nothing of theirs is due in that window.';
    box.innerHTML = `<h3>${esc(title)}</h3><p class="why">${esc(why)}</p><div class="fix" id="fix"><p class="muted">${c.storm >= 0.2 ? 'Looking for the best fix…' : 'No fix needed for this day.'}</p></div>`;
    box.hidden = false;
    if (c.storm >= 0.2) setTimeout(() => findFix(m, sel.d), 30);
  }
  function findFix(m, d) {
    if (!plan || !sel || sel.m !== m.id || sel.d !== d) return;
    const fx = FL.clearStorm(plan.st, plan.assign, m.id, d, 100);
    const el = $('fix'); if (!el) return;
    if (!fx) { el.innerHTML = `<p>No single task move clears this one. Try more free hours for ${esc(m.name)}, a later deadline, or a smaller task.</p>`; return; }
    const t = S.tasks.find(x => x.id === fx.task);
    el.innerHTML = `<p>Move <b>"${esc(t.title)}"</b> from ${esc(m.name)} to <b style="color:${colorOf(fx.to)}">${esc(nameOf(fx.to))}</b>. Storm chance ${Math.round(plan.sc.people[m.id][d].storm * 100)}% → ${Math.round(fx.after * 100)}%.</p><button type="button" id="fix-go">Move it</button>`;
    $('fix-go').addEventListener('click', () => {
      const prevLock = t.lock;
      t.lock = fx.to; sel = null;
      changed(true);
      toast(`Moved "${t.title}" to ${nameOf(fx.to)} and fixed it there.`, () => { t.lock = prevLock || ''; changed(true); });
    });
  }

  function renderTimeline() {
    const { sim } = plan;
    const H = Math.min(Math.max(sim.horizon, 0) + 2, 45);
    const days = Array.from({ length: H + 1 }, (_, d) => FL.addDays(S.start, d));
    const dueDays = new Set(S.tasks.map(t => FL.daysBetween(S.start, t.due)));
    const head = '<div></div>' + days.map((d, i) => { const dt = FL.parseYmd(d); return `<div class="gday${dueDays.has(i) ? ' due' : ''}" title="${d}">${['S', 'M', 'T', 'W', 'T', 'F', 'S'][dt.getDay()]}<br>${dt.getDate()}</div>`; }).join('');
    const rows = FL.orderTasks(plan.st.tasks).map(t => {
      const r = sim.tasks[t.id];
      const worked = new Map((sim.alloc[t.id] || []).map(([d, h]) => [d, h]));
      const dueIdx = FL.daysBetween(S.start, t.due);
      return `<div class="gname" title="${esc(t.title)}">${esc(t.title)}</div>` + days.map((d, i) => {
        const h = worked.get(i);
        const cls = (h ? (i > dueIdx ? 'gb late' : 'gb') : '') + (i === dueIdx ? ' gdue' : '');
        return `<div class="gcell ${cls}" style="${h ? '--mc:' + colorOf(r.member) : ''}" title="${h ? esc(nameOf(r.member)) + ': ' + Math.round(h * 10) / 10 + ' h on ' + d : i === dueIdx ? 'deadline' : ''}"></div>`;
      }).join('');
    }).join('');
    $('gantt').style.setProperty('--n', days.length);
    $('gantt').innerHTML = head + rows;
  }

  function renderToday() {
    const { sim } = plan;
    const H = Math.max(sim.horizon, 0);
    S.day = Math.min(Math.max(0, S.day || 0), H);
    $('day-label').textContent = fmtDay(S.day);
    $('day-prev').disabled = S.day <= 0; $('day-next').disabled = S.day >= H;
    const lines = [];
    $('today').innerHTML = S.members.map(m => {
      const items = [];
      for (const t of S.tasks) for (const [d, h] of sim.alloc[t.id] || []) if (d === S.day && sim.tasks[t.id].member === m.id) items.push([t, h]);
      const w = plan.sc && plan.sc.people[m.id] && plan.sc.people[m.id][S.day];
      lines.push(m.name + ': ' + (m.away ? 'dropped out' : items.length ? items.map(([t, h]) => t.title + ' (' + Math.round(h * 10) / 10 + ' h)').join(', ') : 'free'));
      return `<div class="todo" style="--mc:${colorOf(m.id)}"><b>${esc(m.name)}</b>${w ? ` <span class="dim" style="font-size:12px">· ${W_WORD[w.weather]}</span>` : ''}${m.away ? '<p class="muted">dropped out</p>' : items.length ? '<ul>' + items.map(([t, h]) => `<li>${esc(t.title)} <span class="dim">${Math.round(h * 10) / 10} h</span></li>`).join('') + '</ul>' : '<p class="muted">Free day</p>'}</div>`;
    }).join('');
    $('today').dataset.text = 'Plan for ' + FL.addDays(S.start, S.day) + '\n' + lines.join('\n');
  }

  let timer = null;
  function changed(rerender) {
    userChange = true;
    save();
    if (rerender) { renderTeam(); renderTasks(); }
    $('busy').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { replan(); $('busy').hidden = true; }, 220);
  }

  // ---------- toast ----------
  let toastT = null, undoFn = null;
  function toast(msg, undo) {
    const t = $('toast'); $('toast-msg').textContent = msg;
    undoFn = undo || null; $('toast-undo').hidden = !undo;
    t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { t.hidden = true; undoFn = null; }, 300); }, undo ? 7000 : 4200);
  }
  $('toast-undo').addEventListener('click', () => { const f = undoFn; undoFn = null; $('toast').hidden = true; if (f) f(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('toast').hidden = true; if (sel) { sel = null; renderPlan(); } } });

  // ---------- events: forecast ----------
  $('fc').addEventListener('click', e => {
    const b = e.target.closest('.tile[data-m]'); if (!b) return;
    const m = b.dataset.m, d = +b.dataset.d;
    sel = sel && sel.m === m && sel.d === d ? null : { m, d };
    for (const x of document.querySelectorAll('#fc .tile.sel')) x.classList.remove('sel');
    if (sel) b.classList.add('sel');
    renderStorm();
  });

  // ---------- events: team ----------
  let nameT = null;
  $('team').addEventListener('input', e => {
    const card = e.target.closest('.member'); if (!card) return;
    const m = S.members[+card.dataset.i]; const f = e.target.dataset.f;
    if (f === 'away') { m.away = e.target.checked; card.classList.toggle('away', m.away); say(m.away ? `Re-planning without ${m.name}…` : `${m.name} is back in the plan.`); }
    else if (f === 'offadd') { if (!e.target.value) return; m.off = Array.from(new Set([...(m.off || []), e.target.value])).sort(); openCards.add(m.id); changed(true); return; }
    else if (f === 'name') { m.name = e.target.value; clearTimeout(nameT); nameT = setTimeout(renderTasks, 800); }
    else if (f) m[f] = e.target.value;
    updateMemberSummary(card, m);
    changed(false);
  });
  $('team').addEventListener('click', e => {
    const emp = e.target.closest('[data-empty]');
    if (emp) { if (emp.dataset.empty === 'add-member') $('add-member').click(); else document.querySelector('[data-sample=science]').click(); return; }
    const card = e.target.closest('.member'); if (!card) return;
    const m = S.members[+card.dataset.i];
    const sk = e.target.closest('[data-skill]');
    if (sk) {
      m.skills = m.skills || {}; const k = sk.dataset.skill; const v = ((Number(m.skills[k]) || 0) + 1) % 4; m.skills[k] = v;
      sk.className = 'skill lv' + v; sk.setAttribute('aria-label', `${k}: ${LEVEL_WORD[v]}. Tap to change.`); sk.title = LEVELS[v];
      sk.querySelectorAll('i b').forEach((b, n) => b.classList.toggle('on', n < v));
      updateMemberSummary(card, m); changed(false); return;
    }
    const un = e.target.closest('[data-unoff]');
    if (un) { m.off = (m.off || []).filter(d => d !== un.dataset.unoff); openCards.add(m.id); changed(true); return; }
    if (e.target.dataset.del === undefined) return;
    const idx = +e.target.dataset.del;
    const gone = S.members.splice(idx, 1)[0];
    const locks = S.tasks.filter(t => t.lock === gone.id).map(t => t.id);
    S.tasks.forEach(t => { if (t.lock === gone.id) t.lock = ''; });
    changed(true);
    toast(`Removed ${gone.name || 'a teammate'}.`, () => { S.members.splice(idx, 0, gone); S.tasks.forEach(t => { if (locks.includes(t.id)) t.lock = gone.id; }); changed(true); });
  });
  const trackOpen = e => { const c = e.target.closest && e.target.closest('details[data-id]'); if (c) { if (c.open) openCards.add(c.dataset.id); else openCards.delete(c.dataset.id); } };
  $('team').addEventListener('toggle', trackOpen, true);
  $('add-member').addEventListener('click', () => {
    if (S.members.length >= 8) { say('Crewcast plans for up to 8 people.'); return; }
    const id = newId('m');
    S.members.push({ id, name: 'Teammate ' + (S.members.length + 1), weekday: 1.5, weekend: 3, skills: {} });
    openCards.add(id); S.sample = ''; changed(true);
    setTimeout(() => { const el = $('m-name-' + id); if (el) { el.focus(); el.select(); } }, 0);
  });

  // ---------- events: tasks ----------
  $('tasks').addEventListener('input', e => {
    const card = e.target.closest('.task'); if (!card) return;
    const t = S.tasks[+card.dataset.i]; const f = e.target.dataset.f;
    if (f === 'after') t.after = e.target.value ? [e.target.value] : [];
    else if (f === 'due') { if (e.target.value) t.due = e.target.value; }
    else if (f) t[f] = e.target.value;
    changed(false);
  });
  $('tasks').addEventListener('click', e => {
    const emp = e.target.closest('[data-empty]');
    if (emp) { if (emp.dataset.empty === 'add-task') $('add-task').click(); else { setTab('project'); $('parse-text').focus(); } return; }
    const d = e.target.dataset.del; if (d === undefined) return;
    const idx = +d;
    const gone = S.tasks.splice(idx, 1)[0];
    const deps = S.tasks.filter(t => (t.after || []).includes(gone.id)).map(t => t.id);
    S.tasks.forEach(t => { t.after = (t.after || []).filter(x => x !== gone.id); });
    changed(true);
    toast(`Removed "${gone.title}".`, () => { S.tasks.splice(idx, 0, gone); S.tasks.forEach(t => { if (deps.includes(t.id)) t.after = [gone.id]; }); changed(true); });
  });
  $('tasks').addEventListener('toggle', trackOpen, true);
  $('add-task').addEventListener('click', () => {
    if (S.tasks.length >= 40) { say('Crewcast plans up to 40 tasks.'); return; }
    const id = newId('t');
    S.tasks.push({ id, title: 'New task', skill: 'research', hours: 2, due: S.deadline || FL.addDays(S.start, 7), after: [] });
    openCards.add(id); changed(true);
    setTimeout(() => { const el = $('t-title-' + id); if (el) { el.focus(); el.select(); } }, 0);
  });

  // ---------- events: project ----------
  for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => setTab(b.dataset.tab));
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => setView(b.dataset.view));
  $('p-name').addEventListener('input', e => { S.project = e.target.value; save(); renderHero(); });
  $('p-start').addEventListener('change', e => { if (e.target.value) { S.start = e.target.value; changed(false); } });
  $('p-deadline').addEventListener('change', e => { if (e.target.value) { S.deadline = e.target.value; save(); } });
  $('p-factor').addEventListener('input', e => { S.factor = +e.target.value; $('p-factor-out').textContent = '×' + S.factor.toFixed(1); changed(false); });
  $('day-prev').addEventListener('click', () => { S.day--; renderToday(); save(); });
  $('day-next').addEventListener('click', () => { S.day++; renderToday(); save(); });

  function applyTasks(list, how) {
    S.tasks = list.slice(0, 40); S.sample = '';
    S.tasks.forEach(t => { if (S.deadline && t.due > S.deadline) t.due = S.deadline; if (t.due < S.start) t.due = S.start; });
    changed(true); setTab('tasks'); say(how);
  }
  function fromTemplate(tpl) {
    const span = Math.max(1, FL.daysBetween(S.start, S.deadline || FL.addDays(S.start, 10)));
    const ids = tpl.tasks.map(() => newId('t'));
    return tpl.tasks.map((r, i) => ({ id: ids[i], title: r[0], skill: r[1], hours: r[2], due: FL.addDays(S.start, Math.max(1, Math.round(r[3] * span))), after: (r[4] || []).slice(0, 1).map(j => ids[j]) }));
  }
  function keywordTemplate(text) {
    const w = text.toLowerCase(); let best = TPL[0], score = -1;
    for (const t of TPL) { const s = t.words.filter(x => w.includes(x)).length; if (s > score) { score = s; best = t; } }
    return best;
  }
  $('use-tpl').addEventListener('click', () => { const tpl = TPL.find(t => t.key === $('p-tpl').value) || TPL[0]; applyTasks(fromTemplate(tpl), 'Loaded the "' + tpl.name + '" task list. Change hours and dates to fit.'); });
  $('ai-go').addEventListener('click', () => {
    const text = $('ai-text').value.trim();
    if (text.length < 10) { say('Write a sentence or two about the project first.'); return; }
    const tpl = keywordTemplate(text);
    applyTasks(fromTemplate(tpl), 'That sounds like a "' + tpl.name + '". Here is a starting task list; edit it to fit.');
  });
  $('parse-go').addEventListener('click', () => {
    const list = FL.parseTaskText($('parse-text').value, S.start, S.deadline);
    if (!list.length) { say('Paste one task per line first.'); return; }
    const guessed = list.filter(t => t.guessed.hours || t.guessed.due).length;
    applyTasks(list.map(t => ({ id: newId('t'), title: t.title, skill: t.skill, hours: t.hours, due: t.due, after: [] })), `Read ${list.length} tasks from your list${guessed ? `; ${guessed} had no hours or date, so I guessed. Check them.` : '.'}`);
  });
  for (const b of document.querySelectorAll('[data-sample]')) b.addEventListener('click', () => {
    S = fresh(b.dataset.sample); plan = null; sel = null; openCards.clear(); renderProject(); changed(true); setTab('team'); setView('forecast');
    say('Loaded the ' + b.firstChild.textContent.toLowerCase() + ' crew. All names are made up.');
  });
  $('clear').addEventListener('click', () => {
    const b = $('clear');
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to clear'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Start empty'; }, 3000); return; }
    S = { project: '', start: today(), deadline: FL.addDays(today(), 10), factor: 1.3, tab: 'team', view: 'forecast', day: 0, members: [], tasks: [], sample: '' };
    plan = null; sel = null; openCards.clear(); renderProject(); changed(true); setTab('team'); b.dataset.sure = ''; b.textContent = 'Start empty';
  });

  async function copyText(text, btn, label) {
    $('copy-out').value = text; $('copy-box').hidden = false;
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = label; }, 2000); }
    catch (e) { $('copy-out').focus(); $('copy-out').select(); say('Select the text below and copy it.'); }
  }
  $('copy').addEventListener('click', e => { if (plan) copyText(FL.planText(plan.st, plan.assign, plan.sim), e.target, 'Copy plan for the group chat'); });
  $('copy-today').addEventListener('click', e => copyText($('today').dataset.text || '', e.target, "Copy this day's list"));
  $('coach-go').addEventListener('click', () => { if (plan) $('coach-out').textContent = coachMessage(); });
  function coachMessage() {
    const { sim, risk, sc } = plan;
    const firsts = S.members.filter(m => !m.away).map(m => { const t = FL.orderTasks(plan.st.tasks).find(x => sim.tasks[x.id] && sim.tasks[x.id].member === m.id); return t ? `${m.name}: start "${t.title}".` : `${m.name}: you're free, so help whoever is busiest.`; });
    const storm = sc ? S.members.map(m => ({ m, d: sc.people[m.id].find(x => x.weather === 'storm') })).find(x => x.d) : null;
    return `Hi crew! Here's our fair split for ${S.project || 'the project'}. ${firsts.join(' ')}${storm ? ` Storm warning: ${storm.m.name} looks overloaded around ${fmtDay(storm.d.day)}, so let's help early.` : ' The forecast is clear.'} If your week changes, say so and we'll re-plan.`;
  }
  $('export').addEventListener('click', () => {
    const { tab, view, day, ...data } = S;
    const blob = new Blob([JSON.stringify({ crewcast: 1, ...data }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'crewcast-project.json';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    say('Saved crewcast-project.json. Share it so the whole crew sees the same plan.');
  });
  $('import-file').addEventListener('change', async e => { const f = e.target.files[0]; if (f && f.size < 500000) importText(await f.text()); e.target.value = ''; });
  function cleanState(d) {
    if (!d || !Array.isArray(d.members) || !Array.isArray(d.tasks)) throw new Error('shape');
    const okDate = x => /^\d{4}-\d{2}-\d{2}$/.test(x);
    return {
      project: String(d.project || '').slice(0, 80), start: okDate(d.start) ? d.start : today(), deadline: okDate(d.deadline) ? d.deadline : FL.addDays(today(), 10), factor: Math.min(2, Math.max(1, Number(d.factor) || 1.3)),
      members: d.members.slice(0, 8).map(m => ({ id: String(m.id || newId('m')).slice(0, 40), name: String(m.name || 'Teammate').slice(0, 30), weekday: Number(m.weekday) || 0, weekend: Number(m.weekend) || 0, skills: Object.fromEntries(SKILLS.map(k => [k, Math.min(3, Math.max(0, Number((m.skills || {})[k]) || 0))])), learn: SKILLS.includes(m.learn) ? m.learn : '', away: !!m.away, off: (Array.isArray(m.off) ? m.off : []).filter(okDate).slice(0, 60) })),
      tasks: d.tasks.slice(0, 40).map(t => ({ id: String(t.id || newId('t')).slice(0, 40), title: String(t.title || 'Task').slice(0, 60), skill: SKILLS.includes(t.skill) ? t.skill : 'research', hours: Math.min(80, Math.max(0, Number(t.hours) || 1)), done: Math.max(0, Number(t.done) || 0), due: okDate(t.due) ? t.due : FL.addDays(today(), 7), after: (Array.isArray(t.after) ? t.after : []).map(String).slice(0, 1), lock: t.lock ? String(t.lock) : '' })),
    };
  }
  function importText(text) {
    try {
      S = { ...cleanState(JSON.parse(text)), tab: 'team', view: 'forecast', day: 0, sample: '' };
      plan = null; sel = null; openCards.clear(); renderProject(); changed(true); setTab('team'); say('Opened the project file.');
    } catch (e) { say('That is not a Crewcast project file.'); }
  }

  // ---------- shared teams (sync.js signs in and talks to the server) ----------
  window.CrewcastApp = {
    data() { return JSON.parse(JSON.stringify({ project: S.project || '', start: S.start, deadline: S.deadline, factor: S.factor, members: S.members, tasks: S.tasks })); },
    apply(state, who) {
      remoteApplying = true;
      try {
        S = { ...cleanState(state), tab: S.tab || 'team', view: S.view || 'forecast', day: S.day || 0, sample: '' };
        plan = null; sel = null; renderProject(); renderTeam(); renderTasks(); setTab(S.tab); save(); replan();
        if (who) toast(`${who} updated the plan.`);
      } catch (e) { /* a bad shared plan never replaces a good local one */ } finally { remoteApplying = false; }
    },
    say,
  };

  // ---------- benchmark ----------
  $('bench-go').addEventListener('click', () => {
    const btn = $('bench-go'); btn.disabled = true;
    const N = 150, r = FL.rng(2026), tot = { skill: [0, 0, 0, 0], vol: [0, 0, 0, 0], fair: [0, 0, 0, 0] };
    let n = 0;
    const step = () => {
      const end = Math.min(N, n + 5);
      for (; n < end; n++) {
        const p = FL.randomProject(r, '2026-12-21');
        const vol = {}; p.tasks.forEach((t, i) => { vol[t.id] = p.members[Math.min(i % p.members.length, Math.floor(r() * p.members.length))].id; });
        for (const [k, a] of [['skill', FL.skillOnly(p)], ['vol', vol], ['fair', FL.optimize(p, { maxRounds: 30 }).assign]]) { const e = FL.evalPlan(p, a); tot[k][0] += e.score; tot[k][1] += e.late > 0 ? 1 : 0; tot[k][2] += e.over; tot[k][3] += FL.stormcast(p, a, 30, 7).stormDays; }
      }
      btn.textContent = `Testing… ${n} of ${N} teams`;
      const rows = [['Best person for each task', 'skill'], ['Whoever volunteers first', 'vol'], ['Crewcast', 'fair']];
      const block = (title, idx, fmt, max) => `<h4>${title}</h4>` + rows.map(([l, k]) => { const v = tot[k][idx] / n; return `<div class="load"><div class="lname">${l}</div><div class="bar"><span class="fill ${k === 'fair' ? 'cy' : 'gray'}" style="width:${Math.min(100, 100 * v / max)}%"></span></div><div class="lval"><b>${fmt(v)}</b></div></div>`; }).join('');
      $('bench').innerHTML = block('Fairness score (higher is better)', 0, v => String(Math.round(v)), 100) + block('Projects with a late task (lower is better)', 1, v => Math.round(v * 100) + '%', 1) + block('Overloaded people per team (lower is better)', 2, v => v.toFixed(2), 1) + block('Storm days per team (lower is better)', 3, v => v.toFixed(1), Math.max(1, ...['skill', 'vol', 'fair'].map(k => tot[k][3] / n)));
      if (n < N) setTimeout(step, 0); else { btn.disabled = false; btn.textContent = 'Run it again'; }
    };
    step();
  });

  // ---------- night sky ----------
  const sky = { storms: 0 };
  (function startSky() {
    const cv = $('sky'); if (!cv || !cv.getContext) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    let w = 0, h = 0, dpr = Math.min(2, window.devicePixelRatio || 1), stars = [], clouds = [], drops = [], flash = 0, running = true;
    function size() {
      const r = cv.getBoundingClientRect(); w = r.width; h = r.height; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round(w * h / 5000) }, () => ({ x: Math.random() * w, y: Math.random() * h * 0.8, r: Math.random() * 1.2 + 0.2, p: Math.random() * 6.28 }));
      clouds = Array.from({ length: 6 }, (_, i) => ({ x: Math.random() * w, y: h * (0.08 + 0.12 * i), s: 80 + Math.random() * 140, v: 0.08 + Math.random() * 0.15 }));
    }
    function cloud(x, y, s, a) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, s);
      g.addColorStop(0, `rgba(148,163,255,${a})`); g.addColorStop(1, 'rgba(148,163,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, s * 1.8, s * 0.6, 0, 0, 6.283); ctx.fill();
    }
    function frame(t) {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) { const a = 0.35 + 0.35 * Math.sin(t / 900 + s.p); ctx.fillStyle = `rgba(226,232,255,${a})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill(); }
      for (const c of clouds) { c.x += c.v; if (c.x - c.s * 2 > w) c.x = -c.s * 2; cloud(c.x, c.y, c.s, 0.06 + Math.min(0.08, sky.storms * 0.02)); }
      const want = Math.min(140, sky.storms * 30);
      while (drops.length < want) drops.push({ x: Math.random() * w, y: Math.random() * -h, v: 4 + Math.random() * 4 });
      if (drops.length > want) drops.length = want;
      ctx.strokeStyle = 'rgba(147,197,253,.35)'; ctx.lineWidth = 1;
      for (const d of drops) { d.y += d.v; d.x -= d.v * 0.15; if (d.y > h) { d.y = -10; d.x = Math.random() * w * 1.1; } ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 2, d.y - 10); ctx.stroke(); }
      if (sky.storms && Math.random() < 0.004) flash = 1;
      if (flash > 0) { ctx.fillStyle = `rgba(196,181,253,${flash * 0.12})`; ctx.fillRect(0, 0, w, h); flash -= 0.05; }
      requestAnimationFrame(frame);
    }
    size();
    window.addEventListener('resize', () => { size(); });
    if (reduced()) { frame(0); running = false; return; }
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { for (const e of es) { const was = running; running = e.isIntersecting; if (running && !was) requestAnimationFrame(frame); } }).observe(cv);
    requestAnimationFrame(frame);
  })();

  // ---------- phone pill ----------
  $('pill').addEventListener('click', () => { const b = $('board'); if (b.scrollIntoView) b.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { for (const en of es) $('pill').classList.toggle('show', !en.isIntersecting && window.scrollY > 400); }, { threshold: 0.02 }).observe($('board'));
  }

  // ---------- start ----------
  renderProject(); renderTeam(); renderTasks(); setTab(S.tab || 'team'); setView(S.view || 'forecast'); replan();
}
