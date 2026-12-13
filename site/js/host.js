import * as THREE from 'three';
import { hostRoom, newCode, isLocal } from './net.js';
import { buildTrack, ROAD_W, CURB } from './track.js';
import { Garage, CAR_LEN } from './cars.js';
import { COLORS } from './bricks.js';

{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const SLOTS = [
  { name: 'Red', hex: '#d01012', n: COLORS.red },
  { name: 'Blue', hex: '#0055bf', n: COLORS.blue },
  { name: 'Yellow', hex: '#f5cd2f', n: COLORS.yellow },
  { name: 'Green', hex: '#00852b', n: COLORS.green },
];
const ITEMS = ['turbo', 'brick', 'shield'];
const ITEM_LABEL = { turbo: 'Turbo', brick: 'Brick', shield: 'Shield' };
const ITEM_SVG = {
  turbo: '<svg viewBox="0 0 40 40"><path d="M6 30 20 16 34 30v-8L20 8 6 22z" fill="#fe8a18"/><path d="M6 38 20 24l14 14v-6L20 18 6 32z" fill="#f5cd2f"/></svg>',
  brick: '<svg viewBox="0 0 40 40"><rect x="4" y="16" width="32" height="18" rx="2" fill="#d01012"/><rect x="8" y="10" width="9" height="7" rx="2" fill="#d01012"/><rect x="23" y="10" width="9" height="7" rx="2" fill="#d01012"/></svg>',
  shield: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#36aebf" opacity=".5" stroke="#0055bf" stroke-width="3"/></svg>',
};
const KB = [
  { name: 'Keys W A S D', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', item: 'Space', reset: 'KeyR' },
  { name: 'Arrow keys', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', item: 'Enter', reset: 'Backspace' },
];

// physics tuning
const MAXV = 36, ACC = 24, BRAKE = 42, REV = -11, COAST = 7, TURN = 1.9, CAR_R = 1.9;
const DRIVE_HALF = ROAD_W / 2 + CURB - 1.3;

// ---------- renderer / scene ----------
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setScissorTest(true);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 200, 560);
scene.add(new THREE.HemisphereLight(0xdff2ff, 0x3a6b35, 1.3));
const sun = new THREE.DirectionalLight(0xfff4dd, 2.4);
const track = buildTrack(scene);
const tb = new THREE.Box3().setFromObject(track.group.children[1]);
const tcenter = tb.getCenter(new THREE.Vector3());
sun.position.copy(tcenter).add(new THREE.Vector3(-90, 160, 60));
sun.target.position.copy(tcenter);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -230, right: 230, top: 160, bottom: -160, near: 10, far: 500 });
sun.shadow.bias = -0.0005;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);

const orbitCam = new THREE.PerspectiveCamera(50, 1, 0.5, 1200);
const cams = [0, 1, 2, 3].map(() => new THREE.PerspectiveCamera(64, 1, 0.3, 900));
const overCam = new THREE.PerspectiveCamera(50, 1, 1, 1200);
overCam.position.copy(tcenter).add(new THREE.Vector3(0, 300, 120));
overCam.lookAt(tcenter);

const garage = new Garage();

// ---------- sound (tiny synth) ----------
let ac;
function beep(f, d = 0.12, type = 'square', vol = 0.08, f2) {
  try {
    ac = ac || new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
  } catch {}
}

// ---------- players ----------
const players = []; // humans
let laps = 3, cpuOn = true, phase = 'lobby', code = '', joinUrl = '';
let racers = [], hazards = [], raceT = 0, cd = 0, finishCount = 0, endTimer = -1;

function freeSlot() { for (let i = 0; i < 4; i++) if (!players.some((p) => p.slot === i)) return i; return -1; }
function addPlayer(fields) {
  const slot = freeSlot();
  if (slot < 0) return null;
  const p = { slot, input: { s: 0, g: 0, b: 0, i: false, r: false }, carId: garage.cars[slot % garage.cars.length].id, connected: true, ...fields };
  players.push(p);
  players.sort((a, b) => a.slot - b.slot);
  renderLobby();
  return p;
}
function removePlayer(p) {
  const i = players.indexOf(p);
  if (i >= 0) players.splice(i, 1);
  if (p.conn) p.conn.close();
  renderLobby();
}

