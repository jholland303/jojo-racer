import * as THREE from 'three';
import { hostRoom, newCode, isLocal, VERSION, scanKind, scanError } from './net.js';
import { SCAN_ON } from './config.js';
import { buildTrack, ROAD_W, CURB } from './track.js';
import { MAPS, getMap } from './maps.js';
import { Garage, CAR_LEN, renderThumb, recipeThumb, MAX_CUSTOM, FULL_MSG } from './cars.js';
import { runPack, localPack } from './packs.js';
import { cloud, initCloud } from './cloud.js';
import { looksLikeRecipe } from './recipe.js';
import { RIDERS, makeRider, makeTrophy } from './riders.js';
import { carOpen, riderOpen, award, progress } from './unlocks.js';
import { POINTS, addPoints, board, resetScores } from './scores.js';
import { COLORS, brick, canvasTexture, skyTexture } from './bricks.js';
import { sfx, music, setMusic, musicIsOn, unlockAudio } from './sfx.js';

{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

const SLOTS = [
  { name: 'Red', hex: '#e4002b', n: 0xe4002b },
  { name: 'Blue', hex: '#1f6fd1', n: 0x1f6fd1 },
  { name: 'Yellow', hex: '#f5cd2f', n: COLORS.yellow },
  { name: 'Green', hex: '#00a843', n: 0x00a843 },
];
const ITEM_SVG = {
  turbo: '<svg viewBox="0 0 40 40"><path d="M6 30 20 16 34 30v-8L20 8 6 22z" fill="#fe8a18"/><path d="M6 38 20 24l14 14v-6L20 18 6 32z" fill="#f5cd2f"/></svg>',
  brick: '<svg viewBox="0 0 40 40"><rect x="4" y="16" width="32" height="18" rx="2" fill="#d01012"/><rect x="8" y="10" width="9" height="7" rx="2" fill="#d01012"/><rect x="23" y="10" width="9" height="7" rx="2" fill="#d01012"/></svg>',
  shield: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#36aebf" opacity=".5" stroke="#0055bf" stroke-width="3"/></svg>',
  rocket: '<svg viewBox="0 0 40 40"><path d="M20 3c6 5 8 12 8 20H12c0-8 2-15 8-20z" fill="#e4002b"/><circle cx="20" cy="14" r="3.5" fill="#fff"/><path d="M12 22l-6 9h8zM28 22l6 9h-8z" fill="#f5cd2f"/><path d="M15 25h10l-5 12z" fill="#fe8a18"/></svg>',
  star: '<svg viewBox="0 0 40 40"><path d="M20 3l5 11 12 1.5-9 8 2.5 12L20 30l-10.5 5.5L12 23.5l-9-8L15 14z" fill="#f5cd2f" stroke="#fe8a18" stroke-width="2"/><circle cx="16.5" cy="19" r="1.8" fill="#111"/><circle cx="23.5" cy="19" r="1.8" fill="#111"/></svg>',
};
const ROLL_ORDER = ['turbo', 'rocket', 'brick', 'star', 'shield'];
const KB = [
  { name: 'Keys W A S D', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', item: 'Space', reset: 'KeyR' },
  { name: 'Arrow keys', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', item: 'Enter', reset: 'Backspace' },
];

// physics tuning
const ROLL = 1.2; // item roulette time
const MAXV = 36, ACC = 24, BRAKE = 42, REV = -11, COAST = 7, TURN = 1.9, CAR_R = 1.9, G = 32;
const DRIVE_HALF = ROAD_W / 2 + CURB - 1.3;
const ROCKET_V = 64;
const RIDER_SCALE = 0.72;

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
const hemi = new THREE.HemisphereLight(0xdff2ff, 0x3a6b35, 1.3);
const sun = new THREE.DirectionalLight(0xfff4dd, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
scene.add(hemi, sun, sun.target);
const uwFog = new THREE.Fog(0x0b5f8f, 4, 95), uwBg = new THREE.Color(0x0d6d9e);
let airFog = null, airBg = null;

const orbitCam = new THREE.PerspectiveCamera(50, 1, 0.5, 1600);
const cams = [0, 1, 2, 3].map(() => new THREE.PerspectiveCamera(64, 1, 0.3, 900));
const overCam = new THREE.PerspectiveCamera(50, 1, 1, 1600);
const podCam = new THREE.PerspectiveCamera(45, 1, 0.3, 900);
let track = null, mapId = getMap(store.get('jr-map')).id, tcenter = new THREE.Vector3(), ext = 200;

function loadMap(id) {
  const def = getMap(id);
  mapId = def.id; store.set('jr-map', mapId);
  clearRace(); clearPodium();
  if (track) track.dispose();
  track = buildTrack(scene, def);
  const th = def.theme, b = track.bounds;
  tcenter.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 50;
  if (scene.background && scene.background.isTexture) scene.background.dispose();
  airBg = scene.background = skyTexture(th.sky);
  airFog = scene.fog = new THREE.Fog(th.fog[0], th.fog[1], th.fog[2]);
  hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
  sun.color.set(th.sun[0]); sun.intensity = th.sun[1];
  const dir = new THREE.Vector3(...th.sun[2]).normalize();
  sun.position.copy(tcenter).addScaledVector(dir, 320);
  sun.target.position.copy(tcenter);
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 10, far: 760 });
  sun.shadow.camera.updateProjectionMatrix();
  overCam.position.copy(tcenter).add(new THREE.Vector3(0, ext * 1.5, ext * 0.55));
  overCam.lookAt(tcenter);
  renderer.shadowMap.needsUpdate = true;
  renderMaps();
  players.forEach(sendState);
}

const garage = new Garage();

// ---------- effects: brick bits and item pop-ups ----------
const fx = [];
const bitGeo = new THREE.BoxGeometry(0.55, 0.35, 0.55), bitMats = {};
function burst(x, y, z, colors, n = 12) {
  for (let k = 0; k < n; k++) {
    const c = colors[k % colors.length];
    const m = new THREE.Mesh(bitGeo, bitMats[c] || (bitMats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 })));
    const a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 8;
    m.position.set(x, y, z); scene.add(m);
    fx.push({ m, vx: Math.cos(a) * sp, vy: 8 + Math.random() * 9, vz: Math.sin(a) * sp, life: 0.9 + Math.random() * 0.4, spin: (Math.random() - 0.5) * 20 });
  }
}
const itemTex = {};
for (const [k, svg] of Object.entries(ITEM_SVG)) {
  const img = new Image();
  img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 128; c.getContext('2d').drawImage(img, 4, 4, 120, 120); itemTex[k] = new THREE.CanvasTexture(c); itemTex[k].colorSpace = THREE.SRGBColorSpace; };
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '));
}
// the item you got floats up over your kart in a bubble, then shrinks into the item box
function itemPop(r) {
  const tex = itemTex[r.item]; if (!tex) return;
  const g = new THREE.Group();
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
  bub.material.map = ringTex(); g.add(bub);
  const ic = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); ic.scale.setScalar(0.8); g.add(ic);
  g.renderOrder = 10; scene.add(g);
  fx.push({ pop: g, r, t: 0, life: 1.1 });
}
let _ring;
function ringTex() {
  if (_ring) return _ring;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 20, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.8, 'rgba(255,240,170,.9)'); gr.addColorStop(1, 'rgba(255,200,40,0)');
  x.fillStyle = gr; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
  x.strokeStyle = '#f5cd2f'; x.lineWidth = 6; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; x.beginPath(); x.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); x.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); x.stroke(); }
  _ring = new THREE.CanvasTexture(c); _ring.colorSpace = THREE.SRGBColorSpace; return _ring;
}
function stepFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    if (f.pop) {
      f.t += dt; const k = f.t / f.life;
      const s = k < 0.25 ? 4.5 * Math.sin(k / 0.25 * Math.PI / 2) * (1 + 0.25 * Math.sin(k * 40)) : 4.5 * (1 - Math.max(0, (k - 0.7) / 0.3));
      f.pop.scale.setScalar(Math.max(0.01, s));
      f.pop.position.set(f.r.x, f.r.y + 4.2 + k * 1.5, f.r.z);
      f.pop.children[0].material.rotation += dt * 2;
      if (f.t >= f.life) { scene.remove(f.pop); fx.splice(i, 1); }
      continue;
    }
    f.life -= dt; f.vy -= G * dt;
    f.m.position.x += f.vx * dt; f.m.position.y += f.vy * dt; f.m.position.z += f.vz * dt;
    f.m.rotation.x += f.spin * dt; f.m.rotation.z += f.spin * 0.7 * dt;
    if (f.life <= 0) { scene.remove(f.m); fx.splice(i, 1); }
  }
}
function clearFx() { for (const f of fx) scene.remove(f.pop || f.m); fx.length = 0; }

// ---------- players ----------
const players = []; // humans
let laps = 3, cpuOn = true, phase = 'lobby', code = '', joinUrl = '';
let racers = [], hazards = [], rockets = [], raceT = 0, cd = 0, finishCount = 0, endTimer = -1;
let riderThumbs = {};

