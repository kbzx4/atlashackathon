const FL = require('../engine.js');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; } else { fail++; console.log('FAIL', m); } }
const start = '2026-12-21'; // Monday
const D = n => FL.addDays(start, n);
const members = [
  { id: 'a', name: 'Aarav', weekday: 2, weekend: 4, skills: { coding: 3, research: 1, design: 0, writing: 1, presenting: 1, data: 2, building: 0 } },
  { id: 'd', name: 'Diya', weekday: 1.5, weekend: 3, skills: { design: 3, writing: 2, presenting: 2, research: 1 } },
  { id: 'k', name: 'Kabir', weekday: 2, weekend: 2, skills: { building: 3, research: 2, presenting: 1 } },
  { id: 'm', name: 'Meera', weekday: 1, weekend: 5, skills: { research: 3, writing: 3, presenting: 3, data: 1 } },
];
const tasks = [
  { id: 't1', title: 'Research', skill: 'research', hours: 5, due: D(3) },
  { id: 't2', title: 'Sensor code', skill: 'coding', hours: 6, due: D(7), after: ['t1'] },
  { id: 't3', title: 'Build model', skill: 'building', hours: 8, due: D(8) },
  { id: 't4', title: 'Poster', skill: 'design', hours: 4, due: D(9) },
  { id: 't5', title: 'Report', skill: 'writing', hours: 5, due: D(9), after: ['t1'] },
  { id: 't6', title: 'Rehearse pitch', skill: 'presenting', hours: 2, due: D(10), after: ['t4', 't5'] },
  { id: 't7', title: 'Data chart', skill: 'data', hours: 2, due: D(8), after: ['t2'] },
];
const state = { start, factor: 1.3, members, tasks, project: 'Science exhibition' };
ok(FL.daysBetween('2026-12-19', '2026-12-21') === 2, 'daysBetween');
ok(FL.capacityOn(members[0], start, 0) === 2 && FL.capacityOn(members[0], start, 5) === 4, 'weekday/weekend capacity');
ok(FL.effHours({ hours: 5, done: 1 }, 1.5) === 6, 'effHours');
const order = FL.orderTasks(tasks).map(t => t.id);
ok(order.indexOf('t1') < order.indexOf('t2') && order.indexOf('t2') < order.indexOf('t7') && order.indexOf('t5') < order.indexOf('t6'), 'dependency order ' + order);
// Unfair manual plan: everything on Meera
const bad = Object.fromEntries(tasks.map(t => [t.id, 'm']));
const simBad = FL.simulate(state, bad);
const fBad = FL.flags(state, bad, simBad);
ok(fBad.some(f => f.kind === 'overload' && f.member === 'm'), 'overload flagged');
ok(fBad.some(f => f.kind === 'late'), 'late flagged');
ok(FL.fairnessScore(state, simBad) < 40, 'unfair score low ' + FL.fairnessScore(state, simBad));
const fix = FL.bestFix(state, { ...bad });
ok(fix && fix.from === 'm' && fix.to !== 'm', 'best fix moves off Meera');
const t0 = Date.now();
const opt = FL.optimize(state);
const ms = Date.now() - t0;
const sim = FL.simulate(state, opt.assign);
ok(tasks.every(t => opt.assign[t.id]), 'all assigned');
ok(opt.cost < FL.cost(state, bad), 'optimizer beats manual');
ok(FL.fairnessScore(state, sim) > FL.fairnessScore(state, simBad), 'fairer');
ok(opt.assign.t2 === 'a', 'coding to Aarav got ' + opt.assign.t2);
ok(opt.assign.t3 === 'k', 'building to Kabir got ' + opt.assign.t3);
ok(ms < 2000, 'fast ' + ms + 'ms');
// dependencies respected in schedule
ok(sim.tasks.t2.start >= sim.tasks.t1.finish, 'dep timing');
// lock respected
const locked = { ...state, tasks: tasks.map(t => t.id === 't4' ? { ...t, lock: 'm' } : t) };
ok(FL.optimize(locked).assign.t4 === 'm', 'lock kept');
// away member gets nothing
const away = { ...state, members: members.map(m => m.id === 'a' ? { ...m, away: true } : m) };
const oa = FL.optimize(away);
ok(Object.values(oa.assign).every(x => x !== 'a'), 'away member skipped');
ok(FL.flags(away, oa.assign).some(f => f.kind === 'gap' && f.task === 't2'), 'skill gap when coder away');
// impossible: no capacity
const none = { ...state, members: members.map(m => ({ ...m, away: true })) };
const on = FL.optimize(none);
ok(FL.flags(none, on.assign).some(f => f.kind === 'unassigned'), 'unassigned flagged');
// cycle does not crash
const cyc = { ...state, tasks: [{ id: 'x', title: 'X', skill: 'writing', hours: 1, due: D(2), after: ['y'] }, { id: 'y', title: 'Y', skill: 'writing', hours: 1, due: D(2), after: ['x'] }] };
ok(FL.optimize(cyc).assign.x, 'cycle ok');
ok(FL.planText(state, opt.assign, sim).includes('Aarav'), 'plan text');
ok(Math.abs(FL.gini([1, 1, 1])) < 1e-9 && FL.gini([0, 0, 3]) > 0.6, 'gini');
// Larger stress: 8 members, 40 tasks
const big = { start, factor: 1.2, members: Array.from({ length: 8 }, (_, i) => ({ id: 'm' + i, name: 'M' + i, weekday: 1 + (i % 3), weekend: 3, skills: { [FL.SKILLS[i % 7]]: 3, [FL.SKILLS[(i + 2) % 7]]: 2 } })), tasks: Array.from({ length: 40 }, (_, i) => ({ id: 'b' + i, title: 'T' + i, skill: FL.SKILLS[i % 7], hours: 1 + (i % 5), due: D(5 + (i % 15)) })) };
const t1 = Date.now(); FL.optimize(big); const ms2 = Date.now() - t1;
ok(ms2 < 8000, 'big fast ' + ms2 + 'ms');
console.log('optimized:', JSON.stringify(opt.assign), 'score', FL.fairnessScore(state, sim), 'flags', FL.flags(state, opt.assign, sim).map(f => f.kind).join(','));
console.log('time small', ms, 'big', ms2);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
