// Chat tests in jsdom: JSDOM=/path/to/jsdom node tests/test_chat.js
const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js', 'chat.js']) html = html.replace(new RegExp(`<script src="${f.replace('.', '\\.')}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<link[^>]+fonts[^>]+>/g, '');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/', beforeParse(w) { w.addEventListener('error', e => errors.push(e.message)); w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLCanvasElement.prototype.getContext = () => null; w.alert = () => errors.push('alert');
  // a stand-in for the on-device model, so the chat's AI path can be tested without the download
  // It loads when the chat opens and stays loading until the test finishes it.
  const ls = new Set(), AI = { state: 'off', progress: 0, loaded: 0, total: 0, model: 'MiniLM', mb: 23, asked: [], catalog: null, on(f) { ls.add(f); f(AI); },
    load(cat) { AI.catalog = cat; AI.state = 'loading'; AI.loaded = 5e6; AI.total = 23e6; ls.forEach(f => f(AI)); return new Promise(r => { AI._finish = () => { AI.state = 'ready'; ls.forEach(f => f(AI)); r(true); }; }); },
    scores(text) { AI.asked.push(text); const s = /bandwidth/i.test(text) ? [['room', 0.71], ['storms', 0.4]] : /shaky|wobbly/i.test(text) ? [['late', 0.66], ['storms', 0.5]] : /a teammate.*plate.*compared/i.test(text) ? [['person', 0.8], ['compare', 0.5]] : [['help', 0.12], ['status', 0.1], ['late', 0.08]]; return Promise.resolve(s); } };
  w.CrewcastAI = AI; } });
