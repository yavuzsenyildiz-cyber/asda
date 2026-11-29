import { useEffect, useRef, useState } from 'react';
import { compressImage, timeLabel } from './util.js';

// Kamera / galeri seçici: seçilen fotoğrafı sıkıştırıp onPick(blob) ile döndürür
export function PhotoPicker({ onPick, labels: L, compact }) {
  const cam = useRef(null), gal = useRef(null);
  const handle = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (f) onPick(await compressImage(f));
  };
  return (
    <div className={compact ? 'picker compact' : 'picker'}>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={handle} />
      <input ref={gal} type="file" accept="image/*" hidden onChange={handle} />
      <button type="button" className="btn ghost" onClick={() => cam.current.click()} aria-label={L('camera')}>📷{!compact && ` ${L('camera')}`}</button>
      <button type="button" className="btn ghost" onClick={() => gal.current.click()} aria-label={L('gallery')}>🖼️{!compact && ` ${L('gallery')}`}</button>
    </div>
  );
}

export function BlobPreview({ blob, onRemove }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { if (!blob) return; const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  if (!url) return null;
  return (
    <div className="preview">
      <img src={url} alt="" />
      <button type="button" onClick={onRemove} aria-label="Kaldır">✕</button>
    </div>
  );
}

export function Lightbox({ src, onClose }) {
  if (!src) return null;
  return <div className="lightbox" onClick={onClose}><img src={src} alt="" /></div>;
}

// Sohbet görünümü (misafir ve panel ortak)
export function ChatView({ messages, me, onSend, labels: L, emptyText, otherName }) {
  const [text, setText] = useState('');
  const [img, setImg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(null);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);

  const submit = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !img) || busy) return;
    setBusy(true);
    try { await onSend({ text: text.trim(), image: img }); setText(''); setImg(null); }
    finally { setBusy(false); }
  };

  return (
    <div className="chat">
      <div className="chat-list">
        {!messages.length && <div className="empty">{emptyText}</div>}
        {messages.map((m) => (
          <div key={m.id} className={`bubble-row ${m.from === me ? 'mine' : ''}`}>
            <div className="bubble">
              {m.from !== me && otherName && <div className="bubble-name">{otherName}</div>}
              {m.imageUrl && <img src={m.imageUrl} alt={L('photo')} onClick={() => setZoom(m.imageUrl)} />}
              {m.text && <div className="bubble-text">{m.text}</div>}
              <div className="bubble-time">{timeLabel(m.at)}</div>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {img && <div className="chat-preview"><BlobPreview blob={img} onRemove={() => setImg(null)} /></div>}
      <form className="composer" onSubmit={submit}>
        <PhotoPicker onPick={setImg} labels={L} compact />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={L('typeMessage')} enterKeyHint="send" />
        <button className="btn primary send" disabled={busy || (!text.trim() && !img)} aria-label={L('send')}>{busy ? '…' : '➤'}</button>
      </form>
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </div>
  );
}

export function StatusBadge({ status, labels: L }) {
  return <span className={`badge st-${status}`}>{L('status_' + status)}</span>;
}
