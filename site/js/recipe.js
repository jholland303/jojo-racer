import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plastic } from './bricks.js';

// "Car code": a small JSON brick list that Claude or ChatGPT can write from photos or a
// description (see car-prompt.txt). This file reads it and builds the car out of bricks.
// Grid: 1 unit = 1 stud. x = left -> right, z = back -> front (front = biggest z),
// y = layers in brick heights (a plate is 1/3). Pieces fill [x, x+w] x [y, y+h] x [z, z+d].

const BRICK_H = 1.2;
export const RECIPE_COLORS = {
  white: 0xf4f4f4, 'light-grey': 0xa0a5a9, grey: 0xa0a5a9, gray: 0xa0a5a9, 'light-gray': 0xa0a5a9, 'dark-grey': 0x646765, 'dark-gray': 0x646765,
  black: 0x1b1b1b, red: 0xc91a09, 'dark-red': 0x7c1a1a, orange: 0xfe8a18, yellow: 0xf5cd2f, tan: 0xe4cd9e, brown: 0x6b3f22,
  lime: 0xbbe90b, green: 0x00852b, 'dark-green': 0x184632, 'light-blue': 0x5a93db, blue: 0x0055bf, 'dark-blue': 0x0a3463,
  teal: 0x36aebf, pink: 0xf7b6cf, magenta: 0xe95da2, purple: 0x81007b, gold: 0xd4a017, silver: 0xc0c4c8,
};
const SHAPES = new Set(['brick', 'tile', 'slope', 'slope-back', 'round']);
const LIMIT = { pieces: 400, w: 12, d: 24, h: 8 };

// Pull the JSON out of whatever was pasted (code fences, chat text around it, trailing commas).
export function looksLikeRecipe(text) { return /"bricks"\s*:/.test(text) && /\{/.test(text); }
export function parseRecipe(text) {
  if (typeof text !== 'string') throw new Error('No car code found.');
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('No car code found. Copy the whole code block from the chat.');
  let src = text.slice(a, b + 1).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/,\s*([}\]])/g, '$1');
  let j;
  try { j = JSON.parse(src); } catch { throw new Error('The car code is cut off or has a typo. Copy the whole code block again.'); }
  if (!j || !Array.isArray(j.bricks) || !j.bricks.length) throw new Error('The car code has no bricks in it.');
  const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
  const third = (v) => { const r = Math.round(v * 3) / 3; return Math.abs(r - v) < 0.05 ? r : v; };
  const color = (c) => {
    if (typeof c === 'number') return c;
    const s = String(c || 'red').trim().toLowerCase();
    if (s === 'glass' || s === 'clear' || s === 'trans-clear') return 'glass';
    if (/^#?[0-9a-f]{6}$/.test(s)) return parseInt(s.replace('#', ''), 16);
    return RECIPE_COLORS[s] ?? RECIPE_COLORS[s.replace(/\s+/g, '-')] ?? RECIPE_COLORS.red;
  };
  const bricks = j.bricks.slice(0, LIMIT.pieces).map((p) => {
    if (Array.isArray(p)) p = { x: p[0], y: p[1], z: p[2], w: p[3], d: p[4], h: p[5], color: p[6], shape: p[7] };
    const shape = SHAPES.has(String(p.shape || '').toLowerCase()) ? String(p.shape).toLowerCase() : 'brick';
    return {
      x: num(p.x), y: Math.max(0, third(num(p.y))), z: num(p.z),
      w: Math.min(LIMIT.w, Math.max(0.5, num(p.w, 1))), d: Math.min(LIMIT.d, Math.max(0.5, num(p.d, 1))),
      h: Math.min(LIMIT.h, Math.max(0.2, third(num(p.h, 1)))), color: color(p.color), shape,
    };
  });
  const wheels = (Array.isArray(j.wheels) ? j.wheels : []).slice(0, 6).map((w) => ({
    z: num(typeof w === 'object' ? w.z : w), size: ['small', 'medium', 'big'].includes(String(w.size).toLowerCase()) ? String(w.size).toLowerCase() : 'medium',
    hub: color(w.color || w.hub || 'light-grey'),
  }));
  const seat = j.seat && Number.isFinite(+j.seat.z) ? { x: num(j.seat.x, NaN), z: +j.seat.z } : null;
  const name = String(j.name || 'My car').replace(/\s+/g, ' ').trim().slice(0, 20) || 'My car';
  return { name, bricks, wheels, seat };
}

let rbox, stud, cyl, glassMat;
const mats = new Map();
const matFor = (c) => {
  if (c === 'glass') return glassMat || (glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.5 }));
  if (!mats.has(c)) mats.set(c, plastic(c));
  return mats.get(c);
};
function slopeGeo(w, h, d, back) {
  // side profile in (z, y), extruded across x; low end is the plate-high lip
  const lip = Math.min(0.4, h * 0.34), s = new THREE.Shape();
  if (!back) { s.moveTo(0, 0); s.lineTo(d, 0); s.lineTo(d, lip); s.lineTo(Math.min(d, 0.5), h); s.lineTo(0, h); }
  else { s.moveTo(0, 0); s.lineTo(d, 0); s.lineTo(d, h); s.lineTo(Math.max(0, d - 0.5), h); s.lineTo(0, lip); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); // extrude along +x: shape z->z, y->y
  g.translate(w, 0, 0);
  g.translate(-w / 2, -h / 2, -d / 2);
  return g;
}

