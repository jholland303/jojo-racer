import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { COLORS, plastic, brick } from './bricks.js';

export const CAR_LEN = 4.4;   // every car is scaled to this length (game units)
export const MAX_H = 3.4;

// ---------- built-in brick cars (forward = +Z) ----------
function wheel(r, w) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), plastic(COLORS.black, { roughness: 0.7 }));
  tire.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.04, 12), plastic(COLORS.grey));
  hub.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire, hub);
  g.userData.wheel = true;
  return g;
}
function glass() { return new THREE.MeshStandardMaterial({ color: 0x9fd3ff, roughness: 0.05, transparent: true, opacity: 0.55 }); }

const BUILTINS = [
  { id: 'b-rocket', name: 'Red Rocket', color: COLORS.red, style: 'racer', stats: { speed: 1.04, turn: 0.97 } },
  { id: 'b-box', name: 'Blue Box', color: COLORS.blue, style: 'truck', stats: { speed: 0.97, turn: 1.04 } },
  { id: 'b-buggy', name: 'Sunny Buggy', color: COLORS.yellow, style: 'buggy', stats: { speed: 1.0, turn: 1.0 } },
  { id: 'b-machine', name: 'Green Machine', color: COLORS.green, style: 'spoiler', stats: { speed: 1.02, turn: 0.99 } },
  { id: 'b-snow', name: 'Snowball', color: COLORS.white, style: 'truck', stats: { speed: 0.98, turn: 1.03 } },
  { id: 'b-tiger', name: 'Tiger', color: COLORS.orange, style: 'racer', stats: { speed: 1.01, turn: 1.0 } },
];

function makeBrickCar({ color, style }) {
  const g = new THREE.Group();
  const add = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };
  const big = style === 'buggy';
  const wr = big ? 0.75 : 0.55, ww = big ? 0.6 : 0.45;
  add(brick(2.4, 0.4, 4.4, COLORS.dgrey, false), 0, wr * 0.9, 0);                // chassis plate
  if (style === 'truck') {
    add(brick(2.4, 1.2, 1.6, color), 0, wr * 0.9 + 0.8, 1.2);                     // hood
    add(brick(2.4, 1.6, 1.6, color, false), 0, wr * 0.9 + 1.0, -0.4);             // cab
    add(brick(2.4, 0.4, 1.6, COLORS.white), 0, wr * 0.9 + 2.0, -0.4);             // roof
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.06), glass()); add(w, 0, wr * 0.9 + 1.4, 0.42);
    add(brick(2.4, 0.8, 1.2, COLORS.grey), 0, wr * 0.9 + 0.6, -1.6);              // bed
  } else {
    add(brick(2.4, 0.8, 4.0, color), 0, wr * 0.9 + 0.6, 0.1);                      // body
    add(brick(1.6, 0.8, 1.6, style === 'buggy' ? COLORS.black : COLORS.white, style !== 'buggy'), 0, wr * 0.9 + 1.4, -0.5);
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 0.06), glass());
    w.rotation.x = -0.35; add(w, 0, wr * 0.9 + 1.45, 0.4);
    if (style === 'racer') add(brick(0.8, 0.4, 0.8, COLORS.yellow), 0, wr * 0.9 + 1.2, 1.5);
    if (style === 'spoiler') {
      add(brick(0.4, 0.8, 0.4, COLORS.black, false), -0.8, wr * 0.9 + 1.4, -1.8);
      add(brick(0.4, 0.8, 0.4, COLORS.black, false), 0.8, wr * 0.9 + 1.4, -1.8);
      add(brick(2.4, 0.3, 0.8, COLORS.yellow), 0, wr * 0.9 + 1.9, -1.8);
    }
    if (style === 'buggy') {
      const bar = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.09, 8, 20, Math.PI), plastic(COLORS.black));
      add(bar, 0, wr * 0.9 + 1.0, -1.2);
    }
  }
  // headlights
  for (const x of [-0.8, 0.8]) add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.06), new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xfff0a0, emissiveIntensity: 0.6 })), x, wr * 0.9 + 0.6, 2.13);
  for (const [x, z] of [[-1.35, 1.4], [1.35, 1.4], [-1.35, -1.4], [1.35, -1.4]]) add(wheel(wr, ww), x, wr, z);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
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
    const r = indexedDB.open('brickracers', 1);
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
  th = { r, sc, cam };
  return th;
}
export function renderThumb(obj) {
  const { r, sc, cam } = thumbRig();
  const o = obj.clone(true);
  sc.add(o);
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
      const obj = makeBrickCar(b);
      this.cars.push({ ...b, builtin: true, obj, thumb: renderThumb(obj) });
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
    const car = { id: rec.id, name: rec.name, builtin: false, obj, root, tris, rec, stats: statsFromSize(size), thumb: renderThumb(obj) };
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
    c.obj = obj; c.stats = statsFromSize(size); c.thumb = renderThumb(obj);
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