function freeSlot() { for (let i = 0; i < 4; i++) if (!players.some((p) => p.slot === i)) return i; return -1; }
const openCars = () => garage.cars.filter(carOpen);
const openRiders = () => RIDERS.filter(riderOpen);
function freeRider() { const used = new Set(players.map((p) => p.riderId)), o = openRiders(); return (o.find((r) => !used.has(r.id)) || o[0]).id; }
// after progress changes: anyone holding something that is locked now gets an open one
function fixPicks() {
  for (const p of players) {
    if (!carOpen(garage.get(p.carId))) p.carId = openCars()[p.slot % openCars().length].id;
    if (!riderOpen(RIDERS.find((r) => r.id === p.riderId))) { p.riderId = null; p.riderId = freeRider(); }
  }
}
function addPlayer(fields) {
  const slot = freeSlot();
  if (slot < 0) return null;
  const p = { slot, lobbyReady: fields.kind === 'kb', input: { s: 0, g: 0, b: 0, i: false, r: false }, carId: openCars()[slot % openCars().length].id, riderId: freeRider(), connected: true, ...fields };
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
const carList = () => garage.list().map((c) => (carOpen(garage.get(c.id)) ? c : { ...c, locked: true }));
const riderList = () => RIDERS.map((r) => ({ id: r.id, name: r.name, blurb: r.blurb, thumb: riderThumbs[r.id], locked: !riderOpen(r) }));

function onConn(conn) {
  let p = null, up = null;
  conn.onData((m) => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      if (m.v && m.v !== VERSION) conn.send({ t: 'reload', v: VERSION }); // older phone page: ask it to refresh once
      const clientId = String(m.clientId || '').slice(0, 40);
      const name = String(m.name || 'Racer').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Racer';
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
      send(p, { t: 'riders', riders: riderList() });
      sendState(p);
      renderLobby();
      return;
    }
    if (!p) return;
    switch (m.t) {
      case 'input':
        p.input = { s: clamp(+m.s || 0, -1, 1), g: clamp(+m.g || 0, 0, 1), b: clamp(+m.b || 0, 0, 1), i: !!m.i, r: !!m.r };
        if (m.i) p.tapI = true; // a tap shorter than a frame still counts
        break;
      case 'pick':
        if (phase === 'lobby' && carOpen(garage.get(m.carId))) { p.carId = m.carId; renderLobby(); sendState(p); }
        break;
      case 'lready':
        if (phase === 'lobby') { p.lobbyReady = !!m.on; renderLobby(); sendState(p); }
        break;
      case 'ready':
        p.readyTap = true; // the GO button on the grid
        break;
      case 'rider':
        if (phase === 'lobby' && riderOpen(RIDERS.find((r) => r.id === m.riderId))) { p.riderId = m.riderId; renderLobby(); sendState(p); }
        break;
      case 'recipe': {
        // a car code from Claude/ChatGPT, pasted or picked as a file on the phone
        if (phase !== 'lobby') break;
        addRecipeFor(p, String(m.text || '').slice(0, 200000));
        break;
      }
      case 'aichat': if (phase === 'lobby') aiTurn(p, m); break;
      case 'aiadd': if (phase === 'lobby' && p.ai && p.ai.car) addRecipeFor(p, JSON.stringify(p.ai.car), true); break;
      case 'aireset': p.ai = null; break;
      case 'car': {
        // the phone's preview after an upload: turn it, brick version, clean-up on/off (own scanned car only)
        const c = garage.get(m.carId);
        if (phase !== 'lobby' || !c || c.builtin || p.carId !== c.id) break;
        const done = () => send(p, { t: 'car-ok', carId: c.id, recipe: !!c.recipe, cleaned: !!c.cleaned, mode: c.rec.mode || 'scan', hover: !!c.obj.userData.hover, saved: garage.saving });
        if (m.op === 'turn') garage.turn(c.id, m.v > 0 ? 1 : -1).then(done);
        else if (m.op === 'mode') garage.setMode(c.id, m.v).then(done);
        else if (m.op === 'clean') garage.setClean(c.id, !!m.v).then(done);
        else if (m.op === 'name') garage.rename(c.id, String(m.v || '')).then(done);
        break;
      }
      case 'up-start':
        if (garage.full) { send(p, { t: 'up-err', msg: FULL_MSG }); up = null; break; }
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
          const kind = scanKind(all.buffer);
          if (kind !== 'glb') {
            // a car code file picked in the scan guide still works
            const text = new TextDecoder().decode(all.slice(0, 300000));
            if (looksLikeRecipe(text)) {
              garage.addRecipe(text).then((car) => {
                p.carId = car.id;
                send(p, { t: 'up-done', carId: car.id, recipe: true, saved: garage.saving });
                renderLobby(); sendState(p); toast(`${car.name} is in the garage`);
              }).catch((e) => send(p, { t: 'up-err', msg: e.message }));
              break;
            }
            send(p, { t: 'up-err', msg: scanError(kind, u.name) }); break;
          }
          toast(`Building ${u.name}…`);
          garage.addFromBuffer(all.buffer, u.name).then((car) => {
            p.carId = car.id;
            send(p, { t: 'up-done', carId: car.id, cleaned: !!car.cleaned, floor: !!(car.cleanInfo && car.cleanInfo.floor), hover: !!car.obj.userData.hover, saved: garage.saving });
            renderLobby(); sendState(p);
            toast(`${u.name} is in the garage`);
          }).catch((e) => {
            console.error(e);
            send(p, { t: 'up-err', msg: e.message === FULL_MSG ? FULL_MSG : 'Could not read that file. Export the scan as GLB and try again.' });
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

function addRecipeFor(p, text, fromAi) {
  garage.addRecipe(text).then((car) => {
    p.carId = car.id;
    if (fromAi) p.ai = null;
    send(p, { t: 'up-done', carId: car.id, recipe: true, saved: garage.saving });
    renderLobby(); sendState(p);
    toast(`${car.name} is in the garage`);
  }).catch((e) => { send(p, { t: fromAi ? 'ai-reply' : 'recipe-err', msg: e.message || 'That car code did not work. Copy it again.', err: fromAi ? e.message : undefined }); });
}

// ---------- AI car designer: phones chat, this computer asks the family's AI (Supabase function car-chat) ----------
const aiOn = () => cloud.enabled && cloud.member;
const SHOTS = [
  'Photo 1 of 3: the FRONT of my real brick car.',
  'Photo 2 of 3: the SIDE of the same car. Use it for the length, the height, the wheels and the shape of the roof.',
  'Photo 3 of 3: the same car from ABOVE. Use it for the width and where the colours go. Now copy this car as closely as you can from the 3 photos: shape, colours, wheels and special bits. Photo 1 shows which end is the front. Build it now and do not ask questions first.',
];
async function aiTurn(p, m) {
  if (!aiOn()) { send(p, { t: 'ai-reply', err: 'The AI designer needs a family login on the big screen.' }); return; }
  const ai = p.ai = p.ai || { msgs: [], car: null, busy: false };
  if (ai.busy) return;
  const text = String(m.text || '').trim().slice(0, 600);
  const photo = (x) => (typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 1.5e6 ? x : null);
  const image = photo(m.image), start = ai.msgs.length;
  if (Array.isArray(m.images)) {   // "copy my real car": front, side and top photos of one car
    const shots = m.images.slice(0, 3).map(photo);
    if (shots.length < 3 || shots.includes(null)) { send(p, { t: 'ai-reply', err: 'I need all 3 photos: front, side and top. Try again.' }); return; }
    ai.car = null;
    ai.msgs = SHOTS.map((s, i) => ({ role: 'user', text: s, image: shots[i] }));
  } else {
    if (!text && !image) return;
    ai.msgs.push({ role: 'user', text, image });
  }
  ai.busy = true;
  try {
    for (let tries = 0; tries < 2; tries++) {
      // only the newest four photos travel each time, to keep requests small
      let imgs = 0;
      const msgs = ai.msgs.slice(-24).reverse().map((x) => (x.image && ++imgs > 4 ? { ...x, image: null } : x)).reverse();
      const r = await cloud.aiChat({ messages: msgs, car: ai.car });
      let img = null, bad = null;
      if (r.car) {
        try { img = recipeThumb(JSON.stringify(r.car)); } catch (e) { bad = e.message; }
      }
      if (bad && tries === 0) { ai.msgs.push({ role: 'assistant', text: r.say || '' }, { role: 'user', text: `(Game: that car code did not build: ${bad} Fix it and send the whole car again.)` }); continue; }
      if (r.car && !bad) ai.car = r.car;
      ai.msgs.push({ role: 'assistant', text: r.say || '' });
      send(p, { t: 'ai-reply', say: r.say || '', img, name: ai.car && ai.car.name, hasCar: !!ai.car, done: !!r.done });
      break;
    }
  } catch (e) {
    ai.msgs.length = Array.isArray(m.images) ? 0 : start;
    send(p, { t: 'ai-reply', err: e.message || 'The AI designer is not answering. Try again.' });
  } finally { ai.busy = false; }
}

function sendState(p) {
  if (!track) return;
  const r = racers.find((x) => x.player === p);
  send(p, {
    t: 'state', phase, laps, carId: p.carId, riderId: p.riderId, map: track.name,
    place: r ? r.place + 1 : 0, n: racers.length,
    lap: r ? clamp(Math.floor(r.dist / track.N) + 1, 1, laps) : 0,
    item: r && !(r.rollT > 0) ? r.item : null, roll: r ? r.rollT > 0 : false, cd: phase === 'countdown' ? Math.ceil(cd) : 0, ready: r ? !!r.ready : false, fin: r ? r.finished : false,
    star: r ? r.starT > 0 : false, lready: !!p.lobbyReady, ai: aiOn(),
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
const tapped = new Set(); // key presses shorter than one physics step still count
addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT') tapped.add(e.code); });
function kbInput(k) {
  const m = KB[k];
  return { s: (keys.has(m.right) ? 1 : 0) - (keys.has(m.left) ? 1 : 0), g: keys.has(m.up) ? 1 : 0, b: keys.has(m.down) ? 1 : 0, i: keys.has(m.item) || tapped.has(m.item), r: keys.has(m.reset) };
}

// ---------- race setup ----------
function makeRacer(k, { player, carId, riderId, color, name, cpu }) {
  const car = garage.get(carId) || garage.cars[0];
  const g = new THREE.Group();
  const model = car.obj.clone(true);
  const pivot = new THREE.Group(); pivot.add(model); g.add(pivot);
  const fig = makeRider(riderId, 'seated');
  fig.scale.multiplyScalar(RIDER_SCALE);
  const seat = car.seat || { y: 1.6, z: -0.4 };
  fig.position.set(seat.x || 0, seat.y - 1.0, seat.z);
  pivot.add(fig);
  // own materials so a star can make this car see-through
  const mats = [];
  pivot.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    for (const m of [].concat(o.material)) { m.userData.op = m.opacity; m.userData.tr = m.transparent; mats.push(m); }
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.5, 3.0, 36), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: cpu ? 0.35 : 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.09; g.add(ring);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(3.1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x36aebf, transparent: true, opacity: 0.28, emissive: 0x0b4a60, depthWrite: false }));
  shield.position.y = 1.3; g.add(shield);
  const aura = new THREE.Mesh(new THREE.SphereGeometry(3.3, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
  aura.position.y = 1.3; g.add(aura);
  const flames = new THREE.Group();
  for (const x of [-0.7, 0.7]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10), new THREE.MeshBasicMaterial({ color: 0xffa21a }));
    f.rotation.x = -Math.PI / 2; f.position.set(x, 0.9, -CAR_LEN / 2 - 0.7); flames.add(f);
  }
  g.add(flames);
  if (!cpu) {
    const tag = makeTag(name, color);
    tag.position.y = 5.6; tag.layers.set(k + 1); g.add(tag);
  }
  const wheels = [];
  const flashers = [];
  model.traverse((o) => { if (o.userData.wheel) wheels.push(o); if (o.userData.flash !== undefined) flashers.push(o); });
  const hoverModel = car.obj.userData.hover ? model : null;
  scene.add(g);
  const gs = track.gridSlot(k);
  return {
    k, player, cpu, name, color, carId: car.id, riderId, g, pivot, fig, mats, shield, aura, flames, wheels, flashers, hoverModel, stats: car.stats || { speed: 1, turn: 1 },
    x: gs.pos.x, z: gs.pos.z, y: track.gy[gs.i], vy: 0, air: false, h: gs.yaw, md: gs.yaw, v: 0, idx: gs.i, dist: gs.i - track.N, place: k,
    item: null, boost: 0, spin: 0, shieldT: 0, starT: 0, warnT: 0, wrongT: 0, fallT: 0, finished: false, finishTime: 0, finishOrder: 0,
    prevI: false, prevR: false, lane: (Math.random() * 2 - 1) * 5, laneT: 0, itemT: 1 + Math.random() * 2,
    skill: cpu ? 0.9 + Math.random() * 0.06 : 1, squash: 0, camPos: null, camLook: new THREE.Vector3(), roll: 0, hitT: 0, spin0: 1, ghost: false, ghostT: 0,
  };
}
function makeTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.beginPath(); x.roundRect(4, 8, 248, 48, 24); x.fill();
  x.fillStyle = '#fff'; x.font = '36px "Bangers", "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(name, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(5, 1.25, 1);
  return s;
}

function clearRace() {
  racers.forEach((r) => scene.remove(r.g));
  hazards.forEach((h) => scene.remove(h.mesh));
  rockets.forEach((h) => scene.remove(h.mesh));
  racers = []; hazards = []; rockets = [];
  clearFx();
}
function notReady() { return players.filter((p) => p.kind === 'phone' && !p.lobbyReady); }
function startRace() {
  if (!players.length) return;
  players.forEach((p) => { p.readyTap = false; });
  $('#waitMsg').hidden = true;
  clearRace(); clearPodium();
  let k = 0;
  for (const p of players) racers.push(makeRacer(k++, { player: p, carId: p.carId, riderId: p.riderId, color: SLOTS[p.slot].n, name: p.name }));
  if (cpuOn) {
    const used = new Set(players.map((p) => p.carId));
    const pool = openCars().filter((c) => c.builtin && !used.has(c.id));
    const usedR = new Set(players.map((p) => p.riderId));
    const rpool = openRiders().filter((r) => !usedR.has(r.id));
    while (racers.length < 4 && pool.length) {
      const c = pool.shift(), rd = rpool.shift() || openRiders()[racers.length % openRiders().length];
      racers.push(makeRacer(k++, { carId: c.id, riderId: rd.id, color: 0x888888, name: rd.name, cpu: true }));
    }
  }
  racers.forEach((r, i) => { r.place = i; });
  track.items.forEach((it) => { it.cool = 0; });
  raceT = 0; finishCount = 0; endTimer = -1; cd = 3.5; phase = 'ready';
  racers.forEach((r) => { r.ready = !r.player; r.prevI = true; });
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
  if (track.zone[r.idx] === 'ice' && bend > 0.4 && r.v > 22) g = 0;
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
  const i = { ...p.input, i: p.input.i || !!p.tapI };
  if (p.autoGas && !i.b) i.g = 1;
  return i;
}

// Item odds. Rocket is 40% for everyone. Last place can also get a star.
function rollItem(r) {
  const n = racers.length, b = n > 1 ? r.place / (n - 1) : 0; // 0 = leading, 1 = last
  if (n > 1 && r.place === n - 1 && Math.random() < 0.3) return 'star';
  if (Math.random() < 0.4) return 'rocket';
  const x = Math.random(), turbo = 0.2 + 0.4 * b, brk = 0.45 - 0.25 * b;
  if (x < turbo) return 'turbo';
  return x < turbo + brk ? 'brick' : 'shield';
}

function brickMesh() {
  const m = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 3.2), new THREE.MeshStandardMaterial({ color: COLORS.red, roughness: 0.3 }));
  b.position.y = 0.5; b.castShadow = true; m.add(b);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), b.material);
    s.position.set((j - 0.5) * 0.8, 1.09, (i - 1.5) * 0.8); m.add(s);
  }
  return m;
}
function rocketMesh() {
  const m = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xe4002b, roughness: 0.3, emissive: 0x400000 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 12), red); body.rotation.x = Math.PI / 2; m.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1, 12), new THREE.MeshStandardMaterial({ color: 0xffffff })); nose.rotation.x = Math.PI / 2; nose.position.z = 1.7; m.add(nose);
  for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: 0xf5cd2f })); const p = new THREE.Group(); p.rotation.z = k * Math.PI / 2; f.position.set(0, 0.6, -0.9); p.add(f); m.add(p); }
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 10), new THREE.MeshBasicMaterial({ color: 0xffa21a })); fl.rotation.x = -Math.PI / 2; fl.position.z = -2; m.add(fl);
  m.userData.flame = fl;
  return m;
}

