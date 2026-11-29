// Hesapsız canlı arka uç: Resepsiyon tableti "merkez" olur, misafir telefonları ona doğrudan (WebRTC/PeerJS) bağlanır.
// Mesajlar, fotoğraflar, talepler ve sesli arama sinyalleri bu bağlantı üzerinden gider.
// Veriler resepsiyon cihazında (ve her misafirin kendi telefonunda) saklanır.
import { Peer } from 'peerjs';
import { STAFF_PIN_DEMO, HUB_ID } from '../config.js';

const KEY = 'cdroyale-p2p-state-';
const SESS = 'cdroyale-p2p-session-';
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const empty = () => ({ threads: {}, messages: {}, requests: {}, calls: {}, cands: {} });

async function toDataUrl(blob, max = 1000, q = 0.72) {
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

// Bir işlemi duruma uygula (aynı işlem iki kez gelse de sonuç değişmez)
function apply(st, op) {
  switch (op.t) {
    case 'thread': st.threads[op.thread.id] = { ...(st.threads[op.thread.id] || {}), ...op.thread }; break;
    case 'msg': (st.messages[op.tid] ||= {})[op.msg.id] = op.msg; break;
    case 'req': st.requests[op.req.id] = { ...(st.requests[op.req.id] || {}), ...op.req }; break;
    case 'call': st.calls[op.call.id] = { ...(st.calls[op.call.id] || {}), ...op.call }; break;
    case 'cand': {
      const l = (st.cands[op.callId] ||= []);
      if (!l.some((x) => x.id === op.id)) l.push({ id: op.id, side: op.side, c: op.c });
      break;
    }
    case 'read': if (st.threads[op.tid]) st.threads[op.tid][op.key] = 0; break;
  }
}
const tidOf = (st, op) => op.thread?.id || op.tid || op.req?.threadId || op.call?.threadId || st.calls[op.callId]?.threadId;

function peerOpts() {
  // Varsayılan: PeerJS'in ücretsiz bulut sinyal sunucusu + STUN/TURN. Test için yerel sunucu verilebilir.
  const host = import.meta.env.VITE_PEER_HOST;
  return host
    ? { debug: 0, host, port: Number(import.meta.env.VITE_PEER_PORT || 9000), path: '/', secure: false, config: { iceServers: [] } }
    : { debug: 0 };
}

export function createP2PBackend() {
  let role = null;           // 'staff' (merkez) | 'guest'
  let myTid = null;
  let st = empty();
  let peer = null;
  const conns = new Map();   // merkez: tid -> DataConnection | misafir: 'hub' -> DataConnection
  let outbox = [];
  const listeners = new Set();
  const connSubs = new Set();
  let connState = 'offline'; // online | offline | busy | connecting
  const setConn = (s) => { connState = s; connSubs.forEach((f) => f(s)); };

  const storeKey = () => KEY + role + (role === 'guest' ? '-' + myTid : '');
  function persist() {
    if (!role) return;
    const { calls, cands, ...rest } = st;
    try { localStorage.setItem(storeKey(), JSON.stringify(rest)); }
    catch {
      // Depolama dolduysa eski fotoğrafları at
      try {
        Object.values(st.messages).forEach((m) => Object.values(m).sort((a, b) => a.at - b.at).slice(0, -20).forEach((x) => { x.imageUrl = null; }));
        localStorage.setItem(storeKey(), JSON.stringify({ ...rest }));
      } catch {}
    }
    try { localStorage.setItem(storeKey() + '-outbox', JSON.stringify(outbox)); } catch {}
  }
  function load() {
    try { st = { ...empty(), ...JSON.parse(localStorage.getItem(storeKey()) || '{}'), calls: {}, cands: {} }; } catch { st = empty(); }
    try { outbox = JSON.parse(localStorage.getItem(storeKey() + '-outbox') || '[]'); } catch { outbox = []; }
  }
  const notify = () => listeners.forEach((f) => f());
  function watch(fn) { const l = () => fn(); listeners.add(l); setTimeout(l, 0); return () => listeners.delete(l); }

  // Yerel işlem: uygula + karşı tarafa gönder
  function emit(...ops) {
    ops.forEach((op) => apply(st, op));
    if (role === 'staff') {
      ops.forEach((op) => { const c = conns.get(tidOf(st, op)); if (c?.open) c.send(op); });
    } else {
      const hub = conns.get('hub');
      const transient = (op) => op.t === 'call' || op.t === 'cand';
      if (hub?.open) ops.forEach((op) => hub.send(op));
      else outbox.push(...ops.filter((op) => !transient(op)));
    }
    persist(); notify();
  }

  // ── Merkez (resepsiyon) ──
  function startHub() {
    stop();
    load();
    setConn('connecting');
    peer = new Peer(HUB_ID, peerOpts());
    peer.on('open', () => setConn('online'));
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { setConn('busy'); return; }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { setConn('offline'); setTimeout(() => role === 'staff' && reconnect(), 4000); }
    });
    peer.on('disconnected', () => { setConn('offline'); setTimeout(() => role === 'staff' && reconnect(), 3000); });
    peer.on('connection', (c) => {
      c.on('data', (op) => {
        if (op.t === 'hello') {
          const old = conns.get(op.tid);
          if (old && old !== c) { try { old.close(); } catch {} }
          conns.set(op.tid, c); c._tid = op.tid;
          apply(st, { t: 'thread', thread: op.thread });
          (op.outbox || []).forEach((x) => apply(st, x));
          // Misafire kendi sohbetinin tam kopyasını gönder
          c.send({
            t: 'snap', thread: st.threads[op.tid], messages: st.messages[op.tid] || {},
            requests: Object.fromEntries(Object.entries(st.requests).filter(([, r]) => r.threadId === op.tid)),
          });
          persist(); notify();
          return;
        }
        if (!c._tid || tidOf(st, op) !== c._tid) return; // misafir sadece kendi odasına yazabilir
        if (op.t === 'msg' && op.msg.from !== 'guest') return;
        apply(st, op); persist(); notify();
      });
      c.on('close', () => { if (conns.get(c._tid) === c) conns.delete(c._tid); notify(); });
    });
  }

  // ── Misafir ──
  let retryTimer = null;
  function startGuest(sess) {
    stop();
    myTid = sess.uid;
    load();
    apply(st, { t: 'thread', thread: { id: sess.uid, name: sess.name, room: sess.room, createdAt: st.threads[sess.uid]?.createdAt || Date.now(), lastAt: st.threads[sess.uid]?.lastAt || Date.now(), lastText: st.threads[sess.uid]?.lastText || '', unreadStaff: st.threads[sess.uid]?.unreadStaff || 0, unreadGuest: st.threads[sess.uid]?.unreadGuest || 0 } });
    notify();
    setConn('connecting');
    peer = new Peer(peerOpts());
    peer.on('open', connectHub);
    peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { setConn('offline'); scheduleRetry(); return; }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { setConn('offline'); scheduleRetry(); }
    });
    peer.on('disconnected', () => { setConn('offline'); try { peer.reconnect(); } catch {} scheduleRetry(); });
  }
  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { if (role === 'guest' && !conns.get('hub')?.open) connectHub(); }, 5000);
  }
  function connectHub() {
    if (!peer || peer.destroyed || peer.disconnected) return scheduleRetry();
    const c = peer.connect(HUB_ID, { reliable: true, serialization: 'json' });
    c.on('open', () => {
      conns.set('hub', c);
      c.send({ t: 'hello', tid: myTid, thread: st.threads[myTid], outbox });
      outbox = []; persist();
      setConn('online');
    });
    c.on('data', (op) => {
      if (op.t === 'snap') {
        if (op.thread) st.threads[myTid] = op.thread;
        st.messages[myTid] = { ...(st.messages[myTid] || {}), ...op.messages };
        Object.assign(st.requests, op.requests);
      } else {
        if (tidOf(st, op) !== myTid) return;
        apply(st, op);
      }
      persist(); notify();
    });
    c.on('close', () => { if (conns.get('hub') === c) conns.delete('hub'); setConn('offline'); scheduleRetry(); });
    c.on('error', () => scheduleRetry());
  }

  function reconnect() { try { if (peer && !peer.destroyed) peer.reconnect(); } catch {} }
  function stop() {
    clearTimeout(retryTimer);
    conns.forEach((c) => { try { c.close(); } catch {} });
    conns.clear();
    try { peer?.destroy(); } catch {}
    peer = null;
    setConn('offline');
  }

  // ── Oturum ──
  const sessionSubs = { guest: new Set(), staff: new Set() };
  const getSession = (scope) => { try { return JSON.parse(localStorage.getItem(SESS + scope)); } catch { return null; } };
  function activate(scope, s) {
    if (s) { role = scope; scope === 'staff' ? startHub() : startGuest(s); }
    else if (role === scope) { stop(); role = null; st = empty(); notify(); }
  }
  const setSession = (scope, s) => {
    try { localStorage.setItem(SESS + scope, JSON.stringify(s || null)); } catch {}
    activate(scope, s);
    sessionSubs[scope].forEach((f) => f(s));
  };

  let booted = false;
  function boot(scope) {
    if (booted) return;
    // Aynı cihazda hem resepsiyon hem misafir oturumu varsa resepsiyon öncelikli
    const staff = getSession('staff'), guest = getSession('guest');
    if (scope === 'staff' && staff) { booted = true; activate('staff', staff); }
    else if (scope === 'guest' && guest && !staff) { booted = true; activate('guest', guest); }
  }

  return {
    mode: 'p2p',

    onSession(cb, scope = 'guest') {
      sessionSubs[scope].add(cb);
      setTimeout(() => { boot(scope); cb(getSession(scope)); }, 0);
      return () => sessionSubs[scope].delete(cb);
    },
    async guestSignIn({ name, room }) {
      const s = { uid: 'g' + rid(), role: 'guest', name, room: String(room) };
      setSession('guest', s);
      return s;
    },
    async staffSignIn(pin) {
      if (pin !== STAFF_PIN_DEMO) throw new Error('wrong-pin');
      setSession('staff', { uid: 'staff', role: 'staff', name: 'Resepsiyon' });
    },
    async signOut(scope = 'guest') {
      setSession(scope, null);
      // Resepsiyondan çıkınca, bu cihazda misafir oturumu varsa onu geri aç
      if (scope === 'staff') { const g = getSession('guest'); if (g) activate('guest', g); }
    },

    subscribeConnection(cb) { connSubs.add(cb); setTimeout(() => cb(connState), 0); return () => connSubs.delete(cb); },
    onlineRooms() { return [...conns.keys()].filter((k) => conns.get(k)?.open); },

    subscribeThreads(cb) { return watch(() => cb(Object.values(st.threads).map((t) => ({ ...t, online: !!conns.get(t.id)?.open })).sort((a, b) => b.lastAt - a.lastAt))); },
    subscribeThread(id, cb) { return watch(() => cb(st.threads[id] || null)); },
    subscribeMessages(id, cb) { return watch(() => cb(Object.values(st.messages[id] || {}).sort((a, b) => a.at - b.at))); },

    async sendMessage(tid, from, { text = '', image = null }) {
      const imageUrl = image ? await toDataUrl(image) : null;
      const at = Date.now();
      const key = from === 'guest' ? 'unreadStaff' : 'unreadGuest';
      emit(
        { t: 'msg', tid, msg: { id: 'm' + rid(), from, text, imageUrl, at } },
        { t: 'thread', thread: { id: tid, lastText: text || '📷', lastAt: at, [key]: (st.threads[tid]?.[key] || 0) + 1 } },
      );
    },
    async markRead(tid, side) {
      const key = side === 'staff' ? 'unreadStaff' : 'unreadGuest';
      if (st.threads[tid]?.[key]) emit({ t: 'read', tid, key });
    },

    async createRequest(thread, { category, note = '', image = null }) {
      const imageUrl = image ? await toDataUrl(image) : null;
      const at = Date.now();
      emit({ t: 'req', req: { id: 'r' + rid(), threadId: thread.uid, name: thread.name, room: thread.room, category, note, imageUrl, status: 'new', at, updatedAt: at } });
    },
    subscribeRequests(tid, cb) { return watch(() => cb(Object.values(st.requests).filter((r) => !tid || r.threadId === tid).sort((a, b) => b.at - a.at))); },
    async updateRequestStatus(id, status) { const r = st.requests[id]; if (r) emit({ t: 'req', req: { id, threadId: r.threadId, status, updatedAt: Date.now() } }); },

    // ── Sesli arama sinyalleşmesi ──
    async createCall(data) {
      const id = 'c' + rid();
      if (role === 'guest' && !conns.get('hub')?.open) throw new Error('offline');
      if (role === 'staff' && !conns.get(data.threadId)?.open) throw new Error('offline');
      emit({ t: 'call', call: { id, ...data, at: Date.now() } });
      return id;
    },
    async updateCall(id, data) { const c = st.calls[id]; if (c) emit({ t: 'call', call: { id, threadId: c.threadId, ...data } }); },
    subscribeCall(id, cb) {
      let last = null;
      return watch(() => { const c = st.calls[id] || null; const j = JSON.stringify(c); if (j !== last) { last = j; cb(c); } });
    },
    async addCandidate(callId, side, c) { emit({ t: 'cand', callId, side, c, id: rid() }); },
    subscribeCandidates(callId, side, cb) {
      const seen = new Set();
      return watch(() => (st.cands[callId] || []).filter((x) => x.side === side && !seen.has(x.id)).forEach((x) => { seen.add(x.id); cb(x.c); }));
    },
    subscribeRinging(r, tid, cb) {
      let last = '';
      return watch(() => {
        const l = Object.values(st.calls).filter((c) => c.status === 'ringing' && c.caller !== r && (r === 'staff' || c.threadId === tid) && Date.now() - c.at < 60000);
        const j = l.map((c) => c.id).join();
        if (j !== last) { last = j; cb(l); }
      });
    },
  };
}
