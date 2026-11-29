import { useEffect, useMemo, useState } from 'react';
import { backend } from '../backend/index.js';
import { HOTEL, REQUEST_CATEGORIES } from '../config.js';
import { t, useLang, setLang } from '../i18n.js';
import { CallProvider, useCall } from '../call/CallProvider.jsx';
import { ChatView, PhotoPicker, BlobPreview, StatusBadge, Lightbox } from '../components.jsx';
import { timeLabel } from '../util.js';

export default function GuestApp({ onReception }) {
  useLang();
  const [session, setSession] = useState(undefined);
  useEffect(() => backend.onSession(setSession, 'guest'), []);

  if (session === undefined) return <div className="splash"><Brand /></div>;
  if (!session || session.pending || session.role !== 'guest') return <Login onDone={setSession} onReception={onReception} />;
  return <Guest session={session} onReception={onReception} onLogout={() => { backend.signOut('guest'); setSession(null); }} />;
}

function Brand({ small }) {
  return (
    <div className={`brand ${small ? 'small' : ''}`}>
      <div className="brand-mark">CD</div>
      <div>
        <div className="brand-name">{HOTEL.name}</div>
        <div className="brand-city">{HOTEL.city}</div>
      </div>
    </div>
  );
}

function LangSwitch() {
  const lang = useLang();
  return (
    <div className="lang">
      {['tr', 'en'].map((l) => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
    </div>
  );
}

function Login({ onDone, onReception }) {
  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !room.trim()) return setErr(t('fillAll'));
    setBusy(true); setErr('');
    try { onDone(await backend.guestSignIn({ name: name.trim(), room: room.trim() })); }
    catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="login">
      {onReception && <button className="reception-corner" onClick={onReception}>🛎️ Resepsiyon</button>}
      <LangSwitch />
      <Brand />
      <h1>{t('welcome')}</h1>
      <p className="muted">{t('welcomeSub')}</p>
      <form onSubmit={submit} className="card form">
        <label>{t('yourName')}<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        <label>{t('roomNo')}<input value={room} onChange={(e) => setRoom(e.target.value)} inputMode="numeric" /></label>
        {err && <div className="error">{err}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? '…' : t('start')}</button>
      </form>
    </div>
  );
}

function Guest({ session, onLogout, onReception }) {
  const meta = useMemo(() => ({ name: session.name, room: session.room }), [session.name, session.room]);
  return (
    <CallProvider role="guest" threadId={session.uid} meta={meta} labels={t}>
      <GuestScreens session={session} onLogout={onLogout} onReception={onReception} />
    </CallProvider>
  );
}