const w = dom.window, d = w.document, $ = id => d.getElementById(id);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const lastBot = () => { const b = d.querySelectorAll('#ask-log li.bot'); return b.length ? b[b.length - 1].textContent : ''; };
const bots = () => d.querySelectorAll('#ask-log li.bot').length;
async function ask(text, settle) {
  const n = bots();
  $('ask-in').value = text; $('ask-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  for (let i = 0; i < 80 && (bots() === n || d.getElementById('ask').classList.contains('thinking')); i++) await wait(100);
  if (settle) await wait(settle);
  return [...d.querySelectorAll('#ask-log li.bot')].slice(n).map(x => x.textContent).join(' | ');
}
(async () => {
  await wait(400);
  const I = w.CrewcastApp.internal, C = w.CrewcastChat;
  ok(!errors.length, 'no errors ' + errors.join('|'));
  ok(!!C && typeof C.answer === 'function', 'chat core loaded');
  ok(!!$('ask-fab') && $('ask').hidden, 'ask button shown, panel closed');
  // ---- the core on the live plan ----
  const S = I.S, plan = I.plan, FL = I.FL, ctx = () => ({ S: I.S, plan: I.plan, FL: I.FL });
  const m0 = S.members[0], m1 = S.members[1], t0 = S.tasks.find(t => !t.lock);
  ok(C.findMembers(`what is ${m0.name.toLowerCase()} doing`, S)[0] === m0, 'finds a name in lower case');
  ok(C.findTasks(t0.title.toLowerCase(), S)[0] === t0, 'finds a task by its title');
  const dows = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const g = FL.parseYmd(FL.addDays(S.start, 3)).getDay(), di = C.dayIndex(`on ${dows[g]}`, S, FL);
  ok(di && di[0] === 3, 'weekday name becomes the right day ' + JSON.stringify(di));
  ok(C.dayIndex('this week', S, FL).length === 7, 'this week is 7 days');
  const dt = FL.parseYmd(FL.addDays(S.start, 2)), md = `${dt.getDate()} ${['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][dt.getMonth()]}`;
  ok(C.dayIndex('on ' + md, S, FL)[0] === 2, 'a date like "' + md + '" works');
  const kinds = { 'who is overloaded this week?': 'storms', 'how are we doing': 'status', [`give ${t0.title} to ${m1.name}`]: 'move', [`what if ${m0.name} is out friday`]: 'whatif', [`why does ${m0.name} have ${t0.title}`]: 'why', 'undo': 'undo', 'help': 'help', 'who has the most free time': 'room', 'clear all storms': 'clear', 'purple banana sandwich': 'unknown' };
  for (const [k, v] of Object.entries(kinds)) { const got = C.intentOf(k, ctx()).kind; ok(got === v, `"${k}" → ${v}, got ${got}`); }
  const st = C.answer('how are we doing', ctx()).text;
  ok(st.includes(`Fairness is ${plan.score} out of 100`) && st.includes(`${plan.sc.stormDays} storm day`), 'status answers from the real plan: ' + st);
  // ---- the panel ----
  $('ask-fab').click(); await wait(100);
  ok(!$('ask').hidden && $('ask-fab').getAttribute('aria-expanded') === 'true', 'panel opens');
  ok(/Fairness is \d+/.test(lastBot()), 'greeting reads the plan ' + lastBot());
  ok(d.querySelectorAll('#ask-chips .chip').length >= 3, 'suggestion chips');
  let r = await ask('Who is overloaded this week?');
  ok(/overloaded|Nobody is in a storm/.test(r), 'storms answer ' + r);
  r = await ask('who has the most room?');
  ok(/has the most room/.test(r) && S.members.every(m => m.away || r.includes(m.name)), 'room lists everyone ' + r);
  ok($('ask-ai').dataset.state === 'loading' && /Loading the on-device AI… 5 of 23 MB/.test($('ask-ai-txt').textContent), 'the AI starts loading when the chat opens, with its real size ' + $('ask-ai-txt').textContent);
  r = await ask('purple banana sandwich');
  ok(/still loading/.test(r), 'an unknown question while the model loads says so ' + r);
  r = await ask('<img src=x onerror=alert(1)>');
  ok(!d.querySelector('#ask-log img') && !errors.includes('alert'), 'messages are text');
  // why
  const owner = I.plan.sim.tasks[t0.id].member, ownerName = S.members.find(m => m.id === owner).name;
  r = await ask(`why does ${ownerName} have ${t0.title}?`);
  ok(r.includes(t0.title) && r.includes(ownerName), 'why names the task and person ' + r);
  const other = S.members.find(m => m.id !== owner && !m.away);
  r = await ask(`why didn't ${other.name} get ${t0.title}?`);
  ok(r.includes(other.name) && r.includes(t0.title), 'why-not compares two people ' + r);
  // move, then undo
  const score0 = I.plan.score, lock0 = t0.lock || '';
  r = await ask(`give ${t0.title} to ${other.name}`, 900);
  ok(I.S.tasks.find(t => t.id === t0.id).lock === other.id, 'move fixes the task to them');
  ok(I.plan.sim.tasks[t0.id].member === other.id, 'the plan now has them doing it');
  ok(/Giving/.test(r), 'move reply ' + r);
  r = await ask('undo', 900);
  ok((I.S.tasks.find(t => t.id === t0.id).lock || '') === lock0, 'undo takes the move back');
  ok(I.plan.score === score0, 'score back after undo ' + I.plan.score + ' vs ' + score0);
  // what-if, then apply, then undo
  const fr = dows[FL.parseYmd(FL.addDays(I.S.start, 4)).getDay()], date = FL.addDays(I.S.start, 4);
  const offBefore = JSON.stringify(I.S.members[0].off || []);
  r = await ask(`what if ${I.S.members[0].name} is out ${fr}?`);
  ok(/fairness \d+ → \d+, storm days \d+ → \d+, late tasks \d+ → \d+/.test(r), 'what-if shows the change ' + r);
  ok(/Nothing has changed yet/.test(r) && JSON.stringify(I.S.members[0].off || []) === offBefore, 'what-if changes nothing yet');
  ok([...d.querySelectorAll('#ask-chips .chip')].some(b => b.textContent === 'Apply'), 'apply chip offered');
  r = await ask('apply', 900);
  ok((I.S.members[0].off || []).includes(date), 'apply marks the day off');
  r = await ask('undo', 900);
  ok(!(I.S.members[0].off || []).includes(date), 'undo clears the day off');
  r = await ask('yes');
  ok(/nothing waiting|not sure|still loading/i.test(r) && !(I.S.members[0].off || []).includes(date), 'a stray yes changes nothing ' + r);
  // clear storms
  const sd = I.plan.sc.stormDays;
  if (sd > 0) { r = await ask('clear the storms'); for (let i = 0; i < 100 && $('clear-all') && $('clear-all').disabled; i++) await wait(200); await wait(800); ok(I.plan.sc.stormDays <= sd, 'clear storms does not add storms'); }
  // wider built-in answers
  r = await ask('Who is best at design?'); ok(/design/.test(r) && I.S.members.every(m => r.includes(m.name)), 'expertise answer lists the crew ' + r);
  r = await ask('Who is free on ' + fr + '?'); ok(/h planned of|h beyond the planned work/.test(r), 'free-day answer ' + r);
  r = await ask(`compare ${I.S.members[0].name} and ${I.S.members[1].name}`); ok(r.includes(I.S.members[0].name) && r.includes(I.S.members[1].name) && /of free time/.test(r), 'compare answer ' + r);
  r = await ask('Is the deadline realistic?'); ok(/replays/.test(r) && /(realistic|tight|Not as it stands)/.test(r), 'deadline answer ' + r);
  r = await ask('What should we focus on this week?'); ok(/Put these first/.test(r) && /replays/.test(r), 'focus answer ' + r);
  r = await ask(`What made you give the chart to ${I.S.members[1].name}?`); ok(I.plan.score === I.plan.score && !/Giving/.test(r), 'a question that sounds like a command does not move anything ' + r);
  // the on-device model path
  ok(!!w.CrewcastAI.catalog && Object.keys(w.CrewcastAI.catalog).length >= 10, 'the chat hands the model its example questions');
  w.CrewcastAI._finish(); await wait(30);
  ok($('ask-ai').dataset.state === 'ready' && /On-device AI on \(MiniLM, 23 MB\)/.test($('ask-ai-txt').textContent), 'AI row shows ready with the model and size ' + $('ask-ai-txt').textContent);
  r = await ask('Does anybody have bandwidth?');
  let lastAi = [...d.querySelectorAll('#ask-log li.ai')].pop();
  ok(!!lastAi && /read as/.test(lastAi.textContent) && /has the most room/.test(r), 'the model reads a new wording and the engine answers ' + r);
  ok(w.CrewcastAI.asked.length >= 1, 'the question went to the model');
  r = await ask('Which assignments look wobbly?'); ok(/finish late|on time in fewer than|Nothing is planned to finish late/.test(r), 'late answer through the model ' + r);
  r = await ask(`How much is on ${I.S.members[0].name}'s plate compared to ${I.S.members[1].name}?`); ok(r.includes(I.S.members[0].name) && r.includes(I.S.members[1].name), 'a compare question keeps both people ' + r);
  ok(w.CrewcastAI.asked.some(t => /a teammate/.test(t) && !t.includes(I.S.members[0].name)), 'names are hidden from the model');
  r = await ask('zebra quantum pancake'); ok(/not sure what you mean/.test(r) && d.querySelectorAll('#ask-chips .chip').length >= 2, 'an unclear question offers the closest questions ' + r);
  const n0 = w.CrewcastAI.asked.length; r = await ask('undo'); ok(w.CrewcastAI.asked.length === n0, 'commands skip the model');
  // close
  $('ask').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);
  ok($('ask').hidden, 'Escape closes');
  ok(!errors.length, 'still no errors ' + errors.join('|'));
  console.log(`chat tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
