// Crewcast team sync tests against the Firebase emulators (auth + firestore).
// Run from this folder with firebase-tools and firebase installed:
// npx firebase emulators:exec --only firestore,auth --project demo-crewcast "node tests/sync_emulator.mjs"
import { createRequire } from 'module';
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, signOut as fbSignOut } from 'firebase/auth';
import * as FS from 'firebase/firestore';
const require = createRequire(import.meta.url);
const Core = require(process.env.CORE || '../sync-core.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const denied = async (p, m) => { try { await p; ok(false, m + ' (was allowed)'); } catch (e) { ok(/permission/i.test(e.code || e.message), m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(50); } return false; };

async function user(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-crewcast', authDomain: 'demo-crewcast.firebaseapp.com' }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = FS.getFirestore(app); FS.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const cred = await createUserWithEmailAndPassword(auth, `${name}@example.com`, 'secret123');
  await updateProfile(cred.user, { displayName: name[0].toUpperCase() + name.slice(1) });
  return { app, auth, db, uid: cred.user.uid, store: Core.makeStore(FS, db) };
}
function fakeApp(initial) {
  const a = { s: JSON.parse(JSON.stringify(initial)), applied: [] };
  a.data = () => JSON.parse(JSON.stringify(a.s));
  a.apply = (state, who) => { a.s = JSON.parse(JSON.stringify(state)); a.applied.push(who); };
  return a;
}
function controller(u, app) {
  const mem = {};
  return Core.makeController({
    app, store: u.store, delay: 0,
    auth: { onChange: cb => u.auth.onAuthStateChanged(cb), signIn: async () => {}, signOut: () => fbSignOut(u.auth) },
    saveId: (us, id) => { mem[us.uid] = id; }, loadId: us => mem[us.uid] || null,
  });
}

const plan = { project: 'Science fair', start: '2026-12-21', deadline: '2026-12-31', factor: 1.3, members: [{ id: 'a', name: 'Aarav', weekday: 2, weekend: 4, skills: { coding: 3 } }], tasks: [{ id: 't1', title: 'Code the alarm', skill: 'coding', hours: 6, due: '2026-12-26', after: [] }] };

const alice = await user('alice'), bob = await user('bob'), eve = await user('eve');
const A = fakeApp(plan), B = fakeApp({ project: 'Bob local', members: [], tasks: [] });
const ca = controller(alice, A), cb = controller(bob, B);
await until(() => ca.state.status === 'ready' && cb.state.status === 'ready');

// 1. create
const code = await ca.create('Science fair crew');
ok(typeof code === 'string' && code.length === 8, 'alice creates a team and gets an 8-character code');
ok(await until(() => ca.state.status === 'live'), 'alice is live on the team');
const teamId = ca.state.teamId;
ok(ca.state.team.members.length === 1 && ca.state.team.owner === alice.uid, 'team has alice as owner and only member');
ok((await alice.store.teamForCode(code)) === teamId, 'the code points at the team');

// 2. outsiders
const tref = FS.doc(eve.db, 'teams', teamId);
await denied(FS.getDoc(tref), 'eve cannot read the team');
await denied(FS.getDocs(FS.collection(eve.db, 'teams')), 'eve cannot list teams');
await denied(FS.getDocs(FS.collection(eve.db, 'codes')), 'eve cannot list codes');
await denied(FS.updateDoc(tref, { state: { hacked: true }, rev: 99, updatedBy: eve.uid }), 'eve cannot change the plan without joining');
await denied(FS.updateDoc(tref, { members: FS.arrayUnion(eve.uid), [`names.${eve.uid}`]: 'Eve', lastJoinCode: 'WRONGCOD' }), 'eve cannot join with a wrong code');
await denied(FS.updateDoc(tref, { members: FS.arrayUnion(eve.uid, 'someoneelse'), [`names.${eve.uid}`]: 'Eve', lastJoinCode: code }), 'eve cannot add another person while joining');
await denied(FS.updateDoc(tref, { members: FS.arrayUnion(eve.uid), [`names.${eve.uid}`]: 'Eve', lastJoinCode: code, owner: eve.uid }), 'eve cannot take ownership while joining');
await denied(FS.setDoc(FS.doc(eve.db, 'codes', code), { teamId: 'evil' }), 'eve cannot overwrite a code');
await denied(FS.setDoc(FS.doc(eve.db, 'codes', 'ZZZZ2222'), { teamId }), 'eve cannot point a new code at alice\'s team');
await denied(FS.deleteDoc(tref), 'eve cannot delete the team');
await denied(FS.setDoc(FS.doc(eve.db, 'teams', 'fake1'), { name: 'x', owner: alice.uid, members: [alice.uid], names: {}, code: 'AAAABBBB', state: {}, rev: 1, updatedBy: eve.uid }), 'eve cannot create a team owned by someone else');

// 3. bob joins with the code (typed with a dash and lower case)
const joined = await cb.join(code.slice(0, 4).toLowerCase() + '-' + code.slice(4));
ok(joined, 'bob joins with the code');
ok(await until(() => B.s.project === 'Science fair'), 'bob receives the team plan');
ok(await until(() => (ca.state.team.members || []).includes(bob.uid)), 'alice sees bob in the team');
ok(ca.state.team.names[bob.uid] === 'Bob', 'bob\'s name is on the team');

// 4. live sync both ways
B.s.tasks.push({ id: 't2', title: 'Build the tank', skill: 'building', hours: 8, due: '2026-12-27', after: [] });
cb.localChange(); await wait(30);
ok(await until(() => A.s.tasks.length === 2), 'bob\'s new task reaches alice');
ok(A.applied[A.applied.length - 1] === 'Bob', 'alice is told bob made the change');
A.s.factor = 1.5; ca.localChange();
ok(await until(() => B.s.factor === 1.5), 'alice\'s change reaches bob');
const n = A.applied.length; ca.localChange(); await wait(400);
ok(A.applied.length === n, 'no echo: alice does not re-apply her own change');

// 5. a member cannot take over or remove others
const bref = FS.doc(bob.db, 'teams', teamId);
await denied(FS.updateDoc(bref, { owner: bob.uid, updatedBy: bob.uid }), 'bob cannot become owner');
await denied(FS.updateDoc(bref, { members: FS.arrayRemove(alice.uid), updatedBy: bob.uid }), 'bob cannot remove alice');
await denied(FS.updateDoc(bref, { code: 'NEWCODE2', updatedBy: bob.uid }), 'bob cannot change the code');
await denied(FS.updateDoc(bref, { state: { x: 1 }, updatedBy: alice.uid }), 'bob cannot write as alice');
{ // a second tab for bob, so the refused delete does not touch the tab under test
  const app2 = initializeApp({ apiKey: 'demo', projectId: 'demo-crewcast', authDomain: 'demo-crewcast.firebaseapp.com' }, 'bob2');
  const a2 = getAuth(app2); connectAuthEmulator(a2, 'http://127.0.0.1:9099', { disableWarnings: true });
  const d2 = FS.getFirestore(app2); FS.connectFirestoreEmulator(d2, '127.0.0.1', 8080);
  await signInWithEmailAndPassword(a2, 'bob@example.com', 'secret123');
  await denied(FS.deleteDoc(FS.doc(d2, 'teams', teamId)), 'bob cannot delete the team');
}

// 6. bob leaves
await cb.leave();
ok(!cb.state.teamId, 'bob has left');
ok(await until(() => !(ca.state.team.members || []).includes(bob.uid)), 'alice sees bob gone');
await denied(FS.getDoc(bref), 'bob can no longer read the team');

// 7. signed-out lookups are refused
await fbSignOut(eve.auth);
await denied(FS.getDoc(FS.doc(eve.db, 'codes', code)), 'a signed-out visitor cannot look up a code');

// 8. owner stops sharing: team and code are deleted
await ca.leave();
ok(!ca.state.teamId, 'alice stopped sharing');
ok((await bob.store.teamForCode(code)) === null, 'the code no longer works');
const r = await cb.join(code); ok(r === false && /No team/.test(cb.state.error), 'joining a deleted team gives a clear message');
ok(JSON.stringify(A.s) !== '{}' && A.s.tasks.length === 2, 'alice keeps her plan locally after stopping');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
