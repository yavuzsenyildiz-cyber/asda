// Demo arka uç: Firebase olmadan, tarayıcı içinde çalışır.
// Aynı tarayıcıdaki sekmeler BroadcastChannel ile senkronize olur.
import { STAFF_PIN_DEMO } from '../config.js';
const KEY = 'cdroyale-demo-v1';
const SESS = 'cdroyale-demo-session-';

const ago = (m) => Date.now() - m * 60000;
function seed() {
  const t1 = 'demo-412', t2 = 'demo-207';
  return {
    threads: {
      [t1]: { id: t1, name: 'Ayşe Kaya', room: '412', createdAt: ago(90), lastAt: ago(4), lastText: 'Klimadan su damlıyor, fotoğrafını gönderdim.', unreadStaff: 2, unreadGuest: 0 },
      [t2]: { id: t2, name: 'Michael Brown', room: '207', createdAt: ago(300), lastAt: ago(35), lastText: 'Thank you!', unreadStaff: 0, unreadGuest: 0 },
    },
    messages: {
      [t1]: [
        { id: 'm1', from: 'guest', text: 'Merhaba, iyi akşamlar.', at: ago(6) },
        { id: 'm2', from: 'guest', text: 'Klimadan su damlıyor, fotoğrafını gönderdim.', at: ago(4) },
      ],
      [t2]: [
        { id: 'm3', from: 'guest', text: 'Can I get two extra towels please?', at: ago(40) },
        { id: 'm4', from: 'staff', text: 'Of course! Housekeeping is on the way 😊', at: ago(38) },
        { id: 'm5', from: 'guest', text: 'Thank you!', at: ago(35) },
      ],
    },
    requests: {
      r1: { id: 'r1', threadId: t1, name: 'Ayşe Kaya', room: '412', category: 'technical', note: 'Klimadan su damlıyor', imageUrl: null, status: 'new', at: ago(4), updatedAt: ago(4) },
      r2: { id: 'r2', threadId: t2, name: 'Michael Brown', room: '207', category: 'towel', note: '2 extra towels', imageUrl: null, status: 'done', at: ago(40), updatedAt: ago(30) },
      r3: { id: 'r3', threadId: t2, name: 'Michael Brown', room: '207', category: 'taxi', note: 'Airport, 06:30 tomorrow', imageUrl: null, status: 'progress', at: ago(20), updatedAt: ago(15) },
    },
    calls: {},
    candidates: {},
    autoReplied: {},
  };
}

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.threads) return { ...s, calls: {}, candidates: {} }; } catch {}
  return seed();
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const blobToDataUrl = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