function useItem(r) {
  const it = r.item; r.item = null;
  if (it === 'turbo') { r.boost = 1.6; r.squash = 1; sfx.turbo(); }
  if (it === 'shield') { r.shieldT = 8; sfx.shield(); }
  if (it === 'star') { r.starT = 7; r.boost = Math.max(r.boost, 0.6); sfx.star(); }
  if (it === 'brick') {
    const m = brickMesh();
    const hx = r.x - Math.sin(r.h) * 4, hz = r.z - Math.cos(r.h) * 4;
    m.position.set(hx, track.gy[r.idx], hz); m.rotation.y = r.h + 0.4;
    scene.add(m);
    hazards.push({ mesh: m, x: hx, y: track.gy[r.idx], z: hz, owner: r, safe: 0.6 });
    if (hazards.length > 14) scene.remove(hazards.shift().mesh);
    sfx.brick();
  }
  if (it === 'rocket') fireRocket(r);
}

// Homing rocket: chases the racer one place ahead along the track. From first place it flies ahead.
function fireRocket(r) {
  const target = racers.find((o) => o.place === r.place - 1 && !o.finished) || null;
  const m = rocketMesh();
  scene.add(m);
  rockets.push({ mesh: m, owner: r, target, prog: r.idx + 3, lat: (r.x - track.S[r.idx].p.x) * track.S[r.idx].l.x + (r.z - track.S[r.idx].p.z) * track.S[r.idx].l.z, x: r.x, y: r.y + 1.2, z: r.z, t: 0, homing: false });
  if (target) { target.warnT = 4; if (target.player) send(target.player, { t: 'warn' }); }
  sfx.rocket();
}
function stepRockets(dt) {
  const N = track.N;
  for (let i = rockets.length - 1; i >= 0; i--) {
    const rk = rockets[i];
    rk.t += dt;
    const tg = rk.target && !rk.target.finished ? rk.target : null;
    let nx, nz, ny;
    if (tg && (rk.homing || (tg.x - rk.x) ** 2 + (tg.z - rk.z) ** 2 < 22 ** 2)) {
      rk.homing = true;
      const dx = tg.x - rk.x, dz = tg.z - rk.z, d = Math.hypot(dx, dz) || 1;
      const sp = Math.max(ROCKET_V, Math.abs(tg.v) + 14);
      nx = rk.x + (dx / d) * sp * dt; nz = rk.z + (dz / d) * sp * dt;
      ny = rk.y + (tg.y + 1.1 - rk.y) * Math.min(1, dt * 6);
    } else {
      rk.prog += ROCKET_V * dt;
      rk.lat *= 1 - Math.min(1, dt * 2);
      const a = Math.floor(rk.prog), f = rk.prog - a;
      const s0 = track.S[((a % N) + N) % N], s1 = track.S[(((a + 1) % N) + N) % N];
      nx = s0.p.x + (s1.p.x - s0.p.x) * f + s0.l.x * rk.lat;
      nz = s0.p.z + (s1.p.z - s0.p.z) * f + s0.l.z * rk.lat;
      ny = track.gy[s0.i] + (track.gy[s1.i] - track.gy[s0.i]) * f + 1.2;
    }
    rk.mesh.position.set(nx, ny, nz);
    rk.mesh.rotation.y = Math.atan2(nx - rk.x, nz - rk.z);
    rk.mesh.userData.flame.scale.setScalar(0.7 + Math.random() * 0.6);
    rk.x = nx; rk.y = ny; rk.z = nz;
    let done = rk.t > 9;
    for (const o of racers) {
      if (o === rk.owner && rk.t < 1.5) continue;
      if ((o.x - rk.x) ** 2 + (o.z - rk.z) ** 2 < 2.7 ** 2 && Math.abs(o.y + 1 - rk.y) < 3) { hit(o, true); sfx.boom(); burst(rk.x, rk.y, rk.z, [0xff7a00, 0xf5cd2f, 0xe4002b], 18); done = true; break; }
    }
    if (done) { scene.remove(rk.mesh); rockets.splice(i, 1); if (rk.target) rk.target.warnT = 0; }
  }
}

function hit(r, big) {
  if (r.starT > 0 || r.hitT > 0) return;
  if (r.shieldT > 0) { r.shieldT = 0; sfx.shieldPop(); return; }
  r.spin = r.spin0 = big ? 1.2 : 0.9; r.hitT = r.spin;
  if (big && !r.air) { r.vy = 9; r.air = true; }
  sfx.hit();
  if (r.player) send(r.player, { t: 'buzz' });
}

function respawn(r) {
  const i = track.solidAfter(r.idx), s = track.S[i];
  r.idx = i; r.x = s.p.x; r.z = s.p.z; r.y = track.gy[i]; r.vy = 0; r.air = false;
  r.h = r.md = Math.atan2(s.t.x, s.t.z); r.v = Math.min(r.v, 14); r.spin = 0; r.fallT = 0;
  r.ghostT = 1.5;
  if (r.player) send(r.player, { t: 'buzz' });
}

