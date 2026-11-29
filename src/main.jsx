import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import GuestApp from './guest/GuestApp.jsx';
import PanelApp from './panel/PanelApp.jsx';
import './styles.css';

// #/panel → resepsiyon paneli, diğer her şey → misafir uygulaması
function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => { const f = () => setH(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

function Router() {
  const h = useHash();
  return h.startsWith('#/panel')
    ? <PanelApp onExit={() => { location.hash = ''; }} />
    : <GuestApp onReception={() => { location.hash = '#/panel'; }} />;
}

// Demo önizleme: iki tarafı aynı sayfada sekmelerle gösterir (ikisi de açık kalır, böylece
// misafirden gelen arama panelde çalar ve mesajlar anında karşıya düşer).
function DemoShell() {
  const [view, setView] = useState('guest');
  return (
    <div className="demo-shell">
      <div className="demo-bar">
        <span className="demo-tag">DEMO</span>
        <button className={view === 'guest' ? 'on' : ''} onClick={() => setView('guest')}>📱 Misafir uygulaması</button>
        <button className={view === 'panel' ? 'on' : ''} onClick={() => setView('panel')}>🖥️ Resepsiyon paneli</button>
      </div>
      <div className="demo-body">
        <div className="demo-guest" hidden={view !== 'guest'}><div className="phone"><GuestApp onReception={() => setView('panel')} /></div></div>
        <div className="demo-panel" hidden={view !== 'panel'}><PanelApp onExit={() => setView('guest')} /></div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>{__DEMO__ ? <DemoShell /> : <Router />}</StrictMode>,
);
