// Plan styles and pace: node tests/test_engine3.js
const FL = require('../engine.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const start = '2026-12-21', D = n => FL.addDays(start, n);
const base = () => ({ start, factor: 1, members: [
  { id: 'a', name: 'A', weekday: 2, weekend: 2, skills: { coding: 3, writing: 0 } },
  { id: 'b', name: 'B', weekday: 2, weekend: 2, skills: { coding: 0, writing: 3 }, learn: 'coding' },
], tasks: [
  { id: 't1', title: 'Code 1', skill: 'coding', hours: 4, due: D(6) },
  { id: 't2', title: 'Code 2', skill: 'coding', hours: 4, due: D(6) },
  { id: 't3', title: 'Code 3', skill: 'coding', hours: 4, due: D(6) },
  { id: 't4', title: 'Write', skill: 'writing', hours: 2, due: D(6) },
] });
// pace scales free time
const st = base(); st.members[0].pace = 1.5;
ok(Math.abs(FL.capacityOn(st.members[0], start, 0) - 3) < 1e-9, 'pace 1.5 turns 2 h into 3 h of task work');
ok(FL.paceOf({ pace: 9 }) === 2 && FL.paceOf({ pace: 0.1 }) === 0.5 && FL.paceOf({}) === 1, 'pace is clamped to 0.5..2 and defaults to 1');
const slow = base(); slow.members[0].pace = 0.5; slow.members[1].pace = 0.5;
const fast = base(); fast.members[0].pace = 2; fast.members[1].pace = 2;
const lateOf = s => { const a = FL.optimize(s).assign; const sim = FL.simulate(s, a); return s.tasks.reduce((x, t) => x + (sim.tasks[t.id].late || 0), 0); };
ok(lateOf(fast) <= lateOf(slow), 'a faster crew is never later than a slower one');
// modes
ok(['balanced', 'even', 'experts', 'grow'].every(k => FL.MODES[k]), 'four plan styles');
const count = (s, who) => { const a = FL.optimize(s).assign; return s.tasks.filter(t => a[t.id] === who).length; };
const ex = base(); ex.mode = 'experts'; ex.members.forEach(m => { m.weekday = 6; m.weekend = 6; });
ok(count(ex, 'a') >= 3, 'experts first gives the coding to the coder when there is time');
const ev = base(); ev.mode = 'even'; ev.members.forEach(m => { m.weekday = 6; m.weekend = 6; });
const evA = FL.optimize(ev).assign, evSim = FL.simulate(ev, evA);
ok(Math.abs(evSim.members.a.hours - evSim.members.b.hours) <= 4.01, 'even load keeps hours close: ' + evSim.members.a.hours + ' vs ' + evSim.members.b.hours);
const gr = base(); gr.mode = 'grow'; gr.members.forEach(m => { m.weekday = 6; m.weekend = 6; });
ok(count(gr, 'b') >= 1 && FL.optimize(gr).assign.t4 !== undefined, 'grow skills gives the learner some coding');
ok(FL.cost({ ...base(), mode: 'nope' }, FL.optimize(base()).assign) === FL.cost(base(), FL.optimize(base()).assign), 'an unknown style falls back to balanced');
// weekly busy days
const wk = { name: 'W', weekday: 2, weekend: 3, offDow: [2] }; // busy on Tuesdays
ok(FL.capacityOn(wk, '2026-12-22', 0) === 0 && FL.capacityOn(wk, '2026-12-23', 0) === 2, 'weekly busy day has no free time');
// a big crew stays quick and still plans well
{
  const SK = ['writing', 'research', 'data', 'design', 'coding'];
  const members = [...Array(40)].map((_, i) => ({ id: 'm' + i, name: 'M' + i, weekday: 2 + i % 3, weekend: 3 + i % 4, skills: { [SK[i % 5]]: 3, [SK[(i + 1) % 5]]: 2 } }));
  const tasks = [...Array(120)].map((_, i) => ({ id: 't' + i, title: 'T' + i, hours: 2 + i % 7, due: D(5 + i % 20), skill: SK[i % 5], after: i > 3 && i % 4 === 0 ? ['t' + (i - 2)] : [] }));
  const st = { start, members, tasks }, t0 = Date.now(), opt = FL.optimize(st), ms = Date.now() - t0;
  const sim = FL.simulate(st, opt.assign), late = tasks.filter(t => sim.tasks[t.id].late > 0).length;
  ok(ms < 4000, '40 people and 120 tasks plan in under 4 s: ' + ms + ' ms');
  ok(tasks.every(t => opt.assign[t.id]) && late === 0 && FL.fairnessScore(st, sim) >= 85, 'big crew: every task placed, none late, fair: ' + FL.fairnessScore(st, sim));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
