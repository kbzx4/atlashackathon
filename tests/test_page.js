// Page test in jsdom: JSDOM=/path/to/jsdom node tests/test_page.js
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js']) html = html.replace(new RegExp(`<script src="${f.replace(".", "\\.")}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<link[^>]+fonts[^>]+>/g, '');
if (!/\[hidden\]\{display:none!important\}/.test(html)) { console.log('FAIL hidden rule missing'); process.exitCode = 1; }
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/', beforeParse(w) { w.addEventListener('error', e => errors.push(e.message)); w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null; } });
const w = dom.window, d = w.document, $ = id => d.getElementById(id);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const fire = (el, type) => el.dispatchEvent(new w.Event(type || 'input', { bubbles: true }));
const txt = id => $(id).textContent.trim();
(async () => {
  await wait(300);
  ok(!errors.length, 'no errors ' + errors.join('|'));
  ok(+txt('score') >= 85, 'score ' + txt('score'));
  ok(/^\d+$/.test(txt('k-storms')), 'storm count ' + txt('k-storms'));
  ok(/%$/.test(txt('k-odds')), 'odds ' + txt('k-odds'));
  ok(d.querySelectorAll('#fc .tile').length > 20, 'forecast tiles');
  ok(d.querySelectorAll('#hero-fc .tile').length > 10, 'hero forecast');
  ok(/storm/i.test(txt('compare')), 'compare mentions storms: ' + txt('compare'));
  const before = +txt('k-storms');
  ok(before >= 1, 'sample has a storm to fix');
  // storm drawer and fix
  const st = d.querySelector('#fc .tile.storm'); ok(!!st, 'storm tile');
  if (st) { st.click(); for (let i = 0; i < 60 && !$('fix-go') && !/No single/.test(txt('storm')); i++) await wait(150); ok(/Move/.test(txt('storm')), 'drawer offers a move ' + txt('storm')); ok(/storm days \d+ → \d+/.test(txt('storm')), 'drawer shows the storm days it saves'); const go = $('fix-go'); ok(!!go, 'fix button');
    if (go) { go.click(); await wait(900); ok(+txt('k-storms') < before, 'storms drop after fix ' + txt('k-storms')); ok(/storm days/.test(txt('toast-msg')), 'toast ' + txt('toast-msg')); ok($('storm').hidden, 'storm drawer closes after the fix'); ok(!$('toast-undo').hidden, 'undo offered');
      $('toast-undo').click(); await wait(900); ok(+txt('k-storms') === before, 'undo restores storms'); } }
  // views
  for (const v of ['overview', 'timeline', 'today', 'proof', 'forecast']) { d.querySelector(`[data-view=${v}]`).click(); ok(!$('view-' + v).hidden, 'view ' + v); }
  d.querySelector('[data-view=overview]').click();
  ok(d.querySelectorAll('#loads > *').length === 4, 'four loads');
  ok(d.querySelectorAll('#assign tr').length >= 8, 'assignment rows');
  d.querySelector('[data-view=timeline]').click(); ok($('gantt').children.length > 0, 'timeline drawn');
  d.querySelector('[data-view=today]').click(); const l0 = $('day-label') ? txt('day-label') : ''; $('day-next').click(); ok(!$('day-label') || txt('day-label') !== l0, 'day nav');
  $('coach-go').click(); ok(txt('coach-out').length > 30, 'coach message');
  // drop-out re-plans
  const away = d.querySelector('[id^=m-away-]'); away.checked = true; fire(away, 'change'); fire(away); await wait(900);
  const name = d.querySelector('[id^=m-name-]').value;
  ok([...d.querySelectorAll('#assign tr')].every(tr => !tr.textContent.includes('→ ' + name)), 'replanned without dropped person');
  away.checked = false; fire(away, 'change'); fire(away); await wait(900);
  // skill tap
  const sk = d.querySelector('[data-skill]'); const cls = sk.className; sk.click(); await wait(600); ok(d.querySelector('[data-skill]').className !== cls, 'skill tap changes level');
  // safe text
  const nm = d.querySelector('[id^=m-name-]'); nm.value = '<img src=x onerror=alert(1)>'; fire(nm); await wait(900); ok(!d.querySelector('#loads img, #assign img, #fc img'), 'names are text');
  nm.value = name; fire(nm); await wait(900);
  // paste list
  $('parse-text').value = 'Make the poster 3h by Friday\nWrite the intro 2h\nBuild the stand 4 hours'; $('parse-go').click(); await wait(900);
  ok(d.querySelectorAll('#tasks details, #tasks .task').length >= 3, 'tasks from pasted list');
  // in-app proof test
  d.querySelector('[data-view=proof]').click(); $('bench-go').click();
  for (let i = 0; i < 120 && $('bench-go').disabled; i++) await wait(500);
  ok(!$('bench-go').disabled, 'benchmark finishes');
  ok(d.querySelectorAll('#bench h4').length === 4 && /Storm days/.test(txt('bench')), 'benchmark shows storm days');
  const vals = [...d.querySelectorAll('#bench .load')].map(x => parseFloat(x.querySelector('.lval').textContent));
  ok(vals.length === 12 && vals[11] < vals[9], 'Crewcast has fewer storm days than best-person split ' + vals.slice(9).join(','));
  d.querySelector('[data-view=forecast]').click();
  // samples
  for (const s of ['hackathon', 'magazine', 'science']) { d.querySelector(`[data-sample=${s}]`).click(); await wait(900); ok(+txt('score') > 0 && !errors.length, 'sample ' + s); }
  // add member/task
  const nTeam = d.querySelectorAll('[id^=m-name-]').length; $('add-member').click(); await wait(700); ok(d.querySelectorAll('[id^=m-name-]').length === nTeam + 1, 'add member');
  const nTask = d.querySelectorAll('[id^=t-title-]').length; $('add-task').click(); await wait(700); ok(d.querySelectorAll('[id^=t-title-]').length === nTask + 1, 'add task');
  // export
  $('export').click(); ok(!errors.length, 'export');
  // clear needs two taps
  $('clear').click(); ok(d.querySelectorAll('[id^=m-name-]').length > 0, 'first tap does not clear'); $('clear').click(); await wait(700); ok(!$('plan-empty').hidden, 'cleared shows empty state');
  ok(!errors.length, 'still no errors ' + errors.join('|'));
  console.log(`page tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