// ---------- networking ----------
function startHosting(tries = 0) {
  code = sessionStorage.getItem('br-code') || newCode();
  const base = location.href.split(/[?#]/)[0].replace(/index\.html$/, '');
  joinUrl = base + 'play.html?r=' + code + (isLocal ? '&local' : '');
  $('#netStatus').textContent = 'Connecting…';
  const room = hostRoom(code, {
    onReady: () => {
      sessionStorage.setItem('br-code', code);
      $('#netStatus').textContent = isLocal ? 'Test mode (this browser only)' : 'Ready for phones';
      renderJoin();
    },
    onConn,
    onError: (type) => {
      if (type === 'unavailable-id') {
        room.destroy();
        if (tries < 4) setTimeout(() => startHosting(tries + 1), 3000);
        else { sessionStorage.removeItem('br-code'); startHosting(0); }
      } else if (type === 'network' || type === 'server-error' || type === 'socket-error') {
        $('#netStatus').textContent = 'No connection to the join service. Check the internet, then reload.';
      }
    },
  });
}

function renderJoin() {
  $('#code').textContent = code;
  $('#joinUrl').textContent = joinUrl.replace(/^https?:\/\//, '');
  try {
    const q = qrcode(0, 'M'); q.addData(joinUrl); q.make();
    $('#qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch { $('#qr').textContent = ''; }
}

function send(p, m) { if (p.conn && p.conn.open) p.conn.send(m); }
function broadcast(m) { players.forEach((p) => send(p, m)); }
const carList = () => garage.list();

function onConn(conn) {
  let p = null, up = null;
  conn.onData((m) => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      const clientId = String(m.clientId || '').slice(0, 40);
      const name = String(m.name || 'Racer').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Racer';
      p = players.find((x) => x.kind === 'phone' && x.clientId === clientId) || null;
      if (p) {
        if (p.conn && p.conn !== conn) p.conn.close();
        clearTimeout(p.dropTimer);
        Object.assign(p, { conn, connected: true, name });
      } else if (phase !== 'lobby') { conn.send({ t: 'full', why: 'race' }); return; }
      else {
        p = addPlayer({ kind: 'phone', clientId, name, conn, autoGas: !!m.auto });
        if (!p) { conn.send({ t: 'full', why: 'full' }); return; }
      }
      send(p, { t: 'welcome', slot: p.slot, color: SLOTS[p.slot].hex, name: p.name });
      send(p, { t: 'cars', cars: carList() });
      sendState(p);
      renderLobby();
      return;
    }
    if (!p) return;
    switch (m.t) {
      case 'input':
        p.input = { s: clamp(+m.s || 0, -1, 1), g: clamp(+m.g || 0, 0, 1), b: clamp(+m.b || 0, 0, 1), i: !!m.i, r: !!m.r };
        break;
      case 'pick':
        if (phase === 'lobby' && garage.get(m.carId)) { p.carId = m.carId; renderLobby(); sendState(p); }
        break;
      case 'up-start':
        if (+m.size > 60e6) { send(p, { t: 'up-err', msg: 'That file is too big (60 MB max). Export the scan at a lower quality.' }); up = null; break; }
        up = { name: String(m.name || 'My car').slice(0, 20), parts: [], got: 0 };
        break;
      case 'up-chunk':
        if (up) { const d = m.data instanceof ArrayBuffer ? m.data : m.data?.buffer; if (d) { up.parts[m.i] = d; up.got += d.byteLength; } }
        break;
      case 'up-end':
        if (up) {
          const u = up; up = null;
          const all = new Uint8Array(u.got); let o = 0;
          for (const part of u.parts) { if (!part) continue; all.set(new Uint8Array(part), o); o += part.byteLength; }
          toast(`Building ${u.name}…`);
          garage.addFromBuffer(all.buffer, u.name).then((car) => {
            p.carId = car.id;
            send(p, { t: 'up-done', carId: car.id });
            renderLobby(); sendState(p);
            toast(`${u.name} is in the garage`);
          }).catch((e) => {
            console.error(e);
            send(p, { t: 'up-err', msg: 'Could not read that file. Export the scan as GLB and try again.' });
          });
        }
        break;
    }
  });
  conn.onClose(() => {
    if (!p || p.conn !== conn) return;
    p.conn = null; p.connected = false;
    if (phase === 'lobby') p.dropTimer = setTimeout(() => removePlayer(p), 30000);
    renderLobby();
  });
}

function sendState(p) {
  const r = racers.find((x) => x.player === p);
  send(p, {
    t: 'state', phase, laps, carId: p.carId,
    place: r ? r.place + 1 : 0, n: racers.length,
    lap: r ? clamp(Math.floor(r.dist / track.N) + 1, 1, laps) : 0,
    item: r ? r.item : null, cd: phase === 'countdown' ? Math.ceil(cd) : 0, fin: r ? r.finished : false,
  });
}
setInterval(() => players.forEach(sendState), 200);
garage.onChange = () => { broadcast({ t: 'cars', cars: carList() }); renderLobby(); renderGarage(); };

// ---------- keyboard ----------
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
function kbInput(k) {
  const m = KB[k];
  return { s: (keys.has(m.right) ? 1 : 0) - (keys.has(m.left) ? 1 : 0), g: keys.has(m.up) ? 1 : 0, b: keys.has(m.down) ? 1 : 0, i: keys.has(m.item), r: keys.has(m.reset) };
}

// ---------- race setup ----------
function makeRacer(k, { player, carId, color, name, cpu }) {
  const car = garage.get(carId) || garage.cars[0];
  const g = new THREE.Group();
  const model = car.obj.clone(true);
  const pivot = new THREE.Group(); pivot.add(model); g.add(pivot);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.5, 3.0, 36), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: cpu ? 0.35 : 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.09; g.add(ring);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(3.1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x36aebf, transparent: true, opacity: 0.28, emissive: 0x0b4a60, depthWrite: false }));
  shield.position.y = 1.3; g.add(shield);
  const flames = new THREE.Group();
  for (const x of [-0.7, 0.7]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10), new THREE.MeshBasicMaterial({ color: 0xffa21a }));
    f.rotation.x = -Math.PI / 2; f.position.set(x, 0.9, -CAR_LEN / 2 - 0.7); flames.add(f);
  }
  g.add(flames);
  if (!cpu) {
    const tag = makeTag(name, color);
    tag.position.y = 5; tag.layers.set(k + 1); g.add(tag);
  }
  const wheels = [];
  model.traverse((o) => { if (o.userData.wheel) wheels.push(o); });
  scene.add(g);
  const gs = track.gridSlot(k);
  return {
    k, player, cpu, name, color, carId: car.id, g, pivot, shield, flames, wheels, stats: car.stats || { speed: 1, turn: 1 },
    x: gs.pos.x, z: gs.pos.z, h: gs.yaw, v: 0, idx: gs.i, dist: gs.i - track.N, place: k,
    item: null, boost: 0, spin: 0, shieldT: 0, wrongT: 0, finished: false, finishTime: 0, finishOrder: 0,
    prevI: false, prevR: false, lane: (Math.random() * 2 - 1) * 5, laneT: 0, itemT: 1 + Math.random() * 2,
    skill: cpu ? 0.9 + Math.random() * 0.06 : 1, squash: 0, camPos: null, camLook: new THREE.Vector3(), roll: 0, hitT: 0,
  };
}
function makeTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.beginPath(); x.roundRect(4, 8, 248, 48, 24); x.fill();
  x.fillStyle = '#fff'; x.font = '34px "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(name, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(5, 1.25, 1);
  return s;
}