function GuestScreens({ session, onLogout, onReception }) {
  const [screen, setScreen] = useState('home');
  const [thread, setThread] = useState(null);
  const [category, setCategory] = useState(null);
  const call = useCall();
  const [conn, setConn] = useState(null);
  useEffect(() => backend.subscribeThread(session.uid, setThread), [session.uid]);
  useEffect(() => backend.subscribeConnection?.(setConn), []);
  const banner = conn && conn !== 'online' ? <div className="conn-banner">{t('offlineBanner')}</div> : null;

  const header = (title) => (
    <header className="topbar">
      <button className="icon-btn" onClick={() => setScreen('home')} aria-label={t('back')}>‹</button>
      <div className="topbar-title">{title}</div>
      {!backend.noCalls ? <button className="icon-btn" onClick={() => call.startCall(session.uid, null)} aria-label={t('call')}>📞</button> : <span className="icon-btn" />}
    </header>
  );

  if (screen === 'chat') return (
    <div className="screen">
      {header(t('reception'))}
      {banner}
      <GuestChat session={session} />
    </div>
  );
  if (screen === 'requests') return (
    <div className="screen">
      {header(t('requests'))}
      <MyRequests session={session} />
    </div>
  );
  if (screen === 'new') return (
    <div className="screen">
      {header(t('cat_' + category))}
      <NewRequest session={session} category={category} onDone={() => setScreen('requests')} />
    </div>
  );

  return (
    <div className="screen home">
      <div className="hero">
        <div className="hero-top"><Brand small /><LangSwitch /></div>
        <div className="hero-greet">{t('welcome')}, {session.name.split(' ')[0]}</div>
        <div className="hero-room">{t('room')} {session.room}</div>
        {conn && <div className={`conn-pill ${conn === 'online' ? 'ok' : ''}`}>{conn === 'online' ? '● ' + t('online') : '○ ' + t('connecting')}</div>}
      </div>
      <div className="home-body">
        <div className="actions">
          <button className="action" onClick={() => setScreen('chat')}>
            <span className="action-ic">💬</span>
            <span><b>{t('chat')}</b><small>{t('chatSub')}</small></span>
            {!!thread?.unreadGuest && <span className="dot">{thread.unreadGuest}</span>}
          </button>
          {!backend.noCalls && <button className="action" onClick={() => call.startCall(session.uid, null)}>
            <span className="action-ic">📞</span>
            <span><b>{t('call')}</b><small>{t('callSub')}</small></span>
          </button>}
        </div>

        <h2>{t('newRequest')}</h2>
        <div className="grid">
          {REQUEST_CATEGORIES.map((c) => (
            <button key={c.id} className="tile" onClick={() => { setCategory(c.id); setScreen('new'); }}>
              <span>{c.icon}</span>{t('cat_' + c.id)}
            </button>
          ))}
        </div>
        <button className="btn ghost block" onClick={() => setScreen('requests')}>📋 {t('requests')}</button>

        <h2>{t('info')}</h2>
        <div className="card info">
          <div><span>🍳 {t('breakfast')}</span><b>{HOTEL.breakfast}</b></div>
          <div><span>🕛 {t('checkout')}</span><b>{HOTEL.checkout}</b></div>
          <div><span>📶 {t('wifi')}</span><b>{HOTEL.wifi.name}</b></div>
          <div><span>🔑 {t('password')}</span><b>{HOTEL.wifi.password}</b></div>
          <div><span>☎️ {t('reception')}</span><a href={`tel:${HOTEL.phone.replace(/\s/g, '')}`}>{HOTEL.phone}</a></div>
        </div>
        <button className="link" onClick={onLogout}>{t('logout')}</button>
        {onReception && <button className="link" onClick={onReception}>🛎️ Resepsiyon girişi</button>}
      </div>
    </div>
  );
}

function GuestChat({ session }) {
  const [msgs, setMsgs] = useState([]);
  useEffect(() => backend.subscribeMessages(session.uid, setMsgs), [session.uid]);
  useEffect(() => { backend.markRead(session.uid, 'guest'); }, [msgs.length, session.uid]);
  return (
    <ChatView messages={msgs} me="guest" labels={t} emptyText={t('noMessages')} otherName={t('reception')}
      onSend={(m) => backend.sendMessage(session.uid, 'guest', m)} />
  );
}

function NewRequest({ session, category, onDone }) {
  const [note, setNote] = useState('');
  const [img, setImg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await backend.createRequest(session, { category, note: note.trim(), image: img }); setOk(true); setTimeout(onDone, 1200); }
    finally { setBusy(false); }
  };
  if (ok) return <div className="success">✓<p>{t('requestSent')}</p></div>;
  return (
    <form className="pad form" onSubmit={submit}>
      <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('note')} />
      <div className="label">{t('addPhoto')}</div>
      {img ? <BlobPreview blob={img} onRemove={() => setImg(null)} /> : <PhotoPicker onPick={setImg} labels={t} />}
      <button className="btn primary block" disabled={busy}>{busy ? t('sending') : t('sendRequest')}</button>
    </form>
  );
}

function MyRequests({ session }) {
  const [list, setList] = useState([]);
  const [zoom, setZoom] = useState(null);
  useEffect(() => backend.subscribeRequests(session.uid, setList), [session.uid]);
  const icon = (id) => REQUEST_CATEGORIES.find((c) => c.id === id)?.icon;
  return (
    <div className="pad">
      {!list.length && <div className="empty">{t('noRequests')}</div>}
      {list.map((r) => (
        <div key={r.id} className="card req">
          <div className="req-head"><b>{icon(r.category)} {t('cat_' + r.category)}</b><StatusBadge status={r.status} labels={t} /></div>
          {r.note && <p>{r.note}</p>}
          {r.imageUrl && <img src={r.imageUrl} alt="" onClick={() => setZoom(r.imageUrl)} />}
          <small className="muted">{timeLabel(r.at)}</small>
        </div>
      ))}
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </div>
  );
}
