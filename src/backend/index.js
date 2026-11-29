import { FIREBASE_CONFIG } from '../config.js';
import { createDemoBackend } from './demo.js';
import { createClaudeOrDemoBackend } from './claudeDb.js';
import { createFirebaseBackend } from './firebase.js';
import { createP2PBackend } from './p2p.js';

// __P2P__: hesapsız canlı sürüm (resepsiyon tableti merkez)
// __DEMO__: Claude önizlemesi; Firebase ayarı varsa Firebase, yoksa yerel demo
export const backend = __P2P__
  ? createP2PBackend()
  : __DEMO__
    ? createClaudeOrDemoBackend()
    : (FIREBASE_CONFIG.projectId ? createFirebaseBackend() : createDemoBackend());
