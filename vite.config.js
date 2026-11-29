import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// "demo" modu: Firebase olmadan çalışan, tek dosyalık önizleme (dist-demo/index.html)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: ['demo', 'p2p-single'].includes(mode) ? [react(), viteSingleFile()] : [react()],
  define: { __DEMO__: JSON.stringify(mode === 'demo'), __P2P__: JSON.stringify(mode.startsWith('p2p')) },
  build: { outDir: mode === 'demo' ? 'dist-demo' : mode === 'p2p' ? 'dist-p2p' : mode === 'p2p-single' ? 'dist-p2p-single' : 'dist' },
}));
