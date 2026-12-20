// Team bar and live sync in two jsdom pages sharing an in-memory store.
// JSDOM=/path/to/jsdom node tests/test_sync_ui.js
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
const Core = require(dir + 'sync-core.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(30); } return false; };

// In-memory stand-in for Firestore with the same rules the server enforces for these flows.
function memoryBackend() {
  const teams = {}, codes = {}, watchers = {}; let n = 0;
  const notify = id => setTimeout(() => (watchers[id] || []).forEach(f => f(teams[id] ? JSON.parse(JSON.stringify(teams[id])) : null, false, false)), 5);
  const store = uid => ({
    newTeamId: () => 'team' + (++n),
    async createTeam(id, o) { if (codes[o.code]) { const e = new Error('exists'); e.code = 'permission-denied'; throw e; } teams[id] = { name: o.name, owner: o.uid, members: [o.uid], names: { [o.uid]: o.displayName }, code: o.code, state: o.state, rev: 1, client: o.client, updatedBy: o.uid }; codes[o.code] = id; notify(id); },
    async teamForCode(c) { return codes[Core.cleanCode(c)] || null; },
    async join(id, c, u, name) { const t = teams[id]; if (!t || t.code !== Core.cleanCode(c)) { const e = new Error('no'); e.code = 'permission-denied'; throw e; } if (!t.members.includes(u)) t.members.push(u); t.names[u] = name; notify(id); },
    async push(id, o) { const t = teams[id]; if (!t.members.includes(o.uid)) { const e = new Error('no'); e.code = 'permission-denied'; throw e; } Object.assign(t, { state: o.state, rev: o.rev, client: o.client, updatedBy: o.uid }); notify(id); },
    async leave(id, u) { const t = teams[id]; t.members = t.members.filter(x => x !== u); delete t.names[u]; notify(id); },
    async deleteTeam(id, c) { delete teams[id]; delete codes[c]; notify(id); },
    async myTeams() { return []; },
    watch(id, cb) { (watchers[id] = watchers[id] || []).push(cb); notify(id); return () => { watchers[id] = watchers[id].filter(f => f !== cb); }; },
  });
  return { store, teams, codes };
}
function page(url) {
  let html = fs.readFileSync(dir + 'index.html', 'utf8');
  for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js', 'firebase-config.js', 'sync-core.js', 'sync-ui.js'])
    html = html.replace(new RegExp(`<script src="${f.replace(".", "\\.")}(\\?v=[^"]*)?"></script>`), () => '<script>' + (f === 'firebase-config.js' ? 'window.CREWCAST_FIREBASE = null;' : fs.readFileSync(dir + f, 'utf8')) + '</script>');
  html = html.replace(/<script type="module" src="sync\.js(\?v=[^"]*)?"><\/script>/, '').replace(/<link[^>]+fonts[^>]+>/g, '');
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, beforeParse(w) { w.addEventListener('error', e => errors.push(e.message)); w.HTMLCanvasElement.prototype.getContext = () => null; w.navigator.clipboard = { writeText: async t => { w.__copied = t; } }; } });
  return { w: dom.window, d: dom.window.document, errors };
}
function connect(p, backend, user) {
  const w = p.w; let cb = null, mem = null;
  const ctl = Core.makeController({
    app: w.CrewcastApp, store: backend.store(user.uid), delay: 20,
    auth: { onChange: f => { cb = f; f(null); }, signIn: async () => cb(user), signOut: async () => cb(null) },
    saveId: (u, id) => { mem = id; }, loadId: () => mem,
  });
  w.CrewcastSync = ctl;
  const render = w.CrewcastSyncUI.mount(ctl);
  // the real wiring passes onUpdate to the controller; patch it in for the test
  const orig = ctl.state; setInterval(() => render(orig), 25);
  return ctl;
}
const click = (p, id) => { const el = p.d.getElementById(id); if (!el) throw new Error('missing #' + id); el.click(); };
const bar = p => p.d.getElementById('teambar').textContent.replace(/\s+/g, ' ');