function stepRacer(r, inp, dt) {
  const N = track.N;
  r.boost = Math.max(0, r.boost - dt); r.shieldT = Math.max(0, r.shieldT - dt); r.starT = Math.max(0, r.starT - dt);
  r.spin = Math.max(0, r.spin - dt); r.squash = Math.max(0, r.squash - dt * 3); r.hitT = Math.max(0, r.hitT - dt);
  r.warnT = Math.max(0, r.warnT - dt); r.ghostT = Math.max(0, (r.ghostT || 0) - dt);
  const n = racers.length;
  const rubber = n > 1 ? 1 + 0.08 * (r.place / (n - 1)) : 1;
  const zone = track.zone[r.idx];
  let top = MAXV * r.stats.speed * r.skill * rubber * (r.boost > 0 ? 1.45 : 1) * (r.starT > 0 ? 1.3 : 1);
  if (zone === 'water' && !r.air) top *= 0.6;
  if (r.spin > 0) { r.v *= Math.pow(0.15, dt); }
  else {
    const grip = r.air ? 0.35 : 1;
    if (inp.b > 0.1) r.v -= (r.v > 0 ? BRAKE : ACC * 0.6) * inp.b * dt * grip;
    else if (inp.g > 0.05) r.v += ACC * inp.g * dt * (r.v < top ? 1 : 0) * grip;
    else if (!r.air) r.v -= Math.sign(r.v) * Math.min(Math.abs(r.v), COAST * dt);
    if (r.boost > 0) r.v = Math.max(r.v, top * 0.95);
    if (r.v > top) r.v -= (r.v - top) * Math.min(1, dt * 2);
    r.v = Math.max(REV, r.v);
    const sp = Math.min(1, Math.abs(r.v) / 7);
    const rate = TURN * r.stats.turn * sp * (1 - 0.3 * Math.min(1, Math.abs(r.v) / MAXV)) * Math.sign(r.v || 1) * (r.air ? 0.5 : 1);
    r.h -= inp.s * rate * dt;
  }
  // grip: the car's motion follows where it points, slowly on ice, not at all in the air
  const grip = r.air ? 0 : zone === 'ice' ? 1.3 : 14;
  r.md += wrapA(r.h - r.md) * Math.min(1, grip * dt);
  r.roll += ((r.spin > 0 ? 0 : inp.s * Math.min(1, Math.abs(r.v) / MAXV)) - r.roll) * Math.min(1, dt * 8);
  r.x += Math.sin(r.md) * r.v * dt;
  r.z += Math.cos(r.md) * r.v * dt;

  // stay on the track
  const prev = r.idx;
  r.idx = track.nearest(r.x, r.z, r.idx);
  const s = track.S[r.idx];
  const d = (r.x - s.p.x) * s.l.x + (r.z - s.p.z) * s.l.z;
  if (Math.abs(d) > DRIVE_HALF) {
    const push = d - Math.sign(d) * DRIVE_HALF;
    r.x -= s.l.x * push; r.z -= s.l.z * push;
    const fx = Math.sin(r.md), fz = Math.cos(r.md);
    const into = Math.abs(fx * s.l.x + fz * s.l.z);
    r.v *= 1 - 0.55 * into * Math.min(1, dt * 30);
    const ty = Math.atan2(s.t.x, s.t.z), fwd = fx * s.t.x + fz * s.t.z;
    if (fwd > 0) { const k = Math.min(1, dt * 6); r.h += wrapA(ty - r.h) * k; r.md += wrapA(ty - r.md) * k; }
    if (into > 0.5 && Math.abs(r.v) > 12 && !r.cpu) { if (!(r.bumpT > 0)) { sfx.bump(); r.bumpT = 0.3; } }
  }
  let dd = r.idx - prev;
  if (dd > N / 2) dd -= N; else if (dd < -N / 2) dd += N;
  r.dist += dd;

  // height: ramps throw you, gaps drop you
  const voidHere = track.isVoid[r.idx];
  const gY = voidHere ? -Infinity : track.gy[r.idx];
  const y0 = r.y, wasAir = r.air;
  r.vy -= G * dt;
  r.y += r.vy * dt;
  if (!r.air && r.y < gY + 0.01 + 0.5 && r.y > gY - 3 && !voidHere) {
    // glued to the road (also when it climbs)
    r.vy = Math.max(-40, (gY - y0) / dt); r.y = gY;
    if (r.vy < -2 && gY < y0 - 0.45) { r.air = true; r.y = y0 + r.vy * dt; }
  } else if (r.y <= gY) {
    if (r.air && r.vy < -12) { r.squash = 1; if (!r.cpu) sfx.land(); }
    r.y = gY; r.vy = 0; r.air = false;
  } else r.air = r.y > gY + 0.05;
  if (!wasAir && r.air && r.vy > 4 && !r.cpu) sfx.jump();
  if (r.bumpT > 0) r.bumpT -= dt;
  if (voidHere && r.y < track.gy[r.idx] - 6) respawn(r);
  else if (!voidHere && r.y < gY - 8) respawn(r);

  // wrong way
  const fw = Math.sin(r.h) * s.t.x + Math.cos(r.h) * s.t.z;
  r.wrongT = fw < -0.3 && Math.abs(r.v) > 3 ? r.wrongT + dt : 0;

  // reset to the middle of the road
  if (inp.r && !r.prevR) { const i = track.solidAfter(r.idx), q = track.S[i]; r.idx = i; r.x = q.p.x; r.z = q.p.z; r.y = track.gy[i]; r.vy = 0; r.air = false; r.h = r.md = Math.atan2(q.t.x, q.t.z); r.v = 0; r.spin = 0; }
  r.prevR = inp.r;

  // items
  if (r.rollT > 0) {
    r.rollT -= dt;
    if (r.rollT <= 0) { r.rollT = 0; if (!r.cpu) { sfx.got(r.item); itemPop(r); } }
  }
  if (inp.i && !r.prevI && r.item && r.spin === 0 && !(r.rollT > 0)) useItem(r);
  r.prevI = inp.i;
  if (!r.item) for (const it of track.items) {
    if (it.cool > 0) continue;
    if ((it.pos.x - r.x) ** 2 + (it.pos.z - r.z) ** 2 < 2.8 ** 2 && Math.abs(it.pos.y - 1.4 - r.y) < 3) {
      it.cool = 4;
      r.item = rollItem(r); r.rollT = ROLL; r.itemT = ROLL + 1 + Math.random() * 2;
      burst(it.pos.x, it.pos.y, it.pos.z, [0xd01012, 0xf5cd2f, 0x1f6fd1, 0x00a843], r.cpu ? 6 : 12);
      if (!r.cpu) sfx.pickup();
      break;
    }
  }
  if (!r.air) for (const pd of track.pads) {
    const dx = r.x - pd.pos.x, dz = r.z - pd.pos.z;
    if (Math.abs(dx * pd.t.x + dz * pd.t.z) < 4.5 && Math.abs(dx * pd.l.x + dz * pd.l.z) < 3.3 && Math.abs(pd.pos.y - r.y) < 2) {
      if (r.boost < 0.5 && !r.cpu) sfx.pad();
      r.boost = Math.max(r.boost, 1.1); r.squash = 1;
    }
  }
  for (let i = hazards.length - 1; i >= 0; i--) {
    const hz = hazards[i];
    if (hz.owner === r && hz.safe > 0) continue;
    if ((hz.x - r.x) ** 2 + (hz.z - r.z) ** 2 < 2.3 ** 2 && Math.abs(hz.y - r.y) < 1.5) { scene.remove(hz.mesh); hazards.splice(i, 1); hit(r); }
  }

  // new lap: chime, and a special one for the final lap
  const lapNow = Math.max(0, Math.floor(r.dist / N));
  if (r.lapSeen === undefined) r.lapSeen = lapNow;
  if (lapNow > r.lapSeen) { r.lapSeen = lapNow; if (!r.cpu && lapNow < laps) { sfx.lap(lapNow === laps - 1); if (lapNow === laps - 1) r.finalT = 2.5; } }
  if (r.finalT > 0) r.finalT -= dt;
  // finish
  if (!r.finished && r.dist >= laps * N) {
    r.finished = true; r.finishTime = raceT; r.finishOrder = ++finishCount;
    if (!r.cpu) sfx.finish();
  }
}

