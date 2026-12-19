/* Crewcast team bar: sign in, create or join a team, live status. Works with any controller from sync-core.js. */
(function (root) {
  'use strict';
  const C = root.CrewcastSyncCore;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const G = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 5.9-2.2l-2.9-2.2c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H1v2.3A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M4 10.8a5.4 5.4 0 0 1 0-3.5V5H1a9 9 0 0 0 0 8.1z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 1 5l3 2.3c.7-2.1 2.7-3.7 5-3.7z"/></svg>';

  function mount(ctl, opts) {
    opts = opts || {};
    const bar = document.getElementById('teambar'), nav = document.getElementById('auth-nav');
    if (!bar) return;
    bar.hidden = false; if (nav) nav.hidden = false;
    const params = new URLSearchParams(root.location ? root.location.search : '');
    let invited = C.cleanCode(params.get('join') || '');
    let copied = false;

    function render(st) {
      st = st || ctl.state;
      const err = st.error ? `<p class="tb-err" role="alert">${esc(st.error)}</p>` : '';
      if (nav) nav.textContent = st.user ? (st.status === 'live' ? 'Live' : st.user.name.split(' ')[0]) : 'Sign in';
      if (nav) nav.classList.toggle('live', st.status === 'live');
      if (!st.user) {
        bar.className = 'teambar';
        bar.innerHTML = `<div class="tb-text"><b>${invited ? 'You were invited to a team' : 'Plan together, live'}</b><span>${invited
          ? `Sign in with Google to join team ${esc(C.prettyCode(invited))}.`
          : 'Sign in to share this plan with your crew and see every change as it happens. Without signing in, everything stays on this device.'}</span></div>
          <button type="button" class="tb-google" id="tb-signin">${G}Sign in with Google</button>${err}`;
      } else if (st.status === 'live' && st.team) {
        const t = st.team, names = Object.values(t.names || {}), owner = t.owner === st.user.uid;
        bar.className = 'teambar live';
        bar.innerHTML = `<div class="tb-text"><b><i class="tb-dot" aria-hidden="true"></i>Live with ${esc(t.name || 'your team')}</b>
          <span>${names.length} signed in: ${esc(names.join(', '))}. Everyone in the team sees changes instantly.</span></div>
          <div class="tb-actions"><span class="tb-code" title="Team code">${esc(C.prettyCode(t.code))}</span>
          <button type="button" id="tb-copy">${copied ? 'Invite copied' : 'Copy invite link'}</button>
          <button type="button" class="ghost" id="tb-leave">${owner ? 'Stop sharing' : 'Leave team'}</button>
          <button type="button" class="ghost" id="tb-out">Sign out</button></div>${err}`;
      } else if (st.status === 'connecting') {
        bar.className = 'teambar'; bar.innerHTML = `<div class="tb-text"><b>Connecting to your team…</b><span>Your plan keeps working on this device meanwhile.</span></div>${err}`;
      } else {
        bar.className = 'teambar';
        bar.innerHTML = `<div class="tb-text"><b>Signed in as ${esc(st.user.name)}</b><span>Share the plan on this screen with your crew, or join a team someone shared with you. Joining shows the team's plan in place of this one.</span></div>
          <div class="tb-actions"><button type="button" id="tb-create"${st.busy ? ' disabled' : ''}>Share this plan</button>
          <label class="tb-join"><span class="sr">Team code</span><input id="tb-code" placeholder="Team code, like ABCD-2345" maxlength="9" autocomplete="off" value="${esc(invited ? C.prettyCode(invited) : '')}"></label>
          <button type="button" class="ghost" id="tb-joingo"${st.busy ? ' disabled' : ''}>Join</button>
          <button type="button" class="ghost" id="tb-out">Sign out</button></div>${err}`;
      }
    }
    bar.addEventListener('click', async e => {
      const id = e.target.closest('button') && e.target.closest('button').id;
      if (id === 'tb-signin') ctl.signIn();
      else if (id === 'tb-out') ctl.signOut();
      else if (id === 'tb-create') {
        const app = root.CrewcastApp; const d = app ? app.data() : {};
        const code = await ctl.create(d.project ? d.project : 'Our team');
        if (code && app) app.say(`Shared. Send the invite link, or the code ${C.prettyCode(code)}, to your crew.`);
      } else if (id === 'tb-joingo') {
        const v = (document.getElementById('tb-code') || {}).value;
        if (await ctl.join(v)) { invited = ''; if (root.CrewcastApp) root.CrewcastApp.say('Joined. This is now the team\'s shared plan.'); }
      } else if (id === 'tb-leave') {
        await ctl.leave(); if (root.CrewcastApp) root.CrewcastApp.say('Sharing stopped. The plan stays on this device.');
      } else if (id === 'tb-copy') {
        const t = ctl.state.team; if (!t) return;
        const link = `${root.location.origin}${root.location.pathname}?join=${t.code}`;
        const text = `Join our Crewcast team for ${t.name || 'our project'}: ${link} (code ${C.prettyCode(t.code)})`;
        try { await navigator.clipboard.writeText(text); copied = true; render(); setTimeout(() => { copied = false; render(); }, 2500); }
        catch (err) { const i = document.getElementById('copy-out'); if (i) { i.value = text; document.getElementById('copy-box').hidden = false; i.select(); } }
      }
    });
    bar.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'tb-code') document.getElementById('tb-joingo').click(); });
    if (nav) nav.addEventListener('click', () => {
      if (!ctl.state.user) ctl.signIn();
      const p = document.getElementById('planner'); if (p && p.scrollIntoView) p.scrollIntoView({ block: 'start' });
    });
    render();
    return render;
  }
  root.CrewcastSyncUI = { mount };
})(typeof self !== 'undefined' ? self : this);