function clearRace() {
  racers.forEach((r) => scene.remove(r.g));
  hazards.forEach((h) => scene.remove(h.mesh));
  racers = []; hazards = [];
}
function startRace() {
  if (!players.length) return;
  clearRace();
  let k = 0;
  for (const p of players) racers.push(makeRacer(k++, { player: p, carId: p.carId, color: SLOTS[p.slot].n, name: p.name }));
  if (cpuOn) {
    const used = new Set(players.map((p) => p.carId));
    const pool = garage.cars.filter((c) => c.builtin && !used.has(c.id));
    while (racers.length < 4 && pool.length) {
      const c = pool.shift();
      racers.push(makeRacer(k++, { carId: c.id, color: 0x888888, name: c.name, cpu: true }));
    }
  }
  racers.forEach((r, i) => { r.place = i; });
  track.items.forEach((it) => { it.cool = 0; });
  raceT = 0; finishCount = 0; endTimer = -1; cd = 3.5; phase = 'countdown';
  show('race');
  buildHud();
  players.forEach(sendState);
}

// ---------- driving ----------
function cpuInput(r, dt, cruise) {
  const N = track.N;
  r.laneT -= dt;
  if (r.laneT <= 0) { r.lane = (Math.random() * 2 - 1) * 5.5; r.laneT = 2 + Math.random() * 3; }
  const s = track.S[(r.idx + 10 + Math.floor(Math.abs(r.v) * 0.45)) % N];
  const want = Math.atan2(s.p.x + s.l.x * r.lane - r.x, s.p.z + s.l.z * r.lane - r.z);
  const steer = clamp(-wrapA(want - r.h) * 2.6, -1, 1);
  const a = track.S[r.idx].t, b = track.S[(r.idx + 30) % N].t;
  const bend = Math.abs(wrapA(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)));
  let g = bend > 0.9 && r.v > 25 ? 0.2 : 1;
  if (cruise) g = Math.min(g, 0.55);
  let use = false;
  if (r.item) { r.itemT -= dt; if (r.itemT <= 0) { use = true; r.itemT = 1 + Math.random() * 2.5; } }
  return { s: steer, g, b: 0, i: use && !r.prevI, r: false };
}

