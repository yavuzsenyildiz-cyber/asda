import { useEffect, useMemo, useRef, useState } from 'react';
import { backend } from '../backend/index.js';
import { HOTEL, REQUEST_CATEGORIES } from '../config.js';
import { tr as L } from '../i18n.js';
import { CallProvider, useCall } from '../call/CallProvider.jsx';
import { ChatView, StatusBadge, Lightbox } from '../components.jsx';
import { agoLabel, timeLabel } from '../util.js';

export default function PanelApp({ onExit }) {
  const [session, setSession] = useState(undefined);
  useEffect(() => backend.onSession(setSession, 'staff'), []);
  if (session === undefined) return <div className="splash">…</div>;
  if (!session || session.role !== 'staff') return <PinLogin onExit={onExit} unauthorized={session?.role === 'unauthorized'} />;
  return (
    <CallProvider role="staff" threadId={null} meta={{ name: 'Resepsiyon' }} labels={L}>
      <Panel session={session} onExit={onExit} />
    </CallProvider>
  );
}

// Resepsiyon şifre ekranı (tuş takımı)
function PinLogin({ onExit, unauthorized }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(unauthorized ? 'Bu hesap personel olarak tanımlı değil.' : '');
  const [busy, setBusy] = useState(false);
  const submit = async (value = pin) => {
    if (!value || busy) return;
    setBusy(true); setErr('');
    try { await backend.staffSignIn(value); }
    catch { setErr('Şifre hatalı'); setPin(''); }
    finally { setBusy(false); }
  };
  const press = (k) => {
    if (k === '⌫') return setPin((p) => p.slice(0, -1));
    if (k === '✓') return submit();
    setPin((p) => (p + k).slice(0, 8));
  };
  useEffect(() => {
    const f = (e) => { if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('⌫'); if (e.key === 'Enter') submit(); };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  });
  return (
    <div className="pin-screen">
      {onExit && <button className="pin-back" onClick={onExit}>‹ Misafir ekranı</button>}
      <div className="brand"><div className="brand-mark">CD</div><div><div className="brand-name">{HOTEL.name}</div><div className="brand-city">Resepsiyon girişi</div></div></div>
      <div className={`pin-dots ${err ? 'shake' : ''}`}>
        {Array.from({ length: Math.max(3, pin.length) }).map((_, i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
      </div>
      <div className="pin-err">{err || (busy ? 'Kontrol ediliyor…' : 'Şifrenizi girin')}</div>
      <div className="pin-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map((k) => (
          <button key={k} className={k === '✓' ? 'ok' : ''} onClick={() => press(k)} disabled={busy}>{k}</button>
        ))}
      </div>
    </div>
  );
}

// Yeni mesaj / talep geldiğinde kısa bildirim sesi
function useChime(count) {
  const prev = useRef(null);
  useEffect(() => {
    if (prev.current !== null && count > prev.current) {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 988; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.12, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
        o.start(); o.stop(ctx.currentTime + 0.5);
      } catch {}
    }
    prev.current = count;
  }, [count]);
}

function Panel({ session, onExit }) {
  const [tab, setTab] = useState('chats');
  const [threads, setThreads] = useState([]);
  const [requests, setRequests] = useState([]);
  const [active, setActive] = useState(null);
  const [conn, setConn] = useState(null);
  useEffect(() => backend.subscribeThreads(setThreads), []);
  useEffect(() => backend.subscribeConnection?.(setConn), []);
  useEffect(() => backend.subscribeRequests(null, setRequests), []);

  const unread = threads.reduce((n, x) => n + (x.unreadStaff || 0), 0);
  const openReq = requests.filter((r) => r.status !== 'done').length;
  useChime(unread + requests.filter((r) => r.status === 'new').length);

  return (
    <div className="panel">
      <aside className="panel-nav">
        <div className="brand small"><div className="brand-mark">CD</div><div><div className="brand-name">{HOTEL.name}</div><div className="brand-city">Resepsiyon</div></div></div>
        <button className={tab === 'chats' ? 'on' : ''} onClick={() => setTab('chats')}>💬 Mesajlar {!!unread && <span className="dot">{unread}</span>}</button>
        <button className={tab === 'requests' ? 'on' : ''} onClick={() => setTab('requests')}>📋 Talepler {!!openReq && <span className="dot">{openReq}</span>}</button>
        <div className="grow" />
        <div className="muted small-text">{session.name}</div>
        <button onClick={() => { backend.signOut('staff'); onExit?.(); }}>Çıkış</button>
      </aside>
      <main className="panel-main">
        {conn && conn !== 'online' && <div className="conn-banner">{conn === 'busy' ? 'Resepsiyon paneli başka bir cihazda açık. Aynı anda tek cihazda açık olabilir — diğerinden çıkış yapın.' : 'Bağlantı kuruluyor… Misafirler şu an size ulaşamıyor.'}</div>}
        {tab === 'chats'
          ? <Chats threads={threads} active={active} setActive={setActive} requests={requests} />
          : <Requests requests={requests} onOpenChat={(id) => { setActive(id); setTab('chats'); }} />}
      </main>
    </div>
  );
}

