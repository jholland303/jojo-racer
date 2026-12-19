// Transport: PeerJS (WebRTC) in production, BroadcastChannel with ?local for testing
// in one browser (several tabs). Same interface either way.
//   conn.send(obj)  conn.onData(fn)  conn.onClose(fn)  conn.close()

const PREFIX = 'jojoracer-v1-';
export const isLocal = new URLSearchParams(location.search).has('local');

function makeConn(sendFn, closeFn) {
  const c = { open: true, _d: [], _c: [] };
  c.send = (m) => { if (c.open) try { sendFn(m); } catch (e) { console.warn('send failed', e); } };
  c.onData = (f) => c._d.push(f);
  c.onClose = (f) => c._c.push(f);
  c._emit = (m) => c._d.forEach((f) => f(m));
  c._closed = () => { if (!c.open) return; c.open = false; c._c.forEach((f) => f()); };
  c.close = () => { closeFn(); c._closed(); };
  return c;
}

function wrapPeer(dc) {
  const c = makeConn((m) => dc.send(m), () => dc.close());
  dc.on('data', (m) => c._emit(m));
  dc.on('close', () => c._closed());
  dc.on('error', () => c._closed());
  c.buffered = () => (dc.dataChannel ? dc.dataChannel.bufferedAmount : 0) + (dc.bufferSize || 0) * 16000;
  return c;
}

// Direct Wi-Fi first; if the network blocks device-to-device traffic, fall back to public relay (TURN) servers.
const ICE = { iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: ['turn:freestun.net:3478', 'turns:freestun.net:5349'], username: 'free', credential: 'free' },
] };

// ---------- host ----------
export function hostRoom(code, { onReady, onConn, onError }) {
  if (isLocal) {
    const ch = new BroadcastChannel('br-' + code);
    const conns = new Map();
    ch.onmessage = ({ data: x }) => {
      if (x.to !== 'host') return;
      if (x.k === 'open') {
        const id = x.from;
        const c = makeConn((m) => ch.postMessage({ k: 'msg', from: 'host', to: id, data: m }),
          () => ch.postMessage({ k: 'close', from: 'host', to: id }));
        conns.set(id, c);
        ch.postMessage({ k: 'ack', from: 'host', to: id });
        onConn(c);
      } else if (x.k === 'msg') conns.get(x.from)?._emit(x.data);
      else if (x.k === 'close') { conns.get(x.from)?._closed(); conns.delete(x.from); }
    };
    setTimeout(onReady, 0);
    return { destroy: () => ch.close() };
  }
  const peer = new Peer(PREFIX + code, { debug: 1, config: ICE });
  peer.on('open', () => onReady());
  peer.on('connection', (dc) => dc.on('open', () => onConn(wrapPeer(dc))));
  peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
  peer.on('error', (e) => onError && onError(e.type, e));
  return { destroy: () => peer.destroy() };
}

// ---------- phone ----------
export function joinRoom(code, { onOpen, onError }) {
  if (isLocal) {
    const ch = new BroadcastChannel('br-' + code);
    const me = 'c' + Math.random().toString(36).slice(2, 9);
    const c = makeConn((m) => ch.postMessage({ k: 'msg', from: me, to: 'host', data: m }),
      () => ch.postMessage({ k: 'close', from: me, to: 'host' }));
    let acked = false;
    ch.onmessage = ({ data: x }) => {
      if (x.to !== me) return;
      if (x.k === 'ack') { acked = true; onOpen(c); }
      else if (x.k === 'msg') c._emit(x.data);
      else if (x.k === 'close') c._closed();
    };
    ch.postMessage({ k: 'open', from: me, to: 'host' });
    setTimeout(() => { if (!acked) onError('peer-unavailable'); }, 2500);
    addEventListener('pagehide', () => ch.postMessage({ k: 'close', from: me, to: 'host' }));
    c.buffered = () => 0;
    return c;
  }
  const peer = new Peer({ debug: 1, config: ICE });
  let done = false;
  peer.on('open', () => {
    const dc = peer.connect(PREFIX + code, { reliable: true, serialization: 'binary' });
    dc.on('open', () => { done = true; const c = wrapPeer(dc); c.onClose(() => peer.destroy()); onOpen(c); });
  });
  peer.on('error', (e) => { if (!done) onError(e.type); });
  setTimeout(() => { if (!done) { onError('timeout'); peer.destroy(); } }, 15000);
}

export function newCode() {
  const A = 'BCDFGHJKLMNPQRSTVWXZ';
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

// Bump on every release: phones running an older page reload themselves.
export const VERSION = '2026-12-19d';

// What kind of 3D file is this? Checks the first bytes, not the name (iPhone file names are unreliable).
export function scanKind(buf) {
  const b = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
  const s = String.fromCharCode(...b);
  if (s === 'glTF') return 'glb';
  if (s.startsWith('PK')) return 'zip';      // .usdz / .zip
  if (s.startsWith('{')) return 'gltf';      // text glTF, usually needs extra files
  if (b[0] === 0xff && b[1] === 0xd8) return 'image';
  if (s === '\x89PNG' || s.slice(0, 3) === 'GIF') return 'image';
  return 'other';
}
export function scanError(kind, name) {
  const n = name ? `"${name}"` : 'That file';
  if (kind === 'zip') return `${n} is a USDZ or zip file. In Scaniverse tap Share › Export and choose GLB.`;
  if (kind === 'gltf') return `${n} is glTF text. Export as GLB (one file) instead.`;
  if (kind === 'image') return `${n} is a photo, not a 3D scan. In Scaniverse tap Share › Export › GLB, save to Files, then pick it here.`;
  return `${n} is not a GLB 3D file. In Scaniverse tap Share › Export › GLB, save to Files, then pick it here.`;
}
