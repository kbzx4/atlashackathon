/* Crewcast planning engine: pure functions, no DOM.
   Works in the browser (window.Crewcast) and in Node (module.exports) so it can be tested. */
(function (root) {
  'use strict';

  const SKILLS = ['research', 'writing', 'design', 'coding', 'data', 'presenting', 'building'];
  // Penalty per hour when a task goes to someone at skill level 0..3.
  const SKILL_PENALTY = [1.6, 0.8, 0.3, 0];
  const W = { late: 120, unschedulable: 5000, skill: 15, fair: 900, over: 400, learn: 0.35 };
  // Plan styles change how the optimiser weighs skill fit against an even split.
  const MODES = {
    balanced: {},
    even: { fair: 2700, over: 900, skill: 5 },
    experts: { skill: 70, fair: 260 },
    grow: { skill: 9, learn: 0 },
  };
  const weightsOf = state => (state && state.mode && MODES[state.mode] ? { ...W, ...MODES[state.mode] } : W);
  // Pace (velocity): how fast someone gets through estimated work, 0.5x to 2x.
  const paceOf = member => Math.min(2, Math.max(0.5, Number(member && member.pace) || 1));
  const MAX_DAYS = 120;

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
  function daysBetween(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }

  function capacityOn(member, start, dayIndex) {
    if (member.away) return 0;
    const date = addDays(start, dayIndex);
    if (member.off && member.off.includes(date)) return 0;
    const dow = parseYmd(date).getDay();
    if (Array.isArray(member.offDow) && member.offDow.includes(dow)) return 0; // a weekly class, practice or tuition
    const weekend = dow === 0 || dow === 6;
    return Math.max(0, Number(weekend ? member.weekend : member.weekday) || 0) * paceOf(member);
  }

  function effHours(task, factor) {
    const left = Math.max(0, (Number(task.hours) || 0) - (Number(task.done) || 0));
    return Math.round(left * (factor || 1) * 10) / 10;
  }

  // Tasks in an order that respects "after" links, earliest deadline first.
  function orderTasks(tasks) {
    const byId = new Map(tasks.map(t => [t.id, t]));
    const seen = new Set(), out = [], visiting = new Set();
    const sorted = tasks.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : String(a.id).localeCompare(String(b.id))));
    function visit(t) {
      if (seen.has(t.id) || visiting.has(t.id)) return; // a loop is ignored, not fatal
      visiting.add(t.id);
      for (const dep of t.after || []) { const p = byId.get(dep); if (p) visit(p); }
      visiting.delete(t.id); seen.add(t.id); out.push(t);
    }
    sorted.forEach(visit);
    return out;
  }

  function horizonOf(state) {
    let h = 0;
    for (const t of state.tasks) h = Math.max(h, daysBetween(state.start, t.due));
    return Math.max(0, h);
  }

  // Lay each member's tasks onto their free hours, day by day.
  function simulate(state, assign) {
    const factor = state.factor || 1;
    const members = state.members;
    const used = new Map(members.map(m => [m.id, []]));
    const res = { tasks: {}, members: {}, horizon: horizonOf(state), alloc: {} };
    const memberById = new Map(members.map(m => [m.id, m]));
    for (const t of orderTasks(state.tasks)) {
      const mid = assign[t.id];
      const need0 = state.hoursOverride && state.hoursOverride[t.id] !== undefined ? state.hoursOverride[t.id] : effHours(t, factor);
      const dueIdx = daysBetween(state.start, t.due);
      let startDay = 0;
      for (const dep of t.after || []) {
        const r = res.tasks[dep];
        if (r && Number.isFinite(r.finish)) startDay = Math.max(startDay, r.finish);
        else if (r) startDay = Infinity;
      }
      const m = memberById.get(mid);
      if (!m || m.away) { res.tasks[t.id] = { member: null, hours: need0, start: null, finish: Infinity, late: Infinity, due: dueIdx }; continue; }
      if (need0 === 0) { res.tasks[t.id] = { member: mid, hours: 0, start: startDay, finish: Number.isFinite(startDay) ? startDay : Infinity, late: 0, due: dueIdx }; continue; }
      const u = used.get(mid);
      const al = res.alloc[t.id] = [];
      let need = need0, day = startDay, first = null, finish = Infinity;
      if (Number.isFinite(day)) {
        for (; day < MAX_DAYS; day++) {
          const free = capacityOn(m, state.start, day) - (u[day] || 0);
          if (free <= 1e-9) continue;
          const take = Math.min(free, need);
          u[day] = (u[day] || 0) + take; need -= take; al.push([day, take]);
          if (first === null) first = day;
          if (need <= 1e-9) { finish = day; break; }
        }
      }
      res.tasks[t.id] = { member: mid, hours: need0, start: first, finish, late: Number.isFinite(finish) ? Math.max(0, finish - dueIdx) : Infinity, due: dueIdx };
    }
    for (const m of members) {
      let cap = 0;
      for (let d = 0; d <= res.horizon; d++) cap += capacityOn(m, state.start, d);
      let hours = 0;
      for (const t of state.tasks) if (res.tasks[t.id] && res.tasks[t.id].member === m.id) hours += res.tasks[t.id].hours;
      res.members[m.id] = { hours: Math.round(hours * 10) / 10, capacity: cap, util: cap > 0 ? hours / cap : (hours > 0 ? Infinity : 0), byDay: used.get(m.id) };
    }
    return res;
  }

  function skillLevel(member, skill) { return Math.max(0, Math.min(3, Number((member.skills || {})[skill]) || 0)); }

  function cost(state, assign, sim) {
    sim = sim || simulate(state, assign);
    const W = weightsOf(state);
    let c = 0;
    const byId = new Map(state.members.map(m => [m.id, m]));
    for (const t of state.tasks) {
      const r = sim.tasks[t.id];
      if (!r) continue;
      if (!Number.isFinite(r.finish)) { c += W.unschedulable; continue; }
      c += W.late * r.late * (1 + r.hours / 4);
      const m = byId.get(r.member);
      if (m) {
        let pen = SKILL_PENALTY[skillLevel(m, t.skill)];
        if (m.learn === t.skill && skillLevel(m, t.skill) <= 1) pen = Math.min(pen, W.learn); // a chance to learn, not a mismatch
        c += W.skill * r.hours * pen;
      }
    }
    const active = state.members.filter(m => !m.away && sim.members[m.id].capacity > 0);
    const utils = active.map(m => Math.min(sim.members[m.id].util, 3));
    if (utils.length) {
      const mean = utils.reduce((a, b) => a + b, 0) / utils.length;
      for (const u of utils) { c += W.fair * (u - mean) * (u - mean); c += W.over * Math.max(0, u - 1); }
    }
    return c;
  }

  // Greedy start, then move and swap tasks while the plan gets better.
  function optimize(state, opts) {
    opts = opts || {};
    const maxRounds = opts.maxRounds || 60;
    const active = state.members.filter(m => !m.away).map(m => m.id);
    const assign = {};
    const locked = t => t.lock && state.members.some(m => m.id === t.lock && !m.away);
    for (const t of state.tasks) if (locked(t)) assign[t.id] = t.lock;
    if (!active.length) return { assign, cost: cost(state, assign) };
    const order = orderTasks(state.tasks).filter(t => !locked(t))
      .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : effHours(b, 1) - effHours(a, 1)));
    // With a big crew, only try the few people with the most room and the best skill fit.
    const bigGreedy = order.length * active.length > (opts.bigAt || 240);
    const room = {}, load = {};
    if (bigGreedy) {
      const H = horizonOf(state);
      for (const mid of active) { const m = state.members.find(x => x.id === mid); let c = 0; for (let d = 0; d < H; d++) c += capacityOn(m, state.start, d); room[mid] = Math.max(c, 0.1); load[mid] = 0; }
      for (const t of state.tasks) if (assign[t.id] && load[assign[t.id]] !== undefined) load[assign[t.id]] += effHours(t, 1);
    }
    for (const t of order) {
      let best = null, bestC = Infinity;
      let cands = active;
      if (bigGreedy) {
        const h = effHours(t, 1);
        cands = active.slice().sort((a, b) => {
          const ma = state.members.find(x => x.id === a), mb = state.members.find(x => x.id === b);
          return (load[a] + h) / room[a] + 0.25 * SKILL_PENALTY[skillLevel(ma, t.skill)] - ((load[b] + h) / room[b] + 0.25 * SKILL_PENALTY[skillLevel(mb, t.skill)]);
        }).slice(0, 6);
      }
      for (const mid of cands) {
        assign[t.id] = mid;
        const sub = { ...state, tasks: state.tasks.filter(x => assign[x.id] !== undefined) };
        const c = cost(sub, assign);
        if (c < bestC - 1e-9) { bestC = c; best = mid; }
      }
      assign[t.id] = best;
      if (bigGreedy) load[best] += effHours(t, 1);
    }
    let cur = cost(state, assign);
    const free = state.tasks.filter(t => !locked(t));
    // Small crews get the full best-move search. Big crews take each move that helps as soon
    // as it is found and stop at a time budget, so the page stays quick with 20+ people.
    const big = free.length * active.length > (opts.bigAt || 240);
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const t0 = now(), budget = opts.budgetMs || (big ? 900 : Infinity), over = () => now() - t0 > budget;
    if (big) {
      for (let round = 0; round < maxRounds * 4 && !over(); round++) {
        let improved = false;
        for (const t of free) {
          const was = assign[t.id]; let bestM = was, bestC = cur;
          for (const mid of active) {
            if (mid === was) continue;
            assign[t.id] = mid;
            const c = cost(state, assign);
            if (c < bestC - 1e-6) { bestC = c; bestM = mid; }
          }
          assign[t.id] = bestM;
          if (bestM !== was) { cur = bestC; improved = true; }
          if (over()) break;
        }
        if (!improved && !over()) {
          swaps: for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
            const a = free[i].id, b = free[j].id;
            if (assign[a] === assign[b]) continue;
            [assign[a], assign[b]] = [assign[b], assign[a]];
            const c = cost(state, assign);
            if (c < cur - 1e-6) { cur = c; improved = true; break swaps; }
            [assign[a], assign[b]] = [assign[b], assign[a]];
            if ((j & 15) === 0 && over()) break swaps;
          }
        }
        if (!improved) break;
      }
      return { assign, cost: cur };
    }
    for (let round = 0; round < maxRounds; round++) {
      let bestMove = null, bestC = cur;
      for (const t of free) {
        const was = assign[t.id];
        for (const mid of active) {
          if (mid === was) continue;
          assign[t.id] = mid;
          const c = cost(state, assign);
          if (c < bestC - 1e-6) { bestC = c; bestMove = { type: 'move', t: t.id, to: mid }; }
        }
        assign[t.id] = was;
      }
      const trySwaps = free.length <= 24 || round % 4 === 3;
      if (trySwaps) for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
        const a = free[i].id, b = free[j].id;
        if (assign[a] === assign[b]) continue;
        [assign[a], assign[b]] = [assign[b], assign[a]];
        const c = cost(state, assign);
        if (c < bestC - 1e-6) { bestC = c; bestMove = { type: 'swap', a, b }; }
        [assign[a], assign[b]] = [assign[b], assign[a]];
      }
      if (!bestMove) break;
      if (bestMove.type === 'move') assign[bestMove.t] = bestMove.to;
      else [assign[bestMove.a], assign[bestMove.b]] = [assign[bestMove.b], assign[bestMove.a]];
      cur = bestC;
    }
    return { assign, cost: cur };
  }

  function gini(values) {
    const v = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
    const n = v.length, sum = v.reduce((a, b) => a + b, 0);
    if (n < 2 || sum === 0) return 0;
    let acc = 0;
    v.forEach((x, i) => { acc += (2 * (i + 1) - n - 1) * x; });
    return acc / (n * sum);
  }

  function fairnessScore(state, sim) {
    const active = state.members.filter(m => !m.away && sim.members[m.id].capacity > 0);
    const utils = active.map(m => Math.min(sim.members[m.id].util, 3));
    return Math.round(100 * (1 - gini(utils)));
  }

  function label(state, id, kind) {
    const list = kind === 'm' ? state.members : state.tasks;
    const x = list.find(y => y.id === id);
    return x ? (x.name || x.title) : '?';
  }

  // Best single change that helps the most, for a hand-made or stuck plan.
  function bestFix(state, assign) {
    const base = cost(state, assign);
    let best = null;
    const active = state.members.filter(m => !m.away).map(m => m.id);
    for (const t of state.tasks) {
      if (t.lock) continue;
      const was = assign[t.id];
      for (const mid of active) {
        if (mid === was) continue;
        assign[t.id] = mid;
        const c = cost(state, assign);
        if (!best || c < best.cost) best = { task: t.id, from: was || null, to: mid, cost: c };
      }
      assign[t.id] = was;
    }
    if (!best || best.cost >= base - 1e-6) return null;
    return best;
  }

  function flags(state, assign, sim) {
    sim = sim || simulate(state, assign);
    const out = [];
    const fmt = h => (Math.round(h * 10) / 10) + ' h';
    for (const m of state.members) {
      if (m.away) continue;
      const r = sim.members[m.id];
      if (r.util > 1.0001) out.push({ level: 'bad', kind: 'overload', member: m.id, text: m.name + ' has ' + fmt(r.hours) + ' of work but only ' + fmt(r.capacity) + ' free before the last deadline (' + Math.round(r.util * 100) + '%).' });
      else if (r.util > 0.85) out.push({ level: 'warn', kind: 'near', member: m.id, text: m.name + ' is at ' + Math.round(r.util * 100) + '% of their free time. One sick day and something slips.' });
    }
    const avail = state.members.filter(m => !m.away);
    for (const t of state.tasks) {
      const r = sim.tasks[t.id];
      if (!r) continue;
      if (!r.member) out.push({ level: 'bad', kind: 'unassigned', task: t.id, text: '"' + t.title + '" has nobody on it.' });
      else if (!Number.isFinite(r.finish)) out.push({ level: 'bad', kind: 'stuck', task: t.id, text: '"' + t.title + '" cannot be finished with the free time ' + label(state, r.member, 'm') + ' has.' });
      else if (r.late > 0) out.push({ level: 'bad', kind: 'late', task: t.id, text: '"' + t.title + '" finishes ' + r.late + (r.late === 1 ? ' day' : ' days') + ' after its deadline.' });
      if (t.skill && avail.length && !avail.some(m => skillLevel(m, t.skill) >= 2)) out.push({ level: 'warn', kind: 'gap', task: t.id, text: 'Nobody is confident at ' + t.skill + ' for "' + t.title + '". Plan time to learn it, or ask a teacher early.' });
    }
    return out;
  }

  function explain(state, assign, sim) {
    sim = sim || simulate(state, assign);
    const lines = {};
    const words = ['new to', 'learning', 'good at', 'strong at'];
    for (const t of state.tasks) {
      const r = sim.tasks[t.id];
      const m = state.members.find(x => x.id === (r && r.member));
      if (!m) { lines[t.id] = 'Not assigned yet.'; continue; }
      const lv = skillLevel(m, t.skill);
      const bits = [];
      if (t.lock === m.id) bits.push('you fixed this one');
      bits.push(m.name + ' is ' + words[lv] + ' ' + t.skill + (m.learn === t.skill && lv <= 1 ? ' and wants to learn it' : ''));
      const mr = sim.members[m.id];
      bits.push('their load is ' + Math.round(Math.min(mr.util, 9.99) * 100) + '% of their free time');
      if (r.late > 0) bits.push('still ' + r.late + ' day(s) late');
      lines[t.id] = bits.join(', ') + '.';
    }
    return lines;
  }

  // For every task that did not go to the strongest person for its skill, say who that was and why not.
  function expertCheck(state, assign, sim) {
    sim = sim || simulate(state, assign);
    const words = ['new to', 'learning', 'good at', 'strong at'];
    const active = state.members.filter(m => !m.away);
    const pctU = u => Math.round(Math.min(u, 9.99) * 100);
    const out = {};
    for (const t of state.tasks) {
      const r = sim.tasks[t.id]; if (!r || !r.member) continue;
      const left = Math.max(0, (Number(t.hours) || 0) - (Number(t.done) || 0)); if (left <= 0) continue;
      const who = active.find(m => m.id === r.member); if (!who) continue;
      const top = Math.max(...active.map(m => skillLevel(m, t.skill)));
      const lv = skillLevel(who, t.skill);
      if (lv >= top || top === 0) continue;
      // the strongest people, least loaded first
      const experts = active.filter(m => skillLevel(m, t.skill) === top).sort((a, b) => sim.members[a.id].util - sim.members[b.id].util);
      const ex = experts[0];
      let reason, kind;
      if (t.lock === who.id) { kind = 'fixed'; reason = `you fixed this task to ${who.name}`; }
      else if (state.mode === 'grow' && who.learn === t.skill) { kind = 'learn'; reason = `${who.name} wants to learn ${t.skill}, and the Grow skills style gives them the chance`; }
      else {
        const a2 = { ...assign, [t.id]: ex.id }, s2 = simulate(state, a2);
        const newLate = state.tasks.filter(x => s2.tasks[x.id] && sim.tasks[x.id] && s2.tasks[x.id].late > 0 && !(sim.tasks[x.id].late > 0));
        const exU = s2.members[ex.id].util, nowU = sim.members[ex.id].util, whoU = s2.members[who.id].util;
        if (newLate.length) {
          kind = 'late';
          const self = newLate.some(x => x.id === t.id), others = newLate.filter(x => x.id !== t.id).slice(0, 2).map(x => `"${x.title}"`);
          reason = self ? `they're booked up before the deadline, so this task would finish late` + (others.length ? ` and so would ${others.join(' and ')}` : '')
            : `they would then finish ${others.join(' and ')} late`;
        } else if (exU > 1.0001) {
          kind = 'over'; reason = `they would need ${pctU(exU)}% of their free time, more than they have`;
        } else {
          kind = 'even'; reason = `they would go from ${pctU(nowU)}% to ${pctU(exU)}% of their free time while ${who.name} is at ${pctU(whoU)}%, so this keeps the load more even`;
        }
      }
      out[t.id] = { task: t.id, expert: ex.id, expertName: ex.name, expertLevel: top, who: who.id, whoName: who.name, whoLevel: lv, kind,
        text: `${ex.name} is ${words[top]} ${t.skill}, but ${reason}. ${who.name} is ${words[lv]} ${t.skill}${kind === 'learn' ? '' : ' and has room'}.` };
    }
    return out;
  }

  function planText(state, assign, sim) {
    sim = sim || simulate(state, assign);
    const lines = ['Project plan (' + (state.project || 'our project') + ')', ''];
    for (const m of state.members) {
      if (m.away) { lines.push(m.name + ': away'); continue; }
      const mine = orderTasks(state.tasks).filter(t => sim.tasks[t.id] && sim.tasks[t.id].member === m.id);
      lines.push(m.name + ' (' + sim.members[m.id].hours + ' h, ' + Math.round(sim.members[m.id].util * 100) + '% of free time):');
      for (const t of mine) {
        const r = sim.tasks[t.id];
        const end = Number.isFinite(r.finish) ? addDays(state.start, r.finish) : 'not possible';
        lines.push('  - ' + t.title + ' (' + r.hours + ' h), done by ' + end + ', due ' + t.due);
      }
    }
    const f = flags(state, assign, sim);
    if (f.length) { lines.push('', 'Watch out:'); f.forEach(x => lines.push('  - ' + x.text)); }
    return lines.join('\n');
  }


  // ---- Deadline risk: replay the plan many times with realistic overruns ----
  function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  // Real tasks overrun: median ×1.4, mean about ×1.55, close to the 55.5 vs 33.9 days in Buehler et al. (1994).
  const OVERRUN = { median: 1.4, sigma: 0.45 };
  function forecast(state, assign, runs, seed) {
    runs = runs || 300;
    const r = rng(seed || 7);
    const onTime = {}; let allOk = 0; const finishDays = [];
    state.tasks.forEach(t => { onTime[t.id] = 0; });
    for (let k = 0; k < runs; k++) {
      const ov = {};
      for (const t of state.tasks) {
        const raw = Math.max(0, (Number(t.hours) || 0) - (Number(t.done) || 0));
        ov[t.id] = Math.round(raw * OVERRUN.median * Math.exp(OVERRUN.sigma * gauss(r)) * 10) / 10;
      }
      const sim = simulate({ ...state, hoursOverride: ov }, assign);
      let ok = true, last = 0;
      for (const t of state.tasks) {
        const x = sim.tasks[t.id];
        if (x && x.late === 0) onTime[t.id]++; else ok = false;
        if (x && Number.isFinite(x.finish)) last = Math.max(last, x.finish); else last = Infinity;
      }
      if (ok) allOk++;
      finishDays.push(last);
    }
    finishDays.sort((a, b) => a - b);
    const p = q => finishDays[Math.min(finishDays.length - 1, Math.floor(q * finishDays.length))];
    const tasks = {};
    for (const t of state.tasks) tasks[t.id] = onTime[t.id] / runs;
    return { runs, project: allOk / runs, tasks, p50: p(0.5), p90: p(0.9) };
  }

  // ---- Plain-text task list -> tasks (runs on the device, works offline) ----
  const LEX = {
    research: ['research', 'find', 'read', 'source', 'survey', 'interview', 'study', 'collect', 'investigate', 'explore', 'literature', 'look up'],
    writing: ['write', 'report', 'essay', 'script', 'draft', 'edit', 'proofread', 'article', 'summary', 'caption', 'notes', 'conclusion', 'introduction'],
    design: ['design', 'poster', 'slide', 'ppt', 'logo', 'layout', 'chart paper', 'decorate', 'draw', 'sketch', 'figma', 'banner', 'board', 'cover', 'ui'],
    coding: ['code', 'program', 'app', 'website', 'arduino', 'python', 'debug', 'deploy', 'build the site', 'api', 'game', 'html', 'bot'],
    data: ['data', 'graph', 'chart', 'excel', 'sheet', 'analyse', 'analyze', 'statistic', 'calculate', 'readings', 'table', 'plot'],
    presenting: ['present', 'pitch', 'rehearse', 'speech', 'talk', 'video', 'demo', 'record', 'viva', 'explain to judges'],
    building: ['build', 'model', 'assemble', 'make the', 'craft', 'cut', 'glue', 'solder', 'wire', 'construct', 'prototype', 'materials', 'buy'],
  };
  const TYPICAL = { research: 4, writing: 4, design: 3, coding: 5, data: 2, presenting: 2, building: 6 };
  const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  // On-device Naive Bayes model (skill_model.js), trained on example school tasks.
  function nbScores(text) {
    const M = (typeof self !== 'undefined' && self.CREWCAST_SKILL_MODEL) || (typeof global !== 'undefined' && global.CREWCAST_SKILL_MODEL);
    if (!M) return null;
    const stop = new Set(M.stop);
    const w = (text.toLowerCase().match(/[a-z]+/g) || []).filter(x => !stop.has(x));
    const toks = w.concat(w.slice(1).map((b, i) => w[i] + '_' + b));
    const out = {};
    for (const k of M.skills) { let sc = M.logprior[k]; for (const t of toks) { let known = false; for (const j of M.skills) if (M.loglik[j][t] !== undefined) { known = true; break; } if (known) sc += M.loglik[k][t] !== undefined ? M.loglik[k][t] : M.unk[k]; } out[k] = sc; }
    const mx = Math.max(...Object.values(out)); let z = 0; for (const k in out) { out[k] = Math.exp(out[k] - mx); z += out[k]; } for (const k in out) out[k] /= z;
    return out;
  }
  function guessSkill(text) {
    const tag = String(text).toLowerCase().match(/\(\s*(research|writing|design|coding|data|presenting|building)\s*\)/);
    if (tag) return tag[1];
    const nb = nbScores(text);
    const lex = lexSkill(text);
    if (!nb) return lex.best;
    let best = 'research', bs = -1;
    for (const k of SKILLS) { const sc = nb[k] + 0.08 * (lex.scores[k] || 0); if (sc > bs) { bs = sc; best = k; } }
    return best;
  }
  function lexSkill(text) {
    const w = ' ' + text.toLowerCase() + ' ';
    let best = 'research', score = 0; const scores = {};
    for (const k of SKILLS) {
      let s = 0; for (const word of LEX[k]) if (w.includes(word)) s += word.length > 4 ? 2 : 1;
      scores[k] = s;
      if (s > score) { score = s; best = k; }
    }
    return { best, scores };
  }
  function parseTaskText(text, start, deadline) {
    const out = [];
    const lines = String(text || '').split(/\n|;/).map(x => x.replace(/^\s*([-*•\d.)\]]+\s*)+/, '').trim()).filter(x => x.length > 2);
    lines.slice(0, 30).forEach((line, i) => {
      let rest = line, hours = null, due = null;
      const h = rest.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)\b/i);
      if (h) { hours = Math.min(40, Number(h[1])); rest = rest.replace(h[0], ' '); }
      const mm = rest.match(/(\d+(?:\.\d+)?)\s*(m|min|mins|minutes)\b/i);
      if (!h && mm) { hours = Math.max(0.5, Math.round(Number(mm[1]) / 30) / 2); rest = rest.replace(mm[0], ' '); }
      const lower = rest.toLowerCase();
      const iso = lower.match(/(\d{4})-(\d{2})-(\d{2})/);
      const dm = lower.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/);
      const inDays = lower.match(/\bin\s+(\d+)\s+days?\b/);
      const dayRe = d => new RegExp('\\b(?:(?:by|on|before|till|until|due)\\s+)?' + d.slice(0, 3) + '(?:' + d.slice(3) + ')?\\b', 'i');
      const dayName = DOW.find(d => dayRe(d).test(lower));
      if (iso) due = iso[0];
      else if (dm) { const sd = parseYmd(start); let y = sd.getFullYear(); const cand = new Date(y, MONTHS.indexOf(dm[2]), Number(dm[1])); if (cand < sd) cand.setFullYear(y + 1); due = ymd(cand); }
      else if (/\btomorrow\b/.test(lower)) due = addDays(start, 1);
      else if (/\btoday\b|\btonight\b/.test(lower)) due = start;
      else if (inDays) due = addDays(start, Number(inDays[1]));
      else if (/\bnext week\b/.test(lower)) due = addDays(start, 7);
      else if (dayName) { const target = DOW.indexOf(dayName); let d = 1; while (d <= 7 && parseYmd(addDays(start, d)).getDay() !== target) d++; due = addDays(start, d); }
      const cut = [iso && iso[0], dm && dm[0]].filter(Boolean);
      if (iso || dm) cut.forEach(c => { rest = rest.replace(new RegExp('\\b(?:(?:by|on|before|till|until|due)\\s+)?' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' '); });
      else if (/\btomorrow\b|\btoday\b|\btonight\b/i.test(rest)) rest = rest.replace(/\b(?:(?:by|on|before|till|until|due)\s+)?(tomorrow|today|tonight)\b/i, ' ');
      else if (inDays) rest = rest.replace(/\b(?:(?:due|done)\s+)?in\s+\d+\s+days?\b/i, ' ');
      else if (/\bnext week\b/i.test(rest)) rest = rest.replace(/\b(?:(?:by|before|due)\s+)?next week\b/i, ' ');
      else if (dayName) rest = rest.replace(dayRe(dayName), ' ');
      rest = rest.replace(/\s*,(\s*,)+/g, ',').replace(/^[\s,;:–-]+/, '');
      const title = rest.replace(/\((research|writing|design|coding|data|presenting|building)\)/i, '')
        .replace(/\b(by|on|before|till|until|due)\s+(\w+\s*){0,2}$/i, '').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/[\s,;:–-]+$/, '').trim();
      const sk = guessSkill(line);
      out.push({ title: (title || line).slice(0, 60), skill: sk, hours: hours || TYPICAL[sk] || 2, due: due || deadline || addDays(start, 7), after: [], guessed: { hours: !hours, due: !due } });
    });
    return out;
  }

  // ---- Random school teams, for the built-in benchmark ----
  function randomProject(r, start) {
    const pick = a => a[Math.floor(r() * a.length)];
    const size = 3 + Math.floor(r() * 3);
    const members = Array.from({ length: size }, (_, i) => {
      const skills = {}; SKILLS.forEach(k => skills[k] = r() < 0.25 ? 3 : r() < 0.35 ? 2 : r() < 0.5 ? 1 : 0);
      return { id: 'm' + i, name: 'M' + i, weekday: pick([0.5, 1, 1, 1.5, 2, 2.5]), weekend: pick([1, 2, 3, 3, 4, 5]), skills };
    });
    const days = 7 + Math.floor(r() * 15), nt = 5 + Math.floor(r() * 6);
    const tasks = Array.from({ length: nt }, (_, i) => ({ id: 't' + i, title: 'T' + i, skill: pick(SKILLS), hours: pick([1, 2, 2, 3, 4, 5, 6, 8]), due: addDays(start, Math.max(2, Math.round(days * (0.3 + 0.7 * r())))), after: i > 0 && r() < 0.3 ? ['t' + Math.floor(r() * i)] : [] }));
    return { start, factor: 1.3, members, tasks };
  }
  function skillOnly(state) {
    const a = {};
    for (const t of state.tasks) { let b = null, l = -1; for (const m of state.members) { if (m.away) continue; const v = skillLevel(m, t.skill); if (v > l) { l = v; b = m.id; } } a[t.id] = b; }
    return a;
  }
  function evalPlan(state, assign) {
    const sim = simulate(state, assign);
    return { score: fairnessScore(state, sim), late: state.tasks.filter(t => sim.tasks[t.id].late > 0).length, over: state.members.filter(m => !m.away && sim.members[m.id].util > 1.0001).length };
  }

  // ---- Crewcast: a day-by-day storm forecast for each person ----
  // Pressure on day d = hours still to do on tasks due by d+2, divided by free hours from d to d+2.
  // Above 1 means the work cannot fit: a storm.
  function pressureMap(state, sim, horizon) {
    const out = {};
    for (const m of state.members) {
      const arr = [];
      for (let d = 0; d <= horizon; d++) {
        let demand = 0;
        for (const t of state.tasks) {
          const r = sim.tasks[t.id];
          if (!r || r.member !== m.id) continue;
          const due = daysBetween(state.start, t.due);
          if (due > d + 2) continue;
          const doneBefore = (sim.alloc[t.id] || []).reduce((a, [day, h]) => a + (day < d ? h : 0), 0);
          const left = Math.max(0, r.hours - doneBefore);
          if (left > 1e-9) demand += left;
        }
        let cap = 0;
        for (let k = d; k <= d + 2; k++) cap += capacityOn(m, state.start, k);
        arr.push(demand <= 1e-9 ? 0 : cap <= 1e-9 ? 9 : Math.min(9, demand / cap));
      }
      out[m.id] = arr;
    }
    return out;
  }
  function weatherOf(pStorm, meanP, cap) {
    if (pStorm >= 0.5) return 'storm';
    if (pStorm >= 0.2 || meanP >= 0.85) return 'rain';
    if (meanP >= 0.45) return 'cloud';
    if (cap === 0 && meanP === 0) return 'off';
    return 'sun';
  }
  function stormcast(state, assign, runs, seed) {
    runs = runs || 300;
    const r = rng(seed || 13);
    const H = horizonOf(state);
    const storms = {}, sums = {};
    for (const m of state.members) { storms[m.id] = new Array(H + 1).fill(0); sums[m.id] = new Array(H + 1).fill(0); }
    for (let k = 0; k < runs; k++) {
      const ov = {};
      for (const t of state.tasks) {
        const raw = Math.max(0, (Number(t.hours) || 0) - (Number(t.done) || 0));
        ov[t.id] = Math.round(raw * OVERRUN.median * Math.exp(OVERRUN.sigma * gauss(r)) * 10) / 10;
      }
      const st = { ...state, hoursOverride: ov };
      const sim = simulate(st, assign);
      const pm = pressureMap(st, sim, H);
      for (const m of state.members) for (let d = 0; d <= H; d++) { const v = pm[m.id][d]; sums[m.id][d] += v; if (v > 1.0001) storms[m.id][d]++; }
    }
    const days = [];
    let stormDays = 0;
    const people = {};
    for (const m of state.members) {
      people[m.id] = [];
      for (let d = 0; d <= H; d++) {
        const p = storms[m.id][d] / runs, mean = sums[m.id][d] / runs, cap = capacityOn(m, state.start, d);
        const w = m.away ? 'off' : weatherOf(p, mean, cap);
        if (w === 'storm') stormDays++;
        people[m.id].push({ day: d, storm: p, pressure: mean, weather: w });
      }
    }
    for (let d = 0; d <= H; d++) {
      let worst = 0; for (const m of state.members) if (!m.away) worst = Math.max(worst, people[m.id][d].storm);
      days.push({ day: d, date: addDays(state.start, d), storm: worst });
    }
    return { runs, horizon: H, people, days, stormDays };
  }
  // The single task move that best clears one person's storm on one day.
  function clearStorm(state, assign, memberId, day, runs) {
    runs = runs || 120;
    const base = stormcast(state, assign, runs, 21);
    const before = base.people[memberId][day].storm;
    const total = sc => Object.values(sc.people).reduce((a, arr) => a + arr.reduce((b, x) => b + x.storm, 0), 0);
    const baseTotal = total(base);
    const H = base.horizon;
    let best = null;
    const others = state.members.filter(m => !m.away && m.id !== memberId);
    for (const t of state.tasks) {
      if (assign[t.id] !== memberId || t.lock) continue;
      const due = daysBetween(state.start, t.due);
      if (due < day || due > Math.min(H, day + 4)) continue;
      for (const o of others) {
        const a2 = { ...assign, [t.id]: o.id };
        const sc = stormcast(state, a2, runs, 21);
        const after = sc.people[memberId][day].storm, tot = total(sc);
        const gain = (before - after) * 3 + (baseTotal - tot) - 0.3 * Math.max(0, cost(state, a2) - cost(state, assign)) / 100;
        if (after < before - 0.05 && (!best || gain > best.gain)) best = { task: t.id, from: memberId, to: o.id, before, after, totalBefore: baseTotal, totalAfter: tot, gain };
      }
    }
    return best;
  }

  const api = { expertCheck, SKILLS, MODES, paceOf, stormcast, clearStorm, pressureMap, forecast, parseTaskText, guessSkill, nbScores, lexSkill, randomProject, skillOnly, evalPlan, rng, simulate, cost, optimize, flags, explain, fairnessScore, gini, bestFix, planText, orderTasks, effHours, addDays, daysBetween, ymd, parseYmd, capacityOn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Crewcast = api;
})(typeof self !== 'undefined' ? self : this);
