const { JSDOM } = require(process.env.JSDOM || 'jsdom');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..') + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
for (const f of ['skill_model.js', 'engine.js', 'templates.js', 'app.js', 'modes.js', 'motion.js', 'extras.js', 'seasons.js']) html = html.replace(new RegExp(`<script src="${f.replace(".", "\\.")}(\\?v=[^"]*)?"></script>`), () => '<script>' + fs.readFileSync(dir + f, 'utf8') + '</script>');
html = html.replace(/<link[^>]+fonts[^>]+>/g, '');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/', beforeParse(w) { w.addEventListener('error', e => errors.push(e.message)); } });
const w = dom.window, d = w.document;
setTimeout(() => {
  console.log('errors', errors);
  console.log('score', d.getElementById('score').textContent, 'storms', d.getElementById('k-storms').textContent, 'odds', d.getElementById('k-odds').textContent);
  console.log('tiles', d.querySelectorAll('#fc .tile').length, 'hero tiles', d.querySelectorAll('#hero-fc .tile').length, 'storm tiles', d.querySelectorAll('#fc .tile.storm').length);
  console.log('flags', [...d.querySelectorAll('#flags li')].map(l => l.textContent));
  const st = d.querySelector('#fc .tile.storm'); if (st) { st.click(); setTimeout(() => { console.log('drawer', d.getElementById('storm').textContent.replace(/\s+/g, ' ')); const go = d.getElementById('fix-go'); if (go) { go.click(); setTimeout(() => { console.log('after fix storms', d.getElementById('k-storms').textContent, d.getElementById('toast-msg').textContent); process.exit(0); }, 900); } else process.exit(0); }, 600); } else process.exit(0);
}, 300);
