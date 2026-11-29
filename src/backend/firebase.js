// Gerçek (canlı) arka uç: Firebase Auth + Firestore + Storage
import { initializeApp } from 'firebase/app';
import {
  getAuth, signInAnonymously, signInWithEmailAndPassword, onAuthStateChanged, signOut as fbSignOut,
} from 'firebase/auth';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, orderBy, limit,
  onSnapshot, increment,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { FIREBASE_CONFIG, STAFF_EMAIL, STAFF_PASSWORD_PREFIX } from '../config.js';

export function createFirebaseBackend() {
  const app = initializeApp(FIREBASE_CONFIG);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = getStorage(app);

  async function upload(path, blob) {
    const r = ref(storage, path);
    await uploadBytes(r, blob, { contentType: 'image/jpeg' });
    return getDownloadURL(r);
  }

  const snapList = (qs) => qs.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    mode: 'firebase',

    // Oturum: { uid, role: 'guest'|'staff', name?, room? } veya null
    onSession(cb) {
      return onAuthStateChanged(auth, async (u) => {
        if (!u) return cb(null);
        if (u.isAnonymous) {
          const t = await getDoc(doc(db, 'threads', u.uid));
          if (!t.exists()) return cb({ uid: u.uid, role: 'guest', pending: true });
          return cb({ uid: u.uid, role: 'guest', ...t.data() });
        }
        const s = await getDoc(doc(db, 'staff', u.uid));
        cb(s.exists() ? { uid: u.uid, role: 'staff', name: s.data().name || u.email } : { uid: u.uid, role: 'unauthorized' });
      });
    },

    async guestSignIn({ name, room }) {
      const cred = auth.currentUser?.isAnonymous ? { user: auth.currentUser } : await signInAnonymously(auth);
      const uid = cred.user.uid;
      const now = Date.now();
      await setDoc(doc(db, 'threads', uid), {
        name, room: String(room), createdAt: now, lastAt: now, lastText: '', unreadStaff: 0, unreadGuest: 0,
      }, { merge: true });
      return { uid, role: 'guest', name, room: String(room) };
    },

    async staffSignIn(pin) {
      await signInWithEmailAndPassword(auth, STAFF_EMAIL, STAFF_PASSWORD_PREFIX + pin);
    },

    signOut: () => fbSignOut(auth),

    // ── Sohbet ──
    subscribeThreads(cb) {
      const q = query(collection(db, 'threads'), orderBy('lastAt', 'desc'), limit(200));
      return onSnapshot(q, (s) => cb(snapList(s)));
    },
    subscribeThread(threadId, cb) {
      return onSnapshot(doc(db, 'threads', threadId), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null));
    },
    subscribeMessages(threadId, cb) {
      const q = query(collection(db, 'threads', threadId, 'messages'), orderBy('at', 'asc'), limit(500));
      return onSnapshot(q, (s) => cb(snapList(s)));
    },
    async sendMessage(threadId, from, { text = '', image = null }) {
      const at = Date.now();
      const imageUrl = image ? await upload(`threads/${threadId}/${at}.jpg`, image) : null;
      await addDoc(collection(db, 'threads', threadId, 'messages'), { from, text, imageUrl, at });
      await updateDoc(doc(db, 'threads', threadId), {
        lastText: text || '📷', lastAt: at,
        [from === 'guest' ? 'unreadStaff' : 'unreadGuest']: increment(1),
      });
    },
    markRead(threadId, side) {
      return updateDoc(doc(db, 'threads', threadId), { [side === 'staff' ? 'unreadStaff' : 'unreadGuest']: 0 });
    },

    // ── Talepler ──
    async createRequest(thread, { category, note = '', image = null }) {
      const at = Date.now();
      const imageUrl = image ? await upload(`requests/${thread.uid}/${at}.jpg`, image) : null;
      await addDoc(collection(db, 'requests'), {
        threadId: thread.uid, name: thread.name, room: thread.room, category, note, imageUrl,
        status: 'new', at, updatedAt: at,
      });
    },
    subscribeRequests(threadId, cb) {
      const q = threadId
        ? query(collection(db, 'requests'), where('threadId', '==', threadId))
        : query(collection(db, 'requests'), orderBy('at', 'desc'), limit(300));
      return onSnapshot(q, (s) => cb(snapList(s).sort((a, b) => b.at - a.at)));
    },
    updateRequestStatus(id, status) {
      return updateDoc(doc(db, 'requests', id), { status, updatedAt: Date.now() });
    },

    // ── Sesli arama sinyalleşmesi (WebRTC) ──
    async createCall(data) {
      const r = await addDoc(collection(db, 'calls'), { ...data, at: Date.now() });
      return r.id;
    },
    updateCall(id, data) {
      return updateDoc(doc(db, 'calls', id), data);
    },
    subscribeCall(id, cb) {
      return onSnapshot(doc(db, 'calls', id), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null));
    },
    addCandidate(callId, side, candidate) {
      return addDoc(collection(db, 'calls', callId, 'candidates'), { side, c: candidate, at: Date.now() });
    },
    subscribeCandidates(callId, side, cb) {
      const q = query(collection(db, 'calls', callId, 'candidates'), where('side', '==', side));
      return onSnapshot(q, (s) => s.docChanges().forEach((ch) => ch.type === 'added' && cb(ch.doc.data().c)));
    },
    // Çalan aramalar: misafir kendi odasına gelenleri, personel misafirden gelenleri dinler
    subscribeRinging(role, threadId, cb) {
      const q = role === 'staff'
        ? query(collection(db, 'calls'), where('status', '==', 'ringing'), where('caller', '==', 'guest'))
        : query(collection(db, 'calls'), where('threadId', '==', threadId), where('status', '==', 'ringing'));
      return onSnapshot(q, (s) => cb(snapList(s).filter((c) => c.caller !== role && Date.now() - c.at < 60000)));
    },
  };
}
