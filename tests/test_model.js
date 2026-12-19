const fs = require('fs'), path = require('path');
global.self = global; eval(fs.readFileSync(path.join(__dirname, '../skill_model.js'), 'utf8'));
const FL = require('../engine.js');
const py = fs.readFileSync(path.join(__dirname, '../model/train_skill_model.py'), 'utf8');
const block = py.slice(py.indexOf('TEST = ['), py.indexOf('STOP ='));
const TEST = [...block.matchAll(/\('([^']+)', '(\w+)'\)/g)].map(m => [m[1], m[2]]);
let lex = 0, nb = 0, both = 0;
for (const [t, s] of TEST) {
  if (FL.lexSkill(t).best === s) lex++;
  const n = FL.nbScores(t); if (Object.entries(n).sort((a, b) => b[1] - a[1])[0][0] === s) nb++;
  if (FL.guessSkill(t) === s) both++; else console.log('  miss', t, FL.guessSkill(t), s);
}
console.log(`held-out ${TEST.length}: keywords ${lex} (${Math.round(100*lex/TEST.length)}%), Naive Bayes ${nb} (${Math.round(100*nb/TEST.length)}%), combined ${both} (${Math.round(100*both/TEST.length)}%)`);
process.exit(both >= nb ? 0 : 1);