function collide() {
  for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
    const a = racers[i], b = racers[j];
    if (a.ghostT > 0 || b.ghostT > 0 || Math.abs(a.y - b.y) > 2) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
    if (d2 > (CAR_R * 2) ** 2 || d2 === 0) continue;
    if (a.starT > 0 && b.starT <= 0) { hit(b); continue; }
    if (b.starT > 0 && a.starT <= 0) { hit(a); continue; }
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

// A player who overtakes someone gets a burst of bricks and a "Passed ..!" banner on their part of the screen.
function checkPasses(was, dt) {
  racers.forEach((r, i) => {
    r.passT = Math.max(0, (r.passT || 0) - dt);
    if (!r.player || r.finished || raceT < 2 || r.passT > 0 || r.place >= was[i]) return;
    const o = racers.find((x, j) => was[j] < was[i] && x.place > r.place);
    if (!o) return;
    r.passT = 2.5; // side by side racers swap places often: one cheer, then a break
    r.passed = o.name; r.passN = (r.passN || 0) + 1;
    burst(r.x, r.y + 2, r.z, [r.color, 0xf5cd2f, 0xffffff], 16);
    sfx.jump();
  });
}

function allReady() { phase = 'countdown'; $('#startNow').hidden = true; sfx.lap(false); players.forEach(sendState); }
function step(dt) {
  track.update(dt);
  stepFx(dt);
  if (phase === 'ready') {
    // everyone presses their action button to say they are ready
    for (const r of racers) {
      if (!r.player) continue;
      const p = r.player;
      const kb = p.kind === 'kb' ? kbInput(p.kb) : null;
      const i = kb ? (kb.i || kb.g > 0) : !!p.readyTap;
      p.readyTap = false;
      if (i && !r.prevI && !r.ready) { r.ready = true; sfx.ready(r.k); sendState(p); }
      r.prevI = i;
    }
    if (racers.every((r) => r.ready)) allReady();
  } else if (phase === 'countdown') {
    const before = Math.ceil(cd);
    cd -= dt;
    if (Math.ceil(cd) !== before && before <= 3 && before > 0) sfx.count();
    if (cd <= 0) { phase = 'race'; sfx.go(); music('race'); }
  } else if (phase === 'race') {
    raceT += dt;
    hazards.forEach((h) => { h.safe -= dt; });
    for (const r of racers) stepRacer(r, inputFor(r, dt), dt);
    stepRockets(dt);
    collide();
    const was = racers.map((r) => r.place);
    rank();
    checkPasses(was, dt);
    const humans = racers.filter((r) => r.player);
    const allDone = humans.length && humans.every((r) => r.finished);
    if (allDone && (endTimer < 0 || endTimer > 3)) endTimer = 3;          // short pause, then podium
    else if (endTimer < 0 && humans.some((r) => r.finished)) endTimer = 30; // stragglers get 30 s
    if (endTimer >= 0) { endTimer -= dt; if (endTimer <= 0) showResults(); }
  } else if (phase === 'results') stepPodium(dt);
  tapped.clear();
  players.forEach((p) => { p.tapI = false; });
}

// ---------- visuals ----------
const tmp = new THREE.Vector3();
function setGhost(r, on, t) {
  if (!on && !r.ghost) return;
  const toggled = on !== r.ghost;
  r.ghost = on;
  const op = 0.25 + 0.15 * Math.sin(t * 20);
  for (const m of r.mats) {
    m.transparent = on ? true : m.userData.tr;
    m.opacity = on ? op * m.userData.op : m.userData.op;
    if (toggled) { m.depthWrite = !on; m.needsUpdate = true; }
  }
}
function updateVisuals(dt, t) {
  for (const r of racers) {
    const bounce = !r.air && Math.abs(r.v) > 2 ? Math.abs(Math.sin(t * 18 + r.k)) * 0.06 : 0;
    r.g.position.set(r.x, r.y + bounce, r.z);
    // lean with the slope of the road
    const N = track.N, a = track.gy[(r.idx + 2) % N], b = track.gy[(r.idx - 2 + N) % N], s = track.S[r.idx];
    const along = Math.sin(r.h) * s.t.x + Math.cos(r.h) * s.t.z;
    const want = r.air ? r.gp : -Math.atan((a - b) / 4) * along;
    r.gp = (r.gp || 0) + (want - (r.gp || 0)) * Math.min(1, dt * 10);
    r.g.rotation.set(r.gp, r.h, 0, 'YXZ');
    const pitch = r.air ? clamp(-r.vy * 0.025, -0.35, 0.35) : 0;
    r.pivot.rotation.set(pitch, r.spin > 0 ? (r.spin0 - r.spin) * Math.PI * 4.4 : -r.roll * 0.18, r.roll * 0.12);
    const sq = r.squash;
    r.pivot.scale.set(1 + sq * 0.08, 1 - sq * 0.14, 1 + sq * 0.16);
    r.shield.visible = r.shieldT > 0;
    r.shield.material.opacity = r.shieldT > 1.5 || Math.sin(t * 20) > 0 ? 0.28 : 0.08;
    r.aura.visible = r.starT > 0;
    if (r.starT > 0) r.aura.material.color.setHSL((t * 1.5) % 1, 1, 0.6);
    setGhost(r, r.starT > 0 || r.ghostT > 0, t);
    r.flames.visible = r.boost > 0;
    r.flames.scale.setScalar(0.8 + Math.random() * 0.4);
    for (const w of r.wheels) w.rotation.x += r.v * dt / 0.6;
    if (r.flashers.length) { const ph = Math.floor(t * 5) % 2; for (const f of r.flashers) f.visible = f.userData.flash === ph; }
    if (r.hoverModel) r.pivot.position.y = 0.14 * Math.sin(t * 3 + r.k); // floats: car and rider bob together
    if (r.fig.userData.arms) r.fig.userData.arms.forEach((a, i) => { a.rotation.x = -0.9 + (r.air ? -1.2 : 0) + (r.spin > 0 ? Math.sin(t * 30 + i) * 0.8 : 0); });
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
  const want = tmp.set(r.x - fx * 10, r.y + 4.6, r.z - fz * 10);
  if (!r.camPos) { r.camPos = want.clone(); r.camLook.set(r.x, r.y + 1.2, r.z); }
  const k = 1 - Math.exp(-dt * 7);
  r.camPos.lerp(want, k);
  r.camPos.y = Math.max(r.camPos.y, r.y + 2.5);
  r.camLook.lerp(tmp.set(r.x + fx * 6, r.y + 1.3, r.z + fz * 6), 1 - Math.exp(-dt * 12));
  cam.position.copy(r.camPos);
  cam.lookAt(r.camLook);
  const fov = r.boost > 0 || r.starT > 0 ? 74 : 64;
  if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
  cam.layers.enableAll(); cam.layers.disable(i + 1);
}

function draw(cam) {
  const uw = track.underwater(cam.position.x, cam.position.y, cam.position.z);
  scene.fog = uw ? uwFog : airFog;
  scene.background = uw ? uwBg : airBg;
  renderer.render(scene, cam);
}

function render(dt, t) {
  const W = innerWidth, H = innerHeight;
  renderer.shadowMap.needsUpdate = true;
  if (phase === 'lobby' || phase === 'results') {
    let cam = orbitCam;
    if (phase === 'results' && podium) cam = podCam;
    else {
      const a = t * 0.06;
      orbitCam.position.set(tcenter.x + Math.cos(a) * ext * 1.15, ext * 0.55, tcenter.z + Math.sin(a) * ext * 1.15);
      orbitCam.lookAt(tcenter);
    }
    cam.aspect = W / H; cam.updateProjectionMatrix();
    renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H);
    draw(cam);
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
    draw(cam);
    renderer.shadowMap.needsUpdate = false;
  });
  updateHud(humans, R);
}

// ---------- podium ----------
let podium = null;
function clearPodium() { if (podium) { scene.remove(podium.g); podium = null; } }
function numTex(n, color) {
  return canvasTexture(128, 128, (x, w, h) => { x.fillStyle = color; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '100px Bangers, "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), w / 2, h / 2 + 6); });
}
function buildPodium(sorted) {
  clearPodium();
  const g = new THREE.Group();
  const P = track.podium;
  const spots = [{ x: 0, h: 3.2, c: 0xf5cd2f, hex: '#d9a400' }, { x: -4.4, h: 2.2, c: 0xc0c6cc, hex: '#8a9299' }, { x: 4.4, h: 1.4, c: 0xd98b3a, hex: '#a8611f' }];
  const base = brick(16, 0.4, 8, 0xe4002b, false); base.position.y = 0.2; g.add(base);
  const figs = [];
  sorted.slice(0, 3).forEach((r, i) => {
    const sp = spots[i];
    const blk = brick(4, sp.h, 4, sp.c); blk.position.set(sp.x, 0.4 + sp.h / 2, 0); g.add(blk);
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshStandardMaterial({ map: numTex(i + 1, sp.hex) }));
    lbl.position.set(sp.x, 0.4 + sp.h / 2, 2.01); g.add(lbl);
    const fig = makeRider(r.riderId, 'standing');
    fig.scale.multiplyScalar(1.5);
    fig.position.set(sp.x, 0.4 + sp.h + 0.09, 0);
    g.add(fig);
    figs.push(fig);
    if (i === 0) {
      fig.userData.arms.forEach((a) => { a.rotation.x = -2.9; a.rotation.z = 0; });
      const tr = makeTrophy(); tr.position.set(0, 2.62, 0.18); tr.scale.setScalar(0.8); fig.add(tr);
      fig.userData.trophy = tr;
    } else fig.userData.arms.forEach((a, k) => { a.rotation.x = -0.4; a.rotation.z = (k ? 1 : -1) * 0.5; });
    const tag = makeTag(r.player ? r.player.name : r.name, r.color);
    tag.position.set(sp.x, 0.4 + sp.h + (i === 0 ? 6.4 : 4.4), 0); tag.scale.multiplyScalar(0.8); g.add(tag);
  });
  // the winner's car parked beside the podium
  if (sorted[0]) {
    const car = garage.get(sorted[0].carId);
    if (car) { const c = car.obj.clone(true); c.position.set(-10.5, 0, 2); c.rotation.y = 0.6; g.add(c); }
  }
  // confetti
  const n = 260, cg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.04, 0.32), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), n);
  const conf = [];
  const cols = [0xe4002b, 0xf5cd2f, 0x1f6fd1, 0x00a843, 0xff2a6d, 0x00e1ff];
  for (let i = 0; i < n; i++) { conf.push({ x: (Math.random() - 0.5) * 22, y: 6 + Math.random() * 16, z: (Math.random() - 0.5) * 12, vy: 2 + Math.random() * 2.5, r: Math.random() * 6, s: 2 + Math.random() * 4 }); cg.setColorAt(i, new THREE.Color(cols[i % cols.length])); }
  g.add(cg);
  const spot = new THREE.PointLight(0xfff1c4, 160, 40, 1.6); spot.position.set(0, 12, 8); g.add(spot);
  g.position.copy(P.pos);
  g.rotation.y = P.yaw;
  scene.add(g);
  const f = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  podium = { g, figs, cg, conf, f, t: 0, dummy: new THREE.Object3D() };
}
function stepPodium(dt) {
  if (!podium) return;
  const p = podium; p.t += dt;
  const P = track.podium;
  const sway = Math.sin(p.t * 0.25) * 0.35;
  const side = new THREE.Vector3(p.f.z, 0, -p.f.x);
  const dist = Math.min(24, 12 + p.t * 3);
  podCam.position.copy(P.pos).addScaledVector(p.f, dist * Math.cos(sway)).addScaledVector(side, dist * Math.sin(sway) + 7).setY(P.pos.y + 6 + Math.max(0, 6 - p.t * 2));
  podCam.lookAt(tmp.copy(P.pos).addScaledVector(side, 7).setY(P.pos.y + 4.4));
  const w = p.figs[0];
  if (w) { w.position.y = 0.4 + 3.2 + 0.09 + Math.abs(Math.sin(p.t * 5)) * 0.5; w.rotation.y = Math.sin(p.t * 2) * 0.25; if (w.userData.trophy) w.userData.trophy.rotation.y += dt * 2; }
  p.figs.slice(1).forEach((fg, i) => { fg.rotation.y = Math.sin(p.t * 3 + i) * 0.15; });
  for (let i = 0; i < p.conf.length; i++) {
    const c = p.conf[i];
    c.y -= c.vy * dt; c.r += dt * c.s;
    if (c.y < 0.3) c.y = 16 + Math.random() * 4;
    p.dummy.position.set(c.x + Math.sin(c.r) * 0.4, c.y, c.z); p.dummy.rotation.set(c.r, c.r * 0.7, 0); p.dummy.updateMatrix();
    p.cg.setMatrixAt(i, p.dummy.matrix);
  }
  p.cg.instanceMatrix.needsUpdate = true;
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
      <div class="warn" hidden>ROCKET!</div>
      <div class="pass"></div>
      <div class="msg"></div>
    </div>`).join('');
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const sc = 100 / Math.max(maxX - minX, maxZ - minZ);
  const P = (x, z) => [((x - minX) * sc + 4).toFixed(1), ((z - minZ) * sc + 4).toFixed(1)];
  const d = track.S.filter((_, i) => i % 6 === 0).map((s, i) => (i ? 'L' : 'M') + P(s.p.x, s.p.z).join(' ')).join('') + 'Z';
  const vw = ((maxX - minX) * sc + 8).toFixed(0), vh = ((maxZ - minZ) * sc + 8).toFixed(0);
  $('#minimap').innerHTML = `<svg viewBox="0 0 ${vw} ${vh}"><path d="${d}" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#1b1b1b" stroke-width="4" stroke-linejoin="round"/>${racers.map((r) => `<circle r="${r.cpu ? 2.6 : 3.6}" fill="#${new THREE.Color(r.color).getHexString()}" stroke="#fff" stroke-width="1.2"/>`).join('')}</svg>`;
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
    if (r.rollT > 0) {
      // roulette: icons flick past, slowing down, with a tick each time
      const k = Math.floor((1 - (r.rollT / ROLL) ** 0.6) * 14), show = ROLL_ORDER[k % ROLL_ORDER.length];
      if (ib.dataset.item !== 'roll' + k) { ib.dataset.item = 'roll' + k; ib.innerHTML = ITEM_SVG[show]; ib.className = 'itembox rolling'; sfx.tick(k); }
    } else if (ib.dataset.item !== String(r.item)) {
      const popped = ib.dataset.item && ib.dataset.item.startsWith('roll') && r.item;
      ib.dataset.item = String(r.item); ib.innerHTML = r.item ? ITEM_SVG[r.item] : '';
      ib.className = 'itembox'; if (popped) { void ib.offsetWidth; ib.className = 'itembox pop'; }
    }
    el.querySelector('.warn').hidden = !(r.warnT > 0);
    const ps = el.querySelector('.pass');
    if (r.passN && ps.dataset.n !== String(r.passN)) {
      ps.dataset.n = r.passN; ps.textContent = `Passed ${r.passed}!`;
      for (const [x, c] of [[ps, 'on'], [el.querySelector('.place'), 'up']]) { x.classList.remove(c); void x.offsetWidth; x.classList.add(c); }
    }
    let msg = '';
    if (phase === 'ready') msg = r.ready ? 'READY!' : (r.player.kind === 'kb' ? `Press ${r.player.kb ? 'Enter' : 'Space'} when ready` : 'Tap READY on your phone');
    else if (phase === 'countdown') msg = cd > 3 ? 'Get ready' : String(Math.ceil(cd));
    else if (raceT < 0.8) msg = 'GO!';
    else if (r.finished) msg = ord(r.place + 1) + '!';
    else if (r.wrongT > 1.2) msg = 'Wrong way';
    else if (r.starT > 6) msg = 'STAR POWER!';
    else if (r.finalT > 0) msg = 'FINAL LAP!';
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
  $('#startNow').hidden = which !== 'race' || phase !== 'ready';
}

