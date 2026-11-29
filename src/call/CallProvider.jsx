// Uygulama içi sesli arama (WebRTC). Sinyalleşme arka uç (Firestore) üzerinden yapılır.
import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { backend } from '../backend/index.js';
import { ICE_SERVERS, HOTEL } from '../config.js';

const Ctx = createContext(null);
export const useCall = () => useContext(Ctx);

// Basit zil sesi (WebAudio) — ses dosyası gerekmez
function createRinger() {
  let ctx, timer;
  const beep = (f) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
    o.start(); o.stop(ctx.currentTime + 0.45);
  };
  return {
    start(kind) {
      try {
        ctx ||= new (window.AudioContext || window.webkitAudioContext)();
        ctx.resume?.();
        const tick = () => { beep(kind === 'in' ? 880 : 440); setTimeout(() => beep(kind === 'in' ? 660 : 440), 450); };
        tick(); clearInterval(timer); timer = setInterval(tick, kind === 'in' ? 1600 : 3000);
      } catch {}
    },
    stop() { clearInterval(timer); timer = null; },
  };
}

export function CallProvider({ role, threadId, meta, labels, children }) {
  // state: idle | outgoing | incoming | connecting | active | ended | declined | error
  const [state, setState] = useState('idle');
  const [peer, setPeer] = useState(null); // karşı tarafın adı/odası
  const [muted, setMuted] = useState(false);
  const [startedAt, setStartedAt] = useState(null);
  const [incoming, setIncoming] = useState([]);
  const s = useRef({}); // pc, stream, callId, unsubs, pending, ringTimer
  const audioRef = useRef(null);
  const ringer = useRef(createRinger());
  const stateRef = useRef(state);
  stateRef.current = state;

  const cleanup = useCallback((finalState = 'ended') => {
    const r = s.current;
    ringer.current.stop();
    clearTimeout(r.ringTimer);
    (r.unsubs || []).forEach((u) => { try { u(); } catch {} });
    try { r.pc?.close(); } catch {}
    r.stream?.getTracks().forEach((t) => t.stop());
    s.current = {};
    setMuted(false); setStartedAt(null);
    setState(finalState);
    if (finalState !== 'idle') setTimeout(() => stateRef.current === finalState && setState('idle'), 2200);
  }, []);

  function makePc(callId, mySide, otherSide) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const r = s.current;
    r.pc = pc; r.pending = []; r.buffer = [];
    r.stream.getTracks().forEach((t) => pc.addTrack(t, r.stream));
    pc.ontrack = (e) => { if (audioRef.current) { audioRef.current.srcObject = e.streams[0]; audioRef.current.play?.().catch(() => {}); } };
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const c = e.candidate.toJSON();
      if (r.callId) backend.addCandidate(r.callId, mySide, c); else r.buffer.push(c);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { setState('active'); setStartedAt(Date.now()); ringer.current.stop(); }
      if (['failed', 'disconnected'].includes(pc.connectionState) && s.current.pc === pc) {
        // kısa kopmalarda biraz bekle
        setTimeout(() => { if (s.current.pc === pc && pc.connectionState !== 'connected') hangup(); }, pc.connectionState === 'failed' ? 0 : 6000);
      }
    };
    r.addRemote = (c) => {
      if (pc.remoteDescription) pc.addIceCandidate(c).catch(() => {});
      else r.pending.push(c);
    };
    r.flushRemote = () => { r.pending.forEach((c) => pc.addIceCandidate(c).catch(() => {})); r.pending = []; };
    r.otherSide = otherSide;
    return pc;
  }

  async function getMic() {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
  }

  // Arama başlat (misafir → resepsiyon, veya personel → misafir odası)
  const startCall = useCallback(async (targetThreadId, peerInfo) => {
    if (stateRef.current !== 'idle') return;
    setPeer(peerInfo);
    if (backend.noCalls) { setState('unsupported'); return; }
    setState('outgoing');
    try {
      s.current = { unsubs: [] };
      s.current.stream = await getMic();
    } catch { return cleanup('error'); }
    ringer.current.start('out');
    const pc = makePc(null, 'caller', 'callee');
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    let callId;
    try {
      callId = await backend.createCall({
        threadId: targetThreadId, caller: role, status: 'ringing',
        offer: { type: offer.type, sdp: offer.sdp }, ...meta,
      });
    } catch { return cleanup('offline'); }
    const r = s.current;
    r.callId = callId;
    r.buffer.forEach((c) => backend.addCandidate(callId, 'caller', c)); r.buffer = [];
    r.unsubs.push(backend.subscribeCall(callId, async (c) => {
      if (!c || s.current.callId !== callId) return;
      if (c.answer && !pc.currentRemoteDescription) {
        setState('connecting'); ringer.current.stop();
        await pc.setRemoteDescription(c.answer); s.current.flushRemote?.();
      }
      if (c.status === 'declined' || c.status === 'missed') cleanup('declined');
      if (c.status === 'ended') cleanup('ended');
    }));
    r.unsubs.push(backend.subscribeCandidates(callId, 'callee', (c) => s.current.addRemote?.(c)));
    r.ringTimer = setTimeout(() => {
      if (stateRef.current === 'outgoing') { backend.updateCall(callId, { status: 'missed' }); cleanup('declined'); }
    }, 45000);
  }, [role, meta, cleanup]);

  const accept = useCallback(async (call) => {
    if (stateRef.current !== 'idle' && stateRef.current !== 'incoming') return;
    ringer.current.stop();
    setPeer({ name: call.name, room: call.room }); setState('connecting');
    try {
      s.current = { unsubs: [] };
      s.current.stream = await getMic();
    } catch { backend.updateCall(call.id, { status: 'declined' }); return cleanup('error'); }
    const pc = makePc(call.id, 'callee', 'caller');
    s.current.callId = call.id;
    await pc.setRemoteDescription(call.offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await backend.updateCall(call.id, { answer: { type: answer.type, sdp: answer.sdp }, status: 'active', answeredAt: Date.now() });
    const r = s.current;
    r.unsubs.push(backend.subscribeCandidates(call.id, 'caller', (c) => r.addRemote(c)));
    r.unsubs.push(backend.subscribeCall(call.id, (c) => { if (c?.status === 'ended' && s.current.callId === call.id) cleanup('ended'); }));
  }, [cleanup]);

  const decline = useCallback((call) => {
    ringer.current.stop();
    backend.updateCall(call.id, { status: 'declined' });
    setIncoming((l) => l.filter((c) => c.id !== call.id));
    if (stateRef.current === 'incoming') setState('idle');
  }, []);

  const hangup = useCallback(() => {
    if (stateRef.current === 'unsupported') { setState('idle'); return; }
    const id = s.current.callId;
    if (id) backend.updateCall(id, { status: 'ended', endedAt: Date.now() });
    cleanup('ended');
  }, [cleanup]);

  const toggleMute = () => {
    const tr = s.current.stream?.getAudioTracks()[0];
    if (tr) { tr.enabled = !tr.enabled; setMuted(!tr.enabled); }
  };

  // Gelen aramaları dinle
  useEffect(() => {
    if (role === 'guest' && !threadId) return;
    return backend.subscribeRinging(role, threadId, setIncoming);
  }, [role, threadId]);

  useEffect(() => {
    const cur = stateRef.current;
    if (incoming.length && cur === 'idle') { setState('incoming'); setPeer({ name: incoming[0].name, room: incoming[0].room }); ringer.current.start('in'); }
    if (!incoming.length && cur === 'incoming') { ringer.current.stop(); setState('idle'); }
  }, [incoming]);

  useEffect(() => () => cleanup('idle'), [cleanup]);

  const value = { state, startCall, hangup, incoming };
  return (
    <Ctx.Provider value={value}>
      {children}
      <audio ref={audioRef} autoPlay playsInline />
      {state !== 'idle' && (
        <CallOverlay
          state={state} peer={peer} labels={labels} muted={muted} startedAt={startedAt}
          onAccept={() => incoming[0] && accept(incoming[0])}
          onDecline={() => incoming[0] && decline(incoming[0])}
          onHangup={hangup} onMute={toggleMute} role={role}
        />
      )}
    </Ctx.Provider>
  );
}