// Build the car. Returns a group (front = +Z, unscaled, wheels on the ground) and a seat marker inside it.
export function buildRecipe(r) {
  rbox = rbox || new RoundedBoxGeometry(1, 1, 1, 2, 0.05);
  stud = stud || new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14).translate(0, 0.1, 0);
  cyl = cyl || new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  // centre the car on x and z
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const b of r.bricks) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z + b.d); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const maxR = r.wheels.reduce((m, w) => Math.max(m, { small: 0.9, medium: 1.25, big: 1.7 }[w.size]), 0);
  const lift = maxR * 0.55; // body rides above the ground between the wheels
  const byMat = new Map();
  const push = (mat, g) => { if (!byMat.has(mat)) byMat.set(mat, []); byMat.get(mat).push(g.index ? g.toNonIndexed() : g); };
  const M = new THREE.Matrix4();
  const top = (b) => b.y + b.h;
  for (const b of r.bricks) {
    const mat = matFor(b.color), W = b.w * 0.98, H = b.h * BRICK_H - 0.02, D = b.d * 0.98;
    const px = b.x + b.w / 2 - cx, py = b.y * BRICK_H + b.h * BRICK_H / 2 + lift, pz = b.z + b.d / 2 - cz;
    let g;
    if (b.shape === 'round') g = cyl.clone().applyMatrix4(M.makeScale(Math.min(b.w, b.d) * 0.98, H, Math.min(b.w, b.d) * 0.98));
    else if (b.shape === 'slope' || b.shape === 'slope-back') g = slopeGeo(W, H, D, b.shape === 'slope-back');
    else g = rbox.clone().applyMatrix4(M.makeScale(W, H, D));
    g.translate(px, py, pz);
    push(mat, g);
    // studs on every uncovered stud spot of a brick or round top
    if (b.shape === 'brick' || b.shape === 'round') {
      for (let i = 0; i < Math.max(1, Math.floor(b.w)); i++) for (let k = 0; k < Math.max(1, Math.floor(b.d)); k++) {
        const sx = b.x + i + 0.5, sz = b.z + k + 0.5;
        if (b.shape === 'round' && (Math.floor(b.w) > 1 || Math.floor(b.d) > 1) && !(i === 0 && k === 0)) continue;
        const covered = r.bricks.some((o) => o !== b && Math.abs(o.y - top(b)) < 0.1 && sx > o.x && sx < o.x + o.w && sz > o.z && sz < o.z + o.d);
        if (covered) continue;
        const sg = stud.clone();
        sg.translate(b.shape === 'round' ? px : sx - cx, top(b) * BRICK_H + lift, b.shape === 'round' ? pz : sz - cz);
        push(mat, sg);
      }
    }
  }
  const car = new THREE.Group();
  for (const [mat, list] of byMat) {
    const m = new THREE.Mesh(mergeGeometries(list.map((g) => { const n = g.clone(); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; })), mat);
    m.castShadow = true; car.add(m);
  }
  // wheels: both sides of the body at each axle; userData.wheel so the game spins them
  const tyre = plastic(0x1b1b1b, { roughness: 0.7 });
  for (const w of r.wheels) {
    const R = { small: 0.9, medium: 1.25, big: 1.7 }[w.size], width = R > 1.5 ? 1.2 : 0.9;
    for (const s of [-1, 1]) {
      const wg = new THREE.Group(); wg.userData.wheel = true;
      wg.position.set(s * ((x1 - x0) / 2 + width / 2 + 0.05), R, w.z - cz);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(R, R, width, 24).rotateZ(Math.PI / 2), tyre); t.castShadow = true; wg.add(t);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.55, width + 0.04, 16).rotateZ(Math.PI / 2), matFor(w.hub)); wg.add(hub);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, R * 0.9, 0.18), matFor(w.hub)); wg.add(bar); // so you can see it spin
      car.add(wg);
    }
  }
  // the seat: on top of whatever is under the seat spot
  const sx = r.seat && Number.isFinite(r.seat.x) ? r.seat.x : (x0 + x1) / 2;
  const sz = r.seat ? r.seat.z : z0 + (z1 - z0) * 0.4;
  let floor = 0;
  // stack from the bottom up and stop at the first gap: the cockpit floor, not a roof above it
  const under = r.bricks.filter((b) => sx >= b.x && sx <= b.x + b.w && sz >= b.z && sz <= b.z + b.d).sort((a, b) => a.y - b.y);
  for (const b of under) if (b.y <= floor + 0.05) floor = Math.max(floor, top(b));
  const marker = new THREE.Object3D(); marker.name = 'seat';
  marker.position.set(0, floor * BRICK_H + lift, sz - cz);
  car.add(marker);
  return car;
}