function Chats({ threads, active, setActive, requests }) {
  const [q, setQ] = useState('');
  const list = threads.filter((x) => !q || x.room.includes(q) || x.name.toLowerCase().includes(q.toLowerCase()));
  const cur = threads.find((x) => x.id === active);
  return (
    <div className={`chats ${cur ? 'has-active' : ''}`}>
      <div className="thread-list">
        <input className="search" placeholder="Oda no veya isim ara…" value={q} onChange={(e) => setQ(e.target.value)} />
        {!list.length && <div className="empty">Henüz misafir mesajı yok.</div>}
        {list.map((x) => (
          <button key={x.id} className={`thread ${x.id === active ? 'on' : ''}`} onClick={() => setActive(x.id)}>
            <div className="room-chip">{x.room}{x.online && <i className="online-dot" />}</div>
            <div className="thread-body">
              <div className="thread-top"><b>{x.name}</b><small>{agoLabel(x.lastAt)}</small></div>
              <div className="thread-last">{x.lastText || '—'}</div>
            </div>
            {!!x.unreadStaff && <span className="dot">{x.unreadStaff}</span>}
          </button>
        ))}
      </div>
      <div className="thread-pane">
        {cur ? <ThreadPane thread={cur} onBack={() => setActive(null)} requests={requests.filter((r) => r.threadId === cur.id)} />
          : <div className="empty big">Bir sohbet seçin</div>}
      </div>
    </div>
  );
}

function ThreadPane({ thread, onBack, requests }) {
  const [msgs, setMsgs] = useState([]);
  const call = useCall();
  useEffect(() => backend.subscribeMessages(thread.id, setMsgs), [thread.id]);
  useEffect(() => { backend.markRead(thread.id, 'staff'); }, [msgs.length, thread.id]);
  const open = requests.filter((r) => r.status !== 'done');
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn back-mobile" onClick={onBack}>‹</button>
        <div className="topbar-title">Oda {thread.room} · {thread.name}</div>
        {!backend.noCalls && <button className="icon-btn" title="Misafiri ara" onClick={() => call.startCall(thread.id, { name: thread.name, room: thread.room })}>📞</button>}
      </header>
      {!!open.length && (
        <div className="open-reqs">
          {open.map((r) => <span key={r.id} className="badge st-new">{REQUEST_CATEGORIES.find((c) => c.id === r.category)?.icon} {L('cat_' + r.category)} · {L('status_' + r.status)}</span>)}
        </div>
      )}
      <ChatView messages={msgs} me="staff" labels={L} emptyText="Mesaj yok." otherName={thread.name}
        onSend={(m) => backend.sendMessage(thread.id, 'staff', m)} />
    </div>
  );
}

const COLS = [['new', 'Yeni'], ['progress', 'İşlemde'], ['done', 'Tamamlandı']];

function Requests({ requests, onOpenChat }) {
  const [zoom, setZoom] = useState(null);
  const [filter, setFilter] = useState('open');
  const shown = useMemo(() => requests.filter((r) => filter === 'all' || r.status !== 'done'), [requests, filter]);
  const icon = (id) => REQUEST_CATEGORIES.find((c) => c.id === id)?.icon;
  return (
    <div className="requests">
      <div className="req-toolbar">
        <h2>Talepler</h2>
        <div className="seg">
          <button className={filter === 'open' ? 'on' : ''} onClick={() => setFilter('open')}>Açık</button>
          <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Tümü</button>
        </div>
      </div>
      <div className="board">
        {COLS.filter(([k]) => filter === 'all' || k !== 'done').map(([k, title]) => (
          <div key={k} className="col">
            <div className="col-head">{title} <span>{shown.filter((r) => r.status === k).length}</span></div>
            {shown.filter((r) => r.status === k).map((r) => (
              <div key={r.id} className="card req">
                <div className="req-head"><b>{icon(r.category)} {L('cat_' + r.category)}</b><span className="room-chip sm">{r.room}</span></div>
                <div className="muted">{r.name} · {timeLabel(r.at)}</div>
                {r.note && <p>{r.note}</p>}
                {r.imageUrl && <img src={r.imageUrl} alt="" onClick={() => setZoom(r.imageUrl)} />}
                <div className="req-actions">
                  {k === 'new' && <button className="btn primary" onClick={() => backend.updateRequestStatus(r.id, 'progress')}>İlgileniyorum</button>}
                  {k !== 'done' && <button className="btn ghost" onClick={() => backend.updateRequestStatus(r.id, 'done')}>Tamamlandı</button>}
                  {k === 'done' && <StatusBadge status="done" labels={L} />}
                  <button className="btn ghost" onClick={() => onOpenChat(r.threadId)}>💬</button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </div>
  );
}