function inputFor(r, dt) {
  const p = r.player;
  if (r.finished || !p) return cpuInput(r, dt, r.finished);
  if (p.kind === 'kb') return kbInput(p.kb);
  if (!p.connected) return cpuInput(r, dt, true);
  const i = { ...p.input };
  if (p.autoGas && !i.b) i.g = 1;
  return i;
}

function rollItem(r) {
  const n = racers.length, back = n > 1 ? r.place / (n - 1) : 0; // 0 = leading
  const x = Math.random();
  if (x < 0.2 + back * 0.5) return 'turbo';
  return x < 0.6 + back * 0.2 ? 'brick' : 'shield';
}
function useItem(r) {
  const it = r.item; r.item = null;
  if (it === 'turbo') { r.boost = 1.6; r.squash = 1; beep(220, 0.35, 'sawtooth', 0.05, 660); }
  if (it === 'shield') { r.shieldT = 8; beep(520, 0.25, 'sine', 0.08, 900); }
  if (it === 'brick') {
    const m = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 3.2), new THREE.MeshStandardMaterial({ color: COLORS.red, roughness: 0.3 }));
    b.position.y = 0.5; b.castShadow = true; m.add(b);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), b.material);
      s.position.set((j - 0.5) * 0.8, 1.09, (i - 1.5) * 0.8); m.add(s);
    }
    const hx = r.x - Math.sin(r.h) * 4, hz = r.z - Math.cos(r.h) * 4;
    m.position.set(hx, 0, hz); m.rotation.y = r.h + 0.4;
    scene.add(m);
    hazards.push({ mesh: m, x: hx, z: hz, owner: r, safe: 0.6 });
    if (hazards.length > 14) scene.remove(hazards.shift().mesh);
    beep(300, 0.1, 'square', 0.06);
  }
}

function hit(r) {
  if (r.shieldT > 0) { r.shieldT = 0; beep(900, 0.15, 'sine', 0.08, 400); return; }
  r.spin = 0.9; r.hitT = 0.9; beep(140, 0.3, 'sawtooth', 0.08, 60);
  if (r.player) send(r.player, { t: 'buzz' });
}

