// Simulated teams: compare 3 ways of splitting work. Seeded so results repeat.
const FL = require('../engine.js');
let seed = 20261219; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = a => a[Math.floor(rnd() * a.length)];
const N = +process.argv[2] || 300;
const start = '2026-12-21';
const res = { skill: [], volunteer: [], fair: [] };
for (let n = 0; n < N; n++) {
  const size = 3 + Math.floor(rnd() * 3); // 3-5 people
  const members = Array.from({ length: size }, (_, i) => {
    const skills = {}; FL.SKILLS.forEach(k => skills[k] = rnd() < 0.25 ? 3 : rnd() < 0.35 ? 2 : rnd() < 0.5 ? 1 : 0);
    return { id: 'm' + i, name: 'M' + i, weekday: pick([0.5, 1, 1, 1.5, 2, 2.5]), weekend: pick([1, 2, 3, 3, 4, 5]), skills };
  });
  const days = 7 + Math.floor(rnd() * 15);
  const nt = 5 + Math.floor(rnd() * 6);
  const tasks = Array.from({ length: nt }, (_, i) => ({ id: 't' + i, title: 'T' + i, skill: pick(FL.SKILLS), hours: pick([1, 2, 2, 3, 4, 5, 6, 8]), due: FL.addDays(start, Math.max(2, Math.round(days * (0.3 + 0.7 * rnd())))), after: i > 0 && rnd() < 0.3 ? ['t' + Math.floor(rnd() * i)] : [] }));
  // keep projects that are possible for the team in total
  const st = { start, factor: 1.3, members, tasks };
  const skill = {}; for (const t of tasks) { let b = null, l = -1; for (const m of members) { const v = m.skills[t.skill]; if (v > l) { l = v; b = m.id; } } skill[t.id] = b; }
  // "volunteer": the most keen (first) people take tasks round-robin by list order, like a group chat
  const vol = {}; tasks.forEach((t, i) => vol[t.id] = members[Math.min(i % size, Math.floor(rnd() * size))].id);
  const fair = FL.optimize(st).assign;
  for (const [k, a] of [['skill', skill], ['volunteer', vol], ['fair', fair]]) {
    const sim = FL.simulate(st, a);
    res[k].push({ score: FL.fairnessScore(st, sim), late: tasks.filter(t => sim.tasks[t.id].late > 0).length, anyLate: tasks.some(t => sim.tasks[t.id].late > 0) ? 1 : 0, over: members.filter(m => sim.members[m.id].util > 1).length, maxUtil: Math.max(...members.map(m => Math.min(sim.members[m.id].util, 5))) });
  }
}
const avg = (a, f) => a.reduce((s, x) => s + x[f], 0) / a.length;
const out = {};
for (const k of Object.keys(res)) out[k] = { fairness: +avg(res[k], 'score').toFixed(1), lateTasksPerProject: +avg(res[k], 'late').toFixed(2), projectsWithALateTask: Math.round(100 * avg(res[k], 'anyLate')) + '%', overloadedPeoplePerTeam: +avg(res[k], 'over').toFixed(2), busiestPersonLoad: Math.round(100 * avg(res[k], 'maxUtil')) + '%' };
console.log(JSON.stringify({ teams: N, out }, null, 1));
