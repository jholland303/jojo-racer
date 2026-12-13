// Transport: PeerJS (WebRTC) in production, BroadcastChannel with ?local for testing
// in one browser (several tabs). Same interface either way.
//   conn.send(obj)  conn.onData(fn)  conn.onClose(fn)  conn.close()

const PREFIX = 'brickracers-v1-';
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
  const peer = new Peer(PREFIX + code, { debug: 1 });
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
  const peer = new Peer({ debug: 1 });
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
