/* Crewcast page logic. The planning and forecasting maths lives in engine.js. */
{
  const FL = self.Crewcast;
  const TPL = self.CREWCAST_TEMPLATES || [];
  const SKILLS = FL.SKILLS;
  const LEVELS = ['None', 'Learning', 'Good', 'Strong'];
  const LEVEL_WORD = ['none', 'learning', 'good', 'strong'];
  const COLORS = ['#3b7dd8', '#e9a31c', '#2f9a6a', '#9a63d1', '#1ea2b4', '#e0559a', '#8aa12a', '#b8743a'];
  const KEY = 'crewcast-v1';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => FL.ymd(new Date());
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let uid = 1;
  const newId = p => p + Date.now().toString(36) + (uid++);
  const MODE_INFO = {
    balanced: ['Balanced', 'Weighs skill fit, deadlines and an even split together. The best start for most crews.'],
    even: ['Even load', 'Shares the hours as evenly as it can, even if people stretch beyond their strongest skills.'],
    experts: ['Experts first', 'Gives each task to whoever is strongest at it, as long as nothing ends up late.'],
    grow: ['Grow skills', 'Hands people tasks in the skill they want to learn whenever there is time to learn it.'],
  };
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const modeOf = () => (MODE_INFO[S.mode] ? S.mode : 'balanced');
  const fmtH = v => (Math.round(Number(v) * 10) / 10) + ' h';
  const pctOf = (v, min, max) => (max > min ? Math.round((Math.min(max, Math.max(min, v)) - min) / (max - min) * 100) : 0) + '%';
  const paceWord = v => v < 0.95 ? 'slower than estimates' : v > 1.05 ? 'faster than estimates' : 'about as estimated';
  const paceOut = v => `${Number(v).toFixed(1)}×<small>${paceWord(v)}</small>`;
  const statusOf = t => { const h = Number(t.hours) || 0, d = Number(t.done) || 0; return h > 0 && d >= h ? 'done' : d > 0 ? 'doing' : 'todo'; };
  const donePct = t => { const h = Number(t.hours) || 0; return h > 0 ? Math.round(Math.min(1, (Number(t.done) || 0) / h) * 100) : 0; };
  const doneOut = t => `${donePct(t)}%<small>${fmtH(Math.min(Number(t.done) || 0, Number(t.hours) || 0))} of ${fmtH(t.hours)}</small>`;
  // A labelled range slider with a live value. "out" is built from numbers only.
  function slider(o) {
    const v = Number(o.val) || 0;
    return `<label class="sl" for="${o.id}"><span class="sl-top">${esc(o.label)}<output id="${o.id}-out">${o.out}</output></span><input type="range" class="range${o.cls ? ' ' + o.cls : ''}" id="${o.id}" data-f="${o.f}" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}" aria-valuetext="${esc(String(o.out).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())}" style="--p:${pctOf(v, o.min, o.max)}">${o.ends ? `<span class="sl-ends" aria-hidden="true"><span>${esc(o.ends[0])}</span><span>${esc(o.ends[1])}</span></span>` : ''}</label>`;
  }
  function syncSlider(el, out) {
    el.style.setProperty('--p', pctOf(Number(el.value), Number(el.min), Number(el.max)));
    const o = document.getElementById(el.id + '-out'); if (o && out !== undefined) o.innerHTML = out;
    if (o) el.setAttribute('aria-valuetext', o.textContent);
  }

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
          { id: 't2', title: 'Code the buzzer alarm', skill: 'coding', hours: 7, due: D(7), after: ['t1'] },
          { id: 't3', title: 'Build the tank model', skill: 'building', hours: 9, due: D(8), after: [] },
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
  let remoteApplying = false, clearing = false;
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
    const cloud = (cls, y = 0) => `<g class="cloudf"><path class="wi-cloud${cls}" d="M14 ${34 + y}a8 8 0 0 1 1.2-15.9A11 11 0 0 1 36 21.5 6.5 6.5 0 0 1 35.5 ${34 + y}z"/></g>`;
    if (w === 'sun') return `<svg viewBox="0 0 48 48" aria-hidden="true"><g class="sunr">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect class="wi-ray" x="22.6" y="3.5" width="2.8" height="7" rx="1.4" transform="rotate(${a} 24 24)"/>`).join('')}</g><circle class="wi-core" cx="24" cy="24" r="9"/></svg>`;
    if (w === 'cloud') return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="wi-core" cx="31" cy="17" r="7"/>${cloud('', 2)}</svg>`;
    if (w === 'rain') return `<svg viewBox="0 0 48 48" aria-hidden="true">${cloud(' r', -4)}<g>${[16, 24, 32].map(x => `<rect class="drop wi-drop" x="${x}" y="33" width="2.6" height="6.5" rx="1.3"/>`).join('')}</g></svg>`;
    if (w === 'storm') return `<svg viewBox="0 0 48 48" aria-hidden="true">${cloud(' d', -4)}<path class="bolt wi-bolt" d="M25 27l-5 9h5l-2 8 8-11h-5l3-6z"/></svg>`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path class="wi-moon" d="M30 12a12 12 0 1 0 6 20 10 10 0 0 1-6-20z"/></svg>`;
  }


  // ---------- editors ----------
  function memberSummary(m) {
    const top = SKILLS.filter(k => (Number((m.skills || {})[k]) || 0) >= 2).sort((a, b) => (m.skills[b] || 0) - (m.skills[a] || 0)).slice(0, 3);
    const pace = Number(m.pace) || 1;
    const dows = (m.offDow || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => DOW[d]);
    return `${m.weekday} h school days · ${m.weekend} h weekends${Math.abs(pace - 1) > 0.04 ? ' · ' + pace.toFixed(1) + '× pace' : ''}${top.length ? ' · ' + top.join(', ') : ''}${dows.length ? ' · busy every ' + dows.join(', ') : ''}${(m.off || []).length ? ' · ' + m.off.length + ' busy day' + (m.off.length > 1 ? 's' : '') : ''}`;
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
          <label>Name<input id="m-name-${m.id}" data-f="name" value="${esc(m.name)}" maxlength="30" autocomplete="off"></label>
          <div class="sliders">
            ${slider({ id: 'm-wd-' + m.id, f: 'weekday', label: 'Free on a school day', min: 0, max: Math.max(8, Number(m.weekday) || 0), step: 0.5, val: m.weekday, out: fmtH(Number(m.weekday) || 0) })}
            ${slider({ id: 'm-we-' + m.id, f: 'weekend', label: 'Free on a weekend day', min: 0, max: Math.max(12, Number(m.weekend) || 0), step: 0.5, val: m.weekend, out: fmtH(Number(m.weekend) || 0) })}
          </div>
          ${slider({ id: 'm-pace-' + m.id, f: 'pace', label: 'Pace', min: 0.5, max: 1.5, step: 0.1, val: Number(m.pace) || 1, out: paceOut(Number(m.pace) || 1), cls: 'violet', ends: ['Takes longer than planned', 'Works faster'] })}
          <div><span class="lab">Busy every week</span><div class="seg small dows" role="group" aria-label="Days ${esc(m.name)} is busy every week">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" data-dow="${d}" aria-pressed="${(m.offDow || []).includes(d)}" aria-label="${DOW[d]}">${DOW[d].slice(0, 2)}</button>`).join('')}</div></div>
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
    const st = statusOf(t);
    return `${st === 'done' ? 'done · ' : ''}${t.skill} · ${t.hours} h · due ${fmtDate(t.due)}${o ? ' · ' + nameOf(o) : ''}${t.lock ? ' (fixed)' : ''}${st === 'doing' ? ' · ' + donePct(t) + '% done' : ''}`;
  }
  function renderTasks() {
    $('n-tasks').textContent = S.tasks.length;
    if (!S.tasks.length) {
      renderTaskFilter();
      $('tasks').innerHTML = `<div class="empty"><b>No tasks yet.</b><p>Paste your to-do list, start from a template, or add tasks one by one.</p><div class="actions"><button type="button" data-empty="add-task">Add a task</button><button type="button" class="ghost" data-empty="paste">Paste a list</button></div></div>`;
      return;
    }
    const opts = (cur, self) => '<option value="">nothing</option>' + S.tasks.filter(t => t.id !== self).map(t => `<option value="${esc(t.id)}"${cur === t.id ? ' selected' : ''}>${esc(t.title.slice(0, 32))}</option>`).join('');
    const who = cur => '<option value="">Let Crewcast choose</option>' + S.members.map(m => `<option value="${esc(m.id)}"${cur === m.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('');
    $('tasks').innerHTML = S.tasks.map((t, i) => { const o = plan && plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member; return `
      <details class="card task${statusOf(t) === 'done' ? ' done' : ''}" data-i="${i}" data-id="${esc(t.id)}" style="--mc:${o ? colorOf(o) : 'rgba(255,255,255,.2)'};--done:${donePct(t)}%"${openCards.has(t.id) ? ' open' : ''}>
        <summary><span class="av" aria-hidden="true"></span><span class="sname">${esc(t.title || 'Untitled task')}</span><span class="ssub">${esc(taskSub(t))}</span><span class="chev" aria-hidden="true"></span></summary>
        <div class="body">
          <label>Task<input id="t-title-${t.id}" data-f="title" value="${esc(t.title)}" maxlength="60" autocomplete="off"></label>
          <div class="row">
            <label class="grow">Skill<select id="t-skill-${t.id}" data-f="skill">${SKILLS.map(k => `<option value="${k}"${k === t.skill ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
            <label class="grow">Due<input id="t-due-${t.id}" data-f="due" type="date" value="${esc(t.due)}"></label>
          </div>
          <div class="sliders">
            ${slider({ id: 't-h-' + t.id, f: 'hours', label: 'Estimate', min: 0.5, max: Math.max(24, Number(t.hours) || 0), step: 0.5, val: t.hours, out: fmtH(Number(t.hours) || 0) })}
            ${slider({ id: 't-done-' + t.id, f: 'done', label: 'Progress', min: 0, max: Math.max(0.5, Number(t.hours) || 0), step: 0.5, val: Math.min(Number(t.done) || 0, Number(t.hours) || 0), out: doneOut(t), cls: 'green' })}
          </div>
          <div class="row" style="align-items:center"><span class="lab" style="margin:0">Status</span><div class="seg small" role="radiogroup" aria-label="Status of ${esc(t.title)}">${[['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']].map(([k, l]) => `<button type="button" role="radio" data-status="${k}" aria-checked="${statusOf(t) === k}">${l}</button>`).join('')}</div></div>
          <div class="row">
            <label class="grow">Starts after<select id="t-after-${t.id}" data-f="after">${opts((t.after || [])[0], t.id)}</select></label>
            <label class="grow">Who<select id="t-lock-${t.id}" data-f="lock">${who(t.lock)}</select></label>
          </div>
          <div class="row end">
            <button class="ghost" data-split="${i}" type="button" title="Two halves can go to two people">Split in two</button>
            <button class="ghost danger" data-del="${i}" type="button">Remove</button>
          </div>
        </div>
      </details>`; }).join('');
    renderTaskFilter();
  }
  let taskFilter = 'all';
  function renderTaskFilter() {
    const box = $('tasks');
    box.classList.toggle('f-open', taskFilter === 'open'); box.classList.toggle('f-done', taskFilter === 'done');
    const nDone = S.tasks.filter(t => statusOf(t) === 'done').length;
    const counts = { all: S.tasks.length, open: S.tasks.length - nDone, done: nDone };
    $('task-filter').innerHTML = S.tasks.length ? [['all', 'All'], ['open', 'Open'], ['done', 'Done']].map(([k, l]) => `<button type="button" role="radio" data-tf="${k}" aria-checked="${taskFilter === k}">${l} <span class="ct">${counts[k]}</span></button>`).join('') : '';
    const tot = S.tasks.reduce((a, t) => a + (Number(t.hours) || 0), 0), dn = S.tasks.reduce((a, t) => a + Math.min(Number(t.done) || 0, Number(t.hours) || 0), 0);
    $('task-progress').textContent = tot > 0 ? `${fmtH(dn)} of ${fmtH(tot)} done · ${Math.round(dn / tot * 100)}%` : '';
  }
  function updateTaskSummaries() {
    for (const card of document.querySelectorAll('#tasks .task')) {
      const t = S.tasks[+card.dataset.i]; if (!t || !plan) continue;
      const o = plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member;
      card.style.setProperty('--mc', o ? colorOf(o) : 'rgba(255,255,255,.2)');
      card.style.setProperty('--done', donePct(t) + '%'); card.classList.toggle('done', statusOf(t) === 'done');
      card.querySelector('.ssub').textContent = taskSub(t);
      card.querySelector('.sname').textContent = t.title || 'Untitled task';
    }
    renderTaskFilter();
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
    syncSlider($('p-factor'));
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
  let shiftDays = 0;
  const shifted = due => { if (!shiftDays) return due; const x = FL.addDays(due, shiftDays); return x < S.start ? S.start : x; };
  // Long runs of work with no day off, from the planned sessions.
  const REST_AFTER = 8; // more than a full week straight
  function workDays(sim, id) {
    const on = new Set();
    for (const t of S.tasks) { const r = sim.tasks[t.id]; if (r && r.member === id) for (const [d, h] of sim.alloc[t.id] || []) if (h > 0.05) on.add(d); }
    return on;
  }
  function restStreaks() {
    if (!plan) return [];
    const out = [];
    for (const m of S.members) {
      if (m.away) continue;
      const on = workDays(plan.sim, m.id), days = [...on].sort((a, b) => a - b);
      let best = null, st = null, prev = null;
      for (const d of days) { if (prev === null || d !== prev + 1) st = d; prev = d; if (!best || d - st + 1 > best.len) best = { from: st, to: d, len: d - st + 1 }; }
      if (best && best.len >= REST_AFTER) out.push({ id: m.id, name: m.name, ...best });
    }
    return out;
  }
  // Try each day inside the run as a day off; keep the one that adds no late task and leaves the fewest storms.
  function giveRest(id) {
    const m = S.members.find(x => x.id === id), run = restStreaks().find(r => r.id === id); if (!m || !run) return;
    const base = plan.sim, baseLate = S.tasks.filter(t => base.tasks[t.id] && base.tasks[t.id].late > 0).length;
    let best = null;
    for (let d = run.from + 1; d < run.to; d++) {
      const date = FL.addDays(S.start, d); if ((m.off || []).includes(date)) continue;
      const was = m.off || []; m.off = [...was, date];
      const st = engineState(), opt = FL.optimize(st, { budgetMs: 250 }), sim = FL.simulate(st, opt.assign);
      m.off = was;
      const late = S.tasks.filter(t => sim.tasks[t.id] && sim.tasks[t.id].late > 0).length;
      if (late > baseLate) continue;
      const storms = FL.stormcast(st, opt.assign, 80, 13).stormDays, mid = Math.abs(d - (run.from + run.to) / 2);
      if (!best || storms < best.storms || (storms === best.storms && mid < best.mid)) best = { d, date, mid, storms };
    }
    if (!best) { toast(`No rest day fits for ${m.name} without making a task late. Try giving them fewer tasks, or moving a deadline.`); return; }
    const was = m.off || []; m.off = [...was, best.date].sort();
    const before = plan.sc ? plan.sc.stormDays : 0;
    changed(true);
    toast(`${m.name} now has ${fmtDate(best.date)} off, and their work moved around it.${best.storms > before ? ' Their other days get a little fuller.' : ''}`, () => { m.off = was; changed(true); });
  }
  function engineState() {
    return { ...S, tasks: S.tasks.map(t => ({ ...t, due: shifted(t.due), hours: Number(t.hours) || 0, done: Number(t.done) || 0, after: (t.after || []).filter(Boolean) })), members: S.members.map(m => ({ ...m, weekday: Number(m.weekday) || 0, weekend: Number(m.weekend) || 0 })) };
  }
  let quietOnce = false;
  function replan() {
    // A finished task stays with the person who finished it.
    if (plan) for (const t of S.tasks) if (!t.lock && statusOf(t) === 'done' && plan.assign[t.id] && S.members.some(m => m.id === plan.assign[t.id])) t.lock = plan.assign[t.id];
    const st = engineState();
    const t0 = performance.now();
    const opt = FL.optimize(st);
    const sim = FL.simulate(st, opt.assign);
    const ms = Math.round(performance.now() - t0);
    const t1 = performance.now();
    const ready = S.tasks.length && S.members.some(m => !m.away);
    // fewer replays for a big crew, so the page stays quick
    const size = S.tasks.length * S.members.filter(m => !m.away).length, runs = size > 900 ? 120 : size > 300 ? 200 : 300;
    const risk = ready ? FL.forecast(st, opt.assign, runs, 11) : null;
    const sc = ready ? FL.stormcast(st, opt.assign, runs, 13) : null;
    const base = FL.skillOnly(st);
    const baseSc = ready ? FL.stormcast(st, base, Math.round(runs / 2), 13) : null;
    const msRisk = Math.round(performance.now() - t1);
    prevPlan = plan;
    plan = { st, assign: opt.assign, sim, risk, sc, flags: FL.flags(st, opt.assign, sim), why: FL.explain(st, opt.assign, sim), experts: FL.expertCheck(st, opt.assign, sim), score: FL.fairnessScore(st, sim), base: { ...FL.evalPlan(st, base), storms: baseSc ? baseSc.stormDays : 0 }, ms, msRisk };
    plan.moved = prevPlan ? S.tasks.filter(t => prevPlan.assign[t.id] && plan.assign[t.id] && prevPlan.assign[t.id] !== plan.assign[t.id]).map(t => t.id) : [];
    if (sel && (!sc || !sc.people[sel.m] || !sc.people[sel.m][sel.d])) sel = null;
    renderPlan();
    updateTaskSummaries();
    if (prevPlan && userChange && quietOnce) { quietOnce = false; const ps = prevPlan.sc ? prevPlan.sc.stormDays : 0, ns = plan.sc ? plan.sc.stormDays : 0; if (ps > 0 && ns === 0) { burst(); stamp('Clear skies'); } }
    else if (prevPlan && userChange) {
      const bits = [];
      if (prevPlan.score !== plan.score) bits.push(`fairness ${prevPlan.score} → ${plan.score}`);
      const ps = prevPlan.sc ? prevPlan.sc.stormDays : 0, ns = plan.sc ? plan.sc.stormDays : 0;
      if (ps !== ns) bits.push(`storm days ${ps} → ${ns}`);
      if (plan.moved.length) bits.push(`${plan.moved.length} ${plan.moved.length === 1 ? 'task' : 'tasks'} moved`);
      if (ps > 0 && ns === 0) { burst(); stamp('Clear skies'); }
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

  let focus = '';
  function forecastGrid(sc, interactive, maxDays) {
    const H = Math.min(sc.horizon, maxDays || 99);
    const dueDays = new Set((plan ? plan.st.tasks : S.tasks).map(t => FL.daysBetween(S.start, t.due)));
    let html = '<div></div>';
    for (let d = 0; d <= H; d++) { const dt = FL.parseYmd(FL.addDays(S.start, d)); html += `<div class="dh${dueDays.has(d) ? ' due' : ''}" title="${dueDays.has(d) ? 'A deadline falls on this day' : ''}">${dt.toLocaleDateString(undefined, { weekday: 'short' })}<b>${dt.getDate()}</b></div>`; }
    for (const m of S.members) {
      if (interactive && focus && m.id !== focus) continue;
      html += `<div class="who" style="--mc:${colorOf(m.id)}"><i></i>${esc(m.name)}</div>`;
      for (let d = 0; d <= H; d++) {
        const c = sc.people[m.id][d];
        const pctS = Math.round(c.storm * 100);
        const label = `${m.name}, ${fmtDay(d)}: ${W_WORD[c.weather]}${c.weather === 'off' ? '' : `, ${pctS}% storm chance`}`;
        const isSel = sel && sel.m === m.id && sel.d === d;
        if (interactive) html += `<button type="button" class="tile ${c.weather}${isSel ? ' sel' : ''}" data-m="${esc(m.id)}" data-d="${d}" aria-label="${esc(label)}" title="${esc(label)}">${icon(c.weather)}<small>${c.weather === 'off' ? '' : pctS + '%'}</small></button>`;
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
    if (!ready && !$('pe-sky').firstChild) $('pe-sky').innerHTML = ['sun', 'cloud', 'rain', 'storm'].map(icon).join('');
    $('pe-crew').classList.toggle('done', S.members.some(m => !m.away)); $('pe-tasks').classList.toggle('done', S.tasks.length > 0);
    const late = S.tasks.filter(t => sim.tasks[t.id] && sim.tasks[t.id].late > 0).length;
    animateScore(prevPlan ? prevPlan.score : NaN, plan.score);
    $('pill-score').textContent = plan.score;
    $('pill-storms').textContent = sc ? sc.stormDays : 0; $('pill-sw').textContent = sc && sc.stormDays === 1 ? 'storm' : 'storms';
    $('k-storms').textContent = sc ? sc.stormDays : 0;
    $('k-odds').textContent = risk ? Math.round(risk.project * 100) + '%' : '–';
    $('k-late').textContent = late;
    $('score-note').textContent = !ready ? 'Add your crew and tasks to see the forecast.' : sc.stormDays === 0 && plan.score >= 85 ? 'Fair split, clear skies ahead.' : sc.stormDays === 0 ? 'No storms, but the work is not shared evenly.' : `Fair split, with ${sc.stormDays} storm ${sc.stormDays === 1 ? 'day' : 'days'} to clear.`;
    $('compare').textContent = ready ? `Giving each task to whoever is best at it would score ${plan.base.score}, with ${plan.base.storms} storm ${plan.base.storms === 1 ? 'day' : 'days'} and ${plan.base.late} late ${plan.base.late === 1 ? 'task' : 'tasks'}.` : '';

    renderForecast();
    renderModes();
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
    if (ready) for (const r of restStreaks()) fl.push({ level: 'warn', text: `${r.name} works ${r.len} days in a row, ${fmtDay(r.from)} to ${fmtDay(r.to)}, with no day off. A rest day keeps people going.`, act: `<button type="button" class="ghost small" data-rest="${esc(r.id)}">Give ${esc(r.name)} a rest day</button>` });
    const nx = plan.experts ? Object.keys(plan.experts).length : 0;
    if (nx) fl.push({ level: 'info', text: `${nx === 1 ? 'One task is' : nx + ' tasks are'} not with the strongest person for the skill. "Who does what" says why, and lets you change it.` });
    if (risk) {
      const risky = S.tasks.filter(t => { const p = risk.tasks[t.id], r = sim.tasks[t.id]; return p < 0.6 && r && r.late === 0 && Number.isFinite(r.finish); }).sort((a, b) => risk.tasks[a.id] - risk.tasks[b.id]);
      if (risky.length) fl.push({ level: 'warn', text: `${risky.length === 1 ? 'One task fits' : risky.length + ' tasks fit'} on paper but often ${risky.length === 1 ? 'runs' : 'run'} late: ${risky.map(t => `"${t.title}" (${Math.round(risk.tasks[t.id] * 100)}% on time)`).join(', ')}. Start ${risky.length === 1 ? 'it' : 'these'} first.` });
    }
    $('flags').innerHTML = fl.length ? fl.map(f => `<li class="${f.level}">${esc(f.text)}${f.act ? `<span class="fact">${f.act}</span>` : ''}</li>`).join('') : (ready ? '<li>Clear skies: nobody is overloaded and every task finishes on time, even with the safety buffer.</li>' : '');

    // loads
    $('loads').innerHTML = S.members.map(m => {
      const r = sim.members[m.id];
      if (m.away) return `<div class="load" style="--mc:${colorOf(m.id)}"><div class="lname"><i></i>${esc(m.name)}</div><div class="bar"><span class="fill off" style="width:100%"></span></div><div class="lval">dropped out</div></div>`;
      const p = pct(r.util), cls = p > 100 ? 'bad' : p > 85 ? 'warn' : '';
      const mine = FL.orderTasks(st.tasks).filter(t => sim.tasks[t.id] && sim.tasks[t.id].member === m.id && (Number(t.hours) || 0) > (Number(t.done) || 0));
      const chips = mine.map(t => `<button type="button" class="tchip${t.lock ? ' locked' : ''}" data-drag="${esc(t.id)}" aria-haspopup="true" title="Drag to someone else, or tap to choose who does it">${t.lock ? '<span class="pinm" aria-hidden="true">●</span>' : ''}${esc(t.title)}<em>${esc(fmtH(Math.max(0, (Number(t.hours) || 0) - (Number(t.done) || 0))))}</em></button>`).join('');
      return `<div class="load" data-drop="${esc(m.id)}" style="--mc:${colorOf(m.id)}"><div class="lname"><i></i>${esc(m.name)}</div><div class="bar" role="img" aria-label="${esc(m.name)} ${p}% loaded"><span class="fill ${cls}" style="width:${Math.min(p, 100)}%"></span></div><div class="lval">${r.hours} of ${r.capacity} h · <b>${p > 998 ? '∞' : p}%</b></div><div class="ltasks">${chips || '<span class="dim">No tasks right now. Drop one here.</span>'}</div></div>`;
    }).join('');

    // table
    $('assign').innerHTML = FL.orderTasks(st.tasks).map(t => {
      const r = sim.tasks[t.id];
      const fin = r && Number.isFinite(r.finish) ? FL.addDays(S.start, r.finish) : null;
      const bad = !r || !r.member || !fin || r.late > 0;
      const odds = risk ? Math.round(risk.tasks[t.id] * 100) : null;
      return `<tr class="${bad ? 'bad' : ''}${plan.moved.includes(t.id) ? ' moved' : ''}"><td>${esc(t.title)}</td><td><b style="color:${r && r.member ? colorOf(r.member) : 'inherit'}">${esc(r && r.member ? nameOf(r.member) : 'nobody')}</b>${t.lock ? '<span class="pin">fixed</span>' : ''}</td><td>${esc(r ? r.hours : 0)} h</td><td>${fin ? 'by ' + esc(fmtDate(fin)) : 'cannot finish'}<br><span class="dim">due ${esc(fmtDate(t.due))}</span></td><td>${odds === null ? '' : `<span class="odds ${odds >= 80 ? 'ok' : odds >= 50 ? 'warn' : 'bad'}">${odds}%</span>`}</td><td class="why">${esc(plan.why[t.id] || '')}${plan.experts && plan.experts[t.id] ? `<span class="xnot">Not ${esc(plan.experts[t.id].expertName)}? See why above.</span>` : ''}</td></tr>`;
    }).join('');
    $('plan-time').textContent = ready ? `Planned ${S.tasks.length} tasks for ${S.members.filter(m => !m.away).length} people in ${plan.ms} ms, then ran ${sc.runs + risk.runs} replays in ${plan.msRisk} ms, on this device.` : '';
    renderTimeline(); renderToday(); renderBurn(); renderDaily(); renderExperts(); renderCalView();
    if (window.CrewcastModes) window.CrewcastModes.render();
  }

  // Work left after each day, against a straight line to the last deadline.
  function renderBurn() {
    const { sim, st } = plan, box = $('burn');
    const total = st.tasks.reduce((a, t) => a + ((sim.tasks[t.id] && Number.isFinite(sim.tasks[t.id].hours)) ? sim.tasks[t.id].hours : 0), 0);
    if (!total) { box.innerHTML = '<p class="hint">Nothing left to do. Every task is done.</p>'; $('burn-note').textContent = ''; return; }
    let lastDue = 0, lastWork = 0; const perDay = {};
    for (const t of st.tasks) { lastDue = Math.max(lastDue, FL.daysBetween(S.start, t.due)); for (const [d, h] of sim.alloc[t.id] || []) { perDay[d] = (perDay[d] || 0) + h; lastWork = Math.max(lastWork, d); } }
    const N = Math.min(60, Math.max(lastDue, lastWork) + 1);
    const rem = [total]; let left = total;
    for (let d = 0; d < N; d++) { left -= perDay[d] || 0; rem.push(Math.max(0, left)); }
    const W = 600, H = 170, L = 34, R = 10, T = 10, B = 22;
    const x = i => L + i * (W - L - R) / N, y = v => T + (1 - v / total) * (H - T - B);
    const pts = rem.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const step = Math.max(1, Math.ceil(N / 8));
    let g = '';
    for (const v of [0, total / 2, total]) g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${Math.round(v)}h</text>`;
    for (let i = 0; i <= N; i += step) { const dt = FL.parseYmd(FL.addDays(S.start, i)); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${dt.getDate()}/${dt.getMonth() + 1}</text>`; }
    for (const d of new Set(st.tasks.map(t => FL.daysBetween(S.start, t.due)))) if (d >= 0 && d < N) g += `<line class="dl" x1="${x(d + 1)}" x2="${x(d + 1)}" y1="${T}" y2="${H - B}"/>`;
    const idealEnd = Math.min(N, lastDue + 1);
    const cross = `<g class="hair" hidden><line class="hl" y1="${T}" y2="${H - B}"/><circle class="hd" r="5"/><circle class="hi" r="4"/></g>`;
    box.innerHTML = `<svg tabindex="0" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hours of work left after each day, from ${Math.round(total)} hours down to ${Math.round(rem[rem.length - 1])}"><defs><linearGradient id="g-burn" x1="0" x2="1"><stop offset="0" style="stop-color:var(--acc)"/><stop offset="1" style="stop-color:var(--acc)"/></linearGradient><linearGradient id="g-burna" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--acc);stop-opacity:.18"/><stop offset="1" style="stop-color:var(--acc);stop-opacity:0"/></linearGradient></defs>${g}<polygon class="area" points="${x(0)},${y(0)} ${pts} ${x(N)},${y(0)}"/><polyline class="ideal" points="${x(0)},${y(total)} ${x(idealEnd)},${y(0)}"/><polyline class="plan" points="${pts}"/>${cross}</svg><div class="btip" role="status" aria-live="polite" hidden></div><div class="key"><span><i></i>Planned work left</span><span><i class="dash"></i>Steady pace to the last deadline</span><span style="color:var(--bolt)">┆ deadlines</span></div>`;
    // hover or arrow keys: what is left after each day
    const ideal = i => Math.max(0, total * (1 - i / Math.max(1, idealEnd)));
    const dueOn = {}; for (const t of st.tasks) { const d = FL.daysBetween(S.start, t.due); (dueOn[d] = dueOn[d] || []).push(t.title); }
    const svg = box.querySelector('svg'), hair = svg.querySelector('.hair'), tip = box.querySelector('.btip');
    let at = -1;
    const show = i => {
      at = Math.max(0, Math.min(N, i)); hair.hidden = false; tip.hidden = false;
      const X = x(at), Y = y(rem[at]);
      hair.querySelector('.hl').setAttribute('x1', X); hair.querySelector('.hl').setAttribute('x2', X);
      for (const c of hair.querySelectorAll('circle')) { c.setAttribute('cx', X); c.setAttribute('cy', at === 0 ? y(total) : Y); }
      hair.querySelector('.hi').setAttribute('cy', y(ideal(at)));
      const when = at === 0 ? 'At the start' : `After ${fmtDay(at - 1)}`, due = at > 0 ? dueOn[at - 1] : null;
      const diff = rem[at] - ideal(at);
      tip.innerHTML = `<b>${esc(when)}</b><span>${esc(fmtH(rem[at]))} left</span><span class="dim">${Math.abs(diff) < 0.5 ? 'right on a steady pace' : diff > 0 ? fmtH(diff) + ' behind a steady pace' : fmtH(-diff) + ' ahead of a steady pace'}</span>${due ? `<span class="due">Due that day: ${esc(due.slice(0, 2).join(', '))}${due.length > 2 ? ` and ${due.length - 2} more` : ''}</span>` : ''}`;
      const rect = svg.getBoundingClientRect(), bw = box.getBoundingClientRect();
      const px = rect.width ? (X / W) * rect.width + rect.left - bw.left : 0;
      tip.style.left = Math.max(6, Math.min(bw.width - 190, px + 12)) + 'px';
    };
    const hide = () => { at = -1; hair.hidden = true; tip.hidden = true; };
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); if (!r.width) return; const vx = (e.clientX - r.left) / r.width * W; show(Math.round((vx - L) / ((W - L - R) / N))); });
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('blur', hide);
    svg.addEventListener('focus', () => { if (at < 0) show(0); });
    svg.addEventListener('keydown', e => {
      const k = { ArrowRight: 1, ArrowLeft: -1, Home: -1e9, End: 1e9 }[e.key]; if (k === undefined) return;
      e.preventDefault(); show(Math.abs(k) > 1 ? (k > 0 ? N : 0) : (at < 0 ? 0 : at + k));
    });
    const done = rem[rem.length - 1] <= 1e-6;
    let fin = 0; for (let i = 1; i < rem.length; i++) if (rem[i] <= 1e-6) { fin = i - 1; break; }
    $('burn-note').textContent = done ? `${fmtH(total)} of work, with the buffer · all done by ${fmtDay(fin)}` : `${fmtH(total)} of work · ${fmtH(rem[rem.length - 1])} cannot fit before the deadlines`;
  }
  // How full each person's free time is, one bar per day.
  function renderDaily() {
    const { sim } = plan, n = Math.max(1, Math.min(45, sim.horizon + 1));
    $('daily').innerHTML = S.members.map(m => {
      const r = sim.members[m.id] || {}, used = r.byDay || [];
      const bars = Array.from({ length: n }, (_, d) => {
        const cap = FL.capacityOn(m, S.start, d), u = used[d] || 0;
        if (m.away || (cap === 0 && u === 0)) return `<i class="off" title="${esc(fmtDay(d))}: not free"></i>`;
        const pctH = cap > 0 ? Math.min(100, u / cap * 100) : 100;
        return `<i class="${u > cap + 1e-6 ? 'over' : u === 0 ? 'zero' : ''}" style="height:${u === 0 ? 6 : Math.max(8, pctH)}%" title="${esc(fmtDay(d))}: ${fmtH(u)} of ${fmtH(cap)} free"></i>`;
      }).join('');
      return `<div class="dly" style="--mc:${colorOf(m.id)}"><div class="lname"><i></i>${esc(m.name)}</div><div class="dbars" style="--n:${n}" role="img" aria-label="${esc(m.name)}: daily load for ${n} days">${bars}</div></div>`;
    }).join('');
  }

  function renderForecast() {
    const sc = plan && plan.sc;
    if (focus && !S.members.some(m => m.id === focus)) focus = '';
    if (sc) {
      const g = forecastGrid(sc, true);
      $('fc').style.setProperty('--n', g.n); $('fc').innerHTML = g.html;
      $('fc-note').textContent = `${sc.runs} replays with realistic overruns · tap a day for details`;
      $('legend').innerHTML = ['sun', 'cloud', 'rain', 'storm'].map(w => `<span>${icon(w)}${{ sun: 'Clear: plenty of free time', cloud: 'Busy: about half full', rain: 'Tight: little slack', storm: 'Storm: likely overloaded' }[w]}</span>`).join('');
      $('focus-pills').innerHTML = [['', 'Everyone', '']].concat(S.members.map(m => [m.id, m.name || 'Unnamed', colorOf(m.id)])).map(([id, l, c]) => `<button type="button" role="radio" data-focus="${esc(id)}" aria-checked="${focus === id}"${c ? ` style="--mc:${c}"` : ''}>${c ? '<i class="dot" aria-hidden="true"></i>' : ''}${esc(l)}</button>`).join('');
      const cb = $('clear-all'); cb.hidden = !sc.stormDays; if (!clearing) { cb.disabled = false; cb.textContent = `Clear all storms (${sc.stormDays})`; }
    } else { $('fc').innerHTML = ''; $('legend').innerHTML = ''; $('fc-note').textContent = ''; $('focus-pills').innerHTML = ''; $('clear-all').hidden = true; }
    $('focus-pills').parentElement.hidden = !sc;
  }
  function renderModes() {
    const cur = modeOf();
    $('mode-pills').innerHTML = Object.entries(MODE_INFO).map(([k, [l]]) => `<button type="button" role="radio" data-mode="${k}" aria-checked="${k === cur}">${l}</button>`).join('');
    $('mode-note').textContent = MODE_INFO[cur][1];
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
    if (c.storm >= 0.2) { const sd = sel.d; setTimeout(() => { if (sel && sel.d === sd) findFix(m, sd); }, 30); }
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
      return `<div class="todo" style="--mc:${colorOf(m.id)}"><b>${esc(m.name)}</b>${w ? ` <span class="dim" style="font-size:12px">· ${W_WORD[w.weather]}</span>` : ''}${m.away ? '<p class="muted">dropped out</p>' : items.length ? '<ul class="ticks">' + items.map(([t, h]) => `<li><button type="button" class="tick" data-log="${esc(t.id)}" data-h="${Math.round(h * 10) / 10}" aria-label="Log ${Math.round(h * 10) / 10} hours of ${esc(t.title)} as done" title="Log as done"></button><span>${esc(t.title)}</span><span class="dim">${Math.round(h * 10) / 10} h</span></li>`).join('') + '</ul>' : '<p class="muted">Free day</p>'}</div>`;
    }).join('');
    $('today').dataset.text = 'Plan for ' + FL.addDays(S.start, S.day) + '\n' + lines.join('\n');
  }

  $('today').addEventListener('click', e => {
    const b = e.target.closest('[data-log]'); if (!b) return;
    const t = S.tasks.find(x => x.id === b.dataset.log); if (!t) return;
    const was = Number(t.done) || 0, h = Number(b.dataset.h) || 0;
    // the plan's hours include the safety buffer, so log the matching share of the estimate
    const add = Math.max(0.5, Math.round(h / (Number(S.factor) || 1) * 2) / 2);
    t.done = Math.min(Number(t.hours) || 0, was + add);
    b.classList.add('on'); changed(true);
    toast(`Logged ${fmtH(t.done - was)} on "${t.title}". ${statusOf(t) === 'done' ? 'That task is done.' : donePct(t) + '% done.'}`, () => { t.done = was; changed(true); });
  });
  let timer = null, softEdit = false, hardChange = false;
  function changed(rerender) {
    userChange = true;
    if (!softEdit) hardChange = true; softEdit = false;
    save();
    if (rerender) { renderTeam(); renderTasks(); }
    $('busy').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { replan(); $('busy').hidden = true; record(!hardChange); hardChange = false; afterPlan.splice(0).forEach(f => { try { f(); } catch (err) { console.error(err); } }); }, 220);
  }
  const afterPlan = [];

  // ---------- undo and redo for every change ----------
  const hist = { past: [], future: [], cur: null, t: 0, soft: false };
  const snapshot = () => JSON.stringify(window.CrewcastApp ? window.CrewcastApp.data() : {});
  // Typing and dragging a slider merge into one step; every other change is its own step.
  function record(soft) {
    const now = snapshot();
    if (now === hist.cur) return;
    const merge = soft && hist.soft && Date.now() - hist.t < 1500;
    if (hist.cur !== null && !merge) { hist.past.push(hist.cur); if (hist.past.length > 80) hist.past.shift(); }
    hist.cur = now; hist.future = []; hist.t = Date.now(); hist.soft = !!soft;
    updateHistory();
  }
  function updateHistory() { $('undo').disabled = !hist.past.length; $('redo').disabled = !hist.future.length; }
  function restore(json) {
    resetShift(); S = { ...cleanState(JSON.parse(json)), tab: S.tab || 'team', view: S.view || 'forecast', day: S.day || 0, sample: '' };
    hist.cur = json; hist.t = 0; hist.soft = false;
    sel = null; renderProject(); renderTeam(); renderTasks(); setTab(S.tab); save(); replan(); updateHistory();
  }
  function undo() { if (!hist.past.length) return; clearTimeout(timer); hist.future.push(hist.cur); restore(hist.past.pop()); say('Undid the last change.'); }
  function redo() { if (!hist.future.length) return; clearTimeout(timer); hist.past.push(hist.cur); restore(hist.future.pop()); say('Redid the change.'); }
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);

  // ---------- celebration when the last storm clears ----------
  // A rubber stamp for good news, like "Clear skies".
  function stamp(text, el) {
    if (reduced()) return;
    const r = (el || $('ring-fg').closest('.ring')).getBoundingClientRect(), st = document.createElement('div');
    st.className = 'stamp'; st.textContent = text; st.setAttribute('aria-hidden', 'true');
    st.style.left = (r.left + r.width / 2) + 'px'; st.style.top = (r.top + r.height / 2) + 'px';
    document.body.appendChild(st); setTimeout(() => st.remove(), 1700);
  }
  function burst() {
    if (reduced()) return;
    const r = $('ring-fg').closest('.ring').getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2, cols = ['#d9431e', '#f2b134', '#3b7dd8', '#2f9a6a', '#1d1b17', '#fbf8f0'];
    for (let i = 0; i < 42; i++) {
      const c = document.createElement('i'); c.className = 'confetti';
      const a = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 180;
      c.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % cols.length]};--dx:${Math.cos(a) * dist}px;--dy:${Math.sin(a) * dist + 120}px;--r:${Math.round(Math.random() * 720 - 360)}deg;animation-delay:${Math.random() * 0.12}s`;
      document.body.appendChild(c); setTimeout(() => c.remove(), 1700);
    }
  }

  // ---------- toast ----------
  let toastT = null, toastT2 = null, undoFn = null;
  function toast(msg, undo) {
    const t = $('toast'); $('toast-msg').textContent = msg;
    undoFn = undo || null; $('toast-undo').hidden = !undo;
    t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(toastT); clearTimeout(toastT2); toastT = setTimeout(() => { t.classList.remove('show'); toastT2 = setTimeout(() => { t.hidden = true; undoFn = null; }, 300); }, undo ? 7000 : 4200);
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
  const SOFT = new Set(['name', 'title', 'weekday', 'weekend', 'pace', 'hours', 'done']);
  $('team').addEventListener('input', e => {
    const card = e.target.closest('.member'); if (!card) return;
    softEdit = SOFT.has(e.target.dataset.f);
    const m = S.members[+card.dataset.i]; const f = e.target.dataset.f;
    if (f === 'away') { m.away = e.target.checked; card.classList.toggle('away', m.away); say(m.away ? `Re-planning without ${m.name}…` : `${m.name} is back in the plan.`); }
    else if (f === 'offadd') { if (!e.target.value) return; m.off = Array.from(new Set([...(m.off || []), e.target.value])).sort(); openCards.add(m.id); changed(true); return; }
    else if (f === 'name') { m.name = e.target.value; clearTimeout(nameT); nameT = setTimeout(renderTasks, 800); }
    else if (f === 'weekday' || f === 'weekend') { m[f] = Number(e.target.value); syncSlider(e.target, fmtH(m[f])); }
    else if (f === 'pace') { m.pace = Math.round(Number(e.target.value) * 10) / 10; syncSlider(e.target, paceOut(m.pace)); }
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
    const dw = e.target.closest('[data-dow]');
    if (dw) {
      const d = +dw.dataset.dow, set = new Set(m.offDow || []);
      if (set.has(d)) set.delete(d); else set.add(d);
      m.offDow = [...set].sort(); dw.setAttribute('aria-pressed', String(set.has(d)));
      updateMemberSummary(card, m); changed(false);
      say(set.has(d) ? `${m.name} is now busy every ${DOW[d]}.` : `${m.name} is free on ${DOW[d]}s again.`);
      return;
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
    softEdit = SOFT.has(e.target.dataset.f);
    const t = S.tasks[+card.dataset.i]; const f = e.target.dataset.f;
    if (f === 'after') t.after = e.target.value ? [e.target.value] : [];
    else if (f === 'due') { if (e.target.value) t.due = e.target.value; }
    else if (f === 'hours') { t.hours = Number(e.target.value); syncSlider(e.target, fmtH(t.hours)); if ((Number(t.done) || 0) > t.hours) t.done = t.hours; refreshTaskCard(card, t); }
    else if (f === 'done') { t.done = Number(e.target.value); refreshTaskCard(card, t); }
    else if (f) t[f] = e.target.value;
    changed(false);
  });
  function refreshTaskCard(card, t) {
    const dn = card.querySelector('[data-f=done]');
    if (dn) { dn.max = String(Math.max(0.5, Number(t.hours) || 0)); dn.value = String(Math.min(Number(t.done) || 0, Number(t.hours) || 0)); syncSlider(dn, doneOut(t)); }
    const st = statusOf(t);
    for (const b of card.querySelectorAll('[data-status]')) b.setAttribute('aria-checked', String(b.dataset.status === st));
    card.style.setProperty('--done', donePct(t) + '%'); card.classList.toggle('done', st === 'done');
    card.querySelector('.ssub').textContent = taskSub(t);
  }
  $('task-filter').addEventListener('click', e => {
    const b = e.target.closest('[data-tf]'); if (!b) return;
    taskFilter = b.dataset.tf; renderTaskFilter();
  });
  $('tasks').addEventListener('click', e => {
    const stb = e.target.closest('[data-status]');
    if (stb) {
      const card = stb.closest('.task'); const t = S.tasks[+card.dataset.i]; const h = Number(t.hours) || 0, k = stb.dataset.status;
      if (k === 'todo') t.done = 0;
      else if (k === 'done') t.done = h;
      else if (statusOf(t) !== 'doing') t.done = h > 1 ? Math.round(h) / 2 : h / 2;
      refreshTaskCard(card, t); changed(false);
      if (k === 'done') say(`Nice. "${t.title}" is done, and its hours come off the forecast.`);
      return;
    }
    const sp = e.target.closest('[data-split]');
    if (sp) {
      const i = +sp.dataset.split, t = S.tasks[i], h = Number(t.hours) || 0;
      if (S.tasks.length >= 40) { say('Crewcast plans up to 40 tasks.'); return; }
      if (h < 1) { say('This task is already small. Split tasks of an hour or more.'); return; }
      const before = { hours: t.hours, done: t.done, title: t.title };
      const h2 = Math.round(h) / 2; // half, on the half-hour
      const id = newId('t');
      t.hours = h - h2; t.done = Math.min(Number(t.done) || 0, t.hours);
      if (!/\(part 1\)$/.test(t.title)) t.title = (t.title + ' (part 1)').slice(0, 60);
      S.tasks.splice(i + 1, 0, { id, title: (before.title.replace(/ \(part 1\)$/, '') + ' (part 2)').slice(0, 60), skill: t.skill, hours: h2, due: t.due, after: (t.after || []).slice(), lock: '' });
      openCards.add(id); changed(true);
      toast(`Split "${before.title}" into two parts of ${fmtH(t.hours)} and ${fmtH(h2)}.`, () => { S.tasks = S.tasks.filter(x => x.id !== id); Object.assign(t, before); changed(true); });
      return;
    }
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
  $('p-factor').addEventListener('input', e => { softEdit = true; S.factor = +e.target.value; syncSlider(e.target); $('p-factor-out').textContent = '×' + S.factor.toFixed(1); changed(false); });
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
    resetShift(); S = fresh(b.dataset.sample); plan = null; sel = null; openCards.clear(); renderProject(); changed(true); setTab('team'); setView('forecast');
    say('Loaded the ' + b.firstChild.textContent.toLowerCase() + ' crew. All names are made up.');
  });
  $('clear').addEventListener('click', () => {
    const b = $('clear');
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to clear'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Start empty'; }, 3000); return; }
    resetShift(); S = { project: '', start: today(), deadline: FL.addDays(today(), 10), factor: 1.3, tab: 'team', view: 'forecast', day: 0, members: [], tasks: [], sample: '' };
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
      project: String(d.project || '').slice(0, 80), start: okDate(d.start) ? d.start : today(), deadline: okDate(d.deadline) ? d.deadline : FL.addDays(today(), 10), factor: Math.min(2, Math.max(1, Number(d.factor) || 1.3)), mode: MODE_INFO[d.mode] ? d.mode : 'balanced',
      members: d.members.slice(0, 8).map(m => ({ id: String(m.id || newId('m')).slice(0, 40), name: String(m.name || 'Teammate').slice(0, 30), weekday: Number(m.weekday) || 0, weekend: Number(m.weekend) || 0, skills: Object.fromEntries(SKILLS.map(k => [k, Math.min(3, Math.max(0, Number((m.skills || {})[k]) || 0))])), learn: SKILLS.includes(m.learn) ? m.learn : '', pace: Math.min(1.5, Math.max(0.5, Math.round((Number(m.pace) || 1) * 10) / 10)), offDow: [...new Set((Array.isArray(m.offDow) ? m.offDow : []).map(Number).filter(x => Number.isInteger(x) && x >= 0 && x <= 6))].sort(), away: !!m.away, off: (Array.isArray(m.off) ? m.off : []).filter(okDate).slice(0, 60) })),
      tasks: d.tasks.slice(0, 40).map(t => ({ id: String(t.id || newId('t')).slice(0, 40), title: String(t.title || 'Task').slice(0, 60), skill: SKILLS.includes(t.skill) ? t.skill : 'research', hours: Math.min(80, Math.max(0, Number(t.hours) || 1)), done: Math.max(0, Number(t.done) || 0), due: okDate(t.due) ? t.due : FL.addDays(today(), 7), after: (Array.isArray(t.after) ? t.after : []).map(String).slice(0, 1), lock: t.lock ? String(t.lock) : '' })),
      ...cleanCollab(d),
    };
  }
  // Collaboration data: requests between teammates, notes on tasks, and a short activity feed.
  function cleanCollab(d) {
    const str = (x, n) => String(x == null ? '' : x).slice(0, n), num = x => Math.max(0, Number(x) || 0);
    const KINDS = ['help', 'handoff', 'extend'], STATES = ['open', 'done', 'declined'];
    const requests = (Array.isArray(d.requests) ? d.requests : []).slice(-60).filter(r => r && KINDS.includes(r.kind)).map(r => ({ id: str(r.id || newId('r'), 40), kind: r.kind, task: str(r.task, 40), from: str(r.from, 40), to: str(r.to, 40), note: str(r.note, 160), days: Math.min(7, Math.max(0, Math.round(Number(r.days) || 0))), at: num(r.at), status: STATES.includes(r.status) ? r.status : 'open', by: str(r.by, 40), done: num(r.done) }));
    const notes = {};
    if (d.notes && typeof d.notes === 'object') for (const k of Object.keys(d.notes).slice(0, 40)) { const arr = Array.isArray(d.notes[k]) ? d.notes[k] : []; const kept = arr.slice(-30).map(n => ({ by: str(n && n.by, 40), text: str(n && n.text, 280), at: num(n && n.at) })).filter(n => n.text); if (kept.length) notes[str(k, 40)] = kept; }
    const activity = (Array.isArray(d.activity) ? d.activity : []).slice(-40).map(a => ({ at: num(a && a.at), who: str(a && a.who, 40), text: str(a && a.text, 160) })).filter(a => a.text);
    const checkins = {}, MOODS = ['good', 'busy', 'swamped'];
    if (d.checkins && typeof d.checkins === 'object') for (const k of Object.keys(d.checkins).slice(0, 8)) { const c = d.checkins[k]; if (c && MOODS.includes(c.mood) && /^\d{4}-\d{2}-\d{2}$/.test(c.date)) checkins[str(k, 40)] = { date: c.date, mood: c.mood, note: str(c.note, 120), at: num(c.at) }; }
    return { requests, notes, activity, checkins };
  }
  function importText(text) {
    try {
      resetShift(); S = { ...cleanState(JSON.parse(text)), tab: 'team', view: 'forecast', day: 0, sample: '' };
      plan = null; sel = null; openCards.clear(); renderProject(); changed(true); setTab('team'); say('Opened the project file.');
    } catch (e) { say('That is not a Crewcast project file.'); }
  }

  // ---------- shared teams (sync.js signs in and talks to the server) ----------
  window.CrewcastApp = {
    data() { return JSON.parse(JSON.stringify({ project: S.project || '', start: S.start, deadline: S.deadline, factor: S.factor, mode: modeOf(), members: S.members, tasks: S.tasks, requests: S.requests || [], notes: S.notes || {}, activity: S.activity || [], checkins: S.checkins || {} })); },
    apply(state, who) {
      remoteApplying = true;
      try {
        S = { ...cleanState(state), tab: S.tab || 'team', view: S.view || 'forecast', day: S.day || 0, sample: '' };
        plan = null; sel = null; renderProject(); renderTeam(); renderTasks(); setTab(S.tab); save(); replan();
        hist.cur = snapshot(); hist.t = 0;
        if (who) toast(`${who} updated the plan.`);
      } catch (e) { /* a bad shared plan never replaces a good local one */ } finally { remoteApplying = false; }
    },
    say,
    // used by modes.js (Manager and Crew modes); everything stays on this page
    internal: {
      get S() { return S; }, get plan() { return plan; }, FL, SKILLS, esc, fmtH, fmtDate, fmtDay, colorOf, nameOf, icon, today, newId, statusOf, donePct,
      changed, toast, say, setView, setTab, clearAll, copyText, slider, syncSlider, burst, stamp,
      focusStorm(m, d) { sel = { m, d }; setView('forecast'); renderForecast(); renderStorm(); },
      W_WORD, restStreaks, giveRest, moveTask,
    },
  };



  // ---------- what-if: move every deadline, preview first ----------
  const shiftWord = n => n === 0 ? 'No change' : `${Math.abs(n)} ${Math.abs(n) === 1 ? 'day' : 'days'} ${n < 0 ? 'earlier' : 'later'}`;
  function renderShift() {
    const el = $('wi-shift'); el.value = String(shiftDays); syncSlider(el, shiftWord(shiftDays));
    $('whatif').classList.toggle('on', !!shiftDays); $('wi-actions').hidden = !shiftDays;
    $('wi-note').textContent = shiftDays ? 'Preview only. Your real dates stay as they are until you choose.' : '';
  }
  function resetShift() { if (!shiftDays) return; shiftDays = 0; renderShift(); }
  let wiT = null;
  $('wi-shift').addEventListener('input', e => {
    shiftDays = Math.round(Number(e.target.value)) || 0; renderShift();
    clearTimeout(wiT); wiT = setTimeout(() => { userChange = true; replan(); }, 150);
  });
  $('wi-reset').addEventListener('click', () => { shiftDays = 0; renderShift(); userChange = true; replan(); });
  $('wi-apply').addEventListener('click', () => {
    const n = shiftDays; if (!n) return;
    S.tasks.forEach(t => { t.due = shifted(t.due); });
    if (S.deadline) S.deadline = shifted(S.deadline);
    shiftDays = 0; renderShift(); renderProject(); changed(true);
    toast(`Moved every deadline ${shiftWord(n)}.`);
  });

  // ---------- plan style and forecast focus ----------
  $('mode-pills').addEventListener('click', e => {
    const b = e.target.closest('[data-mode]'); if (!b || b.dataset.mode === modeOf()) return;
    S.mode = b.dataset.mode; renderModes(); changed(false);
    say(`Plan style: ${MODE_INFO[S.mode][0]}.`);
  });
  $('focus-pills').addEventListener('click', e => {
    const b = e.target.closest('[data-focus]'); if (!b) return;
    focus = b.dataset.focus; if (sel && focus && sel.m !== focus) sel = null;
    renderForecast(); renderStorm();
  });

  // ---------- clear every storm, one move at a time ----------
  const tick = () => new Promise(r => setTimeout(r, 0));
  async function clearAll() {
    if (!plan || !plan.sc || !plan.sc.stormDays || clearing) return;
    clearing = true; const btn = $('clear-all'); btn.disabled = true; btn.textContent = 'Looking for moves…';
    const base = engineState(), before = plan.sc.stormDays;
    const prevLocks = S.tasks.map(t => [t.id, t.lock || '']);
    const locks = {}, moved = [];
    // Judge every move on the plan the app would really show: re-optimise with the new lock, then forecast it.
    const outcome = (lk, runs) => {
      const st = { ...base, tasks: base.tasks.map(t => lk[t.id] ? { ...t, lock: lk[t.id] } : t) };
      const a = FL.optimize(st, { budgetMs: 300 }).assign, sc = FL.stormcast(st, a, runs, 13), e = FL.evalPlan(st, a);
      const heat = Object.values(sc.people).reduce((x, arr) => x + arr.reduce((y, c) => y + c.storm, 0), 0);
      return { st, assign: a, sc, storms: sc.stormDays, late: e.late, heat };
    };
    const better = (n, c) => n.late <= c.late && (n.storms < c.storms || (n.storms === c.storms && n.late < c.late));
    const rank = (x, y) => x.late - y.late || x.storms - y.storms || x.heat - y.heat;
    let cur = { st: plan.st, assign: plan.assign, sc: plan.sc, storms: plan.sc.stormDays, late: FL.evalPlan(plan.st, plan.assign).late };
    const t0 = Date.now();
    try {
      // Each round: try every single task move (quick forecast), check the best few properly, keep the best real gain.
      for (let round = 0; round < 4 && cur.storms > 0 && Date.now() - t0 < 9000; round++) {
        const tries = [], stormy = new Set();
        for (const m of S.members) if (!m.away && cur.sc.people[m.id].some(c => c.weather === 'storm')) stormy.add(m.id);
        for (const t of base.tasks) {
          if (t.lock || locks[t.id] || !stormy.has(cur.assign[t.id]) || (Number(t.hours) || 0) - (Number(t.done) || 0) <= 0) continue;
          for (const m of S.members) if (!m.away && m.id !== cur.assign[t.id]) tries.push({ task: t.id, from: cur.assign[t.id], to: m.id });
        }
        const quick = [];
        for (let i = 0; i < tries.length; i++) {
          if (i % 3 === 0) { btn.textContent = `Checking moves ${i + 1}/${tries.length}…`; await tick(); }
          if (Date.now() - t0 > 7000 && quick.length) break; // big plans: rank what we have
          const o = outcome({ ...locks, [tries[i].task]: tries[i].to }, 60);
          if (o.late <= cur.late) quick.push({ fx: tries[i], o });
        }
        // Storm counts from a short run are noisy, so rank by total storm chance, then check the best few with the full run.
        quick.sort((x, y) => x.o.late - y.o.late || x.o.heat - y.o.heat);
        let took = null;
        for (const q of quick.slice(0, Date.now() - t0 > 6000 ? 2 : 5)) {
          await tick();
          if (took && Date.now() - t0 > 12000) break;
          const next = outcome({ ...locks, [q.fx.task]: q.fx.to }, 300);
          if (better(next, cur) && (!took || rank(next, took.next) < 0)) took = { fx: q.fx, next };
        }
        if (!took) break;
        locks[took.fx.task] = took.fx.to; moved.push(took.fx); cur = took.next;
        btn.textContent = `Moved ${moved.length}…`;
      }
    } finally { clearing = false; }
    if (!moved.length) { btn.disabled = false; renderForecast(); toast('No move clears these storms without making something else late. Try more free hours, a higher pace, or a later deadline.'); return; }
    for (const fx of moved) { const t = S.tasks.find(x => x.id === fx.task); if (t) t.lock = fx.to; }
    sel = null; quietOnce = true; changed(true);
    const late0 = FL.evalPlan(plan.st, plan.assign).late;
    toast(`Moved ${moved.length} ${moved.length === 1 ? 'task' : 'tasks'}: ${cur.storms !== before ? `storm days ${before} → ${cur.storms}` : `late tasks ${late0} → ${cur.late}`}.`, () => { for (const [id, l] of prevLocks) { const t = S.tasks.find(x => x.id === id); if (t) t.lock = l; } changed(true); });
  }
  $('clear-all').addEventListener('click', clearAll);

  // ---------- share link: the whole plan lives in the link, nothing is uploaded ----------
  const b64u = bytes => { let x = ''; for (let i = 0; i < bytes.length; i++) x += String.fromCharCode(bytes[i]); return btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => { const x = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(x, c => c.charCodeAt(0)); };
  async function packPlan(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    try { if (typeof CompressionStream === 'function') { const buf = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return 'z' + b64u(buf); } } catch (e) { /* fall back to plain */ }
    return 'j' + b64u(raw);
  }
  async function unpackPlan(str) {
    if (str.length > 200000) throw new Error('too long');
    let bytes = unb64u(str.slice(1));
    if (str[0] === 'z') bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else if (str[0] !== 'j') throw new Error('kind');
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  $('share-link').addEventListener('click', async e => {
    const btn = e.currentTarget;
    const link = location.origin + location.pathname + '#plan=' + await packPlan(window.CrewcastApp.data());
    await copyText(link, btn, 'Copy share link');
    say('Share link ready. Whoever opens it gets their own copy of this plan; nothing is uploaded.');
  });
  let sharedPlan = null;
  const clearHash = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ } };
  async function checkShared() {
    const h = location.hash || '';
    if (!h.startsWith('#plan=')) return;
    try {
      sharedPlan = cleanState(await unpackPlan(h.slice(6)));
      $('shared-text').innerHTML = `<b>Someone shared a plan with you:</b> ${esc(sharedPlan.project || 'an untitled project')}, ${sharedPlan.members.length} ${sharedPlan.members.length === 1 ? 'person' : 'people'} and ${sharedPlan.tasks.length} ${sharedPlan.tasks.length === 1 ? 'task' : 'tasks'}. Opening it replaces the plan on this screen, and Undo brings yours back.`;
      $('shared').hidden = false;
      const pl = $('planner'); if (pl && pl.scrollIntoView) pl.scrollIntoView({ block: 'start' });
    } catch (e) { clearHash(); say('That share link is broken or cut short.'); }
  }
  $('shared-open').addEventListener('click', () => {
    if (!sharedPlan) return;
    resetShift(); S = { ...sharedPlan, tab: 'team', view: 'forecast', day: 0, sample: '' };
    sharedPlan = null; $('shared').hidden = true; clearHash();
    plan = null; sel = null; openCards.clear(); renderProject(); changed(true); setTab('team'); setView('forecast');
    say('Opened the shared plan. It is your own copy now.');
  });
  $('shared-keep').addEventListener('click', () => { sharedPlan = null; $('shared').hidden = true; clearHash(); });

  // ---------- why not the expert ----------
  function renderExperts() {
    const box = $('experts'); if (!box || !plan) return;
    const ex = plan.experts || {}, ids = S.tasks.map(t => t.id).filter(id => ex[id]);
    const open = S.tasks.filter(t => (Number(t.hours) || 0) - (Number(t.done) || 0) > 0 && plan.sim.tasks[t.id] && plan.sim.tasks[t.id].member).length;
    if (!open) { box.innerHTML = ''; return; }
    if (!ids.length) { box.innerHTML = `<div class="xcheck ok"><div class="xh"><span class="xicon" aria-hidden="true">★</span><div><b>Every open task went to the strongest person for its skill.</b><p class="hint">Nobody had to step in for an expert this time.</p></div></div></div>`; return; }
    box.innerHTML = `<div class="xcheck"><div class="xh"><span class="xicon" aria-hidden="true">★</span><div><b>${open - ids.length} of ${open} open tasks went to the strongest person for the skill.</b><p class="hint">Here is why the other ${ids.length === 1 ? 'one' : ids.length} did not. ${ids.every(id => ex[id].kind === 'fixed') ? 'You picked who does it, and you can hand it back to Crewcast.' : (ids.length === 1 ? 'You can still hand it to the expert' : 'You can still hand any of them to the expert') + ', and Undo puts it back.'}</p></div></div><ul>${ids.map((id, i) => {
      const e = ex[id], t = S.tasks.find(x => x.id === id);
      return `<li style="--i:${i}"><div class="xt"><b>${esc(t.title)}</b><span class="xwho"><span class="av" style="--mc:${colorOf(e.who)}">${esc((e.whoName || '?')[0])}</span>${esc(e.whoName)} <span class="dim">instead of</span> <span class="av" style="--mc:${colorOf(e.expert)}">${esc((e.expertName || '?')[0])}</span>${esc(e.expertName)}</span></div><p>${esc(e.text)}</p>${e.kind === 'fixed' ? `<button type="button" class="ghost small" data-give="${esc(id)}" data-to="">Let Crewcast choose</button>` : `<button type="button" class="ghost small" data-give="${esc(id)}" data-to="${esc(e.expert)}">Give it to ${esc(e.expertName)} anyway</button>`}</li>`;
    }).join('')}</ul></div>`;
  }
  $('experts').addEventListener('click', e => {
    const b = e.target.closest('[data-give]'); if (!b) return;
    const t = S.tasks.find(x => x.id === b.dataset.give); if (!t) return;
    const prev = t.lock || '', to = b.dataset.to;
    t.lock = to; changed(true);
    toast(to ? `Gave "${t.title}" to ${nameOf(to)}.` : `Crewcast now picks who does "${t.title}".`, () => { t.lock = prev; changed(true); });
  });

  $('plan-empty').addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    const g = b.dataset.go;
    if (g === 'add-member') { setTab('team'); $('add-member').click(); }
    else if (g === 'add-task') { setTab('tasks'); $('add-task').click(); }
    else if (g === 'paste') { setTab('project'); $('parse-text').focus(); }
    else document.querySelector('[data-sample=science]').click();
  });

  // ---------- drag a task to someone else ----------
  function moveTask(id, to) {
    const t = S.tasks.find(x => x.id === id); if (!t || !plan) return;
    const cur = plan.sim.tasks[id] && plan.sim.tasks[id].member;
    if (to === cur && t.lock === to) return;
    const prev = t.lock || '', b = { storms: plan.sc ? plan.sc.stormDays : 0, score: plan.score };
    t.lock = to; changed(true);
    afterPlan.push(() => {
      const a = { storms: plan.sc ? plan.sc.stormDays : 0, score: plan.score };
      const bits = [];
      if (a.score !== b.score) bits.push(`fairness ${b.score} → ${a.score}`);
      if (a.storms !== b.storms) bits.push(`storm days ${b.storms} → ${a.storms}`);
      const msg = to ? `Gave "${t.title}" to ${nameOf(to)}.` : `Crewcast now picks who does "${t.title}".`;
      toast(msg + (bits.length ? ' ' + bits.join(', ') + '.' : ''), () => { t.lock = prev; changed(true); });
      const who = to || (plan.sim.tasks[id] && plan.sim.tasks[id].member) || '', row = [...document.querySelectorAll('#loads [data-drop]')].find(x => x.dataset.drop === who);
      if (row) { row.classList.remove('landed'); void row.offsetWidth; row.classList.add('landed'); }
    });
  }
  function closePicker() { const p = $('tpick'); if (p) p.remove(); }
  function openPicker(chip) {
    closePicker();
    const id = chip.dataset.drag, t = S.tasks.find(x => x.id === id); if (!t || !plan) return;
    const cur = plan.sim.tasks[id] && plan.sim.tasks[id].member;
    const left = m => { const r = plan.sim.members[m.id]; return r ? Math.max(0, r.capacity - r.hours) : 0; };
    const opts = S.members.filter(m => !m.away && m.id !== cur).map(m => `<button type="button" role="menuitem" data-pick="${esc(m.id)}"><i style="--mc:${colorOf(m.id)}"></i>${esc(m.name)}<em>${esc(fmtH(left(m)))} free</em></button>`).join('');
    const box = document.createElement('div');
    box.id = 'tpick'; box.className = 'tpick glass'; box.setAttribute('role', 'menu'); box.setAttribute('aria-label', `Who does ${t.title}`);
    box.innerHTML = `<div class="tph">Who does "${esc(t.title)}"?</div>${opts || '<div class="dim">Nobody else is free.</div>'}${t.lock ? '<button type="button" role="menuitem" data-pick="" class="auto">Let Crewcast choose</button>' : ''}`;
    document.body.appendChild(box);
    const r = chip.getBoundingClientRect();
    box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left + scrollX)) + 'px';
    box.style.top = (r.bottom + scrollY + 6) + 'px';
    box._chip = chip;
    const first = box.querySelector('button'); if (first) first.focus();
  }
  document.addEventListener('click', e => {
    const p = $('tpick'); if (!p) return;
    const b = e.target.closest('#tpick [data-pick]');
    if (b) { const id = p._chip.dataset.drag; closePicker(); moveTask(id, b.dataset.pick); return; }
    if (!e.target.closest('#tpick') && !e.target.closest('[data-drag]')) closePicker();
  });
  document.addEventListener('keydown', e => {
    const p = $('tpick'); if (!p) return;
    if (e.key === 'Escape') { const c = p._chip; closePicker(); if (c && c.isConnected) c.focus(); e.stopPropagation(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const bs = [...p.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); e.preventDefault();
    }
    if (e.key === 'Tab') closePicker();
  }, true);
  (() => {
    const loads = $('loads'); let drag = null;
    loads.addEventListener('pointerdown', e => {
      const chip = e.target.closest('[data-drag]'); if (!chip || e.button > 0) return;
      drag = { chip, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
    });
    const target = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('#loads [data-drop]') : null; };
    document.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.on = true; closePicker();
        const g = drag.chip.cloneNode(true); g.className = 'tchip ghost-drag'; g.removeAttribute('data-drag'); g.style.setProperty('--mc', getComputedStyle(drag.chip).getPropertyValue('--mc')); document.body.appendChild(g); drag.g = g;
        drag.chip.classList.add('dragging'); loads.classList.add('dragmode');
        try { drag.chip.setPointerCapture(e.pointerId); } catch (_) {}
      }
      e.preventDefault();
      drag.g.style.transform = `translate(${e.clientX + 10}px, ${e.clientY + 8}px)`;
      const t = target(e.clientX, e.clientY);
      loads.querySelectorAll('.droptarget').forEach(x => { if (x !== t) x.classList.remove('droptarget'); });
      if (t) t.classList.add('droptarget');
    });
    const end = (e, cancel) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (!d.on) return;
      d.g.remove(); d.chip.classList.remove('dragging'); loads.classList.remove('dragmode');
      loads.querySelectorAll('.droptarget').forEach(x => x.classList.remove('droptarget'));
      d.chip._dragged = Date.now();
      if (cancel) return;
      const t = target(e.clientX, e.clientY);
      if (t && !t.contains(d.chip)) moveTask(d.chip.dataset.drag, t.dataset.drop);
    };
    document.addEventListener('pointerup', e => end(e, false));
    document.addEventListener('pointercancel', e => end(e, true));
    loads.addEventListener('click', e => {
      const chip = e.target.closest('[data-drag]'); if (!chip) return;
      if (chip._dragged && Date.now() - chip._dragged < 400) return;
      if ($('tpick') && $('tpick')._chip === chip) closePicker(); else openPicker(chip);
    });
  })();

  // ---------- calendar view ----------
  let calPage = 0;
  function renderCalView() {
    const box = $('calv'); if (!box || !plan) return;
    const { sim, st } = plan;
    renderCal();
    if (calWho && !S.members.some(m => m.id === calWho)) calWho = '';
    const startDate = FL.parseYmd(S.start), dow = (startDate.getDay() + 6) % 7; // Monday first
    let last = 0; for (const t of st.tasks) last = Math.max(last, FL.daysBetween(S.start, t.due));
    for (const t of st.tasks) for (const [d] of sim.alloc[t.id] || []) last = Math.max(last, d);
    const weeks = Math.max(1, Math.ceil((dow + last + 1) / 7)), pages = Math.max(1, Math.ceil(weeks / 2));
    calPage = Math.min(Math.max(0, calPage), pages - 1);
    const byDay = {}, dues = {};
    for (const t of FL.orderTasks(st.tasks)) {
      const r = sim.tasks[t.id]; if (!r || !r.member || (calWho && r.member !== calWho)) continue;
      for (const [d, h] of sim.alloc[t.id] || []) (byDay[d] = byDay[d] || []).push({ t, m: r.member, h });
      const dd = FL.daysBetween(S.start, t.due); (dues[dd] = dues[dd] || []).push({ t, m: r.member, late: r.late > 0 });
    }
    const todayIdx = FL.daysBetween(S.start, today());
    const head = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="cdow">${x}</div>`).join('');
    let cells = '';
    const w0 = calPage * 2;
    for (let w = w0; w < Math.min(weeks, w0 + 2); w++) for (let k = 0; k < 7; k++) {
      const d = w * 7 + k - dow, date = FL.addDays(S.start, d), dt = FL.parseYmd(date);
      const inPlan = d >= 0 && d <= last;
      const sess = byDay[d] || [], due = dues[d] || [];
      const hrs = sess.reduce((a, x) => a + x.h, 0);
      let worst = 0; if (plan.sc && inPlan) for (const m of S.members) if (!m.away && (!calWho || m.id === calWho) && plan.sc.people[m.id] && plan.sc.people[m.id][d]) worst = Math.max(worst, plan.sc.people[m.id][d].storm);
      const chips = due.map(x => `<span class="chip due${x.late ? ' late' : ''}" style="--mc:${colorOf(x.m)}" title="Due: ${esc(x.t.title)} (${esc(nameOf(x.m))})"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 15V2m0 0h8l-2 3 2 3H3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span class="ct">${esc(x.t.title)}</span></span>`)
        .concat(sess.map(x => `<span class="chip" style="--mc:${colorOf(x.m)}" title="${esc(nameOf(x.m))}: ${esc(x.t.title)}, ${fmtH(x.h)}"><i></i><span class="ct">${esc(x.t.title)}</span>${calWho ? `<b>${fmtH(x.h)}</b>` : ''}</span>`));
      const more = chips.length > 4 ? `<span class="more">+${chips.length - 3} more</span>` : '';
      cells += `<button type="button" class="cday${inPlan ? '' : ' out'}${d === todayIdx ? ' today' : ''}${dt.getDay() === 0 || dt.getDay() === 6 ? ' wkend' : ''}${due.length ? ' hasdue' : ''}${worst >= 0.5 ? ' stormy' : ''}" data-cday="${d}" ${inPlan ? '' : 'tabindex="-1"'} aria-label="${esc(fmtDate(date))}: ${sess.length} work ${sess.length === 1 ? 'session' : 'sessions'}, ${fmtH(hrs)}${due.length ? ', ' + due.length + ' due' : ''}">
        <span class="ctop"><span class="cnum">${dt.getDate()}${dt.getDate() === 1 || (w === w0 && k === 0) ? ' <small>' + dt.toLocaleDateString(undefined, { month: 'short' }) + '</small>' : ''}</span>${inPlan && hrs ? `<span class="chrs">${fmtH(hrs)}</span>` : ''}${worst >= 0.5 ? '<span class="cbolt" title="Storm likely">⚡</span>' : ''}</span>
        <span class="chips">${(chips.length > 4 ? chips.slice(0, 3) : chips).join('')}${more}</span></button>`;
    }
    box.innerHTML = head + cells;
    // small screens get an agenda: one row per day that has work or a deadline
    let ag = '';
    for (let d = Math.max(0, w0 * 7 - dow); d <= Math.min(last, Math.min(weeks, w0 + 2) * 7 - dow - 1); d++) {
      const sess = byDay[d] || [], due = dues[d] || []; if (!sess.length && !due.length) continue;
      const date = FL.addDays(S.start, d), hrs = sess.reduce((a, x) => a + x.h, 0);
      let worst = 0; if (plan.sc) for (const m of S.members) if (!m.away && (!calWho || m.id === calWho) && plan.sc.people[m.id] && plan.sc.people[m.id][d]) worst = Math.max(worst, plan.sc.people[m.id][d].storm);
      ag += `<li class="aday${d === todayIdx ? ' today' : ''}${worst >= 0.5 ? ' stormy' : ''}" data-cday="${d}"><div class="ahead">${esc(fmtDate(date))}${worst >= 0.5 ? ' <span class="cbolt" title="Storm likely">⚡</span>' : ''}${hrs ? `<span class="chrs">${fmtH(hrs)}</span>` : ''}</div><div class="chips">${due.map(x => `<span class="chip due${x.late ? ' late' : ''}" style="--mc:${colorOf(x.m)}"><span class="ct">Due: ${esc(x.t.title)}</span></span>`).join('')}${sess.map(x => `<span class="chip" style="--mc:${colorOf(x.m)}"><i></i><span class="ct">${calWho ? '' : esc(nameOf(x.m)) + ': '}${esc(x.t.title)}</span><b>${fmtH(x.h)}</b></span>`).join('')}</div></li>`;
    }
    const agl = $('calv-list'); if (agl) agl.innerHTML = ag || '<li class="hint">Nothing planned in these two weeks.</li>';
    const a = FL.addDays(S.start, w0 * 7 - dow), b = FL.addDays(S.start, Math.min(weeks, w0 + 2) * 7 - dow - 1);
    $('calv-title').textContent = `${fmtDate(a)} to ${fmtDate(b)}`;
    $('calv-prev').disabled = calPage === 0; $('calv-next').disabled = calPage >= pages - 1;
    const tot = Object.values(byDay).flat().length;
    $('calv-note').textContent = `${tot} work ${tot === 1 ? 'session' : 'sessions'}${calWho ? ' for ' + nameOf(calWho) : ''}, ${Object.values(dues).flat().length} deadlines.${calWho ? '' : ' Each colour is one person, as in the pills above.'} Tap a day to open its plan.`;
  }
  $('flags').addEventListener('click', e => { const b = e.target.closest('[data-rest]'); if (b) giveRest(b.dataset.rest); });
  $('calv-list').addEventListener('click', e => { const c = e.target.closest('[data-cday]'); if (!c) return; S.day = Math.max(0, +c.dataset.cday); setView('today'); renderToday(); });
  $('calv').addEventListener('click', e => {
    const c = e.target.closest('[data-cday]'); if (!c || c.classList.contains('out')) return;
    S.day = Math.max(0, +c.dataset.cday); setView('today'); renderToday();
  });
  $('calv-prev').addEventListener('click', () => { calPage--; renderCalView(); });
  $('calv-next').addEventListener('click', () => { calPage++; renderCalView(); });

  // ---------- calendar file ----------
  let calWho = '';
  function renderCal() {
    $('cal-pills').innerHTML = [['', 'Everyone', '']].concat(S.members.filter(m => !m.away).map(m => [m.id, m.name || 'Unnamed', colorOf(m.id)])).map(([id, l, c]) => `<button type="button" role="radio" data-cal="${esc(id)}" aria-checked="${calWho === id}"${c ? ` style="--mc:${c}"` : ''}>${c ? '<i class="dot" aria-hidden="true"></i>' : ''}${esc(l)}</button>`).join('');
  }
  function icsText(who) {
    const { sim } = plan;
    const icsEsc = x => String(x).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const fold = l => { const out = []; while (l.length > 73) { out.push(l.slice(0, 73)); l = ' ' + l.slice(73); } out.push(l); return out.join('\r\n'); };
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const dd = x => x.replace(/-/g, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crewcast//Plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc('Crewcast: ' + (S.project || 'our project'))];
    let n = 0;
    const ev = (date, title, desc) => { n++; lines.push('BEGIN:VEVENT', `UID:crewcast-${dd(date)}-${n}-${Math.random().toString(36).slice(2, 8)}@crewcast`, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + dd(date), 'DTEND;VALUE=DATE:' + dd(FL.addDays(date, 1)), 'SUMMARY:' + icsEsc(title), 'DESCRIPTION:' + icsEsc(desc), 'TRANSP:TRANSPARENT', 'END:VEVENT'); };
    for (const t of FL.orderTasks(plan.st.tasks)) {
      const r = sim.tasks[t.id]; if (!r || !r.member || (who && r.member !== who)) continue;
      const nm = nameOf(r.member), pre = who ? '' : nm + ': ';
      for (const [d, h] of sim.alloc[t.id] || []) ev(FL.addDays(S.start, d), `${pre}${t.title} (${fmtH(h)})`, `${S.project || 'Crewcast plan'}. Work session planned by Crewcast.`);
      ev(t.due, `Due: ${t.title}${who ? '' : ' (' + nm + ')'}`, `${S.project || 'Crewcast plan'}. Deadline.`);
    }
    lines.push('END:VCALENDAR');
    return { text: lines.map(fold).join('\r\n') + '\r\n', events: n };
  }
  $('cal-go').addEventListener('click', () => { setView('calendar'); renderCalView(); const v = $('view-calendar'); if (v.scrollIntoView) v.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  $('cal-pills').addEventListener('click', e => { const b = e.target.closest('[data-cal]'); if (!b) return; calWho = b.dataset.cal; renderCalView(); });
  $('cal-dl').addEventListener('click', () => {
    if (!plan) return;
    if (calWho && !S.members.some(m => m.id === calWho)) calWho = '';
    const { text, events } = icsText(calWho);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
    a.download = 'crewcast-' + (calWho ? nameOf(calWho) : 'team').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.ics';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    say(`Saved ${events} calendar ${events === 1 ? 'event' : 'events'}. Open the file to add them to your calendar.`);
    $('cal').dataset.last = text;
  });
  $('print').addEventListener('click', () => { if (window.print) window.print(); });

  // ---------- keyboard ----------
  let helpFrom = null;
  function openHelp() { helpFrom = document.activeElement; $('help').hidden = false; $('help-close').focus(); }
  function closeHelp() { $('help').hidden = true; if (helpFrom && helpFrom.focus) helpFrom.focus(); }
  $('help-go').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help').addEventListener('click', e => { if (e.target.id === 'help') closeHelp(); });
  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
    if (!$('help').hidden) { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeHelp(); } return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
      if (typing && tag !== 'SELECT' && e.target.type !== 'range') return;
      e.preventDefault(); if (e.key === 'y' || e.shiftKey) redo(); else undo(); return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const views = ['forecast', 'overview', 'timeline', 'today', 'calendar', 'proof'];
    if (/^[1-6]$/.test(e.key)) { setView(views[+e.key - 1]); }
    else if (e.key === '?') { e.preventDefault(); openHelp(); }
    else if (e.key === 's' || e.key === 'S') { if (!$('clear-all').hidden) clearAll(); }
    else if (S.view === 'today' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const b = $(e.key === 'ArrowLeft' ? 'day-prev' : 'day-next'); if (!b.disabled) b.click(); }
  });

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
  $('pill').addEventListener('click', () => { if (window.CrewcastModes && window.CrewcastModes.role !== 'plan') window.CrewcastModes.setRole('plan', true); setView('forecast'); const b = $('board'); if (b.scrollIntoView) b.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { for (const en of es) $('pill').classList.toggle('show', !en.isIntersecting && window.scrollY > 400); }, { threshold: 0.02 }).observe($('board'));
  }

  // ---------- start ----------
  renderProject(); renderTeam(); renderTasks(); setTab(S.tab || 'team'); setView(S.view || 'forecast'); replan();
  record(); hist.t = 0;
  checkShared();
}