export function createDemoBackend() {
  let state = load();
  const listeners = new Set();
  let ch = null;
  try { ch = new BroadcastChannel(KEY); } catch {}
  if (ch) ch.onmessage = (e) => { state = e.data; listeners.forEach((f) => f()); };

  function commit() {
    try {
      const { calls, candidates, ...persist } = state;
      localStorage.setItem(KEY, JSON.stringify(persist));
    } catch {}
    try { ch?.postMessage(state); } catch {}
    listeners.forEach((f) => f());
  }
  function watch(fn) { // fn her değişimde çağrılır
    const l = () => fn();
    listeners.add(l); setTimeout(l, 0);
    return () => listeners.delete(l);
  }
  const mutate = (fn) => { state = structuredClone(state); fn(state); commit(); };

  const sessionSubs = { guest: new Set(), staff: new Set() };
  const getSession = (scope) => { try { return JSON.parse(localStorage.getItem(SESS + scope)); } catch { return null; } };
  const setSession = (scope, s) => {
    try { localStorage.setItem(SESS + scope, JSON.stringify(s || null)); } catch {}
    sessionSubs[scope].forEach((f) => f(s));
  };

  const api = {
    mode: 'demo',

    onSession(cb, scope = 'guest') {
      sessionSubs[scope].add(cb);
      setTimeout(() => cb(getSession(scope)), 0);
      return () => sessionSubs[scope].delete(cb);
    },
    async guestSignIn({ name, room }) {
      const id = 'demo-' + uid();
      const now = Date.now();
      mutate((s) => { s.threads[id] = { id, name, room: String(room), createdAt: now, lastAt: now, lastText: '', unreadStaff: 0, unreadGuest: 0 }; s.messages[id] = []; });
      const sess = { uid: id, role: 'guest', name, room: String(room) };
      setSession('guest', sess);
      return sess;
    },
    async staffSignIn(pin) {
      if (pin !== STAFF_PIN_DEMO) throw new Error('wrong-pin');
      setSession('staff', { uid: 'staff-demo', role: 'staff', name: 'Resepsiyon' });
    },
    async signOut(scope = 'guest') { setSession(scope, null); },

    subscribeThreads(cb) {
      return watch(() => cb(Object.values(state.threads).sort((a, b) => b.lastAt - a.lastAt)));
    },
    subscribeThread(id, cb) { return watch(() => cb(state.threads[id] || null)); },
    subscribeMessages(id, cb) { return watch(() => cb(state.messages[id] || [])); },

    async sendMessage(threadId, from, { text = '', image = null }) {
      const imageUrl = image ? await blobToDataUrl(image) : null;
      const at = Date.now();
      mutate((s) => {
        (s.messages[threadId] ||= []).push({ id: uid(), from, text, imageUrl, at });
        const t = s.threads[threadId];
        if (t) { t.lastText = text || '📷'; t.lastAt = at; t[from === 'guest' ? 'unreadStaff' : 'unreadGuest'] += 1; }
      });
      // Demo: misafirin ilk mesajına otomatik karşılama
      if (from === 'guest' && !state.autoReplied[threadId]) {
        mutate((s) => { s.autoReplied[threadId] = true; });
        setTimeout(() => {
          if ((state.messages[threadId] || []).some((m) => m.from === 'staff')) return;
          api.sendMessage(threadId, 'staff', { text: 'Merhaba, CD Royale resepsiyonu 👋 Mesajınızı aldık, hemen ilgileniyoruz. (Demo otomatik yanıt — "Resepsiyon paneli" sekmesinden siz de cevap yazabilirsiniz.)' });
        }, 1800);
      }
    },
    async markRead(threadId, side) {
      const k = side === 'staff' ? 'unreadStaff' : 'unreadGuest';
      if (state.threads[threadId]?.[k]) mutate((s) => { s.threads[threadId][k] = 0; });
    },

    async createRequest(thread, { category, note = '', image = null }) {
      const imageUrl = image ? await blobToDataUrl(image) : null;
      const at = Date.now();
      const id = uid();
      mutate((s) => { s.requests[id] = { id, threadId: thread.uid, name: thread.name, room: thread.room, category, note, imageUrl, status: 'new', at, updatedAt: at }; });
    },
    subscribeRequests(threadId, cb) {
      return watch(() => cb(Object.values(state.requests).filter((r) => !threadId || r.threadId === threadId).sort((a, b) => b.at - a.at)));
    },
    async updateRequestStatus(id, status) {
      mutate((s) => { if (s.requests[id]) { s.requests[id].status = status; s.requests[id].updatedAt = Date.now(); } });
    },

    async createCall(data) {
      const id = uid();
      mutate((s) => { s.calls[id] = { id, ...data, at: Date.now() }; s.candidates[id] = []; });
      return id;
    },
    async updateCall(id, data) { mutate((s) => { if (s.calls[id]) Object.assign(s.calls[id], data); }); },
    subscribeCall(id, cb) {
      let last = null;
      return watch(() => { const c = state.calls[id] || null; const j = JSON.stringify(c); if (j !== last) { last = j; cb(c); } });
    },
    async addCandidate(callId, side, c) { mutate((s) => { (s.candidates[callId] ||= []).push({ side, c }); }); },
    subscribeCandidates(callId, side, cb) {
      let seen = 0;
      return watch(() => {
        const list = (state.candidates[callId] || []).filter((x) => x.side === side);
        list.slice(seen).forEach((x) => cb(x.c)); seen = list.length;
      });
    },
    subscribeRinging(role, threadId, cb) {
      let last = '';
      return watch(() => {
        const list = Object.values(state.calls).filter((c) => c.status === 'ringing' && c.caller !== role && (role === 'staff' || c.threadId === threadId));
        const j = list.map((c) => c.id).join();
        if (j !== last) { last = j; cb(list); }
      });
    },
  };
  return api;
}