function stepRacer(r, inp, dt) {
  const N = track.N;
  r.boost = Math.max(0, r.boost - dt); r.shieldT = Math.max(0, r.shieldT - dt);
  r.spin = Math.max(0, r.spin - dt); r.squash = Math.max(0, r.squash - dt * 3);
  const n = racers.length;
  const rubber = n > 1 ? 1 + 0.08 * (r.place / (n - 1)) : 1;
  const top = MAXV * r.stats.speed * r.skill * rubber * (r.boost > 0 ? 1.45 : 1);
  if (r.spin > 0) { r.v *= Math.pow(0.15, dt); }
  else {
    if (inp.b > 0.1) r.v -= (r.v > 0 ? BRAKE : ACC * 0.6) * inp.b * dt;
    else if (inp.g > 0.05) r.v += ACC * inp.g * dt * (r.v < top ? 1 : 0);
    else r.v -= Math.sign(r.v) * Math.min(Math.abs(r.v), COAST * dt);
    if (r.boost > 0) r.v = Math.max(r.v, top * 0.95);
    if (r.v > top) r.v -= (r.v - top) * Math.min(1, dt * 2);
    r.v = Math.max(REV, r.v);
    const sp = Math.min(1, Math.abs(r.v) / 7);
    const rate = TURN * r.stats.turn * sp * (1 - 0.3 * Math.min(1, Math.abs(r.v) / MAXV)) * Math.sign(r.v || 1);
    r.h -= inp.s * rate * dt;
  }
  r.roll += ((r.spin > 0 ? 0 : inp.s * Math.min(1, Math.abs(r.v) / MAXV)) - r.roll) * Math.min(1, dt * 8);
  r.x += Math.sin(r.h) * r.v * dt;
  r.z += Math.cos(r.h) * r.v * dt;

  // stay on the track
  const prev = r.idx;
  r.idx = track.nearest(r.x, r.z, r.idx);
  const s = track.S[r.idx];
  const d = (r.x - s.p.x) * s.l.x + (r.z - s.p.z) * s.l.z;
  if (Math.abs(d) > DRIVE_HALF) {
    const push = d - Math.sign(d) * DRIVE_HALF;
    r.x -= s.l.x * push; r.z -= s.l.z * push;
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    const into = Math.abs(fx * s.l.x + fz * s.l.z);
    r.v *= 1 - 0.55 * into * Math.min(1, dt * 30);
    const ty = Math.atan2(s.t.x, s.t.z), fwd = fx * s.t.x + fz * s.t.z;
    if (fwd > 0) r.h += wrapA(ty - r.h) * Math.min(1, dt * 6);
    if (into > 0.5 && Math.abs(r.v) > 12) beep(110, 0.08, 'square', 0.03);
  }
  let dd = r.idx - prev;
  if (dd > N / 2) dd -= N; else if (dd < -N / 2) dd += N;
  r.dist += dd;

  // wrong way
  const fw = Math.sin(r.h) * s.t.x + Math.cos(r.h) * s.t.z;
  r.wrongT = fw < -0.3 && Math.abs(r.v) > 3 ? r.wrongT + dt : 0;

  // reset to the middle of the road
  if (inp.r && !r.prevR) { r.x = s.p.x; r.z = s.p.z; r.h = Math.atan2(s.t.x, s.t.z); r.v = 0; r.spin = 0; }
  r.prevR = inp.r;

  // items
  if (inp.i && !r.prevI && r.item && r.spin === 0) useItem(r);
  r.prevI = inp.i;
  for (const it of track.items) {
    if (it.cool > 0) continue;
    if ((it.pos.x - r.x) ** 2 + (it.pos.z - r.z) ** 2 < 2.8 ** 2) {
      it.cool = 4;
      if (!r.item) { r.item = rollItem(r); r.itemT = 1 + Math.random() * 2; if (!r.cpu) beep(660, 0.15, 'triangle', 0.08, 1320); }
    }
  }
  for (const pd of track.pads) {
    const dx = r.x - pd.pos.x, dz = r.z - pd.pos.z;
    if (Math.abs(dx * pd.t.x + dz * pd.t.z) < 4.5 && Math.abs(dx * pd.l.x + dz * pd.l.z) < 3.3) {
      if (r.boost < 0.5 && !r.cpu) beep(300, 0.25, 'sawtooth', 0.04, 900);
      r.boost = Math.max(r.boost, 1.1); r.squash = 1;
    }
  }
  for (let i = hazards.length - 1; i >= 0; i--) {
    const hz = hazards[i];
    if (hz.owner === r && hz.safe > 0) continue;
    if ((hz.x - r.x) ** 2 + (hz.z - r.z) ** 2 < 2.3 ** 2) { scene.remove(hz.mesh); hazards.splice(i, 1); hit(r); }
  }

  // finish
  if (!r.finished && r.dist >= laps * N) {
    r.finished = true; r.finishTime = raceT; r.finishOrder = ++finishCount;
    if (!r.cpu) { beep(523, 0.15, 'square', 0.07); setTimeout(() => beep(659, 0.15, 'square', 0.07), 160); setTimeout(() => beep(784, 0.35, 'square', 0.07), 320); }
  }
}

function collide() {
  for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
    const a = racers[i], b = racers[j];
    const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
    if (d2 > (CAR_R * 2) ** 2 || d2 === 0) continue;
    const d = Math.sqrt(d2), o = (CAR_R * 2 - d) / 2, nx = dx / d, nz = dz / d;
    a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
    a.v *= 0.985; b.v *= 0.985;
  }
}

function rank() {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.dist - a.dist;
  });
  sorted.forEach((r, i) => { r.place = i; });
}

function step(dt) {
  track.update(dt);
  if (phase === 'countdown') {
    const before = Math.ceil(cd);
    cd -= dt;
    if (Math.ceil(cd) !== before && before <= 3 && before > 0) beep(440, 0.15);
    if (cd <= 0) { phase = 'race'; beep(880, 0.4); }
  } else if (phase === 'race') {
    raceT += dt;
    hazards.forEach((h) => { h.safe -= dt; });
    for (const r of racers) stepRacer(r, inputFor(r, dt), dt);
    collide();
    rank();
    const humans = racers.filter((r) => r.player);
    const allDone = humans.length && humans.every((r) => r.finished);
    if (allDone && (endTimer < 0 || endTimer > 3)) endTimer = 3;          // short pause, then podium
    else if (endTimer < 0 && humans.some((r) => r.finished)) endTimer = 30; // stragglers get 30 s
    if (endTimer >= 0) { endTimer -= dt; if (endTimer <= 0) showResults(); }
  }
}

