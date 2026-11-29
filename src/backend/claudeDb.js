// Test arka ucu: Claude sayfasının ortak veritabanı (aynı Claude hesabıyla açılan cihazlar arasında canlı).
// claude.use("db") yoksa (ör. sayfa yerelde açıldıysa) tarayıcı içi demo arka uca düşer.
import { createDemoBackend } from './demo.js';
import { STAFF_PIN_DEMO } from '../config.js';

const SESS = 'cdroyale-cdb-session-';
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

async function toDataUrl(blob, max = 900, q = 0.7) {
  // Belge sınırı 256 KB: fotoğrafı biraz daha küçült
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  } finally { URL.revokeObjectURL(url); }
}

function createClaudeDbBackend(db, assets) {
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const sessionSubs = { guest: new Set(), staff: new Set() };
  const getSession = (scope) => { try { return JSON.parse(localStorage.getItem(SESS + scope)); } catch { return null; } };
  const setSession = (scope, s) => {
    try { localStorage.setItem(SESS + scope, JSON.stringify(s || null)); } catch {}
    sessionSubs[scope].forEach((f) => f(s));
  };
  const threadCache = {};

  async function uploadImage(blob) {
    if (!blob) return null;
    if (assets) {
      try { return (await assets.upload(blob)).url; } catch {}
    }
    return toDataUrl(blob);
  }

  const api = {
    mode: 'claude-db',
    noCalls: true,

    onSession(cb, scope = 'guest') {
      sessionSubs[scope].add(cb);
      setTimeout(() => cb(getSession(scope)), 0);
      return () => sessionSubs[scope].delete(cb);
    },
    async guestSignIn({ name, room }) {
      const id = 'g' + rid();
      const now = Date.now();
      await db.doc(`threads/${id}`).set({ name, room: String(room), createdAt: now, lastAt: now, lastText: '', unreadStaff: 0, unreadGuest: 0 });
      const s = { uid: id, role: 'guest', name, room: String(room) };
      setSession('guest', s);
      return s;
    },
    async staffSignIn(pin) {
      if (pin !== STAFF_PIN_DEMO) throw new Error('wrong-pin');
      setSession('staff', { uid: 'staff', role: 'staff', name: 'Resepsiyon' });
    },
    async signOut(scope = 'guest') { setSession(scope, null); },

    subscribeThreads(cb) {
      return db.collection('threads').orderBy('lastAt', 'desc').limit(200)
        .onSnapshot((s) => { const l = list(s); l.forEach((t) => { threadCache[t.id] = t; }); cb(l); }, () => {});
    },
    subscribeThread(id, cb) {
      return db.doc(`threads/${id}`).onSnapshot((d) => {
        const t = d.exists ? { id: d.id, ...d.data() } : null;
        if (t) threadCache[id] = t;
        cb(t);
      }, () => {});
    },
    subscribeMessages(id, cb) {
      return db.collection(`threads/${id}/messages`).orderBy('at', 'asc').limit(500).onSnapshot((s) => cb(list(s)), () => {});
    },
    async sendMessage(threadId, from, { text = '', image = null }) {
      const imageUrl = await uploadImage(image);
      const at = Date.now();
      await db.collection(`threads/${threadId}/messages`).doc('m' + rid()).set({ from, text, imageUrl, at });
      const key = from === 'guest' ? 'unreadStaff' : 'unreadGuest';
      let cur = threadCache[threadId];
      if (!cur) { const d = await db.doc(`threads/${threadId}`).get(); cur = d.exists ? d.data() : {}; }
      await db.doc(`threads/${threadId}`).update({ lastText: text || '📷', lastAt: at, [key]: (cur[key] || 0) + 1 });
    },
    async markRead(threadId, side) {
      const key = side === 'staff' ? 'unreadStaff' : 'unreadGuest';
      if (threadCache[threadId] && !threadCache[threadId][key]) return;
      try { await db.doc(`threads/${threadId}`).update({ [key]: 0 }); } catch {}
    },

    async createRequest(thread, { category, note = '', image = null }) {
      const imageUrl = await uploadImage(image);
      const at = Date.now();
      await db.collection('requests').doc('r' + rid()).set({
        threadId: thread.uid, name: thread.name, room: thread.room, category, note, imageUrl, status: 'new', at, updatedAt: at,
      });
    },
    subscribeRequests(threadId, cb) {
      const q = threadId
        ? db.collection('requests').where('threadId', '==', threadId)
        : db.collection('requests').orderBy('at', 'desc').limit(300);
      return q.onSnapshot((s) => cb(list(s).sort((a, b) => b.at - a.at)), () => {});
    },
    updateRequestStatus(id, status) {
      return db.doc(`requests/${id}`).update({ status, updatedAt: Date.now() });
    },

    // Sesli arama bu önizlemede yok (Claude sayfaları mikrofona izin vermez)
    subscribeRinging() { return () => {}; },
  };
  return api;
}

// claude.use() asenkron olduğu için arka ucu hazır olana kadar bekleyen bir sarmalayıcı
export function createClaudeOrDemoBackend() {
  let real = null;
  const ready = (async () => {
    try {
      const c = window.claude;
      if (c?.use) {
        const db = await c.use('db');
        if (db) {
          let assets = null;
          try { assets = await c.use('assets'); } catch {}
          return (real = createClaudeDbBackend(db, assets));
        }
      }
    } catch {}
    return (real = createDemoBackend());
  })();

  return new Proxy({}, {
    get(_, name) {
      if (name === 'mode') return real?.mode || 'demo';
      if (name === 'noCalls') return !!real?.noCalls;
      if (name === 'ready') return ready;
      if (typeof name !== 'string') return undefined;
      if (name.startsWith('subscribe') || name === 'onSession') {
        return (...args) => {
          let unsub = null, done = false;
          ready.then((b) => { if (!done && b[name]) unsub = b[name](...args); });
          return () => { done = true; unsub?.(); };
        };
      }
      return async (...args) => { const b = await ready; return b[name]?.(...args); };
    },
  });
}
