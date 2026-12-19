// Storm days per team: how many person-days have a 50%+ chance that the work due soon cannot fit.
// Same seeded teams as experiment.js. Run: node tests/storm_experiment.js 300
const FL = require('../engine.js');
const N = +process.argv[2] || 200, RUNS = +process.argv[3] || 100;
const r = FL.rng(20261219);
const res = { skill: [], volunteer: [], fair: [] };
for (let n = 0; n < N; n++) {
  const st = FL.randomProject(r, '2026-12-21');
  const vol = {}; st.tasks.forEach((t, i) => vol[t.id] = st.members[Math.min(i % st.members.length, Math.floor(r() * st.members.length))].id);
  const plans = { skill: FL.skillOnly(st), volunteer: vol, fair: FL.optimize(st).assign };
  for (const k in plans) { const sc = FL.stormcast(st, plans[k], RUNS, 7); res[k].push({ storms: sc.stormDays, any: sc.stormDays > 0 ? 1 : 0 }); }
}
const avg = (a, f) => a.reduce((s, x) => s + x[f], 0) / a.length;
const out = {};
for (const k in res) out[k] = { stormDaysPerTeam: +avg(res[k], 'storms').toFixed(2), teamsWithAStorm: Math.round(100 * avg(res[k], 'any')) + '%' };
console.log(JSON.stringify({ teams: N, replaysPerPlan: RUNS, out }, null, 1));
