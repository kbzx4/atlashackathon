const FL = require('../engine.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const start = '2026-12-19'; // Saturday
// parser
const txt = `- Make the poster 3h by Monday (design)
- write report 4 hrs 22 dec
2. Code the arduino alarm, 6 hours, in 5 days
* rehearse pitch 45 min tomorrow
Buy materials and build the model`;
const p = FL.parseTaskText(txt, start, '2026-12-29');
ok(p.length === 5, 'parsed 5 got ' + p.length);
ok(p[0].skill === 'design' && p[0].hours === 3 && p[0].due === '2026-12-21', 'line1 ' + JSON.stringify(p[0]));
ok(p[1].skill === 'writing' && p[1].hours === 4 && p[1].due === '2026-12-22', 'line2 ' + JSON.stringify(p[1]));
ok(p[2].skill === 'coding' && p[2].hours === 6 && p[2].due === '2026-12-24', 'line3 ' + JSON.stringify(p[2]));
ok(p[3].skill === 'presenting' && p[3].hours === 1 && p[3].due === '2026-12-20', 'line4 ' + JSON.stringify(p[3]));
ok(p[4].skill === 'building' && p[4].guessed.hours && p[4].due === '2026-12-29', 'line5 ' + JSON.stringify(p[4]));
ok(!/by Monday/i.test(p[0].title) && !/\(design\)/.test(p[0].title), 'title cleaned: ' + p[0].title);
// titles keep no leftover dates or commas
const p2 = FL.parseTaskText('write the report, 4 hours, 28 dec\nplan the wedding scene\nbuy sunscreen, 30 min, on sat\nrehearse pitch tomorrow', start, '2026-12-29');
ok(p2[0].title === 'write the report' && p2[0].due === '2026-12-28', 'clean title ' + JSON.stringify(p2[0]));
ok(p2[1].due === '2026-12-29' && p2[1].title === 'plan the wedding scene', 'wedding is not wednesday ' + JSON.stringify(p2[1]));
ok(p2[2].title === 'buy sunscreen' && p2[2].hours === 0.5, 'sunscreen ' + JSON.stringify(p2[2]));
ok(p2[3].title === 'rehearse pitch', 'tomorrow cut ' + p2[3].title);
// days off
const m = { id: 'a', name: 'A', weekday: 2, weekend: 4, off: ['2026-12-20'] };
ok(FL.capacityOn(m, start, 1) === 0 && FL.capacityOn(m, start, 0) === 4, 'day off');
// forecast
const st = { start, factor: 1.3, members: [m, { id: 'b', name: 'B', weekday: 2, weekend: 2 }], tasks: [{ id: 'x', title: 'X', skill: 'writing', hours: 3, due: FL.addDays(start, 6) }, { id: 'y', title: 'Y', skill: 'design', hours: 30, due: FL.addDays(start, 3) }] };
const a = FL.optimize(st).assign;
const f = FL.forecast(st, a, 200, 3);
ok(f.tasks.x > 0.8, 'easy task likely ' + f.tasks.x);
ok(f.tasks.y < 0.05, 'impossible task unlikely ' + f.tasks.y);
ok(f.project <= f.tasks.x && f.project >= 0, 'project prob');
ok(JSON.stringify(FL.forecast(st, a, 50, 9)) === JSON.stringify(FL.forecast(st, a, 50, 9)), 'deterministic with seed');
// learning preference
const learn = { start, factor: 1, members: [{ id: 'p', name: 'P', weekday: 3, weekend: 3, skills: { design: 1 }, learn: 'design' }, { id: 'q', name: 'Q', weekday: 3, weekend: 3, skills: { design: 1 } }], tasks: [{ id: 'd1', title: 'Poster', skill: 'design', hours: 2, due: FL.addDays(start, 5) }] };
ok(FL.optimize(learn).assign.d1 === 'p', 'learner gets learning task');
ok(/wants to learn/.test(FL.explain(learn, { d1: 'p' }).d1), 'explain learning');
// alloc
const sim = FL.simulate(st, a);
ok(Array.isArray(sim.alloc.x) && Math.abs(sim.alloc.x.reduce((s, z) => s + z[1], 0) - 3.9) < 1e-6, 'alloc sums');
// benchmark helpers
const r = FL.rng(5); const proj = FL.randomProject(r, start);
ok(proj.members.length >= 3 && proj.tasks.length >= 5, 'random project');
const e1 = FL.evalPlan(proj, FL.skillOnly(proj)), e2 = FL.evalPlan(proj, FL.optimize(proj).assign);
ok(e2.score >= 0 && e1.score >= 0, 'evalPlan');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
