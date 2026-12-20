/* Crewcast extras: a command menu (Ctrl+K), a short guided tour and a wide layout.
   Everything here only drives buttons and views that already exist; nothing is sent anywhere. */
{
  const A = window.CrewcastApp, I = A && A.internal;
  if (I) {
    const $ = id => document.getElementById(id);
    const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
    const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage may be blocked */ } };
    const M = () => window.CrewcastModes;
    const click = sel => { const b = typeof sel === 'string' ? document.querySelector(sel) : sel; if (b && !b.disabled) { b.click(); return true; } return false; };
    const toPlanner = () => { if (M() && M().role !== 'plan') M().setRole('plan', true); };
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const scrollTo = el => { if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); };

    // ---------- wide layout ----------
    const KW = 'crewcast-wide';
    function setWide(on, quiet) {
      const g = $('planner-grid'); if (!g) return;
      g.classList.toggle('wide', on); put(KW, on ? '1' : '');
      const b = $('wide-go'); if (b) { b.setAttribute('aria-pressed', String(on)); b.querySelector('span').textContent = on ? 'Show the editor' : 'Wide view'; }
      if (!quiet) I.toast(on ? 'Wide view: the plan gets the whole width. Press W to bring the editor back.' : 'The editor is back on the left.');
      if (window.CrewcastMotion) window.CrewcastMotion.refresh();
    }
    $('wide-go').addEventListener('click', () => setWide(!$('planner-grid').classList.contains('wide')));
    setWide(get(KW) === '1', true);

    // ---------- light or dark ----------
    const KT = 'crewcast-theme';
    // Until someone picks a theme, follow the device's light or dark setting, live.
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const sysLight = () => !(mq && mq.matches);
    function setTheme(light, quiet, follow) {
      const h = document.documentElement;
      if (!quiet) { h.classList.add('theming'); setTimeout(() => h.classList.remove('theming'), 500); }
      h.classList.toggle('light', light); if (!follow) put(KT, light ? 'light' : 'dark');
      const b = $('theme-go'); if (b) { b.setAttribute('aria-pressed', String(light)); b.setAttribute('aria-label', light ? 'Dark theme' : 'Light theme'); }
      const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', light ? '#f3eee2' : '#16140f');
      if (window.CrewcastMotion) window.CrewcastMotion.refresh();
    }
    $('theme-go').addEventListener('click', () => setTheme(!document.documentElement.classList.contains('light')));
    { const saved = get(KT); setTheme(saved ? saved !== 'dark' : sysLight(), true, !saved); }
    if (mq) { const onSys = () => { if (!get(KT)) setTheme(sysLight(), false, true); }; if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys); }

    // ---------- spreadsheet export ----------
    function csvText() {
      const S = I.S, p = I.plan; if (!p) return '';
      const q = v => { let x = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
      const day = d => Number.isFinite(d) && d !== null ? I.FL.addDays(S.start, d) : '';
      const rows = [['Task', 'Skill', 'Person', 'Hours (with buffer)', 'Done (h)', 'Starts', 'Finishes', 'Due', 'Chance on time', 'Late by (days)']];
      for (const t of I.FL.orderTasks(S.tasks)) {
        const r = p.sim.tasks[t.id] || {};
        rows.push([t.title, t.skill, r.member ? I.nameOf(r.member) : 'Nobody', Math.round((r.hours || 0) * 10) / 10, Number(t.done) || 0, day(r.start), day(r.finish), t.due, p.risk ? Math.round(p.risk.tasks[t.id] * 100) + '%' : '', Number.isFinite(r.late) ? r.late : 'cannot finish']);
      }
      return rows.map(r => r.map(q).join(',')).join('\r\n');
    }
    function downloadCsv() {
      const text = csvText(); if (!text) return;
      const name = (I.S.project || 'crewcast-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'crewcast-plan';
      const a = document.createElement('a');
      try { a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })); } catch (e) { a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(text); }
      a.download = name + '.csv'; document.body.appendChild(a); a.click();
      setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (e) { /* nothing to free */ } a.remove(); }, 1000);
      I.toast(`Saved ${name}.csv. It opens in Excel, Google Sheets or Numbers.`);
    }
    $('csv-go').addEventListener('click', downloadCsv);

    // ---------- command menu ----------
    const VIEWS = [['forecast', 'Forecast'], ['overview', 'Who does what'], ['timeline', 'Timeline'], ['today', 'Day plan'], ['calendar', 'Calendar'], ['proof', 'Proof']];
    function commands() {
      const S = I.S, out = [];
      for (const [k, l] of VIEWS) out.push({ g: 'Go to', t: l, k: String(VIEWS.findIndex(v => v[0] === k) + 1), run: () => { toPlanner(); I.setView(k); scrollTo($('view-' + k)); } });
      out.push({ g: 'Mode', t: 'Planner mode', run: () => M() && M().setRole('plan') });
      out.push({ g: 'Mode', t: 'Manager mode', run: () => M() && M().setRole('manager') });
      for (const m of S.members) out.push({ g: 'Mode', t: `Crew mode as ${m.name}`, run: () => { if (M()) { M().setMe(m.id); M().setRole('crew'); } } });
      out.push({ g: 'Plan', t: 'Clear all storms', k: 'S', run: () => { toPlanner(); I.setView('forecast'); I.clearAll(); } });
      for (const [k, l] of [['balanced', 'Balanced'], ['even', 'Even load'], ['experts', 'Experts first'], ['grow', 'Grow skills']]) out.push({ g: 'Plan', t: `Plan style: ${l}`, run: () => { toPlanner(); click(`#mode-pills [data-mode="${k}"]`); } });
      out.push({ g: 'Plan', t: 'Undo', k: 'Ctrl Z', run: () => click('#undo') || I.say('Nothing to undo.') });
      out.push({ g: 'Plan', t: 'Redo', k: 'Ctrl Shift Z', run: () => click('#redo') || I.say('Nothing to redo.') });
      out.push({ g: 'Edit', t: 'Add a teammate', run: () => { toPlanner(); setWide(false, true); I.setTab('team'); click('#add-member'); } });
      out.push({ g: 'Edit', t: 'Add a task', run: () => { toPlanner(); setWide(false, true); I.setTab('tasks'); click('#add-task'); } });
      out.push({ g: 'Edit', t: 'Paste a to-do list', run: () => { toPlanner(); setWide(false, true); I.setTab('project'); const p = $('parse-text'); if (p) { scrollTo(p); p.focus(); } } });
      for (const [k, l] of [['science', 'Science fair'], ['hackathon', 'Hackathon'], ['magazine', 'Class magazine']]) out.push({ g: 'Edit', t: `Load the ${l} sample`, run: () => { toPlanner(); setWide(false, true); I.setTab('project'); click(`[data-sample="${k}"]`); } });
      out.push({ g: 'Share', t: 'Copy the plan for the group chat', run: () => click('#copy') });
      out.push({ g: 'Share', t: 'Copy a share link', run: () => click('#share-link') });
      out.push({ g: 'Share', t: 'Download the calendar file', run: () => { toPlanner(); I.setView('calendar'); click('#cal-dl'); } });
      out.push({ g: 'Share', t: 'Download a spreadsheet (CSV)', run: downloadCsv });
      out.push({ g: 'Share', t: 'Print the plan', run: () => click('#print') });
      out.push({ g: 'Help', t: 'Take the tour', run: () => tour(0) });
      out.push({ g: 'Help', t: $('planner-grid').classList.contains('wide') ? 'Show the editor again' : 'Wide view', k: 'W', run: () => setWide(!$('planner-grid').classList.contains('wide')) });
      out.push({ g: 'Help', t: document.documentElement.classList.contains('light') ? 'Dark theme' : 'Light theme', k: 'T', run: () => setTheme(!document.documentElement.classList.contains('light')) });
      out.push({ g: 'Help', t: 'Keyboard shortcuts', k: '?', run: () => click('#help-go') });
      return out;
    }
    const pal = document.createElement('div');
    pal.id = 'cmdk'; pal.hidden = true; pal.setAttribute('role', 'dialog'); pal.setAttribute('aria-modal', 'true'); pal.setAttribute('aria-label', 'Command menu');
    pal.innerHTML = `<div class="ck glass"><div class="ckin"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input id="cmdk-q" type="text" autocomplete="off" spellcheck="false" placeholder="Type a command, a view or a name" aria-label="Search commands" role="combobox" aria-expanded="true" aria-controls="cmdk-list"><kbd>Esc</kbd></div><ul id="cmdk-list" role="listbox" aria-label="Commands"></ul><p class="ckfoot"><kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to run · <kbd>Ctrl</kbd> <kbd>K</kbd> any time</p></div>`;
    document.body.appendChild(pal);
    let list = [], hit = 0, from = null;
    const score = (c, q) => {
      if (!q) return 1;
      const t = (c.g + ' ' + c.t).toLowerCase(); let i = 0, s = 0, last = -2;
      for (const ch of q) { const j = t.indexOf(ch, i); if (j < 0) return 0; s += j === last + 1 ? 3 : 1; if (j === 0 || t[j - 1] === ' ') s += 2; last = j; i = j + 1; }
      return s + (c.t.toLowerCase().startsWith(q) ? 10 : 0);
    };
    function draw() {
      const q = $('cmdk-q').value.trim().toLowerCase();
      list = commands().map(c => ({ c, s: score(c, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || 0).map(x => x.c);
      if (!q) list = commands();
      hit = Math.min(hit, Math.max(0, list.length - 1));
      let g = '';
      $('cmdk-list').innerHTML = list.length ? list.map((c, i) => { const head = !q && c.g !== g ? `<li class="ckg" role="presentation">${I.esc(g = c.g)}</li>` : ''; return head + `<li role="option" id="ck-${i}" data-i="${i}" aria-selected="${i === hit}"><span>${I.esc(c.t)}</span>${c.k ? `<kbd>${I.esc(c.k)}</kbd>` : ''}</li>`; }).join('') : '<li class="ckg">Nothing matches. Try "storm", "calendar" or a name.</li>';
      $('cmdk-q').setAttribute('aria-activedescendant', list.length ? 'ck-' + hit : '');
      const on = $('ck-' + hit); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    }
    function openPal() { from = document.activeElement; pal.hidden = false; $('cmdk-q').value = ''; hit = 0; draw(); $('cmdk-q').focus(); }
    function closePal() { pal.hidden = true; if (from && from.focus && document.contains(from)) from.focus(); }
    function run(i) { const c = list[i]; if (!c) return; closePal(); setTimeout(() => c.run(), 30); }
    $('cmdk-q').addEventListener('input', () => { hit = 0; draw(); });
    $('cmdk-q').addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); hit = (hit + 1) % Math.max(1, list.length); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hit = (hit - 1 + list.length) % Math.max(1, list.length); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(hit); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closePal(); }
    });
    $('cmdk-list').addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) run(+li.dataset.i); });
    $('cmdk-list').addEventListener('pointermove', e => { const li = e.target.closest('[data-i]'); if (li && +li.dataset.i !== hit) { hit = +li.dataset.i; for (const x of $('cmdk-list').querySelectorAll('[data-i]')) x.setAttribute('aria-selected', String(+x.dataset.i === hit)); } });
    pal.addEventListener('click', e => { if (e.target === pal) closePal(); });
    for (const b of document.querySelectorAll('[data-cmdk]')) b.addEventListener('click', openPal);

    // ---------- guided tour ----------
    const STEPS = [
      { el: () => $('role-pills'), t: 'Three ways to use one plan', d: 'Planner builds it. Manager mode shows the whole team and what needs you. Crew mode gives each teammate their own week and a daily check-in.' },
      { el: () => document.querySelector('#planner-grid > .panel'), t: 'Your crew and tasks', d: 'Free hours and skills for each person, and the tasks with hours and deadlines. You can also paste a messy to-do list on the Project tab.', wide: false },
      { el: () => $('score'), t: 'A fair split, scored', d: 'Crewcast tries hundreds of moves and swaps for the fairest plan, and shows how it compares with giving every task to the expert.' },
      { el: () => $('fc'), t: 'The workload forecast', d: 'Each tile is one person\'s day after 300 replays with realistic delays. A storm means that day is likely overloaded. Tap one to see why and fix it.', view: 'forecast' },
      { el: () => document.querySelector('[data-view="overview"]'), t: 'Every choice explained', d: '"Who does what" says why each task went where it did, including when the expert was skipped, and lets you change it.' },
      { el: () => document.querySelector('[data-cmdk]'), t: 'Jump anywhere', d: 'Press Ctrl+K (or Cmd+K) for the command menu: views, modes, samples, sharing and more. Press ? for all the shortcuts.' },
    ];
    const tb = document.createElement('div'); tb.id = 'tour'; tb.hidden = true;
    tb.innerHTML = '<div class="tspot" id="tour-spot"></div><div class="tcard glass" role="dialog" aria-modal="false" aria-labelledby="tour-t"><span class="tstep" id="tour-n"></span><h4 id="tour-t"></h4><p id="tour-d"></p><div class="tdots" id="tour-dots" aria-hidden="true"></div><div class="actions"><button type="button" class="ghost small" id="tour-skip">Skip</button><button type="button" class="ghost small" id="tour-back">Back</button><button type="button" class="small" id="tour-next">Next</button></div></div>';
    document.body.appendChild(tb);
    let at = -1, raf = 0;
    function place() {
      raf = 0; if (at < 0) return;
      const s = STEPS[at], el = s.el(), spot = $('tour-spot'), card = tb.querySelector('.tcard');
      if (!el) return;
      const r = el.getBoundingClientRect(), pad = 8;
      Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      const cw = Math.min(360, window.innerWidth - 24), ch = card.offsetHeight || 190;
      let top = r.bottom + 16; if (top + ch > window.innerHeight - 12) top = Math.max(12, r.top - ch - 16);
      if (top < 12) top = Math.min(window.innerHeight - ch - 12, Math.max(12, r.top + 16));
      const left = Math.min(window.innerWidth - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2));
      Object.assign(card.style, { left: left + 'px', top: top + 'px', width: cw + 'px' });
    }
    const replace = () => { if (!raf) raf = (window.requestAnimationFrame || setTimeout)(place); };
    function tour(i) {
      if (i < 0) i = 0;
      if (i >= STEPS.length) return endTour(true);
      at = i; const s = STEPS[i];
      toPlanner(); if (s.wide === false) setWide(false, true); if (s.view) I.setView(s.view);
      tb.hidden = false;
      $('tour-n').textContent = `${i + 1} of ${STEPS.length}`; $('tour-t').textContent = s.t; $('tour-d').textContent = s.d;
      $('tour-dots').innerHTML = STEPS.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'was' : ''}"></i>`).join('');
      $('tour-back').disabled = i === 0; $('tour-next').textContent = i === STEPS.length - 1 ? 'Done' : 'Next';
      const el = s.el(); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
      tb.querySelector('.tcard').classList.remove('pop'); void tb.offsetWidth; tb.querySelector('.tcard').classList.add('pop');
      place(); setTimeout(place, 350); setTimeout(place, 700);
      $('tour-next').focus();
    }
    function endTour(done) { at = -1; tb.hidden = true; put('crewcast-toured', '1'); if (done) { I.toast('That\'s the tour. Press Ctrl+K any time to jump around.'); I.burst(); } }
    $('tour-next').addEventListener('click', () => tour(at + 1));
    $('tour-back').addEventListener('click', () => tour(at - 1));
    $('tour-skip').addEventListener('click', () => endTour(false));
    window.addEventListener('scroll', replace, { passive: true });
    window.addEventListener('resize', replace);
    for (const b of document.querySelectorAll('[data-tour]')) b.addEventListener('click', e => { e.preventDefault(); tour(0); });

    // ---------- keys ----------
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (pal.hidden) openPal(); else closePal(); return; }
      if (!tb.hidden) {
        if (e.key === 'Escape') { e.preventDefault(); endTour(false); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); tour(at + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); tour(at - 1); }
        return;
      }
      const tag = (e.target && e.target.tagName) || '', typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
      if (typing || e.ctrlKey || e.metaKey || e.altKey || !pal.hidden || !$('help').hidden) return;
      if (e.key === 'w' || e.key === 'W') { e.preventDefault(); setWide(!$('planner-grid').classList.contains('wide')); }
      else if (e.key === 't' || e.key === 'T') { e.preventDefault(); setTheme(!document.documentElement.classList.contains('light')); }
      else if (e.key === '/') { e.preventDefault(); openPal(); }
    });

    window.CrewcastExtras = { openPal, closePal, tour, endTour, setWide, setTheme, commands, csvText };
  }
}