function showResults() {
  phase = 'results';
  rank();
  const sorted = [...racers].sort((a, b) => a.place - b.place);
  const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const w = sorted[0];
  $('#winner').textContent = w ? `${w.player ? w.player.name : w.name} wins!` : 'Race over';
  $('#podium').innerHTML = sorted.map((r) => {
    const car = garage.get(r.carId);
    // computer racers and keyboard players have no typed name, so they get no points
    const pts = r.finished && r.player && r.player.kind === 'phone' ? POINTS[r.place] : 0;
    if (pts) addPoints(r.player.name, pts);
    return `<li style="--c:#${new THREE.Color(r.color).getHexString()}"><b>${ord(r.place + 1)}</b>
      <img src="${riderThumbs[r.riderId] || ''}" alt="">${car ? `<img src="${car.thumb}" alt="">` : '<i></i>'}<span>${esc(r.player ? r.player.name : r.name + ' (CPU)')}</span>
      <em>${r.finished ? fmt(r.finishTime) : 'still racing'}${pts ? ` <strong>+${pts}</strong>` : ''}</em></li>`;
  }).join('');
  racers.forEach((r) => { r.g.visible = false; });
  rockets.forEach((h) => scene.remove(h.mesh)); rockets = [];
  buildPodium(sorted);
  show('results');
  players.forEach(sendState);
  music(''); sfx.fanfare(); setTimeout(() => { if (phase === 'results') music('lobby'); }, 4000);
  giveRewards();
}

// ---------- rewards: every finished race unlocks a car or a rider ----------
function giveRewards() {
  const won = award(garage.cars);
  if (!won.length) return;
  const items = won.map((it) => ({ ...it, thumb: it.kind === 'car' ? (garage.get(it.id) || {}).thumb : riderThumbs[it.id] }));
  const { open, total } = progress.count(garage.cars), left = total - open;
  const note = left ? `${left} more to unlock. Keep racing!` : (items.some((x) => x.finale) ? 'That was the last one. Everything is unlocked!' : 'Everything is unlocked!');
  const title = items.some((x) => x.finale) ? '🥋 The final racer!' : items.length > 1 ? '🎁 Two new rewards!' : '🎁 New reward!';
  setTimeout(() => {
    $('#rwTitle').textContent = title;
    $('#rwItems').innerHTML = items.map((x) => `<li><img src="${x.thumb || ''}" alt=""><b>${esc(x.name)}</b><small>${x.kind === 'car' ? 'New car' : 'New racer'}</small></li>`).join('');
    $('#rwNote').textContent = note;
    $('#reward').hidden = false; sfx.fanfare();
    broadcast({ t: 'reward', title, note, items: items.map(({ kind, name, thumb }) => ({ kind, name, thumb })) });
    broadcast({ t: 'riders', riders: riderList() }); broadcast({ t: 'cars', cars: carList() });
  }, 2500);
}
$('#rwOk').onclick = () => { $('#reward').hidden = true; };

// ---------- leaderboard ----------
function openScores() {
  const rows = board();
  $('#scoreList').innerHTML = rows.map((x, i) => `<li><b>${['🥇', '🥈', '🥉'][i] || i + 1}</b><span>${esc(x.name)}</span><em>${x.pts}</em></li>`).join('') || '<li>Nobody has points yet. Go race!</li>';
  $('#scores').showModal();
}
$('#scoresBtn').onclick = $('#scoresBtn2').onclick = openScores;
$('#closeScores').onclick = () => $('#scores').close();
$('#scReset').onclick = () => { if (confirm('Erase all points won in races? Starting scores from the family pack stay.')) { resetScores(); toast('Leaderboard started over'); } };

function toLobby() {
  $('#reward').hidden = true;
  clearRace(); clearPodium();
  music('lobby');
  phase = 'lobby';
  show('lobby');
  renderLobby();
  players.forEach(sendState);
}

const MAP_ART = { nyc: 'linear-gradient(160deg,#1a1147,#4b1d5e 60%,#e4002b)', padre: 'linear-gradient(160deg,#1e88e5,#6ec6ff 55%,#e8d39a 56%)', brakes: 'linear-gradient(160deg,#7fa7d8,#f1f6fb 60%,#bfe6ff)', ranch: 'linear-gradient(160deg,#2b3a67,#c86b4a 50%,#a5b85a 51%)' };
function renderMaps() {
  $('#maps').innerHTML = MAPS.map((m) => `<button class="map" data-map="${m.id}" aria-pressed="${m.id === mapId}" style="--art:${MAP_ART[m.id] || '#333'}"><strong>${esc(m.name)}</strong><small>${esc(m.blurb)}</small></button>`).join('');
}

function renderLobby() {
  const cards = [0, 1, 2, 3].map((slot) => {
    const p = players.find((x) => x.slot === slot);
    if (!p) return `<div class="slot empty"><span>Player ${slot + 1}</span><small>Scan the code to join</small></div>`;
    const car = garage.get(p.carId) || garage.cars[0];
    const rd = RIDERS.find((r) => r.id === p.riderId) || RIDERS[0];
    const how = p.kind === 'kb' ? KB[p.kb].name : (p.connected ? 'Phone' : 'Phone (reconnecting…)');
    const ok = p.lobbyReady;
    return `<div class="slot ${ok ? 'isready' : 'notready'}" style="--c:${SLOTS[slot].hex}">
      ${ok ? '<span class="ok" title="Ready"><svg viewBox="0 0 24 24"><path d="M4 12.5 9.5 18 20 6.5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' : ''}
      <button class="x" data-rm="${slot}" aria-label="Remove player">×</button>
      <strong>${esc(p.name)}</strong><small>${esc(how)}</small>
      <span class="state ${ok ? 'go' : 'wait'}">${ok ? 'Ready!' : 'Picking…'}</span>
      <div class="picks">
        <button class="pick" data-rider="${slot}" title="Change rider"><img src="${riderThumbs[rd.id] || ''}" alt=""><span>${esc(rd.name)}</span></button>
        <button class="pick" data-car="${slot}" title="Change car"><img src="${car.thumb}" alt=""><span>${esc(car.name)}</span></button>
      </div>
    </div>`;
  }).join('');
  $('#slots').innerHTML = cards;
  $('#start').disabled = !players.length;
  const wait = notReady();
  $('#start').classList.toggle('waiting', wait.length > 0);
  if (!$('#waitMsg').hidden) showWait();
  $('#addKb').disabled = players.filter((p) => p.kind === 'kb').length >= 2 || freeSlot() < 0;
}