// ---------- visuals ----------
const tmp = new THREE.Vector3();
function updateVisuals(dt, t) {
  for (const r of racers) {
    const bounce = Math.abs(r.v) > 2 ? Math.abs(Math.sin(t * 18 + r.k)) * 0.06 : 0;
    r.g.position.set(r.x, bounce, r.z);
    r.g.rotation.y = r.h;
    r.pivot.rotation.set(0, r.spin > 0 ? (0.9 - r.spin) * Math.PI * 4.4 : -r.roll * 0.18, r.roll * 0.12);
    const sq = r.squash;
    r.pivot.scale.set(1 + sq * 0.08, 1 - sq * 0.14, 1 + sq * 0.16);
    r.shield.visible = r.shieldT > 0;
    r.shield.material.opacity = r.shieldT > 1.5 || Math.sin(t * 20) > 0 ? 0.28 : 0.08;
    r.flames.visible = r.boost > 0;
    r.flames.scale.setScalar(0.8 + Math.random() * 0.4);
    for (const w of r.wheels) w.rotation.x += r.v * dt / 0.6;
  }
  for (const h of hazards) h.mesh.rotation.y += dt * 0.5;
}

function rects(n) {
  if (n <= 1) return [[0, 0, 1, 1]];
  if (n === 2) return [[0, 0.5, 1, 0.5], [0, 0, 1, 0.5]];
  return [[0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5]];
}

function chase(r, cam, dt, i) {
  const fx = Math.sin(r.h), fz = Math.cos(r.h);
  const want = tmp.set(r.x - fx * 10, 4.6, r.z - fz * 10);
  if (!r.camPos) { r.camPos = want.clone(); r.camLook.set(r.x, 1.2, r.z); }
  const k = 1 - Math.exp(-dt * 7);
  r.camPos.lerp(want, k);
  r.camLook.lerp(tmp.set(r.x + fx * 6, 1.3, r.z + fz * 6), 1 - Math.exp(-dt * 12));
  cam.position.copy(r.camPos);
  cam.lookAt(r.camLook);
  const fov = r.boost > 0 ? 74 : 64;
  if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
  cam.layers.enableAll(); cam.layers.disable(i + 1);
}

function render(dt, t) {
  const W = innerWidth, H = innerHeight;
  renderer.shadowMap.needsUpdate = true;
  if (phase === 'lobby' || phase === 'results') {
    const a = t * 0.06;
    orbitCam.position.set(tcenter.x + Math.cos(a) * 230, 120, tcenter.z + Math.sin(a) * 230);
    orbitCam.lookAt(tcenter);
    orbitCam.aspect = W / H; orbitCam.updateProjectionMatrix();
    renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H);
    renderer.render(scene, orbitCam);
    return;
  }
  const humans = racers.filter((r) => r.player);
  const R = rects(humans.length);
  R.forEach(([x, y, w, h], i) => {
    const vx = x * W, vy = y * H, vw = w * W, vh = h * H;
    renderer.setViewport(vx, vy, vw, vh); renderer.setScissor(vx, vy, vw, vh);
    let cam;
    if (humans[i]) { cam = cams[i]; chase(humans[i], cam, dt, i); }
    else { cam = overCam; }
    cam.aspect = vw / vh; cam.updateProjectionMatrix();
    renderer.render(scene, cam);
    renderer.shadowMap.needsUpdate = false;
  });
  updateHud(humans, R);
}