function Timer({ since }) {
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const sec = Math.floor((Date.now() - since) / 1000);
  return <>{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</>;
}

function CallOverlay({ state, peer, labels: L, muted, startedAt, onAccept, onDecline, onHangup, onMute, role }) {
  const title = role === 'guest' ? `${HOTEL.name} · ${L('reception')}` : `${peer?.name || ''}${peer?.room ? ` · ${L('room')} ${peer.room}` : ''}`;
  const sub = {
    outgoing: L('calling'), incoming: L('incoming'), connecting: L('connecting'),
    active: startedAt ? <Timer since={startedAt} /> : L('connected'),
    ended: L('ended'), declined: L('declined'), error: L('micError'), offline: L('peerOffline'), unsupported: L('callUnsupported'),
  }[state];
  return (
    <div className="call-overlay">
      <div className={`call-avatar ${['outgoing', 'incoming'].includes(state) ? 'pulse' : ''}`}>{role === 'guest' ? 'CD' : (peer?.room || '•')}</div>
      <div className="call-title">{title}</div>
      <div className="call-sub">{sub}</div>
      {state === 'unsupported' && <button className="btn ghost light" onClick={onHangup}>{L('back')}</button>}
      {state === 'error' && role === 'guest' && (
        <a className="btn ghost light" href={`tel:${HOTEL.phone.replace(/\s/g, '')}`}>📞 {L('fallbackCall')}</a>
      )}
      <div className="call-actions">
        {state === 'incoming' && <>
          <button className="call-btn red" onClick={onDecline} aria-label={L('decline')}>✕</button>
          <button className="call-btn green" onClick={onAccept} aria-label={L('answer')}>📞</button>
        </>}
        {['outgoing', 'connecting', 'active'].includes(state) && <>
          <button className={`call-btn gray ${muted ? 'on' : ''}`} onClick={onMute} aria-label={L('mute')}>{muted ? '🔇' : '🎙️'}</button>
          <button className="call-btn red" onClick={onHangup} aria-label={L('hangup')}>✕</button>
        </>}
      </div>
    </div>
  );
}