function renderGarage() {
  $('#gCount').textContent = `${garage.cars.filter((c) => !c.builtin).length} of ${MAX_CUSTOM} custom cars`;
  $('#carGrid').innerHTML = garage.cars.map((c) => `
    <div class="car">
      <img src="${c.thumb}" alt="">
      ${c.builtin ? `<strong>${esc(c.name)}</strong>` : `<input value="${esc(c.name)}" data-rename="${c.id}" aria-label="Car name">`}
      <div class="bars"><span>Speed</span><i style="--v:${((c.stats.speed - 0.9) / 0.2) * 100}%"></i><span>Turning</span><i style="--v:${((c.stats.turn - 0.9) / 0.2) * 100}%"></i></div>
      ${c.builtin ? '<small>Built-in</small>' : `<div class="row"><button data-turn="${c.id}" data-d="1">Turn left</button><button data-turn="${c.id}" data-d="-1">Turn right</button><button data-del="${c.id}" class="del">Delete</button></div>
      ${c.recipe ? '<small>Designed with AI</small>' : `<div class="row"><button data-mode="${c.id}" aria-pressed="${c.rec.mode === 'brick'}">${c.rec.mode === 'brick' ? '🧱 Brick version' : '📷 Real scan'}</button><button data-clean="${c.id}" aria-pressed="${c.rec.clean !== false}">${c.rec.clean !== false ? (c.cleaned ? '✨ Cleaned up' : 'Clean-up found nothing') : 'Clean-up off'}</button></div>`}
      <small>${Math.round(c.tris / 1000)}k triangles${c.tris > 300000 ? ' · heavy, may slow the game' : ''}</small>`}
    </div>`).join('');
}

