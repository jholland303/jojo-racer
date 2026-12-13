import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { COLORS, plastic, brick, canvasTexture, drawWeb } from './bricks.js';

export const CAR_LEN = 4.4;   // every car is scaled to this length (game units)
export const MAX_H = 3.4;

// ---------- built-in brick cars (forward = +Z) ----------
function wheel(r, w, rim = COLORS.grey) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), plastic(COLORS.black, { roughness: 0.7 }));
  tire.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.04, 12), plastic(rim));
  hub.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire, hub);
  g.userData.wheel = true;
  return g;
}
function glass() { return new THREE.MeshStandardMaterial({ color: 0x9fd3ff, roughness: 0.05, transparent: true, opacity: 0.55 }); }
function eyesTex(iris = '#2a7de1') {
  return canvasTexture(256, 112, (x, w, h) => {
    x.fillStyle = '#bfe3ff'; x.fillRect(0, 0, w, h);
    for (const cx of [72, 184]) {
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(cx, 60, 50, 44, 0, 0, 7); x.fill();
      x.fillStyle = iris; x.beginPath(); x.arc(cx + 6, 62, 26, 0, 7); x.fill();
      x.fillStyle = '#111'; x.beginPath(); x.arc(cx + 8, 62, 13, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + 14, 54, 6, 0, 7); x.fill();
      x.strokeStyle = '#333'; x.lineWidth = 5; x.beginPath(); x.ellipse(cx, 60, 50, 44, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    }
  });
}
function decal(w, h, tex) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4 }));
  return p;
}
const boltTex = () => canvasTexture(256, 96, (x) => {
  x.fillStyle = '#ffd21a'; x.strokeStyle = '#e46a00'; x.lineWidth = 6;
  x.beginPath(); x.moveTo(8, 60); x.lineTo(120, 40); x.lineTo(110, 58); x.lineTo(248, 30); x.lineTo(130, 70); x.lineTo(140, 52); x.closePath(); x.fill(); x.stroke();
});
const webTex = (bg, line) => canvasTexture(256, 256, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); drawWeb(x, w / 2, h / 2, 70, line, 4); });

const BUILTINS = [
  { id: 'b-lightning', name: 'Lightning McQueen', color: COLORS.red, style: 'stock', stats: { speed: 1.05, turn: 0.97 } },
  { id: 'b-tow', name: 'Mater', color: 0x8a4b2a, style: 'tow', stats: { speed: 0.96, turn: 1.05 } },
  { id: 'b-spider', name: 'Miles Mobile', color: 0x151515, style: 'spider', stats: { speed: 1.02, turn: 1.0 } },
  { id: 'b-buggy', name: 'Sunny Buggy', color: COLORS.yellow, style: 'buggy', stats: { speed: 1.0, turn: 1.01 } },
  { id: 'b-box', name: 'Blue Box', color: COLORS.blue, style: 'truck', stats: { speed: 0.98, turn: 1.03 } },
  { id: 'b-machine', name: 'Green Machine', color: COLORS.green, style: 'spoiler', stats: { speed: 1.02, turn: 0.99 } },
];

