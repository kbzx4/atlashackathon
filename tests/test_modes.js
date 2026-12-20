// Manager mode, Crew mode, the expert check and the motion layer in jsdom: JSDOM=/path/to/jsdom node tests/test_modes.js
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js']) html = html.replace(new RegExp(`<script src="${f.replace(".", "\\.")}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<script[^>]*src="(firebase-config|sync-core|sync-ui|sync)\.js(\?v=[^"]*)?"[^>]*><\/script>/g, '').replace(/<link[^>]+fonts[^>]+>/g, '');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/app/', beforeParse(w) {
    w.addEventListener('error', e => errors.push(e.message)); w.HTMLCanvasElement.prototype.getContext = () => null;
    w.navigator.clipboard = { writeText: async t => { w.__copied = t; } }; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id), txt = id => $(id).textContent.trim();
  const store = () => JSON.parse(w.localStorage.getItem('crewcast-v1'));
  await wait(500);
  d.querySelector('[data-sample=science]').click(); await wait(900);
  ok(!errors.length, 'no errors on load ' + errors.join('|'));

  // expert check
  d.querySelector('[data-view=overview]').click(); await wait(50);
  const xs = d.querySelectorAll('#experts .xcheck li');
  ok(xs.length >= 1, 'expert check lists tasks not given to the expert: ' + xs.length);
  ok(/of \d+ open tasks went to the strongest person/.test(txt('experts')), 'expert summary line');
  ok(/but/.test(xs[0].querySelector('p').textContent) && /has room|wants to learn/.test(xs[0].querySelector('p').textContent), 'each one says why: ' + xs[0].querySelector('p').textContent);
  ok(d.querySelector('#assign .xnot'), 'table points to the reason');
  ok([...d.querySelectorAll('#flags li.info')].some(l => /not with the strongest person/.test(l.textContent)), 'forecast warnings mention it');
  const give = d.querySelector('#experts [data-give]'); const gid = give.dataset.give, gto = give.dataset.to;
  give.click(); await wait(800);
  ok(store().tasks.find(t => t.id === gid).lock === gto, 'give it to the expert anyway locks the task');
  ok(/^Gave /.test(txt('toast-msg')) && !$('toast-undo').hidden, 'toast with undo: ' + txt('toast-msg'));
  $('toast-undo').click(); await wait(800);
  ok(!store().tasks.find(t => t.id === gid).lock, 'undo gives it back');
  { const dd = w.CrewcastApp.data(); const tk = dd.tasks.find(t => t.id === gid); tk.lock = dd.members.find(m => m.id !== gto).id; w.CrewcastApp.apply(dd); await wait(900);
    const fx = d.querySelector(`#experts [data-give="${gid}"]`);
    ok(fx && fx.dataset.to === '' && /Let Crewcast choose/.test(fx.textContent), 'a task you fixed offers to let Crewcast choose');
    if (fx) { fx.click(); await wait(900); }
    ok(!store().tasks.find(t => t.id === gid).lock, 'letting Crewcast choose unfixes it'); }
  ok(d.querySelector('#calv .cday .chip .ct'), 'calendar chips keep long titles inside the day');

  // motion: sliding highlights
  await wait(100);
  ok(d.querySelector('#mode-pills > .thumb') && $('mode-pills').classList.contains('glides'), 'pill groups get a sliding highlight');
  ok(d.querySelector('.views > .thumb') && d.querySelector('.tabs > .thumb'), 'tab bars get a sliding highlight');
  ok(d.querySelector('#role-pills > .thumb'), 'mode switch slides too');
  const b = d.querySelector('[data-view=timeline]'); b.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 })); b.click(); await wait(30);
  ok(b.querySelector('.rip'), 'buttons ripple when pressed');
  ok($('view-timeline').classList.contains('enter'), 'views slide in');
  const mp = d.querySelector('#mode-pills [aria-checked=true]'); mp.focus();
  mp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(600);
  for (let i = 0; i < 20 && !(d.activeElement && d.activeElement.dataset.mode); i++) await wait(100); // focus comes back after a re-render
  ok(store().mode === 'even' && d.activeElement && d.activeElement.dataset.mode === 'even', 'arrow keys move along a pill group: ' + store().mode + ' ' + (d.activeElement && (d.activeElement.id || d.activeElement.tagName + '.' + d.activeElement.className + JSON.stringify(d.activeElement.dataset))));
  (d.activeElement.dataset.mode ? d.activeElement : d.querySelector('#mode-pills [aria-checked=true]')).dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await wait(1400);
  ok(store().mode === 'balanced', 'and back: ' + store().mode + ' ' + (d.activeElement && d.activeElement.dataset.mode));

  // manager mode
  ok(!$('planner-grid').hidden && $('role-manager').hidden, 'planner shows first');
  d.querySelector('[data-role=manager]').click(); await wait(50);
  ok($('planner-grid').hidden && !$('role-manager').hidden && $('role-crew').hidden, 'manager mode swaps the view');
  ok(d.querySelectorAll('#role-manager .pcard').length === 4, 'a card for each person');
  ok(d.querySelectorAll('#role-manager .pcard .chipst').length === 4 && /On track|Tight|storm|Overloaded/.test(txt('role-manager')), 'status chips');
  { const pl = w.CrewcastApp.internal.plan; ok(!!d.querySelector('#role-manager .attn .lv-storm') === !!(pl && pl.sc && pl.sc.stormDays), 'storms need attention when there are storms'); }
  ok(d.querySelector('#role-manager .attn .lv-info'), 'expert note in the attention list');
  ok(/Manager mode/.test(txt('role-note')) || /whole team/.test(txt('role-note')), 'role note');
  ok(w.localStorage.getItem('crewcast-role') === 'manager', 'mode is remembered on this device');
  ok(!('role' in store()) && !JSON.stringify(w.CrewcastApp.data()).includes('crewcast-role'), 'the mode is not shared with the team');
  d.querySelector('#role-manager [data-act=report]').click(); await wait(50);
  ok(/^Status: /.test(w.__copied || '') && /Progress: \d+%/.test(w.__copied), 'status report copied');
  d.querySelector('#role-manager [data-act^="nudge:"]').click(); await wait(50);
  ok(/^Hi /.test(w.__copied || ''), 'nudge copied: ' + (w.__copied || '').slice(0, 60));
  const st = d.querySelector('#role-manager [data-act^="storm:"]');
  if (st) { st.click(); await wait(80); ok(!$('planner-grid').hidden && !$('storm').hidden, 'show the fix opens the storm in the planner'); }
  else { d.querySelector('[data-role=plan]').click(); await wait(50); ok(true, 'no storm this run'); }

  // crew mode
  d.querySelector('[data-role=crew]').click(); await wait(50);
  ok(!$('role-crew').hidden && /Pick your name/.test(txt('role-crew')), 'crew mode asks who you are');
  d.querySelector('#me-pills [data-me=m]').click(); await wait(50);
  ok(/Hi Meera/.test(txt('role-crew')), 'personal greeting');
  ok(d.querySelectorAll('#role-crew .wday').length >= 5, 'your week strip');
  ok(d.querySelector('#role-crew .todaybox'), 'today box');
  // daily check-in
  d.querySelector('#role-crew [data-mood=swamped]').click(); await wait(80);
  ok(store().checkins && store().checkins.m && store().checkins.m.mood === 'swamped', 'check-in saved in the shared plan');
  ok(JSON.stringify(w.CrewcastApp.data().checkins).includes('swamped'), 'check-ins sync with the team');
  ok(/checked in: swamped/.test(JSON.stringify(store().activity)), 'check-in shows in the feed');
  $('ck-note').value = 'exam tomorrow'; d.querySelector('[data-cknote]').click(); await wait(80);
  ok(store().checkins.m.note === 'exam tomorrow' && $('ck-note').value === 'exam tomorrow', 'check-in note kept');
  const tdy = w.CrewcastApp.internal.today();
  const hasToday = !!d.querySelector('#role-crew .swamp [data-busy]');
  d.querySelector('[data-role=manager]').click(); await wait(50);
  ok(/Today: Swamped/.test(txt('role-manager')) && /exam tomorrow/.test(txt('role-manager')), 'manager sees the check-in');
  ok(/1 checked in today/.test(txt('role-manager')), 'check-in count');
  d.querySelector('#role-manager [data-act=standup]').click(); await wait(50);
  ok(/^Stand-up: /.test(w.__copied || '') && /Meera: swamped \("exam tomorrow"\)/.test(w.__copied) && /Aarav: no check-in yet/.test(w.__copied), 'stand-up copied: ' + (w.__copied || '').split('\n')[2]);
  const fr = d.querySelector('#role-manager [data-act="free:m"]');
  ok(!!fr === hasToday, 'swamped with work today needs the manager');
  if (fr) { fr.click(); await wait(900); ok(store().members.find(m => m.id === 'm').off.includes(tdy), 'manager moves their work off today');
    d.querySelector('#toast button').click(); await wait(900); ok(!store().members.find(m => m.id === 'm').off.includes(tdy), 'undo puts today back'); }
  d.querySelector('[data-role=crew]').click(); await wait(50);
  const mvt = d.querySelector('#role-crew .swamp [data-busy]');
  if (mvt) { mvt.click(); await wait(900); ok(store().members.find(m => m.id === 'm').off.includes(tdy) && /Rest up/.test(txt('role-crew')), 'move today\'s work from Crew mode');
    d.querySelector('#toast button').click(); await wait(900); }
  d.querySelector('#role-crew [data-mood=good]').click(); await wait(80);
  ok(store().checkins.m.mood === 'good' && !d.querySelector('#role-crew .swamp'), 'change the check-in');
  const go = d.querySelector('#role-crew [data-focusgo]');
  if (go) {
    const ftid = go.dataset.focusgo, f0 = store().tasks.find(t => t.id === ftid).done || 0;
    go.click(); await wait(30);
    ok($('focus-box') && /Focusing on/.test(txt('focus-box')), 'focus timer starts');
    ok(JSON.parse(w.localStorage.getItem('crewcast-focus')).task === ftid, 'timer survives a reload on this device');
    d.querySelector('[data-focusstop]').click(); await wait(700);
    ok(store().tasks.find(t => t.id === ftid).done === f0 + 0.25 && /Logged 15 min/.test(txt('toast-msg')), 'stopping logs the time (at least a quarter hour): ' + txt('toast-msg'));
    $('toast-undo').click(); await wait(700);
    ok((store().tasks.find(t => t.id === ftid).done || 0) === f0, 'focus log can be undone');
  } else ok(/Nothing planned for you today/.test(txt('role-crew')), 'no work today message');
  const cards = d.querySelectorAll('#role-crew .mytask'); ok(cards.length >= 1, 'your tasks: ' + cards.length);
  const tid = cards[0].dataset.tid;
  cards[0].querySelector('[data-cst=done]').click(); await wait(700);
  ok(store().tasks.find(t => t.id === tid).done >= store().tasks.find(t => t.id === tid).hours, 'Done in crew mode updates the plan');
  ok(store().activity.some(a => /finished/.test(a.text)), 'activity logged');
  let card = d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`);
  card.querySelector('[data-cst=todo]').click(); await wait(700);
  card = d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`);
  const rng = card.querySelector('input[data-f=cdone]'); rng.value = '1'; rng.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(900);
  ok(store().tasks.find(t => t.id === tid).done === 1, 'progress slider in crew mode');
  // ask for help
  card = d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`);
  card.querySelector('[data-req=handoff]').click(); await wait(20);
  ok($('req-note'), 'request form opens');
  card = d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`);
  card.querySelector('.reqform [data-to=d]').click(); await wait(20);
  $('req-note').value = 'Exams this week'; card = d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`);
  card.querySelector('[data-send]').click(); await wait(700);
  const rq = store().requests.find(r => r.task === tid);
  ok(rq && rq.kind === 'handoff' && rq.to === 'd' && rq.note === 'Exams this week' && rq.status === 'open', 'handoff request saved in the plan');
  ok(/Request sent: you asked to hand off this task/.test(d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`).textContent), 'card shows it is waiting, in plain words');
  // tap a day you can't work
  const wd = [...d.querySelectorAll('#role-crew .wday[data-busy]')][1]; const bday = wd.dataset.busy;
  wd.click(); await wait(800);
  ok(store().members.find(m => m.id === 'm').off.includes(bday) && d.querySelector(`#role-crew .wday[data-busy="${bday}"]`).classList.contains('busy'), 'tapping a day marks it busy');
  $('toast-undo').click(); await wait(800);
  ok(!(store().members.find(m => m.id === 'm').off || []).includes(bday), 'and undo frees it');
  ok(!$('role-badge').hidden && txt('role-badge') === '1', 'manager badge counts open requests');
  // note
  card = d.querySelector(`#role-crew .mytask[data-tid="${tid}"]`);
  card.querySelector('[data-note]').value = 'Draft is in the shared folder'; card.querySelector('[data-post]').click(); await wait(600);
  ok(store().notes[tid] && store().notes[tid][0].by === 'Meera', 'notes on tasks');
  // Diya sees the request and takes it
  d.querySelector('#me-pills [data-me=d]').click(); await wait(50);
  const take = d.querySelector('#role-crew [data-act^="take:"]'); ok(take && /asked <b>you<\/b>|asked you/.test(take.closest('li').innerHTML), 'the person asked sees it');
  take.click(); await wait(800);
  ok(store().tasks.find(t => t.id === tid).lock === 'd' && store().requests.find(r => r.id === rq.id).status === 'done', 'taking it moves the task');
  $('toast-undo').click(); await wait(800);
  ok(store().tasks.find(t => t.id === tid).lock !== 'd' && store().requests.find(r => r.id === rq.id).status === 'open', 'undo puts the request back');
  // manager approves an extension
  d.querySelector('#me-pills [data-me=m]').click(); await wait(50);
  const other = [...d.querySelectorAll('#role-crew .mytask')].find(c => c.querySelector('[data-req=extend]')) || d.querySelectorAll('#role-crew .mytask')[0];
  const oid = other.dataset.tid, due0 = store().tasks.find(t => t.id === oid).due;
  other.querySelector('[data-req=extend]') ? other.querySelector('[data-req=extend]').click() : null; await wait(20);
  let oc = d.querySelector(`#role-crew .mytask[data-tid="${oid}"]`);
  if (oc.querySelector('[data-days="3"]')) { oc.querySelector('[data-days="3"]').click(); await wait(20); oc = d.querySelector(`#role-crew .mytask[data-tid="${oid}"]`); oc.querySelector('[data-send]').click(); await wait(600); }
  d.querySelector('[data-role=manager]').click(); await wait(50);
  const ap = [...d.querySelectorAll('#role-manager [data-act^="approve:"]')].find(x => /Move the deadline 3 days/.test(x.textContent));
  ok(ap, 'manager sees the extension request');
  if (ap) { ap.click(); await wait(800); const due1 = store().tasks.find(t => t.id === oid).due; ok(due1 > due0, 'approving moves the deadline ' + due0 + ' -> ' + due1); }
  ok((store().activity || []).some(a => a.who === 'Manager'), 'manager actions are logged');
  ok(d.querySelectorAll('#role-manager .ctable tbody tr').length === 4 && /logged by the team/.test(d.querySelector('#role-manager .contrib').textContent), 'who did what table');
  d.querySelector('#role-manager [data-act=contrib]').click(); await wait(50);
  ok(/^Who did what: /.test(w.__copied || '') && /Meera: [\d.]+ h logged/.test(w.__copied), 'contribution summary copied: ' + (w.__copied || '').split('\n')[3]);
  ok(d.querySelectorAll('#role-manager .feed li').length >= 3, 'activity feed');
  // balance suggestion under the Experts first style
  d.querySelector('[data-role=plan]').click(); await wait(20);
  d.querySelector('#mode-pills [data-mode=experts]').click(); await wait(900);
  d.querySelector('[data-role=manager]').click(); await wait(50);
  const mv = d.querySelector('#role-manager [data-act^="move:"]');
  ok(mv && /Even out the load/.test(mv.closest('li').textContent), 'manager gets a move that evens out the load');
  if (mv) { const [, mt, mto] = mv.dataset.act.split(':'); const sc0 = +txt('score'); mv.click(); await wait(900); ok(store().tasks.find(t => t.id === mt).lock === mto && +txt('score') > sc0, 'the move is made and fairness rises ' + sc0 + ' -> ' + txt('score')); $('toast-undo').click(); await wait(800); }
  d.querySelector('[data-role=plan]').click(); await wait(20); d.querySelector('#mode-pills [data-mode=balanced]').click(); await wait(700);
  // sanitising shared data
  const bad = w.CrewcastApp.data(); bad.requests.push({ kind: 'evil', task: 'x' }, { kind: 'help', task: 'x'.repeat(99), note: 'y'.repeat(999), status: 'weird' }); bad.notes.zz = [{ by: 'a', text: '' }]; bad.activity = Array.from({ length: 90 }, (_, i) => ({ at: i, who: 'x', text: 't' + i }));
  w.CrewcastApp.apply(bad); await wait(400);
  const s2 = store();
  ok(!s2.requests.some(r => r.kind === 'evil') && s2.requests.every(r => r.task.length <= 40 && r.note.length <= 160 && ['open', 'done', 'declined'].includes(r.status)), 'shared requests are cleaned');
  ok(!s2.notes.zz && s2.activity.length === 40, 'empty notes dropped, activity capped: ' + JSON.stringify(s2.notes.zz) + ' ' + s2.activity.length);
  d.querySelector('[data-role=plan]').click(); await wait(30);
  ok(!$('planner-grid').hidden, 'back to the planner');
  ok(!errors.length, 'no errors ' + errors.join('|'));
  console.log(`modes tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