(async () => {
  // signed-out page with no Firebase config: the team bar stays hidden and the app works
  const plain = page('https://example.org/');
  await wait(250);
  ok(plain.d.getElementById('teambar').hidden, 'no config: team bar hidden');
  ok(plain.d.getElementById('auth-nav').hidden, 'no config: nav sign-in hidden');
  ok(!plain.errors.length, 'no errors without config ' + plain.errors.join('|'));

  const backend = memoryBackend();
  const A = page('https://example.org/'), B = page('https://example.org/?join=');
  await wait(250);
  const ca = connect(A, backend, { uid: 'ua', displayName: 'Asha Rao', email: 'asha@example.com' });
  const cb = connect(B, backend, { uid: 'ub', displayName: 'Dev', email: 'dev@example.com' });
  await wait(60);
  ok(!A.d.getElementById('teambar').hidden, 'config: team bar shows');
  ok(/Plan together, live/.test(bar(A)) && /Sign in with Google/.test(bar(A)), 'signed out: offers Google sign-in');
  ok(A.d.getElementById('auth-nav').textContent === 'Sign in', 'nav says Sign in');

  click(A, 'tb-signin'); await until(() => /Signed in as Asha Rao/.test(bar(A)));
  ok(/Signed in as Asha Rao/.test(bar(A)), 'signed in: shows name');
  ok(A.d.getElementById('auth-nav').textContent === 'Asha', 'nav shows first name');

  click(A, 'tb-create'); await until(() => /Live with/.test(bar(A)));
  ok(/Live with Science fair/.test(bar(A)), 'shared: live with the project name');
  const code = ca.state.team && ca.state.team.code;
  ok(/^[A-Z2-9]{8}$/.test(code || ''), 'team has a code ' + code);
  ok(bar(A).includes(Core.prettyCode(code)), 'code shown as ABCD-EFGH');
  click(A, 'tb-copy'); await wait(40);
  ok(/\?join=/.test(A.w.__copied || '') && (A.w.__copied || '').includes(code), 'invite link copied with the code');

  // B joins: first a wrong code, then the right one
  click(B, 'tb-signin'); await until(() => /Signed in as Dev/.test(bar(B)));
  B.d.getElementById('tb-code').value = 'ZZZZ-2222'; click(B, 'tb-joingo'); await until(() => /No team has that code/.test(bar(B)));
  ok(/No team has that code/.test(bar(B)), 'wrong code: clear message');
  B.d.getElementById('tb-code').value = Core.prettyCode(code).toLowerCase(); click(B, 'tb-joingo');
  ok(await until(() => /Live with/.test(bar(B))), 'B is live after joining');
  ok(await until(() => B.d.getElementById('n-tasks').textContent === A.d.getElementById('n-tasks').textContent && /Science fair/.test(B.d.getElementById('p-name').value)), 'B now shows the team plan');
  ok(await until(() => /2 signed in/.test(bar(A))), 'A sees two people signed in');

  // B adds a task; A receives it and is told who changed it
  const before = +A.d.getElementById('n-tasks').textContent;
  click(B, 'add-task');
  ok(await until(() => +A.d.getElementById('n-tasks').textContent === before + 1), 'B\'s new task reaches A');
  ok(await until(() => /Dev updated the plan/.test(A.d.getElementById('toast-msg').textContent)), 'A is told Dev updated the plan');
  ok(await until(() => +A.d.getElementById('score').textContent > 0), 'A re-planned after the update');

  // A marks someone as dropped out; B sees the same
  const box = A.d.querySelector('#team input[data-f=away]');
  if (box) { box.checked = true; box.dispatchEvent(new A.w.Event('input', { bubbles: true })); }
  ok(await until(() => B.d.querySelector('#team .member.away') !== null), 'A\'s drop-out reaches B');

  // B leaves; A stops sharing
  click(B, 'tb-leave'); ok(await until(() => /Signed in as Dev/.test(bar(B))), 'B left and is back to signed in');
  ok(await until(() => /1 signed in/.test(bar(A))), 'A sees B gone');
  const keep = B.d.getElementById('n-tasks').textContent;
  ok(+keep === before + 1, 'B keeps the plan locally after leaving');
  click(A, 'tb-leave'); ok(await until(() => /Signed in as Asha/.test(bar(A))), 'A stopped sharing');
  ok(!backend.codes[code], 'stopping sharing deletes the code');
  click(A, 'tb-out'); ok(await until(() => /Plan together/.test(bar(A))), 'signed out again');
  ok(!A.errors.length && !B.errors.length, 'no page errors ' + A.errors.concat(B.errors).join('|'));
  console.log(`sync ui tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