// Returns { obj, seat: {y, z} }; the rider pops out of the car at seat.
function makeBrickCar({ color, style }) {
  const g = new THREE.Group();
  const add = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };
  const big = style === 'buggy';
  const wr = big ? 0.75 : 0.55, ww = big ? 0.6 : 0.45, b = wr * 0.9;
  let seat = { y: b + 1.2, z: -0.4 };
  add(brick(2.4, 0.4, 4.4, COLORS.dgrey, false), 0, b, 0);                       // chassis plate
  if (style === 'stock') {
    add(brick(2.4, 0.7, 4.4, color, false), 0, b + 0.55, 0);
    add(brick(2.2, 0.5, 1.8, color, false), 0, b + 1.15, -0.5);                   // low roof
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.62), new THREE.MeshStandardMaterial({ map: eyesTex(), roughness: 0.15 }));
    ws.rotation.x = -0.55; add(ws, 0, b + 1.12, 0.55);                              // windshield eyes
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.05), plastic(COLORS.black)); add(mouth, 0, b + 0.5, 2.21);
    for (const s of [-1, 1]) { const d = decal(2.6, 0.9, boltTex()); d.rotation.y = s * Math.PI / 2; if (s < 0) d.scale.x = -1; add(d, s * 1.22, b + 0.6, 0.1); }
    add(brick(2.4, 0.2, 0.6, color, false), 0, b + 1.25, -2.0);                   // spoiler
    for (const x of [-0.9, 0.9]) add(brick(0.2, 0.4, 0.2, COLORS.black, false), x, b + 1.0, -2.0);
    seat = { y: b + 1.4, z: -0.6 };
  } else if (style === 'tow') {
    add(brick(2.4, 1.0, 1.8, color), 0, b + 0.7, 1.3);                            // hood
    add(brick(2.4, 1.8, 1.4, color, false), 0, b + 1.1, -0.2);                    // cab
    add(brick(2.4, 0.3, 1.4, 0x3f8f8a), 0, b + 2.15, -0.2);                       // faded teal roof
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.8), new THREE.MeshStandardMaterial({ map: eyesTex('#6b4a2a'), roughness: 0.2 }));
    add(ws, 0, b + 1.55, 0.52);
    for (const x of [-0.25, 0.25]) add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.12), plastic(COLORS.white)), x, b + 0.45, 2.25); // buck teeth
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc000, emissiveIntensity: 0.4 })), 0.6, b + 2.4, -0.2).rotation.x = Math.PI / 2;
    add(brick(2.4, 0.4, 1.4, 0x5e5e5e), 0, b + 0.45, -1.5);                       // bed
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 2.0), plastic(0x6b3f22)); boom.rotation.x = 0.6; add(boom, 0, b + 1.4, -1.6);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16, Math.PI * 1.4), plastic(0x9ba19d)); add(hook, 0, b + 0.95, -2.55);
    seat = { y: b + 0.75, z: -1.4 };
  } else if (style === 'spider') {
    const top = new THREE.MeshStandardMaterial({ map: webTex('#151515', '#e4002b'), roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 4.2), [plastic(0x151515), plastic(0x151515), top, plastic(0x151515), plastic(0x151515), plastic(0x151515)]);
    body.castShadow = true; add(body, 0, b + 0.6, 0.1);
    const spider = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), plastic(0xe4002b)); spider.rotation.x = -Math.PI / 2; add(spider, 0, b + 1.02, 1.3);
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.06), glass()); w.rotation.x = -0.5; add(w, 0, b + 1.25, 0.6);
    for (const x of [-0.8, 0.8]) add(brick(0.4, 0.6, 0.4, COLORS.black, false), x, b + 1.3, -1.8);
    add(brick(2.4, 0.3, 0.8, 0xe4002b), 0, b + 1.7, -1.8);
    for (const x of [-0.8, 0.8]) add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.06), new THREE.MeshStandardMaterial({ color: 0xff4040, emissive: 0xff0000, emissiveIntensity: 0.8 })), x, b + 0.65, 2.23);
    seat = { y: b + 1.0, z: -0.3 };
  } else if (style === 'truck') {
    add(brick(2.4, 1.2, 1.6, color), 0, b + 0.8, 1.2);
    add(brick(2.4, 0.8, 1.6, color, false), 0, b + 0.6, -0.4);
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.06), glass()); add(w, 0, b + 1.6, 0.42);
    add(brick(2.4, 0.8, 1.2, COLORS.grey), 0, b + 0.6, -1.6);
    seat = { y: b + 1.0, z: -0.4 };
  } else {
    add(brick(2.4, 0.8, 4.0, color), 0, b + 0.6, 0.1);
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.06), glass()); w.rotation.x = -0.4; add(w, 0, b + 1.3, 0.7);
    if (style === 'spoiler') {
      for (const x of [-0.8, 0.8]) add(brick(0.4, 0.8, 0.4, COLORS.black, false), x, b + 1.4, -1.8);
      add(brick(2.4, 0.3, 0.8, COLORS.yellow), 0, b + 1.9, -1.8);
    }
    if (style === 'buggy') {
      const bar = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 8, 20, Math.PI), plastic(COLORS.black));
      add(bar, 0, b + 1.0, -1.3);
    }
    seat = { y: b + 1.0, z: -0.4 };
  }
  // headlights (not on the spider car, which has its own)
  if (style !== 'spider') for (const x of [-0.8, 0.8]) add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.06), new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xfff0a0, emissiveIntensity: 0.6 })), x, b + 0.6, 2.23);
  const rim = style === 'stock' ? COLORS.red : style === 'spider' ? 0xe4002b : COLORS.grey;
  for (const [x, z] of [[-1.35, 1.4], [1.35, 1.4], [-1.35, -1.4], [1.35, -1.4]]) add(wheel(wr, ww, rim), x, wr, z);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { obj: g, seat };
}

// ---------- scans ----------
let loader;
function gltfLoader() {
  if (!loader) {
    loader = new GLTFLoader();
    const d = new DRACOLoader();
    d.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
    loader.setDRACOLoader(d);
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

// Put a loaded scan in a holder: front along +Z, centered, wheels on Y=0, fixed length.
export function normalize(root, frontYaw) {
  const inner = new THREE.Group();
  inner.add(root);
  inner.rotation.y = frontYaw;
  const holder = new THREE.Group();
  holder.add(inner);
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  let s = CAR_LEN / Math.max(size.x, size.z, 1e-6);
  if (size.y * s > MAX_H) s = MAX_H / size.y;
  inner.scale.setScalar(s);
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(inner);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  let tris = 0;
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      const m = o.material;
      if (m && m.map) m.map.anisotropy = 4;
    }
  });
  holder.updateMatrixWorld(true);
  const fb = new THREE.Box3().setFromObject(holder).getSize(new THREE.Vector3());
  return { obj: holder, tris, size: fb };
}

// Guess front: longest horizontal axis becomes Z.
export function guessYaw(root) {
  const b = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  return b.x > b.z * 1.1 ? Math.PI / 2 : 0;
}

