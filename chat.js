// Ask Crewcast: a plan assistant that runs on this device.
// It reads plain questions and commands, answers from the real planning engine (the same plan,
// forecast and explanations the page shows), and changes the plan only through the page's own
// functions, so every change has Undo. It runs entirely on the device, so the team's plan never leaves the browser.
(function (root) {
  'use strict';

  // ---------- words ----------
  const STOP = new Set('a an the to for of on in at by with and or is are was be it its this that these those my our your their his her me us we i you he she they them do does did doing done get got gets have has had not no yes please can could would should will shall may might what whats which who whos whom why how when where task tasks job work one ones from into onto out about than then so if just also any all some more most less least much many very really there here off up down over under again let lets make go give move assign hand put switch swap reassign instead someone somebody anyone person people crew team teammate teammates'.split(' '));
  const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const LV = ['new to', 'learning', 'good at', 'strong at'];
  const norm = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const words = s => norm(s).replace(/'s\b/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const pct = x => Math.round((Number(x) || 0) * 100) + '%';
  const plural = (n, a, b) => `${n} ${n === 1 ? a : (b || a + 's')}`;
  const listOf = arr => arr.length <= 1 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  const q = t => `"${t}"`;

  // ---------- finding people, tasks and days in a sentence ----------
  function findMembers(text, S) {
    const w = words(text), out = [];
    for (const m of S.members) {
      const nw = words(m.name); if (!nw.length) continue;
      const first = nw[0];
      let at = -1;
      for (let i = 0; i < w.length; i++) if (w[i] === first || (first.length >= 4 && w[i].length >= 4 && (w[i].startsWith(first.slice(0, 4)) && Math.abs(w[i].length - first.length) <= 2))) { at = i; break; }
      if (at >= 0) out.push({ m, at });
    }
    return out.sort((a, b) => a.at - b.at).map(x => x.m);
  }
  // Score every task by the words it shares with the sentence; skill words count a little.
  function findTasks(text, S, skip) {
    const w = words(text).filter(x => !STOP.has(x) && !(skip || []).includes(x));
    if (!w.length) return [];
    const ws = new Set(w), scored = [];
    for (const t of S.tasks) {
      const tw = words(t.title).filter(x => !STOP.has(x));
      let s = 0;
      for (const x of tw) {
        if (ws.has(x)) s += 2;
        else if (x.length >= 4 && w.some(y => y.length >= 4 && (y.startsWith(x.slice(0, 4)) || x.startsWith(y.slice(0, 4))))) s += 1;
      }
      if (ws.has(t.skill)) s += 0.6;
      if (s > 0) scored.push({ t, s: s / Math.sqrt(Math.max(1, tw.length)) });
    }
    scored.sort((a, b) => b.s - a.s);
    if (!scored.length) return [];
    const top = scored[0].s;
    return scored.filter(x => x.s >= top - 1e-9).map(x => x.t);
  }
  function dayIndex(text, S, FL) {
    const s = norm(text), start = FL.parseYmd(S.start);
    const H = Math.max(0, FL.daysBetween(S.start, S.deadline || S.start)) + 7;
    const idx = ymd => FL.daysBetween(S.start, ymd);
    if (/\btoday\b|\btonight\b/.test(s)) return [idx(FL.ymd(new Date()))];
    if (/\btomorrow\b/.test(s)) return [idx(FL.ymd(new Date())) + 1];
    if (/\b(this|the|next|on the|at the) weekend\b|\bweekend\b/.test(s)) { const g = start.getDay(); const sat = g === 0 ? -1 : (6 - g); const out = [sat, sat + 1].filter(d => d >= 0); if (/\bnext weekend\b/.test(s)) return out.map(d => d + 7); return out; }
    if (/\b(this|the whole|all) week\b/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
    let m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) return [idx(m[0])];
    m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/) || s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
    if (m) {
      const day = Number(/\d/.test(m[1]) ? m[1] : m[2]), mon = MON.indexOf((/\d/.test(m[1]) ? m[2] : m[1]).slice(0, 3));
      let y = start.getFullYear(), dt = new Date(y, mon, day);
      if (FL.daysBetween(S.start, FL.ymd(dt)) < -60) dt = new Date(y + 1, mon, day);
      return [idx(FL.ymd(dt))];
    }
    for (let k = 0; k < 7; k++) {
      const name = DOW[k];
      if (new RegExp('\\b' + name.slice(0, 3) + '(?:' + name.slice(3) + ')?s?\\b').test(s)) {
        let d = (k - start.getDay() + 7) % 7;
        if (/\bnext\b/.test(s) && d < 7) d += 7;
        return d <= H ? [d] : [];
      }
    }
    return null;
  }
  const dayWord = (FL, S, d) => FL.parseYmd(FL.addDays(S.start, d)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  // ---------- reading the plan ----------
  const ownerOf = (plan, id) => plan.sim.tasks[id] && plan.sim.tasks[id].member;
  const nameOf = (S, id) => (S.members.find(m => m.id === id) || {}).name || 'nobody';
  const lvl = (m, skill) => Math.max(0, Math.min(3, Number((m.skills || {})[skill]) || 0));
  const left = t => Math.max(0, (Number(t.hours) || 0) - (Number(t.done) || 0));
  function engineState(S) {
    return { ...S, tasks: S.tasks.map(t => ({ ...t, hours: Number(t.hours) || 0, done: Number(t.done) || 0, after: (t.after || []).filter(Boolean) })), members: S.members.map(m => ({ ...m, weekday: Number(m.weekday) || 0, weekend: Number(m.weekend) || 0 })) };
  }
  function stormsIn(plan, m, from, to) {
    const arr = (plan.sc && plan.sc.people[m.id]) || [];
    return arr.filter(c => c.day >= from && c.day <= to && c.weather === 'storm');
  }

  // ---------- understanding a message ----------
  function intentOf(text, ctx) {
    const s = norm(text).trim(), S = ctx.S;
    if (!s) return { kind: 'empty' };
    if (/^(undo|undo (that|it|this)|put it back|go back|revert( that)?|cancel that)[.!]*$/.test(s)) return { kind: 'undo' };
    if (/^(redo)[.!]*$/.test(s)) return { kind: 'redo' };
    if (ctx.pending && /^(yes|yep|yeah|sure|ok|okay|do it|apply( it)?|go ahead|make it so|please do|confirm)\b/.test(s)) return { kind: 'apply' };
    if (ctx.pending && /^(no|nope|nah|never ?mind|forget it|don't|leave it)\b/.test(s)) return { kind: 'dismiss' };
    if (/^(hi|hey|hello|yo|hiya|good (morning|afternoon|evening))\b[!.]*$/.test(s)) return { kind: 'hello' };
    if (/^(help|help me|what can (you|i) (do|ask)|how do i use|examples?|commands?)\b/.test(s) && s.length < 60) return { kind: 'help' };
    if (/\b(focus|priorit\w*|first|next steps?|most important|most urgent|start with|needs? attention|right away)\b/.test(s) && /\b(what|which|where|should|we|us|team)\b/.test(s) && !findMembers(s, S).length) return { kind: 'focus' };
    if (/\b(thanks|thank you|thx|cheers|nice|great|cool)\b/.test(s) && s.length < 30) return { kind: 'thanks' };
    if (/\b(clear|fix|sort out|get rid of|remove)\b.*\b(storms?|overload|all)\b/.test(s)) return { kind: 'clear' };
    if (/\blet crewcast (choose|pick|decide)\b|\bunlock\b|\bunpin\b|\bunfix\b/.test(s)) return { kind: 'release' };
    const mv = s.match(/\b(move|give|assign|hand|reassign|pass|switch|put)\b(.*)\b(to|onto|over to)\b(.*)$/);
    if (mv && !/^(what|why|how|who|when|where|did|does|do|was|were|is|are|has|have)\b/.test(s)) return { kind: 'move', taskText: mv[2], whoText: mv[4] };
    if (/\b(what if|what happens if|suppose|imagine|if)\b/.test(s) && /\b(out|away|off|busy|sick|ill|unavailable|can'?t (make it|come|work)|cannot|absent|travell?ing|on holiday|on vacation|drops? out|leaves?|quits?)\b/.test(s)) return { kind: 'whatif' };
    if (/\b(is|are|will be|'s)\s+(out|away|off|sick|ill|busy|unavailable|absent)\b/.test(s) && findMembers(s, S).length) return { kind: 'whatif' };
    if (/\b(compare[ds]?|comparing|versus|vs\.?|difference between)\b/.test(s) && findMembers(s, S).length >= 2) return { kind: 'compare' };
    if (/\b(realistic|achievable|doable|feasible|make the deadline|make it in time|finish (it |everything |the project )?(on time|in time)|will we (finish|make it)|can we (finish|make it)|on schedule)\b/.test(s) && !findTasks(s, S, ['finish', 'time', 'deadline']).length) return { kind: 'realistic' };
    if (skillOf(s) && /\b(who|whom|best|strongest|good|great|expert|knows?|skilled|better|top)\b/.test(s) && !/\bwhy\b/.test(s)) return { kind: 'skill', skill: skillOf(s) };
    if (/\b(free|available|has time|have time|spare)\b/.test(s) && dayIndex(s, S, ctx.FL) && dayIndex(s, S, ctx.FL).length) return { kind: 'freeday' };
    if (/\b(why|how come|what made (you|crewcast|it))\b/.test(s)) return { kind: 'why' };
    if (/\b(overload\w*|storms?|stormy|busiest|swamped|too much|struggling|stressed|burn\w* out|burnout|overwork\w*|drowning|needs? (the most )?help)\b/.test(s)) return { kind: 'storms' };
    if (/\btake (something|some work|some tasks?|a task|stuff|work|things) off\b/.test(s)) return { kind: 'room' };
    if (/\b(free time|spare time|lightest|least busy|who can take|room for|has room|most room|breathing room|more room|any room|has capacity|capacity|space for|who'?s free|most free)\b/.test(s)) return { kind: 'room' };
    if (/\b(how are we|how'?s it going|how is it going|status|summary|overview|on track|fairness|score|how fair)\b/.test(s)) return { kind: 'status' };
    if (/\b(when|late|finish|done by|on time|due|deadline)\b/.test(s) && findTasks(s, S).length) return { kind: 'when' };
    if (/\b(late|behind|running late|miss|overrun\w*|slip\w*|shaky|wobbly|at risk)\b/.test(s)) return { kind: 'late' };
    if (/^(when|how long)\b/.test(s)) return { kind: 'whenmissing' };
    const ms = findMembers(s, S);
    if (ms.length && (/\b(doing|tasks?|work(ing)?|plate|jobs?|load|week|schedule|busy|assigned|has|have|on)\b/.test(s) || words(s).length <= 3)) return { kind: 'person', m: ms[0] };
    if (findTasks(s, S).length) return { kind: 'task' };
    return { kind: 'unknown' };
  }
  const SKILL_WORDS = { research: /\b(research\w*|investigat\w*|sources?|finding out)\b/, writing: /\b(writ\w*|essays?|reports?|editing|proofread\w*)\b/, design: /\b(design\w*|posters?|slides|layout|visuals?|drawing|art)\b/, coding: /\b(cod(e|ing|er)|programm\w*|software|apps?|websites?)\b/, data: /\b(data|maths?|math|statistics|stats|graphs?|charts?|spreadsheets?|analys\w*)\b/, presenting: /\b(present\w*|speak\w*|speech\w*|pitch\w*|talk\w*)\b/, building: /\b(build\w*|models?|making|craft\w*|hands[- ]on|construct\w*)\b/ };
  function skillOf(s) { for (const k of Object.keys(SKILL_WORDS)) if (SKILL_WORDS[k].test(s)) return k; return ''; }

  // ---------- answers (pure: they read the plan and return words, plus an action to run) ----------
  function answer(text, ctx, routed) {
    const { S, plan, FL } = ctx;
    const it = routed || intentOf(text, ctx);
    if (it.kind === 'empty') return { text: '' };
    if (!plan || !S.members.length || !S.tasks.length) {
      if (['hello', 'help', 'thanks'].includes(it.kind)) return { text: helpText(ctx) };
      return { text: 'There is no plan yet. Add your crew and tasks first, or load a sample from the Project tab, and I can answer from it.' };
    }
    const H = plan.sc ? plan.sc.horizon : 13;
    switch (it.kind) {
      case 'hello': return { text: `Hi. I read the plan on this page and can change it for you. ${summaryLine(ctx)} Ask me who is overloaded, why someone got a task, or what happens if someone is out.` };
      case 'thanks': return { text: 'Any time. Undo is always one message away.' };
      case 'help': return { text: helpText(ctx) };
      case 'undo': return { text: 'Undoing the last change.', act: { type: 'undo' } };
      case 'redo': return { text: 'Putting the change back.', act: { type: 'redo' } };
      case 'dismiss': return { text: 'Okay, nothing changed.', clearPending: true };
      case 'apply': return applyPending(ctx);
      case 'status': return { text: summaryLine(ctx, true) };
      case 'storms': return stormsAnswer(text, ctx, H);
      case 'room': return roomAnswer(ctx);
      case 'late': return lateAnswer(ctx);
      case 'clear': {
        const n = plan.sc ? plan.sc.stormDays : 0;
        if (!n) return { text: 'There are no storm days to clear. The forecast is clear for everyone.' };
        return { text: `Looking for task moves that clear the ${plural(n, 'storm day')} without making anything late. Each move shows on the page, and Undo puts them all back.`, act: { type: 'clear' } };
      }
      case 'release': {
        const t = findTasks(text, S)[0];
        if (!t) return { text: 'Which task should Crewcast choose for again? Say its name, for example "let Crewcast choose the poster".' };
        if (!t.lock) return { text: `Crewcast already picks who does ${q(t.title)}.` };
        return { text: `Crewcast will pick who does ${q(t.title)} again.`, act: { type: 'move', task: t.id, to: '' } };
      }
      case 'move': return moveAnswer(it, ctx);
      case 'whatif': return whatIfAnswer(text, ctx);
      case 'why': return whyAnswer(text, ctx);
      case 'compare': return compareAnswer(text, ctx);
      case 'realistic': return realisticAnswer(ctx);
      case 'focus': return focusAnswer(ctx);
      case 'skill': return skillAnswer(it.skill, ctx);
      case 'freeday': return freeDayAnswer(text, ctx);
      case 'when': return whenAnswer(text, ctx);
      case 'whenmissing': return { text: `Which task? I know ${S.tasks.length > 4 ? S.tasks.slice(0, 4).map(t => q(t.title)).join(', ') + ' and ' + (S.tasks.length - 4) + ' more' : listOf(S.tasks.map(t => q(t.title)))}.` };
      case 'person': return personAnswer(it.m, ctx);
      case 'task': {
        const ts = findTasks(text, S);
        if (ts.length > 1) return { text: `Did you mean ${listOf(ts.slice(0, 3).map(t => q(t.title)))}? Say a bit more of the name.` };
        const t = ts[0], who = ownerOf(plan, t.id);
        return { text: `${q(t.title)} is with ${nameOf(S, who)}. ${plan.why[t.id] || ''}`.trim() };
      }
      default: return { free: true, text: `I'm not sure what you mean yet. You could ask:\n` + examples(ctx).slice(0, 3).map(e => '• ' + e).join('\n') };
    }
  }

  function summaryLine(ctx, long) {
    const { plan, FL } = ctx;
    const storms = plan.sc ? plan.sc.stormDays : 0, late = FL.evalPlan(plan.st, plan.assign).late;
    const chance = plan.risk ? Math.round(plan.risk.project * 100) : null;
    let s = `Fairness is ${plan.score} out of 100, with ${plural(storms, 'storm day')} ahead and ${plural(late, 'task')} finishing late.`;
    if (long && chance != null) s += ` In ${plan.risk.runs} replays with realistic overruns, everything lands on time ${chance}% of the time.`;
    if (long && plan.base) s += ` Giving each task to whoever is best at it would score ${plan.base.score}.`;
    return s;
  }
  function stormsAnswer(text, ctx, H) {
    const { S, plan, FL } = ctx;
    const days = dayIndex(text, S, FL);
    const from = days && days.length ? Math.min(...days) : 0, to = days && days.length ? Math.max(...days) : H;
    const contiguous = days && days.length > 1 && to - from === days.length - 1;
    const span = days && days.length ? (days.length === 1 ? 'on ' + dayWord(FL, S, from) : contiguous ? 'between ' + dayWord(FL, S, from) + ' and ' + dayWord(FL, S, to) : 'on ' + listOf(days.map(d => dayWord(FL, S, d)))) : 'in the forecast';
    const keep = d => !days || !days.length || days.includes(d);
    const rows = S.members.filter(m => !m.away).map(m => ({ m, st: stormsIn(plan, m, from, to).filter(c => keep(c.day)), util: plan.sim.members[m.id] ? plan.sim.members[m.id].util : 0 })).filter(r => r.st.length).sort((a, b) => b.st.length - a.st.length || b.util - a.util);
    if (!rows.length) {
      const busiest = S.members.filter(m => !m.away).sort((a, b) => (plan.sim.members[b.id].util || 0) - (plan.sim.members[a.id].util || 0))[0];
      return { text: `Nobody is in a storm ${span}.` + (busiest ? ` The fullest week is ${busiest.name}'s, at ${pct(Math.min(plan.sim.members[busiest.id].util, 9.99))} of their free time.` : '') };
    }
    const lines = rows.map(r => `${r.m.name}: ${plural(r.st.length, 'storm day')} (${r.st.slice(0, 3).map(c => dayWord(FL, S, c.day) + ' ' + pct(c.storm)).join(', ')}${r.st.length > 3 ? ', …' : ''})`);
    const first = rows[0];
    return { text: `${rows.length === 1 ? first.m.name + ' is' : rows.length + ' people are'} overloaded ${span}.\n` + lines.map(l => '• ' + l).join('\n') + `\nSay "clear the storms" and I'll look for moves, or tap a storm in the forecast.`, focus: { m: first.m.id, d: first.st[0].day } };
  }
  function roomAnswer(ctx) {
    const { S, plan } = ctx;
    const rows = S.members.filter(m => !m.away).map(m => ({ m, u: plan.sim.members[m.id] ? plan.sim.members[m.id].util : 0 })).sort((a, b) => a.u - b.u);
    if (!rows.length) return { text: 'Everyone is marked away.' };
    const top = rows[0];
    return { text: `${top.m.name} has the most room, using ${pct(Math.min(top.u, 9.99))} of their free time.\n` + rows.map(r => `• ${r.m.name}: ${pct(Math.min(r.u, 9.99))}`).join('\n') };
  }
  function lateAnswer(ctx) {
    const { S, plan } = ctx;
    const late = S.tasks.filter(t => plan.sim.tasks[t.id] && plan.sim.tasks[t.id].late > 0);
    const shaky = S.tasks.filter(t => plan.risk && plan.risk.tasks[t.id] < 0.6 && !late.includes(t)).sort((a, b) => plan.risk.tasks[a.id] - plan.risk.tasks[b.id]);
    if (!late.length && !shaky.length) return { text: 'Nothing is planned to finish late, and every task lands on time in most replays.' };
    let s = late.length ? `${plural(late.length, 'task')} would finish late as planned:\n` + late.map(t => `• ${q(t.title)} (${nameOf(S, ownerOf(plan, t.id))}), ${plural(plan.sim.tasks[t.id].late === Infinity ? 0 : plan.sim.tasks[t.id].late, 'day')} late`).join('\n') : 'Nothing is planned to finish late.';
    if (shaky.length) s += `\nOn time in fewer than 6 of 10 replays: ${listOf(shaky.slice(0, 3).map(t => `${q(t.title)} (${pct(plan.risk.tasks[t.id])})`))}. Start these first.`;
    return { text: s };
  }
  function personAnswer(m, ctx) {
    const { S, plan, FL } = ctx;
    if (m.away) return { text: `${m.name} is marked away, so they have no tasks.` };
    const mine = S.tasks.filter(t => ownerOf(plan, t.id) === m.id && left(t) > 0);
    const u = plan.sim.members[m.id] ? plan.sim.members[m.id].util : 0, st = stormsIn(plan, m, 0, plan.sc ? plan.sc.horizon : 13);
    if (!mine.length) return { text: `${m.name} has nothing open right now.` };
    return { text: `${m.name} has ${plural(mine.length, 'open task')}, using ${pct(Math.min(u, 9.99))} of their free time${st.length ? ', with ' + plural(st.length, 'storm day') : ''}.\n` + mine.map(t => `• ${q(t.title)}: ${t.skill}, ${Math.round(left(t) * 10) / 10} h left, due ${dayWord(FL, S, FL.daysBetween(S.start, t.due))}`).join('\n') };
  }
  function whenAnswer(text, ctx) {
    const { S, plan, FL } = ctx;
    const ts = findTasks(text, S);
    if (ts.length > 1) return { text: `Which one: ${listOf(ts.slice(0, 3).map(t => q(t.title)))}?` };
    const t = ts[0], r = plan.sim.tasks[t.id];
    if (!r || !r.member) return { text: `${q(t.title)} has nobody who can do it yet.` };
    const due = dayWord(FL, S, FL.daysBetween(S.start, t.due));
    if (!Number.isFinite(r.finish)) return { text: `${q(t.title)} does not fit before the end of the plan as it stands. It is due ${due}.` };
    const fin = dayWord(FL, S, r.finish), odds = plan.risk ? plan.risk.tasks[t.id] : null;
    return { text: `${nameOf(S, r.member)} should finish ${q(t.title)} on ${fin}, ${r.late > 0 ? plural(r.late, 'day') + ' after it is due on ' + due : 'in time for ' + due}.` + (odds != null ? ` It lands on time in ${pct(odds)} of replays.` : '') };
  }

  function moveAnswer(it, ctx) {
    const { S, plan } = ctx;
    const who = findMembers(it.whoText, S)[0];
    const ts = findTasks(it.taskText, S, who ? words(who.name) : []);
    if (!who) {
      const anyone = /\b(someone|anyone|somebody|whoever)\b/.test(norm(it.whoText));
      if (anyone && ts.length === 1) return { text: `Crewcast will pick who does ${q(ts[0].title)}.`, act: { type: 'move', task: ts[0].id, to: '' } };
      return { text: `Who should get it? I know ${listOf(S.members.map(m => m.name))}.` };
    }
    if (!ts.length) return { text: `Which task should go to ${who.name}? Say part of its name, for example ${q(S.tasks[0].title)}.` };
    if (ts.length > 1) return { text: `Which one should go to ${who.name}: ${listOf(ts.slice(0, 3).map(t => q(t.title)))}?` };
    const t = ts[0];
    if (who.away) return { text: `${who.name} is marked away, so I can't give them ${q(t.title)}.` };
    if (ownerOf(plan, t.id) === who.id && t.lock === who.id) return { text: `${q(t.title)} is already fixed to ${who.name}.` };
    const lv = lvl(who, t.skill);
    return { text: `Giving ${q(t.title)} to ${who.name}, who is ${LV[lv]} ${t.skill}. The plan re-balances around it.`, act: { type: 'move', task: t.id, to: who.id } };
  }

  function whyAnswer(text, ctx) {
    const { S, plan, FL } = ctx;
    const ms = findMembers(text, S), ts = findTasks(text, S, ms.flatMap(m => words(m.name)));
    if (!ts.length) {
      if (ms.length) {
        const m = ms[0], st = stormsIn(plan, m, 0, plan.sc ? plan.sc.horizon : 13);
        if (/\b(storm|overload|busy|swamped|stress)/.test(norm(text)) && st.length) {
          const c = st[0], mine = S.tasks.filter(t => ownerOf(plan, t.id) === m.id && left(t) > 0 && Math.abs(FL.daysBetween(S.start, t.due) - c.day) <= 2);
          return { text: `${m.name} has a ${pct(c.storm)} storm chance on ${dayWord(FL, S, c.day)} because ${mine.length ? listOf(mine.map(t => q(t.title))) + (mine.length === 1 ? ' is' : ' are') + ' due around then' : 'their tasks pile up around then'} and they have ${m.weekday} h on school days. Say "clear the storms" or move one of those tasks.`, focus: { m: m.id, d: c.day } };
        }
        if (/\b(storm|overload|busy|swamped|stress)/.test(norm(text))) { const u = plan.sim.members[m.id] ? plan.sim.members[m.id].util : 0; return { text: `${m.name} has no storm days in the forecast. They are using ${pct(Math.min(u, 9.99))} of their free time, so they have some slack.` }; }
        return personAnswer(m, ctx);
      }
      return { text: 'Which task do you mean? Say part of its name, for example: why does ' + (S.members[0] ? S.members[0].name : 'Zara') + ' have ' + q(S.tasks[0].title) + '?' };
    }
    if (ts.length > 1) return { text: `Which one: ${listOf(ts.slice(0, 3).map(t => q(t.title)))}?` };
    const t = ts[0], cur = ownerOf(plan, t.id), curM = S.members.find(m => m.id === cur);
    if (!curM) return { text: `Nobody has ${q(t.title)} yet, because nobody who is available can fit it.` };
    const neg = /\b(didn'?t|did not|doesn'?t|does not|not|isn'?t|wasn'?t|instead|rather than)\b/.test(norm(text));
    const other = ms.find(m => m.id !== cur);
    if (other) {
      // "why didn't Riya get the design task?" — try it, and say what would happen
      if (other.away) return { text: `${other.name} is marked away, so they can't take anything.` };
      const ex = plan.experts && plan.experts[t.id];
      if (ex && ex.expert === other.id) return { text: ex.text + ` To do it anyway, say: give ${shortTitle(t)} to ${other.name}.` };
      const a2 = { ...plan.assign, [t.id]: other.id }, s2 = FL.simulate(plan.st, a2);
      const lvO = lvl(other, t.skill), lvC = lvl(curM, t.skill);
      const newLate = S.tasks.filter(x => s2.tasks[x.id] && plan.sim.tasks[x.id] && s2.tasks[x.id].late > 0 && !(plan.sim.tasks[x.id].late > 0));
      const uO = s2.members[other.id].util, uO0 = plan.sim.members[other.id].util, uC = s2.members[cur].util;
      const bits = [];
      if (t.lock === cur) bits.push(`you fixed it to ${curM.name}`);
      if (lvO < lvC) bits.push(`${curM.name} is ${LV[lvC]} ${t.skill} and ${other.name} is ${LV[lvO]} it`);
      if (newLate.length) bits.push(`${listOf(newLate.slice(0, 2).map(x => q(x.title)))} would then finish late`);
      if (uO > 1.0001) bits.push(`${other.name} would need ${pct(Math.min(uO, 9.99))} of their free time, more than they have`);
      else if (!newLate.length && lvO >= lvC) bits.push(`${other.name} would go from ${pct(uO0)} to ${pct(uO)} of their free time while ${curM.name} drops to ${pct(uC)}, which is less even overall`);
      if (!bits.length) bits.push(`the whole plan scores a little better this way`);
      return { text: `${q(t.title)} went to ${curM.name} instead of ${other.name} because ${listOf(bits)}. If you want it anyway, say: give ${shortTitle(t)} to ${other.name}. Undo puts it back.` };
    }
    let s = `${q(t.title)} is with ${curM.name}: ${plan.why[t.id] || ''}`;
    const ex = plan.experts && plan.experts[t.id];
    if (ex) s += ` ${ex.text}`;
    else if (!neg) s += ` Nobody is stronger at ${t.skill} than ${curM.name}.`;
    return { text: s.trim() };
  }
  const shortTitle = t => q(t.title);

  // "what if Aarav is out Thursday?" — re-plan a copy and compare, then offer to make it real.
  function whatIfAnswer(text, ctx) {
    const { S, plan, FL } = ctx;
    const ms = findMembers(text, S);
    if (!ms.length) return { text: `Who would be out? I know ${listOf(S.members.map(m => m.name))}.` };
    const m = ms[0];
    let days = dayIndex(text, S, FL);
    const whole = !days || /\b(drops? out|leaves?|quits?|for good|the whole (project|time)|entirely)\b/.test(norm(text));
    if (whole) days = null;
    const dates = days ? days.filter(d => d >= 0).map(d => FL.addDays(S.start, d)) : [];
    if (days && !dates.length) return { text: 'That day has already passed in this plan. Pick a day from today on.' };
    const change = st => ({ ...st, members: st.members.map(x => x.id !== m.id ? x : whole ? { ...x, away: true } : { ...x, off: [...new Set([...(x.off || []), ...dates])] }) });
    const base = engineState(S), st2 = change(base);
    const size = S.tasks.length * S.members.filter(x => !x.away).length, runs = plan.sc ? plan.sc.runs : size > 900 ? 120 : size > 300 ? 200 : 300;
    const a2 = FL.optimize(st2, { budgetMs: 350 }).assign, e2 = FL.evalPlan(st2, a2), sc2 = FL.stormcast(st2, a2, runs, 13);
    const e1 = { score: plan.score, late: FL.evalPlan(plan.st, plan.assign).late }, sc1 = plan.sc || FL.stormcast(plan.st, plan.assign, runs, 13);
    e2.score = FL.fairnessScore(st2, FL.simulate(st2, a2));
    const moved = S.tasks.filter(t => plan.assign[t.id] && a2[t.id] && plan.assign[t.id] !== a2[t.id]);
    const when = whole ? 'for the whole project' : 'on ' + listOf(days.map(d => dayWord(FL, S, d)));
    let s = `If ${m.name} is out ${when}: fairness ${e1.score} → ${e2.score}, storm days ${sc1.stormDays} → ${sc2.stormDays}, late tasks ${e1.late} → ${e2.late}.`;
    if (moved.length) s += `\nCrewcast would hand on ${listOf(moved.slice(0, 3).map(t => `${q(t.title)} to ${nameOf(S, a2[t.id])}`))}${moved.length > 3 ? ` and ${moved.length - 3} more` : ''}.`;
    else s += '\nNobody else would need to pick anything up.';
    s += `\nNothing has changed yet. Say "apply" to mark ${m.name} ${whole ? 'away' : 'busy ' + (days.length === 1 ? 'that day' : 'those days')}.`;
    return { text: s, pending: { type: 'away', member: m.id, dates, whole } };
  }
  function applyPending(ctx) {
    const p = ctx.pending;
    if (!p) return { text: 'There is nothing waiting to apply.' };
    const m = ctx.S.members.find(x => x.id === p.member);
    if (!m) return { text: 'That teammate is no longer in the plan.', clearPending: true };
    return { text: p.whole ? `Marked ${m.name} away. Their tasks go to the rest of the crew.` : `Marked ${m.name} busy on ${plural(p.dates.length, 'day')}. The plan works around it.`, act: p, clearPending: true };
  }
  const freeOn = (plan, m, d, FL, S) => Math.max(0, FL.capacityOn(m, S.start, d) - ((plan.sim.members[m.id] && plan.sim.members[m.id].byDay && plan.sim.members[m.id].byDay[d]) || 0));
  const r1 = x => Math.round(x * 10) / 10;
  function skillAnswer(skill, ctx) {
    const { S, plan } = ctx;
    const rows = S.members.filter(m => !m.away).map(m => ({ m, lv: lvl(m, skill), u: plan.sim.members[m.id] ? plan.sim.members[m.id].util : 0 })).sort((a, b) => b.lv - a.lv || a.u - b.u);
    if (!rows.length) return { text: 'Everyone is marked away.' };
    const top = rows[0], mine = S.tasks.filter(t => t.skill === skill && left(t) > 0);
    let s = top.lv === 0 ? `Nobody on the crew is confident at ${skill} yet.` : `${rows.filter(r => r.lv === top.lv).map(r => r.m.name).join(' and ')} ${rows.filter(r => r.lv === top.lv).length > 1 ? 'are' : 'is'} ${LV[top.lv]} ${skill}.`;
    s += '\n' + rows.map(r => `• ${r.m.name}: ${LV[r.lv]} ${skill}${r.m.learn === skill ? ' and wants to learn it' : ''}, using ${pct(Math.min(r.u, 9.99))} of their free time`).join('\n');
    if (mine.length) s += `\n${skill[0].toUpperCase() + skill.slice(1)} tasks: ` + listOf(mine.map(t => `${q(t.title)} with ${nameOf(S, ownerOf(plan, t.id))}`)) + '.';
    return { text: s };
  }
  function freeDayAnswer(text, ctx) {
    const { S, plan, FL } = ctx;
    const days = (dayIndex(text, S, FL) || []).filter(d => d >= 0);
    if (!days.length) return { text: 'That day has already passed in this plan.' };
    const ms = findMembers(text, S), who = (ms.length ? ms : S.members).filter(m => !m.away);
    const rows = who.map(m => ({ m, free: days.reduce((a, d) => a + freeOn(plan, m, d, FL, S), 0), cap: days.reduce((a, d) => a + FL.capacityOn(m, S.start, d), 0) })).sort((a, b) => b.free - a.free);
    const when = days.length === 1 ? dayWord(FL, S, days[0]) : dayWord(FL, S, days[0]) + ' to ' + dayWord(FL, S, days[days.length - 1]);
    const best = rows[0];
    let s = best && best.free > 0.05 ? `${best.m.name} has the most time left on ${when}: ${r1(best.free)} h beyond the planned work.` : `On ${when}, ${who.length === 1 ? who[0].name + '\'s' : 'everyone\'s'} free time is already planned for project work.`;
    s += '\n' + rows.map(r => `• ${r.m.name}: ${r1(r.cap - r.free)} h planned of ${r1(r.cap)} h free${r.free > 0.05 ? ', ' + r1(r.free) + ' h spare' : ''}`).join('\n');
    if (who.length > 1 && !(best && best.free > 0.05)) { const light = S.members.filter(m => !m.away).sort((x, y) => (plan.sim.members[x.id].util || 0) - (plan.sim.members[y.id].util || 0))[0]; if (light) s += `\nOver the whole plan, ${light.name} has the most room.`; }
    return { text: s };
  }
  function compareAnswer(text, ctx) {
    const { S, plan } = ctx;
    const [a, b] = findMembers(text, S);
    const one = m => {
      const u = plan.sim.members[m.id] ? plan.sim.members[m.id].util : 0, st = stormsIn(plan, m, 0, plan.sc ? plan.sc.horizon : 13).length;
      const strong = Object.keys(m.skills || {}).filter(k => lvl(m, k) >= 2).sort((x, y) => lvl(m, y) - lvl(m, x));
      const mine = S.tasks.filter(t => ownerOf(plan, t.id) === m.id && left(t) > 0);
      return { u, st, strong, mine, line: `• ${m.name}: ${pct(Math.min(u, 9.99))} of free time, ${plural(st, 'storm day')}, ${plural(mine.length, 'open task')}${strong.length ? ', good at ' + listOf(strong.slice(0, 3)) : ''}; ${m.weekday} h on school days, ${m.weekend} h on weekends` };
    };
    const A = one(a), B = one(b);
    const lighter = A.u <= B.u ? a : b, heavier = lighter === a ? b : a;
    return { text: `${lighter.name} has more room than ${heavier.name} (${pct(Math.min(Math.min(A.u, B.u), 9.99))} against ${pct(Math.min(Math.max(A.u, B.u), 9.99))} of their free time).\n${A.line}\n${B.line}` };
  }
  function realisticAnswer(ctx) {
    const { S, plan, FL } = ctx;
    const late = S.tasks.filter(t => plan.sim.tasks[t.id] && plan.sim.tasks[t.id].late > 0);
    const chance = plan.risk ? Math.round(plan.risk.project * 100) : null;
    const dl = S.deadline ? FL.daysBetween(S.start, S.deadline) : null;
    let s = chance == null ? '' : `In ${plan.risk.runs} replays with realistic overruns, everything lands on time ${chance}% of the time.`;
    if (plan.risk && Number.isFinite(plan.risk.p50)) s += ` Half the time the last task is done by ${dayWord(FL, S, plan.risk.p50)}` + (Number.isFinite(plan.risk.p90) ? `, and in a bad week by ${dayWord(FL, S, plan.risk.p90)}` : '') + (dl != null ? `, against a final deadline of ${dayWord(FL, S, dl)}.` : '.');
    s = (chance != null && chance >= 70 ? 'Yes, the plan is realistic. ' : chance != null && chance >= 35 ? 'It is tight but possible. ' : 'Not as it stands. ') + s;
    if (late.length) s += `\n${plural(late.length, 'task')} would finish late as planned: ${listOf(late.slice(0, 3).map(t => q(t.title)))}.`;
    if (plan.sc && plan.sc.stormDays) s += `\nClearing the ${plural(plan.sc.stormDays, 'storm day')} is the quickest win. Say "clear the storms".`;
    return { text: s.trim() };
  }
  // What to do first: the riskiest open tasks, then the week's worst storm.
  function focusAnswer(ctx) {
    const { S, plan, FL } = ctx;
    const open = S.tasks.filter(t => left(t) > 0 && plan.sim.tasks[t.id]);
    if (!open.length) return { text: 'Everything is done. Nice work.' };
    const risk = t => (plan.risk && Number.isFinite(plan.risk.tasks[t.id]) ? plan.risk.tasks[t.id] : 1) - (plan.sim.tasks[t.id].late > 0 ? 1 : 0);
    const top = open.slice().sort((a, b) => risk(a) - risk(b) || FL.daysBetween(S.start, a.due) - FL.daysBetween(S.start, b.due)).slice(0, 3);
    let s = 'Put these first, the shakiest tasks in the plan:\n' + top.map(t => `• ${q(t.title)} with ${nameOf(S, ownerOf(plan, t.id))}, due ${dayWord(FL, S, FL.daysBetween(S.start, t.due))}` + (plan.risk ? `, on time in ${pct(plan.risk.tasks[t.id])} of replays` : '')).join('\n');
    const st = S.members.filter(m => !m.away).map(m => ({ m, c: stormsIn(plan, m, 0, plan.sc ? plan.sc.horizon : 13)[0] })).filter(x => x.c).sort((a, b) => b.c.storm - a.c.storm)[0];
    s += st ? `\nWatch ${st.m.name} on ${dayWord(FL, S, st.c.day)}, their most overloaded day. Say "clear the storms" and I'll spread it out.` : '\nNobody is overloaded, so the load is fine as it is.';
    return { text: s, focus: st ? { m: st.m.id, d: st.c.day } : undefined };
  }

  // ---------- the on-device AI router ----------
  // A small sentence-embedding model reads the question in any wording and matches it to what
  // the planning engine can answer. The engine then answers from the live plan, so answers stay exact.
  const CATALOG = {
    storms: ['Who is overloaded?', 'Is anyone doing too much work?', 'Who is the busiest this week?', 'Is anyone stressed or burning out?', 'Who has too many tasks?', 'Which days are too packed for someone?', 'Is someone struggling with their workload?', 'Who is swamped?', 'Who has the heaviest workload?', 'Who is under the most pressure?', 'Who is getting too much homework?'],
    room: ['Who has spare time?', 'Who can take on more work?', 'Who has the lightest load?', 'Who has capacity for another task?', 'Who is least busy?', 'Which teammate has room for more?', 'Who has the least on their plate?', 'Who has free time to help out?', 'Who is not very busy?'],
    late: ['Which tasks will be late?', 'What is at risk of missing its due date?', 'Which task is the riskiest?', 'Are we behind on anything?', 'What could slip?', 'Which tasks are in danger?', 'What might we miss?', 'Which deadlines are we likely to miss?', 'What is running late?'],
    realistic: ['Will we meet the deadline?', 'Is the plan realistic?', 'Can we finish the project on time?', 'How likely are we to finish on time?', 'What is the biggest risk to our deadline?', 'Are we going to make it?'],
    status: ['How are we doing?', 'Give me a summary of the project', 'What is the overall status?', 'Write a progress update for our teacher', 'How fair is the split of work?', 'Give me an overview of the plan', 'Where do we stand?', 'How is the project going?', 'Is the workload balanced?'],
    focus: ['What should we focus on this week?', 'What should we do first?', 'What are our priorities?', 'What are the next steps?', 'What matters most right now?', 'Where should we start?', 'What should the team work on today?'],
    why: ['Why did this person get that task?', "Why wasn't the task given to the expert?", 'Why was the work split like this?', 'Explain why someone was assigned this', 'What was the reasoning behind the assignment?', 'How come a teammate got this task and not the other one?', 'Why is a teammate doing this instead of the expert?'],
    compare: ['Compare the workload of two teammates', 'Is the work fair between them?', 'Who has more work, one or the other?', 'How do their loads compare?', 'Is the work fair between a teammate and a teammate?', 'Should one teammate or the other take more?'],
    skill: ['Who is best at design?', 'Who should do the coding?', 'Who is the expert at writing?', 'Who could help with research?', 'Who is good at presenting?', 'Who knows how to build things?', 'Who could pair up on this?', 'Who would be good at drawing?', 'Who is best for this kind of work?', 'Who is strongest at this skill?'],
    freeday: ['Who is free on Saturday?', 'Who is available on Tuesday?', 'Who has time tomorrow?', 'Who can work on the weekend?'],
    when: ['When will the report be finished?', 'When is the poster due?', 'How long until the model is done?', 'Will the slides be ready in time?'],
    person: ['What is a teammate working on?', "What is on a teammate's plate?", "Show me a teammate's schedule", 'What does this teammate have to do this week?', "Plan out a teammate's week", "Tell me about a teammate's workload", 'How busy is a teammate?'],
    whatif: ['What if someone is sick on Wednesday?', "What happens if a teammate can't come?", 'Suppose someone is away on Friday', 'What if one of us drops out?'],
    help: ['What can you do?', 'How do I use this?', 'What can I ask you?'],
  };
  const READ_AS = { storms: 'Who is overloaded?', room: 'Who has room for more?', late: 'What might be late?', realistic: 'Will we make the deadline?', status: 'How are we doing?', focus: 'What should we do first?', why: 'Why did this task go there?', compare: 'How do their loads compare?', skill: 'Who is best at this?', freeday: 'Who is free that day?', when: 'When will this be done?', person: "What is on their plate?", whatif: 'What if someone is out?', help: 'What can you do?' };
  // Names are swapped for "a teammate" so the model matches the shape of the question, not the name.
  function maskNames(text, S) {
    const names = S.members.map(m => words(m.name)[0]).filter(Boolean).map(n => n.replace(/[^a-z0-9]/g, ''));
    return names.length ? String(text).replace(new RegExp('\\b(' + names.join('|') + ')\\b', 'gi'), 'a teammate') : String(text);
  }
  const STRONG = new Set(['empty', 'undo', 'redo', 'apply', 'dismiss', 'hello', 'thanks', 'clear', 'release', 'whatif']);
  const WEAK = new Set(['unknown', 'person', 'task', 'help', 'whenmissing', 'move']);
  // Commands and greetings are clear from the rules alone, so they skip the model.
  function settled(it, S) { return STRONG.has(it.kind) || (it.kind === 'move' && findTasks(it.taskText || '', S).length > 0 && findMembers(it.whoText || '', S).length > 0); }
  function needsModel(text, ctx) { return !settled(intentOf(text, ctx), ctx.S); }
  // Combine the quick rules with the model's scores ([kind, similarity], best first).
  function route(text, ctx, scores) {
    const { S, FL } = ctx, it = intentOf(text, ctx);
    if (!scores || !scores.length || settled(it, S)) return it;
    const ms = findMembers(text, S), ts = findTasks(text, S, ms.flatMap(m => words(m.name))), ds = dayIndex(text, S, FL) || [];
    const fits = k => k === 'person' ? ms.length >= 1 : k === 'compare' ? ms.length >= 2 : k === 'freeday' ? ds.length >= 1 : k === 'when' ? ts.length >= 1 : k === 'whatif' ? ms.length >= 1 : true;
    const pick = scores.find(([k]) => fits(k));
    if (!pick) return it;
    const ruleScore = (scores.find(([k]) => k === it.kind) || [0, 0])[1];
    const take = it.kind === 'unknown' || it.kind === 'move' ? pick[1] >= 0.35 : WEAK.has(it.kind) ? pick[1] >= 0.4 : pick[0] !== it.kind && !WEAK.has(pick[0]) && pick[1] >= 0.6 && ruleScore < 0.4 && pick[1] - ruleScore >= 0.15;
    if (!take || pick[0] === it.kind) return it.kind === 'unknown' ? Object.assign({}, it, { unsure: scores.slice(0, 3).map(x => x[0]) }) : it;
    const k = pick[0], out = { kind: k, ai: true, score: pick[1], readAs: READ_AS[k] };
    if (k === 'person') out.m = ms[0];
    if (k === 'skill') { out.skill = skillOf(norm(text)) || (ts[0] && ts[0].skill) || ''; if (!out.skill) { out.kind = 'room'; out.readAs = READ_AS.room; } }
    return out;
  }

  function examples(ctx) {
    const { S, plan, FL } = ctx;
    const out = ['Who is overloaded this week?'];
    if (plan && S.tasks.length && S.members.length) {
      const ex = plan.experts ? Object.values(plan.experts)[0] : null;
      if (ex) { const t = S.tasks.find(x => x.id === ex.task); if (t) out.push(`Why didn't ${ex.expertName} get ${shortTitle(t)}?`); }
      const busy = S.members.filter(m => !m.away).sort((a, b) => (plan.sim.members[b.id] ? plan.sim.members[b.id].util : 0) - (plan.sim.members[a.id] ? plan.sim.members[a.id].util : 0));
      if (busy[0]) {
        const d = (() => { for (let k = 1; k <= 6; k++) { const g = FL.parseYmd(FL.addDays(S.start, k)).getDay(); if (g >= 1 && g <= 5) return DOW[g]; } return 'friday'; })();
        out.push(`What if ${busy[0].name} is out ${d[0].toUpperCase() + d.slice(1)}?`);
      }
      const light = busy[busy.length - 1], heavyTask = busy[0] && S.tasks.find(t => ownerOf(plan, t.id) === busy[0].id && left(t) > 0 && !t.lock);
      if (light && heavyTask && light.id !== busy[0].id) out.push(`Give ${shortTitle(heavyTask)} to ${light.name}`);
    }
    out.push('How are we doing?');
    return out;
  }
  function helpText(ctx) {
    return 'I read the plan on this page, answer from the same engine, and can change it for you. Every change has Undo. Try:\n' + examples(ctx).map(e => '• ' + e).join('\n') + '\nPrivate by design: I run on your device. Your questions never leave it, and your plan is shared only with your crew, and only if you sign in to plan together.';
  }

  const core = { intentOf, answer, route, needsModel, maskNames, CATALOG, READ_AS, findMembers, findTasks, dayIndex, examples, skillOf };

  // ---------- the chat panel ----------
  function mountUI() {
    const app = root.CrewcastApp; if (!app || !app.internal || !root.document) return;
    const I = app.internal, $ = id => document.getElementById(id);
    const ctx = () => ({ S: I.S, plan: I.plan, FL: I.FL, pending });
    let pending = null, open = false, busy = false;

    const fab = document.createElement('button');
    fab.type = 'button'; fab.id = 'ask-fab'; fab.setAttribute('aria-expanded', 'false'); fab.setAttribute('aria-controls', 'ask');
    fab.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 17.5h11a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6 10.6 3.5 3.5 0 0 0 5 17.5Z" fill="currentColor" opacity=".25" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 20.5l2-3h4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg><span>Ask Crewcast</span>';
    const panel = document.createElement('section');
    panel.id = 'ask'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Ask Crewcast');
    panel.innerHTML = '<header><div><b>Ask Crewcast</b><small>AI workload manager. Private, on this device.</small></div><button type="button" class="ask-x" aria-label="Close">×</button></header><div class="ask-ai" id="ask-ai"><span class="ask-dot" aria-hidden="true"></span><span id="ask-ai-txt">On-device AI model</span><button type="button" id="ask-ai-go" class="small" hidden>Try again</button><i class="ask-bar"><b id="ask-ai-bar"></b></i></div><ol id="ask-log" aria-live="polite"></ol><div id="ask-chips" class="ask-chips"></div><form id="ask-form" autocomplete="off"><input id="ask-in" type="text" maxlength="200" placeholder="Who is overloaded this week?" aria-label="Ask about your plan" enterkeyhint="send"><button type="submit" aria-label="Send">Ask</button></form>';
    document.body.append(fab, panel);
    const log = $('ask-log'), input = $('ask-in'), chips = $('ask-chips');
    const AI = root.CrewcastAI || null;
    let extraChips = [];
    const aiRow = $('ask-ai'), aiTxt = $('ask-ai-txt'), aiGo = $('ask-ai-go'), aiBar = $('ask-ai-bar');
    const mb = x => Math.max(1, Math.round((x || 0) / 1e6));
    const paintAI = a => {
      if (!a) { aiRow.hidden = true; return; }
      aiRow.dataset.state = a.state;
      aiGo.hidden = a.state !== 'failed';
      aiGo.textContent = 'Try again';
      aiBar.style.width = Math.round((a.progress || 0) * 100) + '%';
      aiTxt.textContent = a.state === 'ready' ? `On-device AI on (${a.model}, ${a.mb} MB). Ask in your own words.`
        : a.state === 'loading' ? (a.total ? `Loading the on-device AI… ${mb(a.loaded)} of ${mb(a.total)} MB` : 'Loading the on-device AI…')
        : a.state === 'failed' ? 'This browser could not start the AI model. Built-in answers still work.'
        : `On-device AI (${a.model}, ${a.mb} MB). It loads when you open this chat.`;
    };
    if (AI) { AI.on(paintAI); aiGo.addEventListener('click', () => AI.load(core.CATALOG)); } else paintAI(null);

    const add = (who, text, tag) => {
      const li = document.createElement('li'); li.className = who;
      if (tag) { const t = document.createElement('small'); t.className = 'ask-tag'; t.textContent = tag; li.append(t); }
      const lines = String(text).split('\n');
      lines.forEach(ln => { const p = document.createElement(ln.startsWith('• ') ? 'span' : 'p'); if (ln.startsWith('• ')) p.className = 'bul'; p.textContent = ln.replace(/^• /, ''); li.append(p); });
      log.append(li); log.scrollTop = log.scrollHeight; return li;
    };
    const renderChips = () => {
      const c = ctx(), ex = pending ? ['Apply', 'No, leave it'] : extraChips.length ? extraChips : examples(c).slice(0, 4);
      chips.innerHTML = '';
      for (const e of ex) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = e; b.addEventListener('click', () => send(e === 'Apply' ? 'apply' : e === 'No, leave it' ? 'no' : e)); chips.append(b); }
    };
    const waitPlan = before => new Promise(res => {
      const t0 = Date.now();
      const tick = () => { const b = $('busy'); if ((I.plan !== before && (!b || b.hidden)) || Date.now() - t0 > 6000) res(I.plan); else setTimeout(tick, 80); };
      setTimeout(tick, 120);
    });
    async function run(act) {
      const S = I.S, before = I.plan, b0 = { score: before.score, storms: before.sc ? before.sc.stormDays : 0, late: I.FL.evalPlan(before.st, before.assign).late };
      if (act.type === 'undo' || act.type === 'redo') { const btn = $(act.type); if (btn && !btn.disabled) btn.click(); else return 'There is nothing to ' + act.type + '.'; }
      else if (act.type === 'clear') { I.clearAll(); return ''; }
      else if (act.type === 'move') { I.moveTask(act.task, act.to); }
      else if (act.type === 'away') {
        const m = S.members.find(x => x.id === act.member); if (!m) return '';
        if (act.whole) m.away = true; else m.off = [...new Set([...(m.off || []), ...act.dates])].sort();
        I.changed(true);
        I.toast(act.whole ? `Marked ${m.name} away.` : `Marked ${m.name} busy on ${plural(act.dates.length, 'day')}.`);
      }
      const after = await waitPlan(before);
      if (!after || after === before) return '';
      const a = { score: after.score, storms: after.sc ? after.sc.stormDays : 0, late: I.FL.evalPlan(after.st, after.assign).late };
      const bits = [];
      if (a.score !== b0.score) bits.push(`fairness ${b0.score} → ${a.score}`);
      if (a.storms !== b0.storms) bits.push(`storm days ${b0.storms} → ${a.storms}`);
      if (a.late !== b0.late) bits.push(`late tasks ${b0.late} → ${a.late}`);
      return bits.length ? 'Done: ' + bits.join(', ') + '.' + (act.type === 'undo' || act.type === 'redo' ? '' : ' Say "undo" to put it back.') : (act.type === 'undo' ? 'Done.' : 'Done. The forecast did not change.');
    }
    async function send(text) {
      text = String(text || '').trim(); if (!text || busy) return;
      add('me', text); input.value = '';
      busy = true; panel.classList.add('thinking');
      try {
        const c = ctx();
        let scores = null;
        if (AI && AI.state === 'ready' && c.plan && needsModel(text, c)) { try { scores = await AI.scores(maskNames(text, I.S)); } catch (e) { console.error(e); } }
        const it = route(text, c, scores);
        const r = answer(text, c, it);
        extraChips = [];
        if (it.unsure || (r.free && !it.ai)) {
          const k = it.unsure && it.unsure.length ? it.unsure : null;
          r.text = AI && AI.state === 'loading' ? `The on-device AI is still loading, so I only know set phrases for a moment. You could ask:\n` + examples(c).slice(0, 3).map(e => '• ' + e).join('\n')
            : k ? 'I\'m not sure what you mean. Did you mean one of these?' : r.text;
          if (k) extraChips = k.map(x => READ_AS[x]).filter(Boolean);
        }
        if (r.clearPending) pending = null;
        if (r.pending) pending = r.pending;
        if (r.text) add(it.ai ? 'bot ai' : 'bot', r.text, it.ai ? `On-device AI · read as “${it.readAs}”` : '');
        if (r.focus && I.focusStorm) { try { I.focusStorm(r.focus.m, r.focus.d); } catch (e) { /* the forecast may be hidden in this mode */ } }
        if (r.act) { const note = await run(r.act); if (note) add('bot', note); }
      } catch (e) { add('bot', 'Something went wrong reading the plan. Nothing was changed.'); console.error(e); }
      busy = false; panel.classList.remove('thinking'); renderChips();
    }
    const show = on => {
      open = on; panel.hidden = !on; fab.setAttribute('aria-expanded', String(on)); fab.classList.toggle('on', on);
      if (on) { if (!log.children.length) add('bot', 'Hi, I manage your team\'s workload. Ask me anything about the plan, or tell me to change it. ' + (I.plan ? summaryLine(ctx()) : '')); renderChips(); setTimeout(() => input.focus(), 30); if (AI && AI.state === 'off') AI.load(core.CATALOG); }
      else fab.focus();
    };
    fab.addEventListener('click', () => show(!open));
    panel.querySelector('.ask-x').addEventListener('click', () => show(false));
    $('ask-form').addEventListener('submit', e => { e.preventDefault(); send(input.value); });
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); show(false); } });
    root.CrewcastChat.open = q => { show(true); if (q) send(q); };
  }

  root.CrewcastChat = core;
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else if (root.document) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUI); else mountUI(); }
})(typeof self !== 'undefined' ? self : this);
