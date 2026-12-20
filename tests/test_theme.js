// Theme tests in jsdom: JSDOM=/path/to/jsdom node tests/test_theme.js
// The page follows the device's light or dark setting until someone picks a theme.
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js', 'chat.js']) html = html.replace(new RegExp(`<script src="${f.replace('.', '\\.')}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<link[^>]+fonts[^>]+>/g, '');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function page(dark, saved) {
  const errors = [], ls = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/', beforeParse(w) {
    w.addEventListener('error', e => errors.push(e.message)); w.HTMLCanvasElement.prototype.getContext = () => null; w.URL.createObjectURL = () => 'b';
    if (saved) w.localStorage.setItem('crewcast-theme', saved);
    const mq = { matches: dark, media: '(prefers-color-scheme: dark)', addEventListener: (t, f) => ls.push(f), removeEventListener() {} };
    w.matchMedia = q => /prefers-color-scheme: dark/.test(q) ? mq : { matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
    w.__sys = v => { mq.matches = v; ls.forEach(f => f({ matches: v })); };
  } });
  return { w: dom.window, d: dom.window.document, errors };
}
(async () => {
  let { w, d, errors } = page(true); await wait(300);
  const light = () => d.documentElement.classList.contains('light');
  ok(!errors.length, 'no errors ' + errors.join('|'));
  ok(!light(), 'a dark device gets the night edition');
  ok(!w.localStorage.getItem('crewcast-theme'), 'following the device saves nothing');
  ok(d.getElementById('theme-go').getAttribute('aria-pressed') === 'false', 'toggle shows night');
  w.__sys(false); await wait(50);
  ok(light(), 'switching the device to light follows live');
  w.__sys(true); await wait(50);
  ok(!light(), 'and back to dark');
  d.getElementById('theme-go').click(); await wait(30);
  ok(light() && w.localStorage.getItem('crewcast-theme') === 'light', 'a pick on the toggle sticks');
  w.__sys(true); await wait(50);
  ok(light(), 'after a pick, the device setting no longer changes it');
  ({ w, d, errors } = page(false)); await wait(300);
  ok(d.documentElement.classList.contains('light'), 'a light device gets paper');
  ({ w, d, errors } = page(false, 'dark')); await wait(300);
  ok(!d.documentElement.classList.contains('light'), 'a saved night pick wins over a light device');
  ({ w, d, errors } = page(true, 'light')); await wait(300);
  ok(d.documentElement.classList.contains('light'), 'a saved paper pick wins over a dark device');
  console.log(`theme tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