// Stats from shape, clamped to +-6% so no build is unbeatable.
function statsFromSize(sz) {
  const clamp = (v) => Math.min(1.06, Math.max(0.94, v));
  const slim = sz.z / Math.max(sz.x, 0.1);   // long and slim = faster
  const low = sz.z / Math.max(sz.y, 0.1);    // low and flat = grippier
  return { speed: clamp(1 + (slim - 1.8) * 0.05), turn: clamp(1 + (low - 2.2) * 0.03) };
}

export async function parseScan(buffer) {
  const gltf = await gltfLoader().parseAsync(buffer, '');
  return gltf.scene;
}

// ---------- storage (IndexedDB; cars stay in this browser) ----------
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('jojoracer', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('cars', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  try {
    const d = await db();
    return await new Promise((res, rej) => {
      const t = d.transaction('cars', mode), st = t.objectStore('cars');
      const r = fn(st);
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  } catch (e) { console.warn('storage unavailable', e); return null; }
}
const dbAll = () => tx('readonly', (s) => s.getAll());
const dbPut = (rec) => tx('readwrite', (s) => s.put(rec));
const dbDel = (id) => tx('readwrite', (s) => s.delete(id));

// ---------- thumbnails ----------
let th;
function thumbRig() {
  if (th) return th;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setClearColor(0xcfe9ff, 1);
  r.setSize(240, 180);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x445544, 1.6));
  const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(4, 8, 6); sc.add(dl);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.2, 40), plastic(0x2f9a3e));
  plate.position.y = -0.1; sc.add(plate);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 3), new THREE.MeshBasicMaterial({ color: 0xfe8a18 }));
  arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.1, 3.0); sc.add(arrow);
  const cam = new THREE.PerspectiveCamera(36, 240 / 180, 0.1, 100);
  cam.position.set(6.5, 4.6, 7.5); cam.lookAt(0, 0.8, 0);
  th = { r, sc, cam, arrow };
  return th;
}
export function renderThumb(obj, opt = {}) {
  const { r, sc, cam, arrow } = thumbRig();
  const o = obj.clone(true);
  sc.add(o);
  arrow.visible = opt.arrow !== false;
  if (opt.look) { cam.position.set(...opt.look.pos); cam.lookAt(...opt.look.at); }
  else { cam.position.set(6.5, 4.6, 7.5); cam.lookAt(0, 0.8, 0); }
  r.render(sc, cam);
  const url = r.domElement.toDataURL('image/jpeg', 0.82);
  sc.remove(o);
  return url;
}

// ---------- registry ----------
export class Garage {
  constructor() { this.cars = []; this.onChange = () => {}; }

  async init() {
    for (const b of BUILTINS) {
      const { obj, seat } = makeBrickCar(b);
      this.cars.push({ ...b, builtin: true, obj, seat, thumb: renderThumb(obj) });
    }
    const saved = (await dbAll()) || [];
    saved.sort((a, b) => a.createdAt - b.createdAt);
    for (const rec of saved) {
      try { await this._addScan(rec); } catch (e) { console.warn('could not load saved car', rec.name, e); }
    }
  }

  async _addScan(rec) {
    const root = await parseScan(rec.buffer.slice(0));
    if (rec.frontYaw == null) rec.frontYaw = guessYaw(root);
    const { obj, tris, size } = normalize(root, rec.frontYaw);
    const car = { id: rec.id, name: rec.name, builtin: false, obj, root, tris, rec, stats: statsFromSize(size), seat: { y: size.y - 0.35, z: -0.3 }, thumb: renderThumb(obj) };
    this.cars.push(car);
    return car;
  }

  async addFromBuffer(buffer, name) {
    const rec = { id: 's-' + Date.now().toString(36), name: (name || 'My car').slice(0, 20), buffer, frontYaw: null, createdAt: Date.now() };
    const car = await this._addScan(rec);
    await dbPut(rec);
    this.onChange();
    return car;
  }

  async turn(id, dir) {
    const c = this.get(id);
    if (!c || c.builtin) return;
    c.rec.frontYaw = (c.rec.frontYaw + dir * Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    const { obj, size } = normalize(c.root, c.rec.frontYaw);
    c.obj = obj; c.stats = statsFromSize(size); c.seat = { y: size.y - 0.35, z: -0.3 }; c.thumb = renderThumb(obj);
    await dbPut(c.rec);
    this.onChange();
  }
  async rename(id, name) {
    const c = this.get(id);
    if (!c || c.builtin) return;
    c.name = c.rec.name = name.slice(0, 20) || 'My car';
    await dbPut(c.rec);
    this.onChange();
  }
  async remove(id) {
    const i = this.cars.findIndex((c) => c.id === id);
    if (i < 0 || this.cars[i].builtin) return;
    this.cars.splice(i, 1);
    await dbDel(id);
    this.onChange();
  }
  get(id) { return this.cars.find((c) => c.id === id); }
  spawn(id) { return (this.get(id) || this.cars[0]).obj.clone(true); }
  list() { return this.cars.map((c) => ({ id: c.id, name: c.name, thumb: c.thumb })); }
}
