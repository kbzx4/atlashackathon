// Command menu, guided tour and wide view in jsdom: JSDOM=/path/to/jsdom node tests/test_extras.js
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js']) html = html.replace(new RegExp(`<script src="${f.replace('.', '\\.')}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<script[^>]*src="(firebase-config|sync-core|sync-ui|sync)\.js(\?v=[^"]*)?"[^>]*><\/script>/g, '').replace(/<link[^>]+fonts[^>]+>/g, '');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/app/', beforeParse(w) {
    w.addEventListener('error', e => errors.push(e.message)); w.HTMLCanvasElement.prototype.getContext = () => null;
    w.navigator.clipboard = { writeText: async t => { w.__copied = t; } }; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    w.Element.prototype.scrollIntoView = function () {};
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  const key = (k, o = {}) => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, ...o }));
  const store = () => JSON.parse(w.localStorage.getItem('crewcast-v1'));
  await wait(500);
  d.querySelector('[data-sample=science]').click(); await wait(900);
  ok(!errors.length, 'no errors on load ' + errors.join('|'));
  ok(w.CrewcastExtras && $('cmdk') && $('tour'), 'extras loaded');

  // command menu
  key('k', { ctrlKey: true }); await wait(20);
  ok(!$('cmdk').hidden && d.activeElement === $('cmdk-q'), 'Ctrl+K opens the menu with focus in the search box');
  ok($('cmdk-list').querySelectorAll('[role=option]').length > 20, 'many commands: ' + $('cmdk-list').querySelectorAll('[role=option]').length);
  ok($('cmdk-list').querySelectorAll('.ckg').length >= 5, 'grouped when empty');
  const q = $('cmdk-q'); q.value = 'calend'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  const first = $('cmdk-list').querySelector('[aria-selected=true]');
  ok(first && /Calendar/.test(first.textContent), 'typing filters, best match first: ' + (first && first.textContent));
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(100);
  ok($('cmdk').hidden && !$('view-calendar').hidden, 'Enter runs it: calendar view open');
  key('/'); await wait(10);
  ok(!$('cmdk').hidden, '/ opens the menu too');
  q.value = 'manager'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(120);
  ok(!$('role-manager').hidden, 'switches to Manager mode');
  key('k', { ctrlKey: true }); q.value = 'crew mode meera'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(120);
  ok(!$('role-crew').hidden && /Hi Meera/.test($('role-crew').textContent), 'Crew mode as a named person');
  key('k', { ctrlKey: true }); q.value = 'zzzzqq'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  ok(/Nothing matches/.test($('cmdk-list').textContent), 'no match says so');
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(10);
  ok($('cmdk').hidden, 'Esc closes');
  key('k', { ctrlKey: true }); q.value = 'even load'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(900);
  ok(store().mode === 'even' && !$('planner-grid').hidden, 'plan style from the menu, back in the planner');
  key('k', { ctrlKey: true }); q.value = 'undo'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(900);
  ok(store().mode === 'balanced', 'undo from the menu');
  key('k', { ctrlKey: true }); q.value = 'copy the plan'; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(200);
  ok((w.__copied || '').length > 40, 'copy the plan from the menu');
  // arrow keys move the highlight
  key('k', { ctrlKey: true }); q.value = ''; q.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await wait(10);
  ok($('cmdk-list').querySelector('[aria-selected=true]').dataset.i === '1', 'arrow down moves the highlight');
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await wait(10);
  ok(+$('cmdk-list').querySelector('[aria-selected=true]').dataset.i === $('cmdk-list').querySelectorAll('[role=option]').length - 1, 'and wraps around');
  $('cmdk').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await wait(10);
  ok($('cmdk').hidden, 'clicking outside closes');

  // wide view
  key('w'); await wait(20);
  ok($('planner-grid').classList.contains('wide') && $('wide-go').getAttribute('aria-pressed') === 'true', 'W turns on wide view');
  ok(w.localStorage.getItem('crewcast-wide') === '1', 'remembered on this device');
  ok(!JSON.stringify(w.CrewcastApp.data()).includes('wide'), 'not shared with the team');
  $('wide-go').click(); await wait(20);
  ok(!$('planner-grid').classList.contains('wide') && /Wide view/.test($('wide-go').textContent), 'button turns it off');

  // theme: paper by default, night edition one key away
  ok(d.documentElement.classList.contains('light') && $('theme-go').getAttribute('aria-pressed') === 'true', 'paper theme is the default');
  ok(/html\.light\{[^}]*--bg0:#f3eee2/.test(d.head.innerHTML) && d.getElementById('almanac'), 'paper and night colours are on the page');
  key('t'); await wait(20);
  ok(!d.documentElement.classList.contains('light') && w.localStorage.getItem('crewcast-theme') === 'dark', 'T switches to the night edition and remembers it');
  $('theme-go').click(); await wait(20);
  ok(d.documentElement.classList.contains('light') && w.localStorage.getItem('crewcast-theme') === 'light', 'button switches back to paper');
  // tour
  d.querySelector('[data-tour]').click(); await wait(50);
  ok(!$('tour').hidden && /1 of 6/.test($('tour-n').textContent), 'tour starts at step 1');
  ok(/Three ways/.test($('tour-t').textContent) && $('tour-back').disabled, 'first step, no Back');
  $('tour-next').click(); await wait(30);
  ok(/2 of 6/.test($('tour-n').textContent) && !$('tour-back').disabled, 'Next moves on');
  key('ArrowRight'); await wait(30);
  ok(/3 of 6/.test($('tour-n').textContent), 'arrow keys move the tour');
  key('ArrowLeft'); await wait(30);
  ok(/2 of 6/.test($('tour-n').textContent), 'and back');
  for (let i = 0; i < 4; i++) { $('tour-next').click(); await wait(20); }
  ok(/6 of 6/.test($('tour-n').textContent) && $('tour-next').textContent === 'Done', 'last step says Done');
  $('tour-next').click(); await wait(30);
  ok($('tour').hidden && w.localStorage.getItem('crewcast-toured') === '1', 'Done ends the tour');
  w.CrewcastExtras.tour(2); await wait(20); key('Escape'); await wait(20);
  ok($('tour').hidden, 'Esc skips the tour');
  const csv = w.CrewcastExtras.csvText().split('\r\n');
  ok(csv.length === store().tasks.length + 1 && /^Task,Skill,Person/.test(csv[0]), 'CSV has a header and a row per task');
  ok(csv.slice(1).every(r => /\d{4}-\d{2}-\d{2}/.test(r) && /%/.test(r)), 'CSV rows have dates and chances');
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  $('csv-go').click(); await wait(30);
  ok(/\.csv/.test($('toast-msg').textContent), 'CSV download says where it opens');
  ok(/Command menu/.test($('help').textContent) && /Wide view/.test($('help').textContent), 'shortcuts list mentions the new keys');
  // move a task by tapping it in Everyone's load, and by dragging it
  w.CrewcastModes.setRole('plan'); await wait(200);
  const Ip = w.CrewcastApp.internal;
  const chip = d.querySelector('#loads [data-drag]');
  ok(d.querySelectorAll('#loads [data-drag]').length === Ip.S.tasks.filter(t => (+t.hours || 0) > (+t.done || 0)).length, 'every unfinished task has a chip under its person');
  chip.click(); await wait(30);
  ok($('tpick') && d.activeElement && d.activeElement.closest('#tpick'), 'tapping a task opens the picker with focus inside');
  key('Escape'); await wait(20);
  ok(!$('tpick') && d.activeElement === chip, 'Escape closes the picker and returns focus');
  chip.click(); await wait(30);
  const pk = $('tpick').querySelector('[data-pick]'), tid = chip.dataset.drag, to = pk.dataset.pick; pk.click(); await wait(700);
  ok(Ip.plan.sim.tasks[tid].member === to && /^Gave /.test($('toast-msg').textContent), 'picker gives the task: ' + $('toast-msg').textContent);
  ok(d.querySelector(`#loads [data-drop="${to}"] [data-drag="${tid}"]`), 'chip moved under the new person');
  $('toast-undo').click(); await wait(600);
  ok(!Ip.S.tasks.find(t => t.id === tid).lock, 'undo lets Crewcast choose again');
  // drag with pointer events
  const c2 = d.querySelector('#loads [data-drag]'), id2 = c2.dataset.drag, from2 = Ip.plan.sim.tasks[id2].member;
  const row2 = [...d.querySelectorAll('#loads [data-drop]')].find(r => r.dataset.drop !== from2 && !Ip.S.members.find(m => m.id === r.dataset.drop).away);
  const pe = (type, el, x, y) => { const e = new w.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }); Object.defineProperty(e, 'pointerId', { value: 7 }); el.dispatchEvent(e); };
  const efp = d.elementFromPoint; d.elementFromPoint = () => row2.querySelector('.bar');
  pe('pointerdown', c2, 10, 10); pe('pointermove', d, 40, 40); await wait(10);
  ok(d.querySelector('.ghost-drag') && row2.classList.contains('droptarget'), 'dragging shows a ghost and highlights the target');
  pe('pointerup', d, 40, 40); await wait(700); d.elementFromPoint = efp;
  ok(Ip.plan.sim.tasks[id2].member === row2.dataset.drop && !d.querySelector('.ghost-drag'), 'drop gives the task to that person');
  $('toast-undo').click(); await wait(600);

  // rest-day guard
  const I = w.CrewcastApp.internal;
  ok(!I.restStreaks().length && !/in a row/.test($('flags').textContent), 'sample crew has no long streak warning');
  const S = I.S; S.members.splice(0); S.tasks.splice(0);
  S.members.push({ id: 'a', name: 'Asha', weekday: 2, weekend: 2, skills: {} });
  S.tasks.push({ id: 'x', title: 'Big essay', hours: 18, due: I.FL.addDays(S.start, 12), skill: 'writing', after: [] });
  I.changed(true); await wait(500);
  ok(/Asha works 12 days in a row/.test($('flags').textContent), 'long streak is flagged: ' + $('flags').textContent.slice(0, 120));
  const rb = $('flags').querySelector('[data-rest]');
  ok(rb && /Give Asha a rest day/.test(rb.textContent), 'flag offers a rest day');
  rb.click(); await wait(500);
  const off = (store().members[0].off || []);
  ok(off.length === 1 && /has .* off/.test($('toast-msg').textContent), 'rest day added: ' + off + ' ' + $('toast-msg').textContent);
  ok(!/in a row/.test($('flags').textContent), 'warning gone after the rest day');
  ok(I.plan.sim.tasks.x.late === 0, 'no task made late: ' + I.plan.sim.tasks.x.late);
  $('toast-undo').click(); await wait(400);
  w.CrewcastModes.setRole('manager'); await wait(300);
  const mb = d.querySelector('[data-act="rest:a"]');
  ok(mb && /rest day/.test(mb.textContent), 'Manager sees the streak in Needs you');
  if (mb) { mb.click(); await wait(500); }
  ok((store().members[0].off || []).length === 1, 'Manager can give the rest day too');
  $('toast-undo').click(); await wait(400);
  w.CrewcastModes.setRole('plan'); await wait(200);
  ok(!(store().members[0].off || []).length && /in a row/.test($('flags').textContent), 'undo removes the rest day');
  // burn chart: arrow keys walk the days
  d.querySelector('[data-sample=science]').click(); await wait(900);
  I.setView('overview'); await wait(100);
  const bsvg = d.querySelector('#burn svg');
  ok(bsvg && bsvg.getAttribute('tabindex') === '0', 'work-left chart can take focus');
  bsvg.dispatchEvent(new w.FocusEvent('focus')); await wait(10);
  const tipEl = d.querySelector('#burn .btip');
  ok(!tipEl.hidden && /At the start/.test(tipEl.textContent), 'focus shows the start: ' + tipEl.textContent);
  bsvg.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(10);
  ok(/^After .* left/.test(tipEl.textContent) && /steady pace/.test(tipEl.textContent), 'arrow moves to the first day: ' + tipEl.textContent);
  bsvg.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'End', bubbles: true })); await wait(10);
  ok(/left/.test(tipEl.textContent) && !/At the start/.test(tipEl.textContent), 'End jumps to the last day: ' + tipEl.textContent);
  bsvg.dispatchEvent(new w.FocusEvent('blur')); await wait(10);
  ok(tipEl.hidden, 'blur hides the tip');

  // seasons follow the plan
  const SN = w.CrewcastSeasons;
  ok(SN && ['spring', 'summer', 'autumn', 'winter'].includes(d.documentElement.dataset.season), 'page has a season: ' + d.documentElement.dataset.season);
  ok($('season') && /Spring|Summer|Autumn|Winter/.test($('season').textContent), 'season chip says the season: ' + $('season').textContent);
  ok(SN.seasonOf({ util: .3, maxUtil: .4, storms: 0, rain: 0, cloud: 0, cells: 20, late: 0 }) === 'spring', 'light week is spring');
  ok(SN.seasonOf({ util: .6, maxUtil: .7, storms: 0, rain: 1, cloud: 4, cells: 20, late: 0 }) === 'summer', 'busy healthy week is summer');
  ok(SN.seasonOf({ util: .6, maxUtil: .8, storms: 1, rain: 2, cloud: 4, cells: 20, late: 0 }) === 'autumn', 'a storm day makes autumn');
  ok(SN.seasonOf({ util: .9, maxUtil: 1.3, storms: 4, rain: 2, cloud: 4, cells: 20, late: 1 }) === 'winter', 'overload or late work makes winter');
  ok(SN.rainOf({ rain: 0, storms: 0, cells: 20 }) === 0 && SN.rainOf({ rain: 3, storms: 1, cells: 20 }) > 0.5, 'rain grows with tight and storm days');
  // overload the crew: winter
  const Is = w.CrewcastApp.internal; Is.S.tasks.forEach(t => { t.hours = (+t.hours || 1) * 4; }); Is.changed(true); await wait(700);
  ok(d.documentElement.dataset.season === 'winter' && /Winter/.test($('season').textContent), 'overloaded crew turns the page to winter');
  // crew mode follows one person
  w.CrewcastModes.setRole('crew'); await wait(200); w.CrewcastModes.setMe(Is.S.members[0].id); await wait(300);
  ok(new RegExp('for ' + Is.S.members[0].name).test($('season').textContent), 'in Crew mode the season is your own: ' + $('season').textContent);
  w.CrewcastModes.setRole('plan'); await wait(200);
  $('season').click(); await wait(20);
  ok(w.localStorage.getItem('crewcast-fx') === 'off' && $('season').getAttribute('aria-pressed') === 'false', 'tapping the season turns the effects off');
  $('season').click(); await wait(20);
  ok(w.localStorage.getItem('crewcast-fx') === 'on', 'and back on');

  // empty plan shows two steps that tick off
  I.S.members.splice(0); I.S.tasks.splice(0); I.changed(true); await wait(500);
  ok(!$('plan-empty').hidden && !$('pe-crew').classList.contains('done') && !$('pe-tasks').classList.contains('done'), 'empty plan shows both steps open');
  $('plan-empty').querySelector('[data-go=add-member]').click(); await wait(500);
  ok(store().members.length === 1 && $('pe-crew').classList.contains('done') && !$('pe-tasks').classList.contains('done'), 'adding a teammate ticks the first step');
  $('plan-empty').querySelector('[data-go=sample]').click(); await wait(900);
  ok($('plan-empty').hidden && store().tasks.length > 3, 'sample link fills the plan');
  ok(!errors.length, 'no errors ' + errors.join('|'));
  console.log(`extras tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
