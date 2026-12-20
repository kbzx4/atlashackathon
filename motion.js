/* Crewcast motion: a sliding highlight under every pill group and tab bar, press ripples,
   view transitions, counting numbers and weather tiles that pop when they change.
   Everything is skipped when the device asks for reduced motion. */
{
  const reduce = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const GROUPS = '.seg, .tabs, .views';
  const ACTIVE = ':scope > [aria-checked="true"], :scope > [aria-selected="true"], :scope > [aria-pressed="true"]';
  const last = new Map(); // where each group's highlight was, so a re-render slides from there

  function keyOf(el) { return el.id || (el.parentNode && el.parentNode.id ? el.parentNode.id + '>' + [...el.parentNode.children].indexOf(el) : ''); }
  function place(el) {
    if (!el.isConnected || el.closest('[hidden]')) return;
    let th = el.querySelector(':scope > .thumb');
    const a = el.querySelector(ACTIVE);
    const k = keyOf(el);
    if (!th) {
      th = document.createElement('span'); th.className = 'thumb'; th.setAttribute('aria-hidden', 'true');
      el.prepend(th); el.classList.add('glides');
      const was = k && last.get(k);
      if (was) { th.style.transition = 'none'; Object.assign(th.style, was); void th.offsetWidth; th.style.transition = ''; }
    }
    if (!a) { th.style.opacity = '0'; return; }
    const box = { width: a.offsetWidth + 'px', height: a.offsetHeight + 'px', transform: `translate(${a.offsetLeft}px, ${a.offsetTop}px)`, opacity: '1' };
    const moved = th.style.opacity === '1' && th.style.transform && th.style.transform !== box.transform;
    if (th.style.transform !== box.transform || th.style.width !== box.width || th.style.height !== box.height || th.style.opacity !== '1') Object.assign(th.style, box);
    if (moved) { th.classList.remove('squish'); void th.offsetWidth; th.classList.add('squish'); }
    if (k) last.set(k, { width: box.width, height: box.height, transform: box.transform });
    const tone = a.style.getPropertyValue('--mc'); if (tone) th.style.setProperty('--tc', tone); else th.style.removeProperty('--tc');
  }
  let raf = 0;
  let want = null; // keep keyboard focus on a pill group that re-renders under it
  function all() {
    raf = 0; for (const el of document.querySelectorAll(GROUPS)) place(el);
    if (want && Date.now() < want.until && (!document.activeElement || document.activeElement === document.body)) {
      const g = document.getElementById(want.id), t = g && g.querySelectorAll(':scope > [role=radio]')[want.idx]; if (t) t.focus();
    }
  }
  const soon = () => { if (!raf) raf = (window.requestAnimationFrame || setTimeout)(all); };
  if (window.MutationObserver) new MutationObserver(muts => {
    for (const m of muts) { if (m.type === 'attributes' || [...m.addedNodes].some(n => n.nodeType === 1 && !(n.classList && n.classList.contains('thumb')))) { soon(); return; } }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected', 'aria-pressed', 'hidden'] });
  window.addEventListener('resize', soon);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
  soon();

  // press ripple on every button
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('button, .btn'); if (!b || b.disabled || reduce()) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    const rip = document.createElement('span'); rip.className = 'rip'; rip.setAttribute('aria-hidden', 'true');
    rip.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.classList.add('rippling'); b.appendChild(rip); setTimeout(() => { rip.remove(); }, 650);
  });

  // views and panes slide in when they appear
  const enter = el => { if (reduce()) return; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); clearTimeout(el._enterT); el._enterT = setTimeout(() => el.classList.remove('enter'), 900); };
  if (window.MutationObserver) new MutationObserver(muts => {
    for (const m of muts) { const el = m.target; if (m.attributeName === 'hidden' && !el.hidden && el.matches && el.matches('.view, .pane, .rolev, #planner-grid, #storm')) enter(el); }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

  // numbers count to their new value; weather tiles pop when their weather changes
  const nums = ['k-storms', 'k-late', 'pill-score', 'pill-storms'];
  const shown = {};
  function count(el) {
    const to = parseFloat(el.textContent); if (!Number.isFinite(to)) return;
    const k = el.id, from = shown[k]; shown[k] = to;
    if (from === undefined || from === to || reduce()) return;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    const t0 = performance.now(), dur = 500, suf = el.textContent.replace(/^[\d.\-]+/, '');
    el.dataset.counting = '1'; const tok = el._cnt = (el._cnt || 0) + 1;
    const step = now => { if (el._cnt !== tok) return; const p = Math.max(0, Math.min(1, (now - t0) / dur)), v = from + (to - from) * (1 - Math.pow(1 - p, 3)); el.textContent = el._last = Math.round(v) + suf; if (p < 1) requestAnimationFrame(step); else { el.textContent = el._last = to + suf; delete el.dataset.counting; } };
    requestAnimationFrame(step);
  }
  const wx = new Map();
  function tiles(root) {
    for (const t of root.querySelectorAll('.tile[aria-label]')) {
      const key = (t.dataset.m || '') + ':' + (t.dataset.d || ''), w = (t.getAttribute('aria-label').match(/: (Clear|Busy|Tight|Storm|Off)/) || [])[1];
      if (!key || key === ':' || !w) continue;
      const prev = wx.get(root.id + key); wx.set(root.id + key, w);
      if (prev && prev !== w && !reduce()) { t.classList.add('changed', w === 'Storm' ? 'to-storm' : w === 'Clear' ? 'to-clear' : 'to-other'); }
    }
  }
  if (window.MutationObserver) new MutationObserver(muts => {
    for (const m of muts) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentNode;
      if (!el) continue;
      if (el.id === 'fc') tiles(el);
      const n = el.closest && el.closest('#' + nums.join(',#'));
      if (n && !(n.dataset.counting && n.textContent === n._last)) count(n); // our own count-up writes are skipped, the app's new value wins
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });

  // a soft light follows the pointer across cards
  document.addEventListener('pointermove', e => {
    const c = e.target.closest && e.target.closest('.glass, .pcard, .mytask'); if (!c || reduce()) return;
    const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  // arrow keys move along any pill group, the way radio buttons should
  document.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    const b = e.target.closest && e.target.closest('[role=radiogroup] > [role=radio]'); if (!b) return;
    const all = [...b.parentNode.querySelectorAll(':scope > [role=radio]:not([disabled])')], i = all.indexOf(b);
    const n = all[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + all.length) % all.length];
    if (!n || n === b) return;
    e.preventDefault(); e.stopPropagation();
    const id = n.parentNode.id, idx = all.indexOf(n);
    n.click();
    const again = id ? document.getElementById(id) : null, t = again ? again.querySelectorAll(':scope > [role=radio]')[idx] : n;
    if (t && t.focus) t.focus();
    if (id) want = { id, idx, until: Date.now() + 6000 };
  }, true);

  document.addEventListener('pointerdown', () => { want = null; }, true);
  window.CrewcastMotion = { refresh: soon, enter };
}
