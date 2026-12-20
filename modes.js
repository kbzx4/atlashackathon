/* Crewcast: Manager mode and Crew mode. Built on the same plan as the planner; nothing extra is sent anywhere.
   Requests, task notes and the activity feed live inside the plan, so a signed-in team shares them live. */
{
  const A = window.CrewcastApp; const I = A && A.internal;
  if (I) {
    const { FL, esc, fmtH, fmtDate, colorOf, nameOf, icon } = I;
    const $ = id => document.getElementById(id);
    const KR = 'crewcast-role', KM = 'crewcast-me';
    const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
    const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage may be blocked */ } };
    let role = ['plan', 'manager', 'crew'].includes(get(KR)) ? get(KR) : 'plan';
    let me = get(KM);
    let openForm = null; // { task, kind }
    const S = () => I.S, P = () => I.plan;
    const ROLE_INFO = {
      plan: 'Build the plan: crew, tasks, styles and the forecast.',
      manager: 'See the whole team at a glance, answer requests and fix what needs you.',
      crew: 'Pick your name to see your own tasks, update progress and ask the team for help.',
    };
    const KIND = { help: 'asks for help with', handoff: 'wants to hand off', extend: 'asks for more time on' };
    const YOU = { help: 'asked for help with', handoff: 'asked to hand off', extend: 'asked for more time on' };
    const ago = t => { if (!t) return ''; const s = Math.max(0, (Date.now() - t) / 1000); return s < 45 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
    const av = (id, big) => `<span class="av${big ? ' big' : ''}" style="--mc:${colorOf(id)}" aria-hidden="true">${esc((nameOf(id) || '?')[0])}</span>`;
    const tasksOf = id => { const p = P(); return p ? FL.orderTasks(S().tasks).filter(t => p.sim.tasks[t.id] && p.sim.tasks[t.id].member === id) : []; };
    const left = t => Math.max(0, (Number(t.hours) || 0) - (Number(t.done) || 0));
    const daysTo = ymd => FL.daysBetween(I.today(), ymd);
    const hmin = h => h < 1 ? Math.round(h * 60) + ' min' : fmtH(h);
    const inDays = n => n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} ago` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
    const MOOD = { good: 'Ready to work', busy: 'A bit busy', swamped: 'Swamped' };
    const todayCheck = id => { const c = (S().checkins || {})[id]; return c && c.date === I.today() ? c : null; };
    const hoursOn = (id, day) => tasksOf(id).reduce((a, t) => a + (P().sim.alloc[t.id] || []).filter(x => x[0] === day).reduce((b, x) => b + x[1], 0), 0);
    function setBusy(m, date, on) { const off = new Set(m.off || []); if (on) off.add(date); else off.delete(date); m.off = [...off].sort(); }
    function log(who, text) { const s = S(); s.activity = (s.activity || []).concat({ at: Date.now(), who, text }).slice(-40); }
    function statusOfMember(m) {
      const p = P(); if (m.away) return ['off', 'Dropped out'];
      const r = p.sim.members[m.id], storms = p.sc ? p.sc.people[m.id].filter(c => c.weather === 'storm').length : 0;
      const late = tasksOf(m.id).some(t => p.sim.tasks[t.id].late > 0);
      if (r.util > 1.0001 || late) return ['bad', 'Overloaded'];
      if (storms) return ['storm', storms === 1 ? '1 storm day' : storms + ' storm days'];
      if (r.util > 0.85) return ['warn', 'Tight'];
      return ['ok', 'On track'];
    }

    // ---------- the mode switch ----------
    function renderRoles() {
      for (const b of document.querySelectorAll('#role-pills [data-role]')) b.setAttribute('aria-checked', String(b.dataset.role === role));
      $('role-note').textContent = ROLE_INFO[role]; document.body.dataset.role = role; if (window.CrewcastSeasons) window.CrewcastSeasons.update();
      $('planner-grid').hidden = role !== 'plan';
      $('role-manager').hidden = role !== 'manager';
      $('role-crew').hidden = role !== 'crew';
      const n = (S().requests || []).filter(r => r.status === 'open').length, badge = $('role-badge');
      badge.textContent = n; badge.hidden = !n;
    }
    function setRole(r, quiet) {
      role = r; put(KR, r); openForm = null; render();
      const v = $(r === 'plan' ? 'planner-grid' : 'role-' + r); if (v && !quiet && window.CrewcastMotion) window.CrewcastMotion.enter(v);
    }
    $('role-pills').addEventListener('click', e => { const b = e.target.closest('[data-role]'); if (b) setRole(b.dataset.role); });
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-gorole]'); if (a) setRole(a.dataset.gorole); });

    // ---------- Manager mode ----------
    function attention() {
      const p = P(), s = S(), out = [];
      for (const r of (s.requests || []).filter(x => x.status === 'open')) {
        const t = s.tasks.find(x => x.id === r.task); if (!t) continue;
        const sug = r.kind === 'extend' ? null : (r.to && s.members.some(m => m.id === r.to && !m.away) ? r.to : suggestFor(t, r.from));
        out.push({ lv: 'req', html: `${av(r.from)}<div><b>${esc(nameOf(r.from))}</b> ${KIND[r.kind]} <b>"${esc(t.title)}"</b>${r.kind === 'extend' ? ` (${r.days} more ${r.days === 1 ? 'day' : 'days'})` : ''}${r.to ? ` and suggests ${esc(nameOf(r.to))}` : ''}.${r.note ? `<q>${esc(r.note)}</q>` : ''}<span class="when">${ago(r.at)}</span></div>`,
          acts: r.kind === 'extend' ? [[`approve:${r.id}`, `Move the deadline ${r.days} ${r.days === 1 ? 'day' : 'days'}`, ''], [`decline:${r.id}`, 'Decline', 'ghost']]
            : sug ? [[`approve:${r.id}:${sug}`, `Give it to ${nameOf(sug)}`, ''], [`decline:${r.id}`, 'Decline', 'ghost']] : [[`decline:${r.id}`, 'Decline', 'ghost']] });
      }
      const tdi = Math.max(0, FL.daysBetween(s.start, I.today()));
      for (const m of s.members) {
        const c = todayCheck(m.id); if (m.away || !c || c.mood !== 'swamped' || (m.off || []).includes(I.today())) continue;
        const h = hoursOn(m.id, tdi); if (!h) continue;
        out.push({ lv: 'warn', html: `${av(m.id)}<div><b>${esc(m.name)}</b> checked in as swamped today and has ${hmin(h)} planned.${c.note ? `<q>${esc(c.note)}</q>` : ''}<span class="when">${ago(c.at)}</span></div>`, acts: [[`free:${m.id}`, 'Move their work off today', '']] });
      }
      for (const r of (I.restStreaks ? I.restStreaks() : [])) out.push({ lv: 'warn', html: `${av(r.id)}<div><b>${esc(r.name)}</b> works ${r.len} days in a row, ${esc(I.fmtDay(r.from))} to ${esc(I.fmtDay(r.to))}, with no day off.</div>`, acts: [[`rest:${r.id}`, 'Give them a rest day', '']] });
      if (p.sc) for (const m of s.members) {
        if (m.away) continue;
        const days = p.sc.people[m.id].filter(c => c.weather === 'storm');
        if (days.length) out.push({ lv: 'storm', html: `${av(m.id)}<div><b>Storm for ${esc(m.name)}</b> on ${days.slice(0, 2).map(c => esc(I.fmtDay(c.day)) + ` (${Math.round(c.storm * 100)}%)`).join(', ')}${days.length > 2 ? ' and more' : ''}.</div>`, acts: [[`storm:${m.id}:${days[0].day}`, 'Show the fix', '']] });
      }
      for (const t of s.tasks) {
        const r = p.sim.tasks[t.id]; if (!r || !r.member || !(r.late > 0) || !left(t)) continue;
        out.push({ lv: 'bad', html: `${av(r.member)}<div><b>"${esc(t.title)}"</b> would finish ${Number.isFinite(r.late) ? r.late + (r.late === 1 ? ' day' : ' days') : ''} after its deadline.</div>`, acts: [['clearall', 'Balance the load', '']] });
      }
      const td = FL.daysBetween(s.start, I.today());
      for (const t of s.tasks) {
        const r = p.sim.tasks[t.id], al = p.sim.alloc[t.id] || [];
        if (!r || !r.member || Number(t.done) > 0 || !al.length || al[0][0] >= td) continue;
        out.push({ lv: 'warn', html: `${av(r.member)}<div><b>${esc(nameOf(r.member))}</b> has not logged any time on <b>"${esc(t.title)}"</b>, planned from ${esc(I.fmtDay(al[0][0]))}.</div>`, acts: [[`nudge:${r.member}`, 'Copy a nudge', 'ghost']] });
      }
      const bal = balanceMove();
      if (bal) out.push({ lv: 'info', html: `${av(bal.to)}<div><b>Even out the load:</b> move <b>"${esc(bal.t.title)}"</b> from ${esc(nameOf(bal.from))} to ${esc(nameOf(bal.to))}. Fairness ${p.score} → ${bal.score}, nothing finishes late. ${esc(nameOf(bal.to))} is ${['new to', 'learning', 'good at', 'strong at'][bal.lv]} ${esc(bal.t.skill)}.</div>`, acts: [[`move:${bal.t.id}:${bal.to}`, `Move it to ${nameOf(bal.to)}`, '']] });
      const ex = Object.keys(p.experts || {}).length;
      if (ex) out.push({ lv: 'info', html: `<span class="av star" aria-hidden="true">★</span><div><b>${ex} ${ex === 1 ? 'task is' : 'tasks are'}</b> not with the strongest person for the skill, each for a reason you can check.</div>`, acts: [['why', 'See why', 'ghost']] });
      return out;
    }
    // The single task move that makes the split fairest without making anything late.
    function balanceMove() {
      const p = P(), s = S(); if (!p || p.score >= 92) return null;
      const act = s.members.filter(m => !m.away), base = FL.evalPlan(p.st, p.assign);
      const heavy = act.slice().sort((a, b) => p.sim.members[b.id].util - p.sim.members[a.id].util).slice(0, 2).map(m => m.id);
      let best = null;
      for (const t of p.st.tasks) {
        if (t.lock || !heavy.includes(p.assign[t.id]) || left(t) <= 0) continue;
        for (const m of act) {
          if (m.id === p.assign[t.id] || p.sim.members[m.id].util > 0.75) continue;
          const lv = Number((m.skills || {})[t.skill]) || 0; if (lv < 1) continue;
          const e = FL.evalPlan(p.st, { ...p.assign, [t.id]: m.id });
          if (e.late <= base.late && e.over <= base.over && e.score >= p.score + 4 && (!best || e.score > best.score)) best = { t, from: p.assign[t.id], to: m.id, score: e.score, lv };
        }
      }
      return best;
    }
    function suggestFor(t, from) {
      const p = P(), s = S();
      const c = s.members.filter(m => !m.away && m.id !== from).map(m => ({ m, sk: Number((m.skills || {})[t.skill]) || 0, u: p.sim.members[m.id].util }));
      c.sort((a, b) => (b.sk >= 2) - (a.sk >= 2) || a.u - b.u || b.sk - a.sk);
      return c.length ? c[0].m.id : '';
    }
    function renderManager() {
      const p = P(), s = S(), box = $('role-manager'); if (!p) return;
      const total = s.tasks.reduce((a, t) => a + (Number(t.hours) || 0), 0), done = s.tasks.reduce((a, t) => a + Math.min(Number(t.hours) || 0, Number(t.done) || 0), 0);
      const pctDone = total ? Math.round(done / total * 100) : 0;
      let lastDue = s.start; for (const t of s.tasks) if (t.due > lastDue) lastDue = t.due;
      const att = attention(), reqs = (s.requests || []).filter(r => r.status === 'open').length;
      const people = s.members.map((m, i) => {
        const r = p.sim.members[m.id] || {}, [cls, word] = statusOfMember(m), mine = tasksOf(m.id), dn = mine.filter(t => I.statusOf(t) === 'done').length;
        const next = mine.filter(t => left(t) > 0).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
        const u = m.away ? 0 : Math.round(Math.min(r.util || 0, 9.99) * 100);
        const strip = p.sc && !m.away ? p.sc.people[m.id].slice(Math.max(0, FL.daysBetween(s.start, I.today())), Math.max(0, FL.daysBetween(s.start, I.today())) + 7).map(c => `<i class="mini w-${c.weather}" title="${esc(I.fmtDay(c.day))}: ${esc(I.W_WORD[c.weather] || '')}">${icon(c.weather)}</i>`).join('') : '';
        return `<article class="pcard s-${cls}" style="--mc:${colorOf(m.id)};--i:${i}">
          <header>${av(m.id, true)}<div><b>${esc(m.name)}</b><span class="chipst ${cls}">${esc(word)}</span></div></header>
          ${(() => { const c = todayCheck(m.id); return c ? `<p class="pcheck mood-${c.mood}"><i aria-hidden="true"></i>Today: <b>${esc(MOOD[c.mood])}</b>${c.note ? ` <q>${esc(c.note)}</q>` : ''}</p>` : `<p class="pcheck dim"><i aria-hidden="true"></i>No check-in today</p>`; })()}
          <div class="meter" role="img" aria-label="${esc(m.name)} is at ${u}% of their free time"><span style="width:${Math.min(100, u)}%"></span><em style="left:${Math.min(100, 85)}%"></em></div>
          <div class="pmeta"><span><b>${u}%</b> of free time</span><span>${mine.length} ${mine.length === 1 ? 'task' : 'tasks'} · ${dn} done</span></div>
          ${next ? `<p class="pnext">Next: <b>${esc(next.title)}</b>, due ${esc(fmtDate(next.due))}</p>` : `<p class="pnext dim">${m.away ? 'Not on the plan right now.' : 'Nothing left on their list.'}</p>`}
          ${strip ? `<div class="strip" aria-label="Next 7 days">${strip}</div>` : ''}
          <div class="pact"><button type="button" class="ghost small" data-act="nudge:${esc(m.id)}">Copy a nudge</button><button type="button" class="ghost small" data-act="as:${esc(m.id)}">See their view</button></div>
        </article>`;
      }).join('');
      const feed = (s.activity || []).slice(-8).reverse();
      box.innerHTML = `<div class="mhead">
          <div class="mtitle"><span class="eyebrow">Manager mode</span><h3>${esc(s.project || 'Our project')}</h3><p class="hint">${s.members.filter(m => !m.away).length} people · ${s.tasks.length} tasks · last deadline ${esc(fmtDate(lastDue))}, ${inDays(daysTo(lastDue))} · ${s.members.filter(m => !m.away && todayCheck(m.id)).length} checked in today</p></div>
          <div class="mkpis">
            <div class="mk"><span class="mring" style="--v:${p.score}"><b>${p.score}</b></span><span>fairness</span></div>
            <div class="mk"><b class="${p.sc && p.sc.stormDays ? 'v-storm' : 'v-ok'}">${p.sc ? p.sc.stormDays : 0}</b><span>storm days</span></div>
            <div class="mk"><b>${p.risk ? Math.round(p.risk.project * 100) : 0}%</b><span>chance all on time</span></div>
            <div class="mk wide"><b>${pctDone}%</b><span>done · ${fmtH(done)} of ${fmtH(total)}</span><div class="pbar"><i style="width:${pctDone}%"></i></div></div>
            <div class="mk"><b class="${reqs ? 'v-req' : ''}">${reqs}</b><span>open ${reqs === 1 ? 'request' : 'requests'}</span></div>
          </div></div>
        <div class="mgrid">
          <section><div class="mh"><h4>Your crew</h4><span class="hint">Load against free time; the tick is 85%.</span></div><div class="people">${people}</div></section>
          <section><div class="mh"><h4>Needs you <span class="count">${att.length}</span></h4></div>
            <ul class="attn">${att.length ? att.map((a, i) => `<li class="lv-${a.lv}" style="--i:${i}">${a.html}<div class="aacts">${a.acts.map(([k, l, c]) => `<button type="button" class="small ${c}" data-act="${esc(k)}">${esc(l)}</button>`).join('')}</div></li>`).join('') : '<li class="lv-ok"><span class="av star" aria-hidden="true">✓</span><div><b>All clear.</b> Nothing needs you right now.</div></li>'}</ul>
            <div class="mh" style="margin-top:18px"><h4>Recent activity</h4></div>
            <ul class="feed">${feed.length ? feed.map(f => `<li><span class="when">${ago(f.at)}</span><span><b>${esc(f.who)}</b> ${esc(f.text)}</span></li>`).join('') : '<li class="dim">Changes made in Crew mode show up here.</li>'}</ul>
          </section></div>
        ${contribBox()}
        <div class="actions mfoot"><button type="button" data-act="clearall"${p.sc && p.sc.stormDays ? '' : ' disabled'}>Balance the load</button><button type="button" class="ghost" data-act="report">Copy a status report</button><button type="button" class="ghost" data-act="standup">Copy today's stand-up</button><button type="button" class="ghost" data-act="contrib">Copy who did what</button><button type="button" class="ghost" data-act="plan">Open the planner</button></div>`;
    }
    // Who did what so far: logged hours by person, for the contribution note many teachers ask for.
    function contribution() {
      const p = P(), s = S(), act = s.activity || [];
      const rows = s.members.map(m => {
        const mine = s.tasks.filter(t => (t.lock || p.assign[t.id]) === m.id);
        const did = mine.reduce((a, t) => a + Math.min(Number(t.hours) || 0, Number(t.done) || 0), 0);
        const plan = mine.reduce((a, t) => a + (Number(t.hours) || 0), 0);
        const notes = Object.values(s.notes || {}).flat().filter(n => n.by === m.name).length;
        const helped = act.filter(x => x.who === m.name && /^took over/.test(x.text)).length;
        return { m, did, plan, done: mine.filter(t => I.statusOf(t) === 'done').length, n: mine.length, notes, helped };
      });
      const tot = rows.reduce((a, r) => a + r.did, 0);
      for (const r of rows) r.share = tot ? Math.round(r.did / tot * 100) : 0;
      return { rows, tot };
    }
    function contribBox() {
      const { rows, tot } = contribution();
      const bar = tot ? rows.filter(r => r.did > 0).map(r => `<span style="--mc:${colorOf(r.m.id)};flex:${r.did}" title="${esc(r.m.name)}: ${r.share}%"></span>`).join('') : '';
      return `<section class="contrib"><div class="mh"><h4>Who did what so far</h4><span class="hint">${tot ? fmtH(tot) + ' logged by the team' : 'Nothing logged yet. Progress from the planner and Crew mode shows up here.'}</span></div>
        ${bar ? `<div class="sharebar" role="img" aria-label="Share of logged work by person">${bar}</div>` : ''}
        <div style="overflow-x:auto"><table class="ctable"><thead><tr><th>Person</th><th>Logged</th><th>Share</th><th>Tasks done</th><th>Notes</th><th>Took over</th></tr></thead><tbody>${rows.map(r => `<tr><td><span class="cdotx" style="--mc:${colorOf(r.m.id)}"></span>${esc(r.m.name)}</td><td>${fmtH(r.did)} <span class="dim">of ${fmtH(r.plan)}</span></td><td><b>${r.share}%</b></td><td>${r.done} of ${r.n}</td><td>${r.notes}</td><td>${r.helped}</td></tr>`).join('')}</tbody></table></div></section>`;
    }
    function contribText() {
      const { rows, tot } = contribution(), s = S();
      return [`Who did what: ${s.project || 'our project'} (${fmtDate(I.today())})`, `Team total logged: ${fmtH(tot)}`, ''].concat(rows.map(r => `${r.m.name}: ${fmtH(r.did)} logged (${r.share}% of the team's work), ${r.done} of ${r.n} tasks done${r.notes ? `, ${r.notes} notes` : ''}${r.helped ? `, took over ${r.helped} ${r.helped === 1 ? 'task' : 'tasks'} from teammates` : ''}.`)).join('\n');
    }
    function statusReport() {
      const p = P(), s = S(), lines = [`Status: ${s.project || 'our project'} (${fmtDate(I.today())})`, ''];
      const total = s.tasks.reduce((a, t) => a + (Number(t.hours) || 0), 0), done = s.tasks.reduce((a, t) => a + Math.min(Number(t.hours) || 0, Number(t.done) || 0), 0);
      lines.push(`Progress: ${total ? Math.round(done / total * 100) : 0}% (${fmtH(done)} of ${fmtH(total)}). Fairness ${p.score}/100, ${p.sc ? p.sc.stormDays : 0} storm days ahead, ${p.risk ? Math.round(p.risk.project * 100) : 0}% chance everything is on time.`, '');
      for (const m of s.members) { const [, w] = statusOfMember(m); const mine = tasksOf(m.id); lines.push(`${m.name}: ${w}, ${mine.filter(t => I.statusOf(t) === 'done').length} of ${mine.length} tasks done.`); }
      const att = attention(); if (att.length) { lines.push('', 'Needs attention:'); for (const a of att) lines.push('- ' + a.html.replace(/<span class="when">.*?<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()); }
      return lines.join('\n');
    }
    function standupText() {
      const s = S(), p = P(), td = Math.max(0, FL.daysBetween(s.start, I.today())), lines = [`Stand-up: ${s.project || 'our project'} (${fmtDate(I.today())})`, ''];
      for (const m of s.members) {
        if (m.away) continue;
        const c = todayCheck(m.id), mine = tasksOf(m.id);
        const today = mine.filter(t => (p.sim.alloc[t.id] || []).some(x => x[0] === td)).map(t => `${t.title} (${hmin((p.sim.alloc[t.id] || []).filter(x => x[0] === td).reduce((a, x) => a + x[1], 0))})`);
        const busy = (m.off || []).includes(I.today());
        lines.push(`${m.name}: ${c ? MOOD[c.mood].toLowerCase() : 'no check-in yet'}${c && c.note ? ` ("${c.note}")` : ''}. ${busy ? 'Not working on the project today.' : today.length ? 'Today: ' + today.join(', ') + '.' : 'Nothing planned today.'}`);
      }
      const open = (s.requests || []).filter(r => r.status === 'open');
      if (open.length) { lines.push('', 'Open requests:'); for (const r of open) { const t = s.tasks.find(x => x.id === r.task); if (t) lines.push(`- ${nameOf(r.from)} ${KIND[r.kind]} "${t.title}"`); } }
      return lines.join('\n');
    }
    function nudgeText(id) {
      const p = P(), mine = tasksOf(id).filter(t => left(t) > 0);
      if (!mine.length) return `Hi ${nameOf(id)}, thanks, you're all done on our plan!`;
      const t = mine[0], r = p.sim.tasks[t.id], al = (p.sim.alloc[t.id] || [])[0];
      return `Hi ${nameOf(id)}, quick check-in on "${t.title}": the plan has you starting ${al ? I.fmtDay(al[0]) : 'soon'} with about ${fmtH(left(t))} to go before ${fmtDate(t.due)}. Shout if anything's in the way and we'll move things around.${r && r.late > 0 ? ' It looks tight, so tell us early.' : ''}`;
    }

    // ---------- Crew mode ----------
    function renderCrew() {
      const p = P(), s = S(), box = $('role-crew'); if (!p) return;
      if (me && !s.members.some(m => m.id === me)) me = '';
      const pills = s.members.map(m => `<button type="button" role="radio" data-me="${esc(m.id)}" aria-checked="${m.id === me}" style="--mc:${colorOf(m.id)}"><i class="dot" aria-hidden="true"></i>${esc(m.name)}</button>`).join('');
      let body = '';
      if (!me) body = `<div class="pickme"><span class="bigwave" aria-hidden="true">${icon('sun')}</span><p><b>Pick your name above.</b> You'll see only your own tasks and your own week, and you can ask the team for help without touching anyone else's plan.</p></div>`;
      else {
        const m = s.members.find(x => x.id === me), r = p.sim.members[me] || {}, mine = tasksOf(me), u = Math.round(Math.min(r.util || 0, 9.99) * 100);
        const td = Math.max(0, FL.daysBetween(s.start, I.today()));
        const week = p.sc && !m.away ? p.sc.people[me].slice(td, td + 7).map(c => {
          const hrs = mine.reduce((a, t) => a + (p.sim.alloc[t.id] || []).filter(x => x[0] === c.day).reduce((b, x) => b + x[1], 0), 0);
          const date = FL.addDays(s.start, c.day), busy = (m.off || []).includes(date);
          return `<button type="button" class="wday w-${busy ? 'off' : c.weather}${busy ? ' busy' : ''}" data-busy="${date}" aria-pressed="${busy}" title="${busy ? 'Busy: tap to free this day' : 'Tap if you can\'t work this day'}"><span>${esc(I.fmtDay(c.day).split(',')[0])}</span>${icon(busy ? 'off' : c.weather)}<b>${busy ? 'busy' : hrs ? hmin(hrs) : 'free'}</b></button>`;
        }).join('') : '';
        const nextT = mine.filter(t => left(t) > 0).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
        const [cls, word] = statusOfMember(m);
        const cards = mine.length ? mine.map((t, i) => taskCard(t, i)).join('') : '<p class="hint">No tasks for you in this plan yet.</p>';
        const others = (s.requests || []).filter(q => q.status === 'open' && q.from !== me && (q.kind !== 'extend'));
        const minereq = (s.requests || []).filter(q => q.status === 'open' && q.from === me);
        const board = s.members.filter(x => !x.away).map(x => { const ts = tasksOf(x.id), h = ts.reduce((a, t) => a + (Number(t.hours) || 0), 0), dn = ts.reduce((a, t) => a + Math.min(Number(t.hours) || 0, Number(t.done) || 0), 0), pc = h ? Math.round(dn / h * 100) : 0; return `<li style="--mc:${colorOf(x.id)}">${av(x.id)}<span class="bname">${esc(x.name)}${x.id === me ? ' <span class="dim">(you)</span>' : ''}</span><span class="pbar"><i style="width:${pc}%"></i></span><b>${pc}%</b></li>`; }).join('');
        body = `<div class="mehead" style="--mc:${colorOf(me)}">${av(me, true)}<div class="mhi"><h3>Hi ${esc(m.name)}</h3><p class="hint">${mine.length} ${mine.length === 1 ? 'task' : 'tasks'} · ${u}% of your free time · <span class="chipst ${cls}">${esc(word)}</span></p>${nextT ? `<p class="countdown"><b>${esc(nextT.title)}</b> is due ${esc(inDays(daysTo(nextT.due)))}</p>` : ''}</div><div class="weekwrap"><div class="week" aria-label="Your next 7 days">${week}</div><span class="hint">Tap a day you can't work and the plan moves around it.</span></div></div>
          ${checkBox(m, td)}
          ${todayBox(mine, td)}
          <div class="cgrid"><section><div class="mh"><h4>Your tasks</h4><span class="hint">Changes here update the whole team's plan.</span></div><div class="mytasks">${cards}</div></section>
          <section><div class="mh"><h4>Team requests <span class="count">${others.length}</span></h4></div>
            <ul class="attn">${others.length ? others.map(q => { const t = s.tasks.find(x => x.id === q.task); return t ? `<li class="lv-req">${av(q.from)}<div><b>${esc(nameOf(q.from))}</b> ${KIND[q.kind]} <b>"${esc(t.title)}"</b>${q.to ? (q.to === me ? ' and asked <b>you</b>' : ` and asked ${esc(nameOf(q.to))}`) : ''}.${q.note ? `<q>${esc(q.note)}</q>` : ''}<span class="when">${ago(q.at)}</span></div><div class="aacts"><button type="button" class="small" data-act="take:${esc(q.id)}">I'll take it</button>${q.kind === 'help' ? `<button type="button" class="small ghost" data-act="tip:${esc(q.task)}">Leave a tip</button>` : ''}</div></li>` : ''; }).join('') : '<li class="lv-ok"><span class="av star" aria-hidden="true">✓</span><div>Nobody needs a hand right now.</div></li>'}
            ${minereq.map(q => { const t = s.tasks.find(x => x.id === q.task); return t ? `<li class="lv-mine"><span class="av star" aria-hidden="true">⏳</span><div>You ${YOU[q.kind]} <b>"${esc(t.title)}"</b>. Waiting for the team.<span class="when">${ago(q.at)}</span></div><div class="aacts"><button type="button" class="small ghost" data-act="cancel:${esc(q.id)}">Take it back</button></div></li>` : ''; }).join('')}</ul>
            <div class="mh" style="margin-top:18px"><h4>Team progress</h4></div><ul class="board">${board}</ul>
          </section></div>`;
      }
      box.innerHTML = `<div class="chead"><div><span class="eyebrow">Crew mode</span><h3>${me ? 'Your week' : 'Who are you?'}</h3></div><div class="seg" id="me-pills" role="radiogroup" aria-label="I am">${pills}</div></div>${body}`;
    }
    // A ten-second daily check-in the whole team can see.
    function checkBox(m, td) {
      const c = todayCheck(m.id), h = hoursOn(m.id, td), off = (m.off || []).includes(I.today());
      const pills = Object.keys(MOOD).map(k => `<button type="button" role="radio" class="mood-${k}" data-mood="${k}" aria-checked="${!!c && c.mood === k}"><i aria-hidden="true"></i>${MOOD[k]}</button>`).join('');
      const tip = c && c.mood === 'swamped' && h && !off ? `<p class="swamp">Swamped? Spread today's ${hmin(h)} over your other days. <button type="button" class="small" data-busy="${I.today()}">Move today's work</button></p>`
        : off && c && c.mood === 'swamped' ? '<p class="swamp ok">Today is off your plan. Rest up.</p>' : '';
      return `<section class="checkin"><div class="ck-row"><span class="lab">How's today looking?</span><div class="seg small" role="radiogroup" aria-label="Today's check-in">${pills}</div>
        <div class="noteadd"><input type="text" maxlength="120" placeholder="One line for the team (optional)" aria-label="Check-in note" id="ck-note" value="${c ? esc(c.note) : ''}"><button type="button" class="ghost small" data-cknote="1">Share</button></div></div>${tip}</section>`;
    }
    function checkIn(mood, note) {
      const s = S(), m = s.members.find(x => x.id === me); if (!m) return;
      const was = todayCheck(me);
      s.checkins = { ...(s.checkins || {}), [me]: { date: I.today(), mood: mood || (was ? was.mood : 'good'), note: note != null ? note : (was ? was.note : ''), at: Date.now() } };
      if (!was || was.mood !== s.checkins[me].mood) log(m.name, `checked in: ${MOOD[s.checkins[me].mood].toLowerCase()}`);
      else if (note != null && note) log(m.name, `shared "${note}"`);
      I.changed(false); render();
    }
    // Today's sessions, and a focus timer that logs the time when you stop.
    const KF = 'crewcast-focus';
    let focus = (() => { try { const f = JSON.parse(get(KF) || 'null'); return f && f.task && f.start ? f : null; } catch (e) { return null; } })();
    const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
    const FOCUS_MAX = 4 * 3600000; // a session longer than this was most likely left running
    function todayBox(mine, td) {
      const p = P(), items = [];
      for (const t of mine) for (const [d, h] of p.sim.alloc[t.id] || []) if (d === td) items.push({ t, h });
      if (focus && focus.who === me && (!mine.some(t => t.id === focus.task) || Date.now() - focus.start > 3 * FOCUS_MAX)) { focus = null; put(KF, ''); } // the task moved on, or the timer is from another day
      const run = focus && focus.who === me ? S().tasks.find(t => t.id === focus.task) : null;
      const timer = run ? `<div class="focus" id="focus-box" style="--goal:${Math.max(0.25, focus.goal || 1)}"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" class="ftrack"/><circle cx="22" cy="22" r="19" class="fprog" id="focus-ring" pathLength="100"/></svg><div><span class="lab" style="margin:0">${Date.now() - focus.start > FOCUS_MAX ? 'Still going? This timer has run a long time. Focusing on' : 'Focusing on'}</span><b>${esc(run.title)}</b></div><output id="focus-time" aria-live="off">${mmss(Date.now() - focus.start)}</output><button type="button" class="small" data-focusstop="1">Stop and log it</button><button type="button" class="small ghost" data-focuscancel="1">Cancel</button></div>` : '';
      const list = items.length ? items.map(x => `<li class="${I.statusOf(x.t) === 'done' ? 'did' : ''}"><span class="tdot" style="--mc:${colorOf(me)}"></span><span class="ttl">${esc(x.t.title)}</span><b>${fmtH(x.h)}</b>${I.statusOf(x.t) === 'done' ? '<span class="dim">done</span>' : `<button type="button" class="small ghost" data-focusgo="${esc(x.t.id)}" data-goal="${x.h}"${run ? ' disabled' : ''}>Start a focus timer</button><button type="button" class="small" data-logday="${esc(x.t.id)}" data-h="${x.h}">Done for today</button>`}</li>`).join('')
        : '<li class="dim">Nothing planned for you today. Enjoy it.</li>';
      return `<section class="todaybox"><div class="mh"><h4>Today</h4><span class="hint">${esc(I.fmtDay(td))}</span></div>${timer}<ul class="tlist">${list}</ul></section>`;
    }
    setInterval(() => {
      if (!focus || role !== 'crew') return;
      const o = $('focus-time'), r = $('focus-ring'); if (!o) return;
      const ms = Date.now() - focus.start; o.textContent = mmss(ms);
      if (r) r.style.strokeDashoffset = String(100 - Math.min(100, ms / 3600000 / Math.max(0.25, focus.goal || 1) * 100));
    }, 1000);

    function taskCard(t, i) {
      const p = P(), s = S(), st = I.statusOf(t), h = Number(t.hours) || 0, r = p.sim.tasks[t.id];
      const fin = r && Number.isFinite(r.finish) ? FL.addDays(s.start, r.finish) : null;
      const notes = (s.notes || {})[t.id] || [];
      const pend = (s.requests || []).find(q => q.status === 'open' && q.task === t.id);
      const form = openForm && openForm.task === t.id ? requestForm(t, openForm.kind) : '';
      return `<article class="mytask st-${st}" data-tid="${esc(t.id)}" style="--i:${i}">
        <div class="mt-top"><div><b>${esc(t.title)}</b><span class="hint">${esc(t.skill)} · due ${esc(fmtDate(t.due))}${fin ? ` · plan finishes ${esc(fmtDate(fin))}` : ''}${r && r.late > 0 ? ' · <span class="v-bad">late</span>' : ''}</span></div>
          <div class="seg small" role="radiogroup" aria-label="Status of ${esc(t.title)}">${[['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']].map(([k, l]) => `<button type="button" role="radio" data-cst="${k}" aria-checked="${st === k}">${l}</button>`).join('')}</div></div>
        ${I.slider({ id: 'cd-' + t.id, f: 'cdone', label: 'Progress', min: 0, max: h || 1, step: 0.5, val: Math.min(h, Number(t.done) || 0), out: `${I.donePct(t)}%<small>${fmtH(Math.min(h, Number(t.done) || 0))} of ${fmtH(h)}</small>`, cls: 'green' })}
        ${pend ? `<p class="pending">Request sent: you ${YOU[pend.kind]} this task. Waiting for the team.</p>` : `<div class="mt-acts"><button type="button" class="ghost small" data-req="help">I'm stuck</button><button type="button" class="ghost small" data-req="handoff">Hand it off</button><button type="button" class="ghost small" data-req="extend">I need more time</button></div>`}
        ${form}
        <div class="notes">${notes.slice(-4).map(n => `<p class="note"><b>${esc(n.by)}</b> ${esc(n.text)} <span class="when">${ago(n.at)}</span></p>`).join('')}
          <div class="noteadd"><input type="text" maxlength="280" placeholder="Add a note for the team" aria-label="Note on ${esc(t.title)}" data-note="${esc(t.id)}"><button type="button" class="ghost small" data-post="${esc(t.id)}">Post</button></div></div>
      </article>`;
    }
    function requestForm(t, kind) {
      const s = S(), others = s.members.filter(m => !m.away && m.id !== me);
      const lead = { help: 'What are you stuck on?', handoff: 'Who could take it? (optional)', extend: 'How many more days?' }[kind];
      const pick = kind === 'handoff' ? `<div class="seg small" role="radiogroup" aria-label="Hand it to">${[['', 'Anyone']].concat(others.map(m => [m.id, m.name])).map(([id, l]) => `<button type="button" role="radio" data-to="${esc(id)}" aria-checked="${(openForm.to || '') === id}">${esc(l)}</button>`).join('')}</div>`
        : kind === 'extend' ? `<div class="seg small" role="radiogroup" aria-label="More days">${[1, 2, 3, 5].map(n => `<button type="button" role="radio" data-days="${n}" aria-checked="${(openForm.days || 2) === n}">+${n} ${n === 1 ? 'day' : 'days'}</button>`).join('')}</div>` : '';
      const tip = kind === 'help' ? '' : '<span class="hint">Busy on some days? Tap them in your week above, and the plan gives you less on those days.</span>';
      return `<div class="reqform"><span class="lab">${esc(lead)}</span>${pick}${tip}<input type="text" maxlength="160" placeholder="${kind === 'help' ? 'For example: the sensor readings make no sense' : 'Add a short note (optional)'}" aria-label="Note for the team" id="req-note"><div class="actions"><button type="button" class="small" data-send="${esc(kind)}">Send to the team</button><button type="button" class="small ghost" data-cancelform="1">Cancel</button></div></div>`;
    }

    // ---------- actions ----------
    function lockTo(t, id) { t.lock = id; }
    function act(k, btn) {
      const s = S(), [a, x, y] = k.split(':');
      if (a === 'plan') return setRole('plan');
      if (a === 'why') { setRole('plan', true); I.setView('overview'); const e = $('experts'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      if (a === 'storm') { setRole('plan', true); I.focusStorm(x, +y); const st = $('storm'); if (st && st.scrollIntoView) st.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      if (a === 'clearall') { setRole('plan', true); I.setView('forecast'); I.clearAll(); return; }
      if (a === 'report') return I.copyText(statusReport(), btn, 'Copy a status report');
      if (a === 'contrib') return I.copyText(contribText(), btn, 'Copy who did what');
      if (a === 'nudge') return I.copyText(nudgeText(x), btn, 'Copy a nudge');
      if (a === 'standup') return I.copyText(standupText(), btn, "Copy today's stand-up");
      if (a === 'rest') { I.giveRest(x); return; }
      if (a === 'free') {
        const m = s.members.find(z => z.id === x); if (!m) return;
        const d = I.today(); setBusy(m, d, true); log('Manager', `moved ${m.name}'s work off today`);
        I.changed(true); I.toast(`${m.name}'s work moved off today.`, () => { setBusy(m, d, false); I.changed(true); });
        return;
      }
      if (a === 'as') { me = x; put(KM, x); return setRole('crew'); }
      const q = (s.requests || []).find(r => r.id === x);
      if (a === 'approve' && q) {
        const t = s.tasks.find(z => z.id === q.task); if (!t) return;
        const prev = JSON.stringify({ due: t.due, lock: t.lock, status: q.status });
        if (q.kind === 'extend') { t.due = FL.addDays(t.due, q.days); log('Manager', `moved "${t.title}" ${q.days} ${q.days === 1 ? 'day' : 'days'} later for ${nameOf(q.from)}`); }
        else { lockTo(t, y); log('Manager', `gave "${t.title}" to ${nameOf(y)}`); }
        q.status = 'done'; q.by = 'manager'; q.done = Date.now();
        I.changed(true); I.toast(q.kind === 'extend' ? `"${t.title}" is now due ${fmtDate(t.due)}.` : `"${t.title}" is now ${nameOf(y)}'s.`, () => { const o = JSON.parse(prev); t.due = o.due; t.lock = o.lock; q.status = 'open'; I.changed(true); });
        return;
      }
      if (a === 'move') {
        const t = s.tasks.find(z => z.id === x); if (!t) return;
        const prev = t.lock; t.lock = y; log('Manager', `moved "${t.title}" to ${nameOf(y)} to even out the load`);
        I.changed(true); I.toast(`"${t.title}" is now ${nameOf(y)}'s.`, () => { t.lock = prev; I.changed(true); });
        return;
      }
      if (a === 'decline' && q) { q.status = 'declined'; q.done = Date.now(); log('Manager', `declined ${nameOf(q.from)}'s request`); I.changed(false); render(); return; }
      if (a === 'cancel' && q) { s.requests = s.requests.filter(r => r.id !== q.id); log(nameOf(me), 'took back a request'); I.changed(false); render(); return; }
      if (a === 'take' && q) {
        const t = s.tasks.find(z => z.id === q.task); if (!t) return;
        const prev = t.lock; lockTo(t, me); q.status = 'done'; q.by = me; q.done = Date.now();
        log(nameOf(me), `took over "${t.title}" from ${nameOf(q.from)}`);
        I.changed(true); I.toast(`"${t.title}" is yours now. Thanks for helping ${nameOf(q.from)}.`, () => { t.lock = prev; q.status = 'open'; I.changed(true); });
        I.burst();
        return;
      }
      if (a === 'tip') { const inp = [...document.querySelectorAll("[data-note]")].find(n => n.dataset.note === x); if (inp) inp.focus(); else I.say('Open the task to leave a tip.'); }
    }
    for (const id of ['role-manager', 'role-crew']) $(id).addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (b) { act(b.dataset.act, b); return; }
      const mp = e.target.closest('[data-me]'); if (mp) { me = mp.dataset.me; put(KM, me); openForm = null; render(); return; }
      const md = e.target.closest('[data-mood]'); if (md) { checkIn(md.dataset.mood, ((($('ck-note') || {}).value) || '').trim().slice(0, 120)); return; }
      if (e.target.closest('[data-cknote]')) { const n = (($('ck-note') || {}).value || '').trim().slice(0, 120); checkIn(null, n); I.toast(n ? 'Shared with the team.' : 'Check-in saved.'); return; }
      const bz = e.target.closest('[data-busy]');
      if (bz) {
        const m = S().members.find(x => x.id === me); if (!m) return;
        const date = bz.dataset.busy, off = new Set(m.off || []), was = off.has(date);
        if (was) off.delete(date); else off.add(date);
        m.off = [...off].sort();
        log(m.name, was ? `is free again on ${fmtDate(date)}` : `can't work on ${fmtDate(date)}`);
        I.changed(true);
        I.toast(was ? `${fmtDate(date)} is free again.` : `Marked ${fmtDate(date)} as busy. The plan moves your work around it.`, () => { if (was) m.off = [...(m.off || []), date].sort(); else m.off = (m.off || []).filter(x => x !== date); I.changed(true); });
        return;
      }
      const fg = e.target.closest('[data-focusgo]');
      if (fg) { focus = { task: fg.dataset.focusgo, who: me, start: Date.now(), goal: Number(fg.dataset.goal) || 1 }; put(KF, JSON.stringify(focus)); render(); return; }
      if (e.target.closest('[data-focuscancel]')) { focus = null; put(KF, ''); render(); return; }
      if (e.target.closest('[data-focusstop]') && focus) {
        const t = S().tasks.find(x => x.id === focus.task), hrs = Math.max(0.25, Math.round(Math.min(FOCUS_MAX, Date.now() - focus.start) / 900000) / 4);
        focus = null; put(KF, '');
        if (t) { const was = Number(t.done) || 0; t.done = Math.min(Number(t.hours) || 0, was + hrs); const mins = Math.round((t.done - was) * 60), dur = mins >= 60 ? fmtH(t.done - was) : mins + ' min'; log(nameOf(me), `focused for ${dur} on "${t.title}"`); I.changed(false); I.toast(`Logged ${dur} on "${t.title}". ${I.donePct(t)}% done.`, () => { t.done = was; I.changed(true); }); if (I.statusOf(t) === 'done') I.burst(); }
        render(); return;
      }
      const ld = e.target.closest('[data-logday]');
      if (ld) {
        const t = S().tasks.find(x => x.id === ld.dataset.logday); if (!t) return;
        const was = Number(t.done) || 0, h = Number(ld.dataset.h) || 0; t.done = Math.min(Number(t.hours) || 0, was + Math.max(0.5, Math.round(h / (Number(S().factor) || 1) * 2) / 2)); // the plan's hours include the safety buffer
        log(nameOf(me), `finished today's work on "${t.title}"`); I.changed(false);
        I.toast(`Logged ${fmtH(t.done - was)} on "${t.title}". ${I.statusOf(t) === 'done' ? 'That task is done.' : I.donePct(t) + '% done.'}`, () => { t.done = was; I.changed(true); });
        if (I.statusOf(t) === 'done') I.burst();
        return;
      }
      const card = e.target.closest('.mytask'); if (!card) return;
      const s = S(), t = s.tasks.find(x => x.id === card.dataset.tid); if (!t) return;
      const cs = e.target.closest('[data-cst]');
      if (cs) {
        const h = Number(t.hours) || 0, k = cs.dataset.cst, was = I.statusOf(t), cr = card.getBoundingClientRect();
        if (k === 'todo') t.done = 0; else if (k === 'done') t.done = h; else if (was !== 'doing') t.done = h > 1 ? Math.round(h) / 2 : h / 2;
        if (k !== was) log(nameOf(me), k === 'done' ? `finished "${t.title}"` : k === 'doing' ? `started "${t.title}"` : `reset "${t.title}"`);
        I.changed(false); if (k === 'done' && was !== 'done') { I.burst(); if (I.stamp) I.stamp('Done', { getBoundingClientRect: () => cr }); }
        return;
      }
      const rq = e.target.closest('[data-req]'); if (rq) { openForm = { task: t.id, kind: rq.dataset.req, to: '', days: 2 }; render(); const n = $('req-note'); if (n) n.focus(); return; }
      const to = e.target.closest('[data-to]'); if (to && openForm) { openForm.to = to.dataset.to; render(); return; }
      const dy = e.target.closest('[data-days]'); if (dy && openForm) { openForm.days = +dy.dataset.days; render(); return; }
      if (e.target.closest('[data-cancelform]')) { openForm = null; render(); return; }
      const sd = e.target.closest('[data-send]');
      if (sd && openForm) {
        const note = (($('req-note') || {}).value || '').trim().slice(0, 160);
        const r = { id: I.newId('r'), kind: openForm.kind, task: t.id, from: me, to: openForm.kind === 'handoff' ? (openForm.to || '') : '', note, days: openForm.kind === 'extend' ? (openForm.days || 2) : 0, at: Date.now(), status: 'open', by: '', done: 0 };
        s.requests = (s.requests || []).concat(r).slice(-60);
        log(nameOf(me), `${KIND[r.kind]} "${t.title}"`);
        openForm = null; I.changed(false); render();
        I.toast('Sent. The team and the manager can see it now.');
        return;
      }
      const po = e.target.closest('[data-post]');
      if (po) {
        const inp = card.querySelector('[data-note]'), text = (inp.value || '').trim().slice(0, 280); if (!text) { inp.focus(); return; }
        s.notes = s.notes || {}; s.notes[t.id] = (s.notes[t.id] || []).concat({ by: nameOf(me), text, at: Date.now() }).slice(-30);
        log(nameOf(me), `left a note on "${t.title}"`);
        I.changed(false); render();
      }
    });
    let dragging = false;
    $('role-crew').addEventListener('pointerdown', e => { if (e.target.matches && e.target.matches('input[type=range]')) dragging = true; });
    document.addEventListener('pointerup', () => { if (dragging) { dragging = false; if (held) { held = false; setTimeout(render, 450); } } });
    $('role-crew').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('#ck-note')) { const b = document.querySelector('[data-cknote]'); if (b) b.click(); return; } if (e.key === 'Enter' && e.target.matches('[data-note]')) { const b = e.target.parentNode.querySelector('[data-post]'); if (b) b.click(); } });
    $('role-crew').addEventListener('input', e => {
      const el = e.target; if (!el.matches || !el.matches('input[data-f=cdone]')) return;
      const card = el.closest('.mytask'), t = S().tasks.find(x => x.id === card.dataset.tid); if (!t) return;
      t.done = Math.min(Number(t.hours) || 0, Number(el.value) || 0);
      I.syncSlider(el, `${I.donePct(t)}%<small>${fmtH(Math.min(Number(t.hours) || 0, Number(t.done) || 0))} of ${fmtH(t.hours)}</small>`);
      for (const b of card.querySelectorAll('[data-cst]')) b.setAttribute('aria-checked', String(b.dataset.cst === I.statusOf(t)));
      card.className = 'mytask st-' + I.statusOf(t);
      clearTimeout(card._t); card._t = setTimeout(() => { log(nameOf(me), `updated "${t.title}" to ${I.donePct(t)}%`); I.changed(false); }, 400);
    });

    let held = false;
    function render() {
      if (!P()) return;
      const f = document.activeElement;
      if (role === 'crew' && f && f.matches && f.matches('#role-crew input[type=range]') && dragging) { held = true; renderRoles(); return; }
      renderRoles();
      if (role === 'manager') renderManager();
      else if (role === 'crew') { const f = document.activeElement; const keep = f && f.matches && f.matches('[data-note],#req-note,#ck-note') ? { sel: f.matches('#req-note') ? '#req-note' : f.matches('#ck-note') ? '#ck-note' : `[data-note="${f.dataset.note}"]`, v: f.value } : null; renderCrew(); if (keep) { const n = document.querySelector(keep.sel); if (n) { n.value = keep.v; n.focus(); } } }
    }
    window.CrewcastModes = { render, setRole, get role() { return role; }, get me() { return me; }, setMe(id) { me = id; put(KM, id); render(); } };
    render();
  }
}
