// 구글 로그인 + Firestore 클라우드 저장 (index.html 의 FIREBASE_CONFIG 가 있을 때만 켜짐)
const V = '10.12.2';
const cfg = window.FIREBASE_CONFIG;
window.FB = { ready:false, configured:!!(cfg && cfg.apiKey), user:null, error:null };

if (window.FB.configured) {
  try {
    const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
    const { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
    const { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, getDocs } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
    const app = initializeApp(cfg);
    const auth = getAuth(app), db = getFirestore(app);
    const slotsCol = () => collection(db, 'users', auth.currentUser.uid, 'slots');
    Object.assign(window.FB, {
      ready:true,
      login: () => signInWithPopup(auth, new GoogleAuthProvider()),
      logout: () => signOut(auth),
      async list() {
        const snap = await getDocs(slotsCol());
        return snap.docs.map(d => { const { data, ...meta } = d.data(); return { ...meta, id:d.id }; });
      },
      async load(id) {
        const d = await getDoc(doc(slotsCol(), id));
        return d.exists() ? JSON.parse(d.data().data) : null;
      },
      async save(id, json, meta) { await setDoc(doc(slotsCol(), id), { ...meta, data:json }); },
      async remove(id) { await deleteDoc(doc(slotsCol(), id)); },
    });
    onAuthStateChanged(auth, u => { window.FB.user = u; dispatchEvent(new Event('fb-auth')); });
  } catch (e) {
    window.FB.error = String(e && e.message || e);
    console.error('Firebase 초기화 실패', e);
  }
}
dispatchEvent(new Event('fb-auth'));
