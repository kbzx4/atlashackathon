// New controls in jsdom: JSDOM=/path/to/jsdom node tests/test_features.js
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js']) html = html.replace(new RegExp(`<script src="${f.replace(".", "\\.")}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<script[^>]*src="(firebase-config|sync-core|sync-ui|sync)\.js(\?v=[^"]*)?"[^>]*><\/script>/g, '').replace(/<link[^>]+fonts[^>]+>/g, '');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function page(url) {
  const errors = [], blobs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: url || 'https://example.org/app/', beforeParse(w) {
    w.addEventListener('error', e => errors.push(e.message)); w.URL.createObjectURL = b => { blobs.push(b); return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
    w.HTMLCanvasElement.prototype.getContext = () => null; w.HTMLAnchorElement.prototype.click = function () {}; w.print = () => { w.printed = true; };
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  } });
  const w = dom.window, d = w.document;
  return { w, d, $: id => d.getElementById(id), errors, blobs, fire: (el, t) => el.dispatchEvent(new w.Event(t || 'input', { bubbles: true })), key: (k, o) => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, ...(o || {}) })) };
}
(async () => {
  const P = page(); const { d, $, fire, key, w } = P;
  await wait(400);
  ok(!P.errors.length, 'no errors ' + P.errors.join('|'));
  const txt = id => $(id).textContent.trim();
  // sliders on the crew
  const wd = d.querySelector('input[id^=m-wd-]'); ok(wd && wd.type === 'range', 'school-day hours is a slider');
  const id = wd.id; wd.value = '5'; fire(wd); await wait(500);
  ok($(id + '-out').textContent.trim() === '5 h', 'slider output updates: ' + $(id + '-out').textContent);
  ok(/--p:\s*63%/.test(wd.getAttribute('style')), 'slider fill follows the value: ' + wd.getAttribute('style'));
  ok(/^5 h school days/.test(d.querySelector('#team .member .ssub').textContent), 'summary shows new hours');
  const pace = d.querySelector('input[id^=m-pace-]'); ok(!!pace, 'pace slider');
  pace.value = '1.4'; fire(pace); await wait(500);
  ok(/1\.4× pace/.test(d.querySelector('#team .member .ssub').textContent), 'summary shows pace');
  ok(/faster/.test($(pace.id + '-out').textContent), 'pace says faster');
  // plan styles
  ok(d.querySelectorAll('#mode-pills [data-mode]').length === 4, 'four plan styles');
  ok(d.querySelector('#mode-pills [aria-checked=true]').dataset.mode === 'balanced', 'balanced by default');
  d.querySelector('[data-mode=experts]').click(); await wait(600);
  ok(d.querySelector('#mode-pills [aria-checked=true]').dataset.mode === 'experts', 'experts selected');
  ok(/strongest/.test(txt('mode-note')), 'mode note explains the style');
  ok(JSON.parse(w.localStorage.getItem('crewcast-v1')).mode === 'experts', 'style saved');
  d.querySelector('[data-mode=balanced]').click(); await wait(600);
  // undo / redo
  ok(!$('undo').disabled, 'undo available after changes');
  const before = txt('k-storms');
  $('undo').click(); await wait(400);
  ok(d.querySelector('#mode-pills [aria-checked=true]').dataset.mode === 'experts', 'undo brings back the previous style');
  $('redo').click(); await wait(400);
  ok(d.querySelector('#mode-pills [aria-checked=true]').dataset.mode === 'balanced', 'redo re-applies it');
  key('z', { ctrlKey: true }); await wait(400);
  ok(d.querySelector('#mode-pills [aria-checked=true]').dataset.mode === 'experts', 'Ctrl+Z undoes');
  key('z', { ctrlKey: true, shiftKey: true }); await wait(400);
  ok(d.querySelector('#mode-pills [aria-checked=true]').dataset.mode === 'balanced', 'Ctrl+Shift+Z redoes');
  // reset to the plain sample for the rest
  d.querySelector('[data-sample=science]').click(); await wait(900);
  // focus pills
  const pills = d.querySelectorAll('#focus-pills [data-focus]'); ok(pills.length === 5, 'Everyone plus 4 people');
  const allTiles = d.querySelectorAll('#fc .tile').length;
  pills[2].click(); await wait(50);
  ok(d.querySelectorAll('#fc .tile').length * 4 === allTiles, 'focus shows one row');
  ok(d.querySelectorAll('#fc .who').length === 1, 'one name row');
  d.querySelector('#focus-pills [data-focus=""]').click(); await wait(50);
  ok(d.querySelectorAll('#fc .tile').length === allTiles, 'everyone again');
  // clear all storms
  const storms0 = +txt('k-storms');
  ok(storms0 >= 1 && !$('clear-all').hidden, 'clear-all shows when there are storms');
  $('clear-all').click();
  for (let i = 0; i < 60 && (+txt('k-storms') === storms0); i++) await wait(250);
  await wait(600);
  ok(+txt('k-storms') < storms0, 'storms drop after clear-all: ' + storms0 + ' -> ' + txt('k-storms'));
  ok(/^Moved \d+ tasks?: (storm days|late tasks) \d+ → \d+\.$/.test(txt('toast-msg')), 'toast says what moved: ' + txt('toast-msg'));
  ok(!$('toast-undo').hidden, 'clear-all can be undone');
  $('toast-undo').click(); await wait(900);
  ok(+txt('k-storms') === storms0, 'undo restores the storms');
  // a harder case: every deadline 2 days earlier, then clear all must never add late tasks
  const late0 = () => +txt('k-late');
  const ws = $('wi-shift'); ws.value = '-2'; ws.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(700);
  $('wi-apply').click(); await wait(900);
  const s1 = +txt('k-storms'), l1 = late0();
  ok(s1 >= 2, 'shifted plan has storms: ' + s1);
  $('clear-all').click(); await wait(100);
  for (let i = 0; i < 160 && !(!$('clear-all').disabled || $('clear-all').hidden); i++) await wait(250);
  await wait(900);
  await wait(2000); ok(+txt('k-storms') <= s1 && late0() <= l1, 'clear-all never makes it worse: storms ' + s1 + ' -> ' + txt('k-storms') + ', late ' + l1 + ' -> ' + late0());
  ok(!/Re-planned/.test(txt('toast-msg')), 'one clear message, not two: ' + txt('toast-msg'));
  $('undo').click(); await wait(900); $('undo').click(); await wait(900);
  // task status and progress
  d.querySelector('[data-tab=tasks]').click();
  const card = d.querySelector('#tasks .task');
  card.querySelector('[data-status=done]').click(); await wait(500);
  ok(card.classList.contains('done') && /^done/.test(card.querySelector('.ssub').textContent), 'status pill marks done');
  ok(card.style.getPropertyValue('--done') === '100%', 'progress bar full');
  ok(/1 done|Done 1/.test(txt('task-filter').replace(/\s+/g, ' ')), 'filter counts done: ' + txt('task-filter'));
  d.querySelector('[data-tf=open]').click();
  ok($('tasks').classList.contains('f-open'), 'open filter hides done tasks');
  d.querySelector('[data-tf=all]').click();
  card.querySelector('[data-status=doing]').click(); await wait(400);
  const dn = card.querySelector('[data-f=done]');
  ok(+dn.value > 0 && +dn.value < +card.querySelector('[data-f=hours]').value, 'doing sets part progress ' + dn.value);
  ok(/% done/.test(card.querySelector('.ssub').textContent), 'summary shows percent');
  const hrs = card.querySelector('[data-f=hours]'); hrs.value = '1'; fire(hrs); await wait(400);
  ok(+card.querySelector('[data-f=done]').value <= 1 && card.querySelector('[data-f=done]').max === '1', 'progress never exceeds the estimate');
  ok(/of .* done ·/.test(txt('task-progress')), 'overall progress line: ' + txt('task-progress'));
  // calendar
  d.querySelector('[data-view=today]').click();
  const tk = d.querySelector('#today .tick');
  if (tk) { const tid = tk.dataset.log; const before = JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks.find(t => t.id === tid).done || 0; tk.click(); await wait(500);
    const after = JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks.find(t => t.id === tid).done; ok(after > before && /Logged/.test(txt('toast-msg')), 'tick logs progress ' + before + ' -> ' + after);
    $('toast-undo').click(); await wait(500); ok((JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks.find(t => t.id === tid).done || 0) === before, 'log can be undone'); }
  else ok(false, 'a day-plan item to tick');
  $('cal-go').click(); ok(!$('view-calendar').hidden && !$('cal').hidden, 'calendar view opens from the day plan');
  ok(d.querySelectorAll('#cal-pills [data-cal]').length >= 2, 'calendar person pills');
  ok(d.querySelectorAll('#calv .cday').length % 7 === 0 && d.querySelectorAll('#calv .cday').length >= 7, 'calendar grid has whole weeks');
  ok(d.querySelectorAll('#calv .chip').length >= 3 && d.querySelectorAll('#calv .chip.due').length >= 1, 'calendar shows sessions and deadlines');
  ok(/work sessions?/.test(txt('calv-note')), 'calendar note: ' + txt('calv-note'));
  ok(d.querySelectorAll('#calv-list .aday').length >= 3 && d.querySelector('#calv-list .aday .chip'), 'agenda list for small screens');
  const chipsAll = d.querySelectorAll('#calv .chip').length;
  $('cal-dl').click();
  const ics = $('cal').dataset.last || '';
  ok(/^BEGIN:VCALENDAR\r\n/.test(ics) && /END:VCALENDAR\r\n$/.test(ics), 'valid calendar wrapper');
  ok((ics.match(/BEGIN:VEVENT/g) || []).length >= 8, 'events for work and deadlines');
  ok(ics.split('\r\n').every(l => l.length <= 75), 'lines folded');
  d.querySelector('#cal-pills [data-cal]:not([data-cal=""])').click(); $('cal-dl').click();
  ok(d.querySelectorAll('#calv .chip').length <= chipsAll, 'person pill filters the calendar');
  const dayCell = [...d.querySelectorAll('#calv .cday:not(.out)')][2]; dayCell.click(); await wait(50);
  ok(!$('view-today').hidden && $('day-label').textContent.length > 3, 'tapping a day opens its plan');
  const one = $('cal').dataset.last; ok(one.length < ics.length && !/SUMMARY:[^\r]*: /.test(one.replace(/Due: /g, '')), 'one person calendar is smaller');
  // keyboard views and help
  key('2'); ok(!$('view-overview').hidden, 'key 2 opens who does what');
  key('5'); ok(!$('view-calendar').hidden, 'key 5 opens the calendar'); key('2');
  key('1'); ok(!$('view-forecast').hidden, 'key 1 opens forecast');
  key('?'); ok(!$('help').hidden, '? opens shortcuts');
  key('Escape'); ok($('help').hidden, 'Esc closes shortcuts');
  $('print').click(); ok(w.printed, 'print button');
  // charts
  key('3'); ok(/<polyline class="plan"/.test($('burn').innerHTML) && /<polyline class="ideal"/.test($('burn').innerHTML), 'burndown chart drawn');
  ok(/of work/.test(txt('burn-note')), 'burndown note: ' + txt('burn-note'));
  key('2'); ok(d.querySelectorAll('#daily .dly').length === 4 && d.querySelectorAll('#daily .dbars i').length >= 40, 'daily load bars');
  key('1');
  // split a task
  d.querySelector('[data-tab=tasks]').click();
  const h0 = JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks[1].hours;
  const nT = d.querySelectorAll('#tasks .task').length, firstTitle = d.querySelector('#tasks .task .sname').textContent;
  d.querySelector('#tasks [data-split="1"]').click(); await wait(500);
  ok(d.querySelectorAll('#tasks .task').length === nT + 1 && /\(part 2\)/.test(d.querySelectorAll('#tasks .task')[2].querySelector('.sname').textContent), 'split makes a part 2');
  const st2 = JSON.parse(w.localStorage.getItem('crewcast-v1')); ok(st2.tasks[1].hours + st2.tasks[2].hours === h0, 'split keeps the hours: ' + st2.tasks[1].hours + '+' + st2.tasks[2].hours);
  $('toast-undo').click(); await wait(500); ok(d.querySelectorAll('#tasks .task').length === nT, 'split can be undone');
  // weekly busy days
  d.querySelector('[data-tab=team]').click();
  const mcard = d.querySelector('#team .member');
  const tue = mcard.querySelector('[data-dow="2"]'); tue.click(); await wait(500);
  ok(tue.getAttribute('aria-pressed') === 'true' && /busy every Tue/.test(mcard.querySelector('.ssub').textContent), 'weekly busy day toggles on');
  ok(JSON.parse(w.localStorage.getItem('crewcast-v1')).members[0].offDow.includes(2), 'weekly busy day saved');
  tue.click(); await wait(500); ok(!/busy every/.test(mcard.querySelector('.ssub').textContent), 'and off again');
  // what-if deadlines
  key('1');
  await wait(1200); const wi = $('wi-shift'), s0 = +txt('k-storms'), due0 = JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks[0].due;
  wi.value = '-3'; fire(wi); await wait(700);
  ok(/3 days earlier/.test(txt('wi-shift-out')) && !$('wi-actions').hidden && $('whatif').classList.contains('on'), 'what-if preview on');
  ok(+txt('k-storms') >= s0, 'earlier deadlines mean at least as many storms: ' + s0 + ' -> ' + txt('k-storms'));
  ok(JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks[0].due === due0, 'preview does not change saved dates');
  $('wi-reset').click(); await wait(1200);
  ok(+txt('k-storms') === s0 && $('wi-actions').hidden, 'reset returns to real dates: ' + s0 + ' ' + txt('k-storms'));
  wi.value = '2'; fire(wi); await wait(500); $('wi-apply').click(); await wait(700);
  const due1 = JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks[0].due;
  ok(due1 > due0 && txt('wi-shift-out') === 'No change', 'apply moves the real dates: ' + due0 + ' -> ' + due1);
  $('undo').click(); await wait(500);
  ok(JSON.parse(w.localStorage.getItem('crewcast-v1')).tasks[0].due === due0, 'undo puts the dates back');
  // share link
  const shareText = { v: '' }; w.navigator.clipboard = { writeText: async t => { shareText.v = t; } };
  $('share-link').click(); await wait(300);
  ok(/^https:\/\/example\.org\/app\/#plan=[jz][A-Za-z0-9_-]+$/.test(shareText.v), 'share link built: ' + shareText.v.slice(0, 60));
  ok(!P.errors.length, 'no errors ' + P.errors.join('|'));
  // open the link in a fresh page that has another plan
  const Q = page(shareText.v || 'https://example.org/app/');
  Q.w.localStorage.clear();
  await wait(500);
  ok(!Q.$('shared').hidden && /Someone shared a plan/.test(Q.$('shared-text').textContent), 'banner offers the shared plan');
  Q.$('shared-open').click(); await wait(700);
  ok(Q.d.querySelectorAll('[id^=t-title-]').length === P.d.querySelectorAll('[id^=t-title-]').length, 'shared plan opened with the same tasks');
  ok(!/#plan=/.test(Q.w.location.href), 'link cleared after opening');
  ok(!Q.errors.length, 'no errors in second page ' + Q.errors.join('|'));
  // broken link
  const B = page('https://example.org/app/#plan=jnotbase64!!'); await wait(400);
  ok(B.$('shared').hidden && /broken/.test(B.$('note').textContent), 'broken link is refused politely');
  console.log(`feature tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