// ---------- HUD ----------
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)]);
let minimapDots = [];
function buildHud() {
  const humans = racers.filter((r) => r.player);
  $('#hud').innerHTML = humans.map((r, i) => `
    <div class="vp" id="vp${i}">
      <div class="tagline" style="--c:${SLOTS[r.player.slot].hex}">${esc(r.player.name)}</div>
      <div class="place"></div><div class="lap"></div>
      <div class="itembox"></div>
      <div class="msg"></div>
    </div>`).join('');
  // minimap
  const xs = track.S.map((s) => s.p.x), zs = track.S.map((s) => s.p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const sc = 100 / Math.max(maxX - minX, maxZ - minZ);
  const P = (x, z) => [((x - minX) * sc + 4).toFixed(1), ((z - minZ) * sc + 4).toFixed(1)];
  const d = track.S.filter((_, i) => i % 6 === 0).map((s, i) => (i ? 'L' : 'M') + P(s.p.x, s.p.z).join(' ')).join('') + 'Z';
  const vw = ((maxX - minX) * sc + 8).toFixed(0), vh = ((maxZ - minZ) * sc + 8).toFixed(0);
  $('#minimap').innerHTML = `<svg viewBox="0 0 ${vw} ${vh}"><path d="${d}" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#5b6067" stroke-width="4" stroke-linejoin="round"/>${racers.map((r) => `<circle r="${r.cpu ? 2.6 : 3.6}" fill="#${new THREE.Color(r.color).getHexString()}" stroke="#fff" stroke-width="1.2"/>`).join('')}</svg>`;
  minimapDots = [...$('#minimap').querySelectorAll('circle')].map((c, i) => ({ c, r: racers[i], P }));
  $('#minimap').className = humans.length > 1 ? 'center' : '';
  $('#hud').hidden = false; $('#minimap').hidden = false;
}
function updateHud(humans, R) {
  humans.forEach((r, i) => {
    const el = $('#vp' + i);
    if (!el) return;
    const [x, y, w, h] = R[i];
    Object.assign(el.style, { left: x * 100 + '%', top: (1 - y - h) * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' });
    el.querySelector('.place').textContent = ord(r.place + 1);
    el.querySelector('.lap').textContent = r.finished ? 'Finished' : `Lap ${clamp(Math.floor(r.dist / track.N) + 1, 1, laps)}/${laps}`;
    const ib = el.querySelector('.itembox');
    if (ib.dataset.item !== String(r.item)) { ib.dataset.item = String(r.item); ib.innerHTML = r.item ? ITEM_SVG[r.item] : ''; }
    let msg = '';
    if (phase === 'countdown') msg = cd > 3 ? 'Get ready' : String(Math.ceil(cd));
    else if (raceT < 0.8) msg = 'GO!';
    else if (r.finished) msg = ord(r.place + 1) + '!';
    else if (r.wrongT > 1.2) msg = 'Wrong way';
    else if (r.player && r.player.kind === 'phone' && !r.player.connected) msg = 'Phone disconnected';
    const m = el.querySelector('.msg');
    if (m.textContent !== msg) m.textContent = msg;
  });
  for (const d of minimapDots) { const [x, y] = d.P(d.r.x, d.r.z); d.c.setAttribute('cx', x); d.c.setAttribute('cy', y); }
}

// ---------- screens ----------
function show(which) {
  $('#lobby').hidden = which !== 'lobby';
  $('#results').hidden = which !== 'results';
  $('#hud').hidden = which !== 'race';
  $('#minimap').hidden = which !== 'race';
  $('#quit').hidden = which !== 'race';
}

function showResults() {
  phase = 'results';
  rank();
  const sorted = [...racers].sort((a, b) => a.place - b.place);
  const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  $('#podium').innerHTML = sorted.map((r) => {
    const car = garage.get(r.carId);
    return `<li style="--c:#${new THREE.Color(r.color).getHexString()}"><b>${ord(r.place + 1)}</b>
      ${car ? `<img src="${car.thumb}" alt="">` : ''}<span>${esc(r.player ? r.player.name : r.name + ' (CPU)')}</span>
      <em>${r.finished ? fmt(r.finishTime) : 'still racing'}</em></li>`;
  }).join('');
  show('results');
  players.forEach(sendState);
}

function toLobby() {
  clearRace();
  phase = 'lobby';
  show('lobby');
  renderLobby();
  players.forEach(sendState);
}

function renderLobby() {
  const cards = [0, 1, 2, 3].map((slot) => {
    const p = players.find((x) => x.slot === slot);
    if (!p) return `<div class="slot empty"><span>Player ${slot + 1}</span><small>Scan the code to join</small></div>`;
    const car = garage.get(p.carId) || garage.cars[0];
    const how = p.kind === 'kb' ? KB[p.kb].name : (p.connected ? 'Phone' : 'Phone (reconnecting…)');
    return `<div class="slot" style="--c:${SLOTS[slot].hex}">
      <button class="x" data-rm="${slot}" aria-label="Remove player">×</button>
      <strong>${esc(p.name)}</strong><small>${esc(how)}</small>
      <button class="carpick" data-car="${slot}" title="Change car"><img src="${car.thumb}" alt=""><span>${esc(car.name)}</span></button>
    </div>`;
  }).join('');
  $('#slots').innerHTML = cards;
  $('#start').disabled = !players.length;
  $('#addKb').disabled = players.filter((p) => p.kind === 'kb').length >= 2 || freeSlot() < 0;
}

function renderGarage() {
  $('#carGrid').innerHTML = garage.cars.map((c) => `
    <div class="car">
      <img src="${c.thumb}" alt="">
      ${c.builtin ? `<strong>${esc(c.name)}</strong>` : `<input value="${esc(c.name)}" data-rename="${c.id}" aria-label="Car name">`}
      <div class="bars"><span>Speed</span><i style="--v:${((c.stats.speed - 0.9) / 0.2) * 100}%"></i><span>Turning</span><i style="--v:${((c.stats.turn - 0.9) / 0.2) * 100}%"></i></div>
      ${c.builtin ? '<small>Built-in</small>' : `<div class="row"><button data-turn="${c.id}" data-d="1">Turn left</button><button data-turn="${c.id}" data-d="-1">Turn right</button><button data-del="${c.id}" class="del">Delete</button></div>
      <small>${Math.round(c.tris / 1000)}k triangles${c.tris > 300000 ? ' · heavy, may slow the game' : ''}</small>`}
    </div>`).join('');
}

// ---------- lobby events ----------
$('#slots').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-rm]'), cp = e.target.closest('[data-car]');
  if (rm) { const p = players.find((x) => x.slot === +rm.dataset.rm); if (p) removePlayer(p); }
  if (cp) {
    const p = players.find((x) => x.slot === +cp.dataset.car);
    if (!p) return;
    const i = garage.cars.findIndex((c) => c.id === p.carId);
    p.carId = garage.cars[(i + 1) % garage.cars.length].id;
    renderLobby(); sendState(p);
  }
});
$('#addKb').onclick = () => {
  const used = players.filter((p) => p.kind === 'kb').map((p) => p.kb);
  const kb = used.includes(0) ? 1 : 0;
  addPlayer({ kind: 'kb', kb, name: kb ? 'Arrows' : 'WASD' });
};
$('#laps').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  laps = +b.dataset.l;
  $('#laps').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
});
$('#cpu').onchange = (e) => { cpuOn = e.target.checked; };
$('#start').onclick = () => { beep(1, 0.01, 'sine', 0.0001); startRace(); };
$('#again').onclick = () => startRace();
$('#back').onclick = () => toLobby();
$('#quit').onclick = () => toLobby();
$('#openGarage').onclick = () => { renderGarage(); $('#garage').showModal(); };
$('#closeGarage').onclick = () => $('#garage').close();
$('#carGrid').addEventListener('click', (e) => {
  const t = e.target.closest('[data-turn]'), d = e.target.closest('[data-del]');
  if (t) garage.turn(t.dataset.turn, +t.dataset.d);
  if (d && d.dataset.confirm) garage.remove(d.dataset.del);
  else if (d) { d.dataset.confirm = '1'; d.textContent = 'Really delete?'; }
});
$('#carGrid').addEventListener('change', (e) => { const i = e.target.closest('[data-rename]'); if (i) garage.rename(i.dataset.rename, i.value); });
async function addFiles(files) {
  for (const f of files) {
    if (!/\.(glb|gltf)$/i.test(f.name)) { toast('Use a .glb file (in Scaniverse: Share › Export › GLB)'); continue; }
    toast(`Building ${f.name}…`);
    try { await garage.addFromBuffer(await f.arrayBuffer(), f.name.replace(/\.(glb|gltf)$/i, '')); toast('Added to the garage'); }
    catch (e) { console.error(e); toast('Could not read that file. Export as GLB and try again.'); }
  }
}
$('#file').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drag'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drag'); });
addEventListener('drop', (e) => {
  e.preventDefault(); document.body.classList.remove('drag');
  if (phase !== 'lobby') return;
  addFiles(e.dataTransfer.files);
  if (!$('#garage').open) { renderGarage(); $('#garage').showModal(); }
});
$('#fs').onclick = () => { document.documentElement.requestFullscreen?.().catch(() => {}); };

let toastT;
function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }

addEventListener('resize', () => renderer.setSize(innerWidth, innerHeight));

// ---------- loop ----------
let last = performance.now(), acc = 0, T = 0;
const FIXED = 1 / 60;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt; T += dt;
  let n = 0;
  while (acc >= FIXED && n++ < 6) { step(FIXED); acc -= FIXED; }
  updateVisuals(dt, T);
  render(dt, T);
  requestAnimationFrame(frame);
}

// expose for automated tests
window.__br = { get phase() { return phase; }, get racers() { return racers; }, players, garage, track, startRace, toLobby };

(async () => {
  await garage.init();
  $('#loading').hidden = true;
  show('lobby');
  renderLobby();
  startHosting();
  requestAnimationFrame(frame);
})();
}
