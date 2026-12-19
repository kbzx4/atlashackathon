/* Crewcast team sync: Firestore data access and the sync controller.
   No Firebase import here, so the same code runs in the browser (SDK from the CDN)
   and in Node tests (SDK from npm, against the Firebase emulator). */
(function (root) {
  'use strict';
  const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  function newCode(rand) {
    let s = '';
    for (let i = 0; i < 8; i++) s += CODE_ABC[Math.floor((rand || Math.random)() * CODE_ABC.length)];
    return s;
  }
  function cleanCode(x) { return String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
  function prettyCode(c) { c = cleanCode(c); return c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c; }

  /* Firestore layout
     teams/{teamId}: name, owner, members[uid], names{uid: name}, code, state{...plan}, rev, client, updatedBy, updatedAt, lastJoinCode
     codes/{code}:   teamId                      (lets someone with the code find the team) */
  function makeStore(sdk, db) {
    const S = sdk;
    const teamRef = id => S.doc(db, 'teams', id);
    const codeRef = c => S.doc(db, 'codes', c);
    return {
      newTeamId() { return S.doc(S.collection(db, 'teams')).id; },
      async createTeam(teamId, { uid, name, displayName, code, state, client }) {
        const b = S.writeBatch(db);
        b.set(teamRef(teamId), {
          name: String(name || 'Our team').slice(0, 80), owner: uid, members: [uid], names: { [uid]: String(displayName || 'Teammate').slice(0, 40) },
          code, state, rev: 1, client, updatedBy: uid, updatedAt: S.serverTimestamp(),
        });
        b.set(codeRef(code), { teamId });
        await b.commit();
      },
      async teamForCode(code) {
        const snap = await S.getDoc(codeRef(cleanCode(code)));
        return snap.exists() ? snap.data().teamId : null;
      },
      async join(teamId, code, uid, displayName) {
        await S.updateDoc(teamRef(teamId), {
          members: S.arrayUnion(uid), [`names.${uid}`]: String(displayName || 'Teammate').slice(0, 40), lastJoinCode: cleanCode(code),
        });
      },
      async push(teamId, { uid, state, rev, client }) {
        await S.updateDoc(teamRef(teamId), { state, rev, client, updatedBy: uid, updatedAt: S.serverTimestamp() });
      },
      async rename(teamId, uid, name) { await S.updateDoc(teamRef(teamId), { name: String(name).slice(0, 80), updatedBy: uid }); },
      async leave(teamId, uid) {
        await S.updateDoc(teamRef(teamId), { members: S.arrayRemove(uid), [`names.${uid}`]: S.deleteField(), updatedBy: uid });
      },
      async deleteTeam(teamId, code) {
        const b = S.writeBatch(db); b.delete(codeRef(code)); b.delete(teamRef(teamId)); await b.commit();
      },
      async myTeams(uid) {
        const q = S.query(S.collection(db, 'teams'), S.where('members', 'array-contains', uid));
        const r = await S.getDocs(q);
        return r.docs.map(d => ({ id: d.id, name: d.data().name, code: d.data().code }));
      },
      watch(teamId, onData, onError) {
        return S.onSnapshot(teamRef(teamId), { includeMetadataChanges: false },
          snap => onData(snap.exists() ? snap.data() : null, snap.metadata.hasPendingWrites, snap.metadata.fromCache), onError);
      },
    };
  }

  /* The controller keeps one team in sync with the planner.
     app:   { data(): plain plan object, apply(state, who) }
     auth:  { onChange(cb), signIn(), signOut() }
     store: from makeStore
     saveId/loadId: remember the last team per user (localStorage in the browser) */
  function makeController({ app, auth, store, onUpdate, saveId, loadId, delay }) {
    const st = { user: null, teamId: null, team: null, status: 'off', error: '', busy: false };
    const client = Math.random().toString(36).slice(2, 12);
    let unsub = null, lastRev = 0, lastPushed = '', timer = null, applying = false;
    const emit = () => { try { onUpdate && onUpdate(st); } catch (e) { /* ui errors stay in the ui */ } };
    const fail = (e, msg) => { st.error = msg || friendly(e); st.busy = false; emit(); };
    function friendly(e) {
      const c = (e && (e.code || e.message)) || '';
      if (/popup-closed|cancelled-popup/.test(c)) return 'Sign-in was closed before it finished.';
      if (/popup-blocked/.test(c)) return 'The sign-in window was blocked. Allow pop-ups for this site and try again.';
      if (/unauthorized-domain/.test(c)) return 'This site is not on the Firebase project\'s list of authorized domains yet.';
      if (/permission-denied/.test(c)) return 'That team is not open to you. Check the code and try again.';
      if (/unavailable|network/.test(c)) return 'No connection right now. Your plan is still saved on this device.';
      return 'Something went wrong. Your plan is still saved on this device.';
    }
    function disconnect() {
      if (unsub) { unsub(); unsub = null; }
      st.teamId = null; st.team = null; lastRev = 0; lastPushed = ''; st.status = st.user ? 'ready' : 'off';
    }
    function connect(teamId) {
      disconnect(); st.teamId = teamId; st.status = 'connecting'; emit();
      unsub = store.watch(teamId, (data, pending, cached) => {
        if ((pending || cached) && (!data || !st.user || !(data.members || []).includes(st.user.uid))) return; // wait for the server's word
        if (!data || !st.user || !(data.members || []).includes(st.user.uid)) {
          const was = st.teamId; disconnect(); saveId && saveId(st.user, null);
          if (was) st.error = 'You are no longer in that team. Your plan stays on this device.';
          emit(); return;
        }
        st.team = data; st.status = 'live'; st.error = '';
        const rev = Number(data.rev) || 0;
        if (!pending && data.client !== client && rev >= lastRev && data.state) {
          applying = true;
          try { app.apply(data.state, (data.names || {})[data.updatedBy] || 'A teammate'); } finally { applying = false; }
          lastPushed = JSON.stringify(app.data());
        }
        lastRev = Math.max(lastRev, rev);
        emit();
      }, e => { st.status = 'error'; fail(e); });
    }
    async function flush() {
      timer = null;
      if (!st.teamId || !st.user || st.status !== 'live') return;
      const data = app.data(); const s = JSON.stringify(data);
      if (s === lastPushed) return;
      lastPushed = s; lastRev += 1;
      try { await store.push(st.teamId, { uid: st.user.uid, state: data, rev: lastRev, client }); } catch (e) { lastPushed = ''; fail(e); }
    }
    auth.onChange(user => {
      st.user = user ? { uid: user.uid, name: user.displayName || (user.email || 'You').split('@')[0], email: user.email || '' } : null;
      st.error = '';
      if (!user) { disconnect(); st.status = 'off'; emit(); return; }
      st.status = 'ready';
      const last = loadId && loadId(st.user);
      if (last) connect(last); else emit();
    });
    return {
      state: st, client,
      localChange() { if (applying || !st.teamId) return; clearTimeout(timer); timer = setTimeout(flush, delay == null ? 700 : delay); },
      flush,
      async signIn() { st.error = ''; try { await auth.signIn(); } catch (e) { fail(e); } },
      async signOut() { disconnect(); try { await auth.signOut(); } catch (e) { fail(e); } },
      async create(name) {
        if (!st.user || st.busy) return; st.busy = true; st.error = ''; emit();
        const teamId = store.newTeamId();
        for (let i = 0; i < 4; i++) {
          const code = newCode();
          try {
            const state = app.data();
            await store.createTeam(teamId, { uid: st.user.uid, name, displayName: st.user.name, code, state, client });
            lastPushed = JSON.stringify(state); lastRev = 1;
            saveId && saveId(st.user, teamId); st.busy = false; connect(teamId); return code;
          } catch (e) { if (i === 3 || !/permission-denied|already-exists/.test((e && e.code) || '')) { fail(e); return null; } }
        }
      },
      async join(code) {
        if (!st.user || st.busy) return false; const c = cleanCode(code);
        if (c.length !== 8) { fail(null, 'A team code has 8 letters and numbers, like ABCD-2345.'); return false; }
        st.busy = true; st.error = ''; emit();
        try {
          const teamId = await store.teamForCode(c);
          if (!teamId) { fail(null, 'No team has that code. Check it with whoever shared it.'); return false; }
          await store.join(teamId, c, st.user.uid, st.user.name);
          lastRev = 0; lastPushed = ''; saveId && saveId(st.user, teamId); st.busy = false; connect(teamId); return true;
        } catch (e) { fail(e); return false; }
      },
      async leave() {
        if (!st.teamId || !st.user) return; const t = st.team || {}; const id = st.teamId;
        if (unsub) { unsub(); unsub = null; }
        try {
          if (t.owner === st.user.uid) await store.deleteTeam(id, t.code); else await store.leave(id, st.user.uid);
          disconnect(); saveId && saveId(st.user, null); emit();
        } catch (e) { fail(e); }
      },
      _disconnect: disconnect,
    };
  }

  const api = { makeStore, makeController, newCode, cleanCode, prettyCode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CrewcastSyncCore = api;
})(typeof self !== 'undefined' ? self : this);
