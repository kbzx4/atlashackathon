/* Loads Firebase only when a config is present, then starts team sync.
   With no config, or offline, Crewcast keeps working on this device only. */
const V = '13.5.1';
const cfg = window.CREWCAST_FIREBASE;
if (cfg && cfg.apiKey && window.CrewcastSyncCore && window.CrewcastSyncUI) start().catch(e => console.warn('Crewcast sync is off:', e));

async function start() {
  const base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [{ initializeApp }, A, F] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (e) { db = F.getFirestore(app); }
  const provider = new A.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
  A.getRedirectResult(auth).catch(() => {});
  const key = u => 'crewcast-team-' + u.uid;
  let render = () => {};
  const ctl = window.CrewcastSyncCore.makeController({
    app: window.CrewcastApp,
    store: window.CrewcastSyncCore.makeStore(F, db),
    auth: {
      onChange: cb => A.onAuthStateChanged(auth, cb),
      signIn: async () => {
        try { await A.signInWithPopup(auth, provider); }
        catch (e) { if (/popup-blocked|operation-not-supported|web-storage/.test(e.code || '')) await A.signInWithRedirect(auth, provider); else throw e; }
      },
      signOut: () => A.signOut(auth),
    },
    saveId: (u, id) => { try { id ? localStorage.setItem(key(u), id) : localStorage.removeItem(key(u)); } catch (e) { /* ignore */ } },
    loadId: u => { try { return localStorage.getItem(key(u)); } catch (e) { return null; } },
    onUpdate: st => render(st),
  });
  window.CrewcastSync = ctl;
  render = window.CrewcastSyncUI.mount(ctl);
}