// ---------- lobby events ----------
$('#slots').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-rm]'), cp = e.target.closest('[data-car]'), rp = e.target.closest('[data-rider]');
  if (rm) { const p = players.find((x) => x.slot === +rm.dataset.rm); if (p) removePlayer(p); }
  if (cp) {
    const p = players.find((x) => x.slot === +cp.dataset.car);
    if (!p) return;
    const oc = openCars(), i = oc.findIndex((c) => c.id === p.carId);
    p.carId = oc[(i + 1) % oc.length].id;
    renderLobby(); sendState(p);
  }
  if (rp) {
    const p = players.find((x) => x.slot === +rp.dataset.rider);
    if (!p) return;
    const orr = openRiders(), i = orr.findIndex((r) => r.id === p.riderId);
    p.riderId = orr[(i + 1) % orr.length].id;
    renderLobby(); sendState(p);
  }
});
$('#maps').addEventListener('click', (e) => {
  const b = e.target.closest('[data-map]');
  if (!b || phase !== 'lobby' || b.dataset.map === mapId) return;
  $('#loading').hidden = false;
  setTimeout(() => { loadMap(b.dataset.map); $('#loading').hidden = true; }, 30);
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
function showWait() {
  const wait = notReady();
  if (!wait.length) { $('#waitMsg').hidden = true; return; }
  $('#waitMsg').hidden = false;
  $('#waitMsg').innerHTML = `Waiting on <b>${wait.map((p) => esc(p.name)).join(', ')}</b> to tap Ready<button id="goAnyway" class="mini">Start anyway</button>`;
}
$('#start').onclick = () => {
  unlockAudio();
  if (notReady().length) { showWait(); return; }
  startRace();
};
$('#waitMsg').addEventListener('click', (e) => { if (e.target.closest('#goAnyway')) startRace(); });
$('#again').onclick = () => startRace();
$('#back').onclick = () => toLobby();
$('#quit').onclick = () => toLobby();
$('#startNow').onclick = () => { if (phase === 'ready') { racers.forEach((r) => { r.ready = true; }); allReady(); $('#startNow').hidden = true; } };
const firstTouch = () => { unlockAudio(); if (phase === 'lobby') music('lobby'); };
addEventListener('pointerdown', firstTouch, { once: true });
addEventListener('keydown', firstTouch, { once: true });
const musicBtn = $('#musicBtn');
const paintMusic = () => { musicBtn.setAttribute('aria-pressed', musicIsOn()); musicBtn.textContent = musicIsOn() ? '♪ Music on' : '♪ Music off'; };
musicBtn.onclick = () => { setMusic(!musicIsOn()); paintMusic(); };
paintMusic();
$('#openGarage').onclick = () => { renderGarage(); $('#garage').showModal(); };
$('#closeGarage').onclick = () => $('#garage').close();
$('#carGrid').addEventListener('click', (e) => {
  const t = e.target.closest('[data-turn]'), d = e.target.closest('[data-del]');
  if (t) garage.turn(t.dataset.turn, +t.dataset.d);
  const mo = e.target.closest('[data-mode]'), cl = e.target.closest('[data-clean]');
  if (mo) { const c = garage.get(mo.dataset.mode); garage.setMode(c.id, c.rec.mode === 'brick' ? 'scan' : 'brick'); }
  if (cl) { const c = garage.get(cl.dataset.clean); garage.setClean(c.id, c.rec.clean === false); }
  if (d && d.dataset.confirm) garage.remove(d.dataset.del);
  else if (d) { d.dataset.confirm = '1'; d.textContent = 'Really delete?'; }
});
$('#carGrid').addEventListener('change', (e) => { const i = e.target.closest('[data-rename]'); if (i) garage.rename(i.dataset.rename, i.value); });
$('#scanTips').hidden = !SCAN_ON;
const SCAN_OFF = '3D scans are off for now. On a phone, tap Make my own car and take 3 photos.';
async function addFiles(files) {
  for (const f of files) {
    const buf = await f.arrayBuffer(), kind = scanKind(buf);
    if (kind !== 'glb') {
      const text = new TextDecoder().decode(buf.slice(0, 300000));
      if (looksLikeRecipe(text)) { try { const c = await garage.addRecipe(text); toast(`${c.name} is in the garage`); } catch (e) { toast(e.message); } continue; }
      toast(SCAN_ON ? scanError(kind, f.name) : SCAN_OFF); continue;
    }
    if (!SCAN_ON) { toast(SCAN_OFF); continue; }
    toast(`Building ${f.name}…`);
    try { await garage.addFromBuffer(buf, f.name.replace(/\.[a-z0-9-]+$/i, '') || 'My car'); toast('Added to the garage'); }
    catch (e) { console.error(e); toast(e.message === FULL_MSG ? FULL_MSG : 'Could not read that file. Export as GLB and try again.'); }
  }
}
// paste a car code from Claude/ChatGPT straight into the Garage
$('#pasteAdd').onclick = async () => {
  const text = $('#paste').value;
  if (!text.trim()) { toast('Paste a car code first'); return; }
  try { const c = await garage.addRecipe(text); $('#paste').value = ''; toast(`${c.name} is in the garage`); } catch (e) { toast(e.message); }
};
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

// ---------- optional login (only to save cars) ----------
const lg = (id) => document.getElementById(id);
function renderAcct() {
  const on = cloud.enabled, u = cloud.user, fam = cloud.member;
  $('#acctBtn').hidden = !on;
  $('#acctBtn').textContent = u ? `👤 ${u.email.split('@')[0]}${fam ? (cloud.role === 'owner' ? ' · owner' : '') : ' ⚠️'}` : '👤 Log in';
  $('#acctBtn').title = u ? `${u.email}${fam ? '' : ' (not in the family yet, cars are not saved)'}` : 'Log in to save the cars the kids make';
  $('#acctBtn').classList.toggle('on', !!fam);
  $('#acct').hidden = !on;
  $('#acct').className = fam ? 'on' : '';
  $('#acct').innerHTML = !on ? '' : fam
    ? `<span>✅ Cars are saved to ${esc(u.email)}</span><button data-acct="out">Log out</button>`
    : u ? `<span>⚠️ ${esc(u.email)} is not in the family yet, so cars are not saved. The owner adds it in ⚙️ Grown-ups.</span><button data-acct="out">Log out</button>`
    : `<span>⚠️ New cars disappear when you close this page.</span><button data-acct="in">👤 Log in to save them</button>`;
  $('#saveTip').textContent = !on ? 'Cars are saved in this browser only.' : fam ? 'Cars are saved to your account.' : 'Log in to keep the cars you make.';
  if ($('#adults').open) renderAdults();
}
function lgMsg(text, err) { const m = lg('lgMsg'); m.textContent = text; m.className = err ? 'err' : ''; m.hidden = !text; }
function openLogin(mode) {
  const newPw = mode === 'newpw', u = cloud.user && !newPw;
  lg('loginTitle').textContent = newPw ? 'Pick a new password' : u ? 'Saving cars' : 'Save your cars';
  lg('loginWhy').hidden = newPw || u;
  lg('lgEmail').parentElement.hidden = newPw || u;
  lg('lgPwRow').hidden = u;
  lg('lgBtns').hidden = newPw || u;
  lg('lgNewBtns').hidden = !newPw;
  lgMsg(u ? `Logged in as ${cloud.user.email}. Every car added on this computer is saved to this account.` : '');
  if (u) { lg('lgNewBtns').hidden = false; lg('lgSetPw').textContent = 'Log out'; lg('lgSetPw').dataset.out = '1'; } else { lg('lgSetPw').textContent = 'Save new password'; delete lg('lgSetPw').dataset.out; }
  if (!lg('login').open) lg('login').showModal();
}
async function busy(btn, fn) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = '…';
  try { await fn(); } catch (e) { lgMsg(e.message || 'Something went wrong. Try again.', true); } finally { btn.disabled = false; btn.textContent = was; }
}
const creds = () => {
  const email = lg('lgEmail').value.trim(), pw = lg('lgPw').value;
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Type your email.');
  if (pw.length < 6) throw new Error('The password needs at least 6 letters or numbers.');
  return [email, pw];
};
$('#acctBtn').onclick = () => (cloud.user ? $('#adultsBtn').click() : openLogin());
$('#acct').addEventListener('click', (e) => { const b = e.target.closest('[data-acct]'); if (!b) return; if (b.dataset.acct === 'in') openLogin(); else logOut(); });
lg('closeLogin').onclick = () => lg('login').close();
lg('loginForm').addEventListener('submit', (e) => { e.preventDefault(); busy(lg('lgIn'), async () => { await cloud.signIn(...creds()); }); });
lg('lgUp').onclick = () => busy(lg('lgUp'), async () => {
  const r = await cloud.signUp(...creds());
  if (r.needsConfirm) lgMsg('Almost done! Open the email we just sent and tap the link. It brings you back here, logged in.');
});
lg('lgForgot').onclick = () => busy(lg('lgForgot'), async () => {
  const email = lg('lgEmail').value.trim();
  if (!email) throw new Error('Type your email first.');
  await cloud.reset(email);
  lgMsg('We sent you an email with a link to pick a new password.');
});
lg('lgSetPw').onclick = () => {
  if (lg('lgSetPw').dataset.out) { logOut(); lg('login').close(); return; }
  busy(lg('lgSetPw'), async () => {
    const pw = lg('lgPw').value;
    if (pw.length < 6) throw new Error('The password needs at least 6 letters or numbers.');
    await cloud.setPassword(pw); cloud.recovery = false; lgMsg('New password saved ✓'); setTimeout(() => lg('login').close(), 1200);
  });
};
function logOut() {
  if (!confirm('Log out? Cars saved to the account leave this computer until you log in again.')) return;
  cloud.signOut();
}
let acctUser = null;
// ?aitest: one real AI designer request with this login; the result goes in the tab title
async function aiSelfTest() {
  document.title = 'AITEST: running…';
  try {
    const r = await cloud.aiChat({ messages: [{ role: 'user', text: 'a blue race car with big wheels' }] });
    document.title = `AITEST: OK ${r && r.car ? 'car=' + (r.car.name || 'yes') : 'no car'} | ${String((r && r.say) || '').slice(0, 80)}`;
  } catch (e) { document.title = 'AITEST: FAIL ' + e.message; }
}

cloud.onAuth(async (u) => {
  renderAcct();
  if (cloud.recovery) { openLogin('newpw'); return; }
  const id = u && u.id;
  if (id === acctUser) return;
  acctUser = id;
  if (u) {
    if (lg('login').open) lg('login').close();
    await cloud.refreshRole(); renderAcct();
    if (!cloud.member) toast(`Logged in, but ${u.email} is not in the family yet. The owner adds it in ⚙️ Grown-ups.`);
    else {
      toast('Logged in. Loading your cars…');
      const r = await garage.loggedIn();
      await loadPacks();
      if (new URLSearchParams(location.search).has('aitest')) aiSelfTest();
      toast(`Logged in ✓ ${r.loaded ? `${r.loaded} saved car${r.loaded > 1 ? 's' : ''} loaded` : ''}${r.moved ? `${r.loaded ? ', ' : ''}${r.moved} car${r.moved > 1 ? 's' : ''} saved` : ''}`.trim());
    }
  } else {
    cloud.role = null;
    garage.loggedOut();
    toast('Logged out');
  }
  renderAcct();
  // anyone driving a car that just left goes back to a built-in one
  for (const p of players) if (p.carId && !garage.get(p.carId)) p.carId = openCars()[0].id;
  fixPicks();
  renderLobby(); broadcast({ t: 'cars', cars: carList() });
});
// ---------- family pack ----------
let packInfo = null;
async function loadPacks(startup) {
  const sources = [];
  const local = localPack.get();
  if (local) sources.push(['this computer', local]);
  if (cloud.member) { try { const c = await cloud.getPack(); if (c) sources.push(['the family account', c]); } catch (e) { console.warn('family pack', e); } }
  for (const [where, code] of sources) {
    try { const r = await runPack(code, garage); if (r) packInfo = { ...r, where }; } catch (e) { console.warn('pack from', where, e); toast(e.message); }
  }
  refreshRiders(startup);
}
function refreshRiders(startup) {
  for (const r of RIDERS) if (!riderThumbs[r.id]) riderThumbs[r.id] = renderThumb(makeRider(r.id, 'standing'), { arrow: false, look: { pos: [1.3, 2.2, 3.9], at: [0, 1.45, 0] } });
  for (const p of players) if (p.carId && !garage.get(p.carId)) p.carId = openCars()[0].id;
  fixPicks();
  if (startup) return;
  broadcast({ t: 'riders', riders: riderList() });
  broadcast({ t: 'cars', cars: carList() });
  renderLobby();
  if ($('#adults').open) renderAdults();
}

// ---------- grown-ups: account, family pack, family members, AI designer ----------
let members = null;
async function renderAdults() {
  const on = cloud.enabled, u = cloud.user, owner = cloud.role === 'owner';
  $('#adAcct').innerHTML = !on ? 'Logins are not set up yet. See the <a href="setup.html" target="_blank">setup guide</a>.'
    : u ? `Logged in as <b>${esc(u.email)}</b> (${cloud.role === 'owner' ? 'owner' : cloud.role === 'family' ? 'family' : 'not in the family yet'}). <button data-ad="out">Log out</button>`
    : 'Not logged in. <button data-ad="in">👤 Log in</button>';
  $('#adPack').textContent = packInfo ? `${packInfo.name}: ${packInfo.cars} cars and ${packInfo.riders} riders, loaded from ${packInfo.where}.` : 'No family pack loaded. Family members get it when they log in, or pick the pack file below.';
  $('#packShare').hidden = !(owner && localPack.get());
  $('#packForget').hidden = !localPack.get();
  $('#adFamily').hidden = !owner;
  { const { open, total } = progress.count(garage.cars); $('#adRw').textContent = progress.all ? 'Everything is unlocked (rewards are off).' : `${open} of ${total} riders and cars unlocked after ${progress.races} finished race${progress.races === 1 ? '' : 's'}.`; $('#rwAll').textContent = progress.all ? 'Turn rewards back on' : 'Unlock everything'; }
  $('#adAi').innerHTML = !on ? 'Kids design cars in their grown-up\'s own ChatGPT or Claude (buttons on the phone). The in-game AI designer needs the family setup.'
    : cloud.member ? '✅ On. Kids can design cars with AI right on their phones (Make my own car › Design it with AI). It uses the family AI key, with a daily limit per account.'
    : 'Off on this computer: log in with a family account to turn it on. Without it, kids use their grown-up\'s own ChatGPT or Claude (buttons on the phone).';
  if (owner) {
    if (!members) { $('#memList').innerHTML = '<li>Loading…</li>'; try { members = await cloud.members(); } catch (e) { members = []; $('#memMsg').textContent = e.message; } }
    $('#memList').innerHTML = members.map((m) => `<li><span>${esc(m.email)}</span> <small>${m.role}</small>${m.role === 'owner' ? '' : ` <button data-rm="${esc(m.email)}">Remove</button>`}</li>`).join('') || '<li>Nobody yet.</li>';
  }
}
$('#adultsBtn').onclick = () => { members = null; renderAdults(); $('#adults').showModal(); };
$('#closeAdults').onclick = () => $('#adults').close();
function rewardsChanged() { fixPicks(); broadcast({ t: 'riders', riders: riderList() }); broadcast({ t: 'cars', cars: carList() }); players.forEach(sendState); renderLobby(); renderAdults(); }
$('#rwAll').onclick = () => { progress.setAll(!progress.all); rewardsChanged(); };
$('#rwReset').onclick = () => { if (confirm('Start the rewards over? Everyone goes back to the 5 starting racers and 4 starting cars.')) { progress.reset(); rewardsChanged(); } };
$('#adults').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ad === 'in') { $('#adults').close(); openLogin(); }
  if (b.dataset.ad === 'out') { $('#adults').close(); logOut(); }
  if (b.dataset.rm) {
    if (!confirm(`Remove ${b.dataset.rm} from the family? Their saved cars stay in the account but they lose the family pack and the AI designer.`)) return;
    try { await cloud.removeMember(b.dataset.rm); members = null; renderAdults(); } catch (err) { $('#memMsg').textContent = err.message; }
  }
});
$('#memAdd').onclick = async () => {
  const email = $('#memEmail').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) { $('#memMsg').textContent = 'Type their email.'; return; }
  try { await cloud.addMember(email); $('#memEmail').value = ''; $('#memMsg').textContent = `Added. ${email} can now create an account (Log in › Create account) with that email.`; members = null; renderAdults(); }
  catch (err) { $('#memMsg').textContent = err.message; }
};
$('#packFile').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const code = await f.text();
  try {
    const r = await runPack(code, garage);
    localPack.set(code);
    if (r) packInfo = { ...r, where: 'this computer' };
    refreshRiders();
    toast(r ? `${r.name} loaded: ${r.cars} cars, ${r.riders} riders` : 'That pack is already loaded');
    if (cloud.role === 'owner' && confirm('Share this pack with every family account too?')) await sharePack();
  } catch (err) { toast(err.message); }
};
async function sharePack() {
  try { await cloud.setPack(localPack.get()); toast('Family pack shared with the family account ✓'); } catch (err) { toast('Could not share the pack: ' + err.message); }
}
$('#packShare').onclick = sharePack;
$('#packForget').onclick = () => { localPack.clear(); toast('Removed from this computer. Reload to see the change.'); renderAdults(); };

garage.onSaveError = () => toast('Could not save to the account just now. The car is kept on this page.');

// expose for automated tests
window.__br = {
  get phase() { return phase; }, allReady() { if (phase === 'ready') { racers.forEach((r) => { r.ready = true; }); allReady(); } }, get cd() { return cd; }, get T() { return T; }, get racers() { return racers; }, get track() { return track; }, get rockets() { return rockets; },
  players, garage, cloud, riderThumbs, loadPacks, get packInfo() { return packInfo; }, renderer, startRace, toLobby, loadMap, showResults, useItem, MAPS,
};

(async () => {
  try { await Promise.race([document.fonts.load('40px Bangers'), new Promise((r) => setTimeout(r, 2500))]); } catch {}
  await initCloud();
  await garage.init();
  acctUser = cloud.user && cloud.user.id;
  renderAcct();
  await loadPacks(true);
  loadMap(mapId);
  $('#loading').hidden = true;
  show('lobby');
  renderLobby();
  startHosting();
  requestAnimationFrame(frame);
})();
}
