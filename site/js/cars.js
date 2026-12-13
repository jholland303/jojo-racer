import { cloud } from './cloud.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS, plastic, canvasTexture, drawWeb, STUD_R, STUD_H } from './bricks.js';
import { cleanScan, lighten, brickify } from './scanclean.js';
import { parseRecipe, buildRecipe } from './recipe.js';

export const CAR_LEN = 4.4;   // every car is scaled to this length (game units)
export const MAX_H = 3.4;
export const MAX_CUSTOM = 20;   // custom cars per garage (account)
export const FULL_MSG = `The garage is full (${MAX_CUSTOM} cars). Delete a car in the Garage on the big screen to make room.`;

// ---------- built-in brick cars (forward = +Z) ----------
// Each car is a handful of bevelled bricks, side-profile prisms and studs that get merged into one
// mesh per material, plus four wheels (userData.wheel, spun by the host) and a few printed decals.
const TAU = Math.PI * 2;
const geoCache = new Map();
function flat(g) {
  if (g.index) g = g.toNonIndexed();
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
}
const cached = (key, make) => { let g = geoCache.get(key); if (!g) geoCache.set(key, g = flat(make())); return g; };
const f3 = (n) => Math.round(n * 1000) / 1000;

// Box with chamfered edges and flat faces, like a moulded brick.
function cbox(w, h, l, r = 0.035) {
  r = Math.min(r, Math.min(w, h, l) * 0.42);
  return cached(`b${f3(w)},${f3(h)},${f3(l)},${f3(r)}`, () => {
    const H = [w / 2, h / 2, l / 2], P = [];
    const v = (s, a) => s.map((si, i) => si * (i === a ? H[i] : H[i] - r));
    const tri = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * (a[0] + b[0] + c[0]) + ny * (a[1] + b[1] + c[1]) + nz * (a[2] + b[2] + c[2]) < 0) P.push(...a, ...c, ...b); else P.push(...a, ...b, ...c);
    };
    const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      for (const s of [-1, 1]) {
        const f = (u, w2) => { const sg = [0, 0, 0]; sg[a] = s; sg[b] = u; sg[c] = w2; return v(sg, a); };
        quad(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1));                                  // face
        for (const t of [-1, 1]) {                                                      // edge between faces a and b
          const e = (u, ax) => { const sg = [0, 0, 0]; sg[a] = s; sg[b] = t; sg[c] = u; return v(sg, ax); };
          quad(e(-1, a), e(1, a), e(1, b), e(-1, b));
        }
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.computeVertexNormals();
    return g;
  });
}
const cyl = (r0, r1, h, seg = 12) => cached(`c${f3(r0)},${f3(r1)},${f3(h)},${seg}`, () => new THREE.CylinderGeometry(r0, r1, h, seg));
const ball = (r, ws = 10, hs = 8) => cached(`s${f3(r)},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
const studG = () => cached('stud', () => {
  const top = new THREE.CircleGeometry(STUD_R, 12); top.rotateX(-Math.PI / 2); top.translate(0, STUD_H / 2, 0);
  return mergeGeometries([flat(new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 12, 1, true)), flat(top)]);
});

// Side profile [[z, y], ...] extruded across the car (X), with a small bevel.
function prismGeo(pts, width, bevel = 0.03) {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  let g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 });
  g.rotateY(-Math.PI / 2); g.translate(width / 2 - bevel, 0, 0);
  return flat(toCreasedNormals(flat(g), 0.6));
}
function arcPts(cz, cy, r, a0, a1, n = 10) {
  const o = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return o;
}
// Underside of a body from z0 to z1 at height yb, with a wheel arch [zc, yc, R] cut for each wheel.
function underside(z0, z1, yb, arches) {
  const o = [[z0, yb]];
  for (const [zc, yc, R] of arches) { const a = Math.asin((yb - yc) / R); o.push(...arcPts(zc, yc, R, Math.PI - a, a)); }
  o.push([z1, yb]);
  return o;
}

// Wheel: tyre + rim meshes in a group the host spins around X.
function wheel(r, w, rimColor, { tread = 0, bars = 3, rimR = 0.62, barT = 0.26 } = {}) {
  const ri = r * rimR, a = w / 2, key = `${f3(r)},${f3(w)},${tread},${bars},${rimR},${barT}`;
  const tyre = cached('ty' + key, () => {
    const c = Math.min(0.09, r * 0.16);
    const lathe = new THREE.LatheGeometry([[ri, -a], [r - c, -a], [r, -a + c], [r, a - c], [r - c, a], [ri, a]].map((p) => new THREE.Vector2(p[0], p[1])), 20);
    const parts = [flat(toCreasedNormals(flat(lathe), 0.5)), flat(new THREE.CylinderGeometry(ri, ri, w - 0.16, 16))];
    parts.forEach((p) => p.rotateZ(-Math.PI / 2));
    for (let i = 0; i < tread; i++) for (const s of [-1, 1]) {
      const b = flat(new THREE.BoxGeometry(w * 0.5, 0.11, TAU * r / tread * 0.5));
      b.translate(s * w * 0.25, r - 0.01, 0); b.rotateX((i + (s > 0 ? 0.5 : 0)) * TAU / tread);
      parts.push(b);
    }
    return mergeGeometries(parts);
  });
  const rim = cached('rm' + key, () => {
    const a2 = a + 0.012;
    const lip = flat(new THREE.LatheGeometry([[ri - 0.09, -a2], [ri + 0.015, -a2], [ri + 0.015, a2], [ri - 0.09, a2]].map((p) => new THREE.Vector2(p[0], p[1])), 20));
    lip.rotateZ(-Math.PI / 2);
    const parts = [lip];
    for (let i = 0; i < bars; i++) { const b = cbox(w + 0.03, (ri - 0.03) * 2, ri * barT, 0.02).clone(); b.rotateX(i * Math.PI / bars); parts.push(b); }
    const hub = flat(new THREE.CylinderGeometry(ri * 0.3, ri * 0.3, w + 0.09, 10)); hub.rotateZ(Math.PI / 2); parts.push(hub);
    return mergeGeometries(parts);
  });
  const g = new THREE.Group();
  const t = new THREE.Mesh(tyre, plastic(0x141414, { roughness: 0.82 }));
  const m = new THREE.Mesh(rim, typeof rimColor === 'number' ? plastic(rimColor) : rimColor);
  t.castShadow = true;
  g.add(t, m);
  g.userData.wheel = true;
  return g;
}

// Collects parts per material and merges them when the car is finished.
function kit() {
  const g = new THREE.Group(), bins = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const K = {
    g,
    putM(geo, mat, m) { const c = geo.clone().applyMatrix4(m); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(c); },
    put(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = null) {
      q.setFromEuler(e.set(rx, ry, rz));
      if (s) sc.set(s[0], s[1], s[2]); else sc.set(1, 1, 1);
      K.putM(geo, mat, m4.compose(p.set(x, y, z), q, sc));
    },
    box(mat, w, h, l, x, y, z, rx = 0, ry = 0, rz = 0) { K.put(cbox(w, h, l), mat, x, y, z, rx, ry, rz); },
    prism(mat, pts, width, x = 0, bevel = 0.03) { const pg = prismGeo(pts, width, bevel); pg.translate(x, 0, 0); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(pg); },
    // Bar from a to b: square (chamfered) or round.
    beam(mat, a, b, t, round = false) {
      va.set(a[0], a[1], a[2]); vb.set(b[0], b[1], b[2]);
      const len = va.distanceTo(vb);
      q.setFromUnitVectors(UP, p.copy(vb).sub(va).normalize());
      K.putM(round ? cyl(t / 2, t / 2, len, 8) : cbox(t, len, t, 0.02), mat, m4.compose(va.add(vb).multiplyScalar(0.5), q, sc.set(1, 1, 1)));
    },
    studs(mat, xs, zs, y) { for (const x of xs) for (const z of zs) K.put(studG(), mat, x, y + STUD_H / 2, z); },
    // Printed plane. normal/right are unit vectors; "up" on the print is normal x right.
    decal(mat, w, h, pos, normal, right) {
      const n = new THREE.Vector3(...normal).normalize(), r = new THREE.Vector3(...right).normalize(), u = new THREE.Vector3().crossVectors(n, r);
      const mesh = new THREE.Mesh(cached(`p${f3(w)},${f3(h)}`, () => new THREE.PlaneGeometry(w, h)), mat);
      mesh.matrix.makeBasis(r, u, n).setPosition(pos[0] + n.x * 0.012, pos[1] + n.y * 0.012, pos[2] + n.z * 0.012);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      g.add(mesh);
      return mesh;
    },
    // Decal lying on a slope of the side profile, from p0 (bottom of the print) to p1 (top), [z, y] each.
    slope(mat, w, p0, p1, x = 0) {
      const dz = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dz, dy), s = dz < 0 ? 1 : -1;
      return K.decal(mat, w, len, [x, (p0[1] + p1[1]) / 2, (p0[0] + p1[0]) / 2], [0, -dz * s / len, dy * s / len], [s, 0, 0]);
    },
    side(mat, w, h, s, x, y, z) { return K.decal(mat, w, h, [s * x, y, z], [s, 0, 0], [0, 0, -s]); },
    wheels(mk, x, zs) { for (const z of zs) for (const s of [-1, 1]) { const wh = mk(); wh.position.set(s * x, wh.userData.r, z); g.add(wh); } },
    done() {
      for (const [mat, list] of bins) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = true; g.add(mesh); list.forEach((x) => x.dispose()); }
      bins.clear();
      return g;
    },
  };
  return K;
}

// ---- prints
const texCache = new Map();
function print(key, w, h, draw, opt = {}) {
  if (!texCache.has(key)) {
    const map = canvasTexture(w, h, draw);
    texCache.set(key, new THREE.MeshStandardMaterial({ map, roughness: 0.35, transparent: !opt.cut && !opt.solid, alphaTest: opt.cut ? 0.5 : 0, side: opt.cut ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  return texCache.get(key);
}
const FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
// Windshield with cartoon eyes; lids take the body colour.
const eyesPrint = (iris, lid, look = 0) => print(`eyes${iris}${lid}`, 512, 240, (x, w, h) => {
  x.fillStyle = '#1b1b1b'; rr(x, 0, 0, w, h, 34); x.fill();
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f7fbff'); g.addColorStop(1, '#d5e9f8');
  x.fillStyle = g; rr(x, 12, 12, w - 24, h - 24, 26); x.fill();
  x.save(); rr(x, 12, 12, w - 24, h - 24, 26); x.clip();
  for (const cx of [150, 362]) {
    x.fillStyle = iris; x.beginPath(); x.arc(cx + look, 138, 62, 0, 7); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 6; x.beginPath(); x.arc(cx + look, 138, 59, 0, 7); x.stroke();
    x.fillStyle = '#111'; x.beginPath(); x.arc(cx + look, 138, 30, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + look + 20, 116, 13, 0, 7); x.fill();
  }
  x.fillStyle = lid; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, 70); x.quadraticCurveTo(w * 0.75, 48, w / 2, 78); x.quadraticCurveTo(w * 0.25, 48, 0, 70); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 70); x.quadraticCurveTo(w * 0.25, 48, w / 2, 78); x.quadraticCurveTo(w * 0.75, 48, w, 70); x.stroke();
  x.restore();
}, { solid: true });
// Lightning bolt and 95. dir = 1 when the front of the car is on the right of the print.
const boltPrint = (dir) => print('bolt' + dir, 512, 200, (x, w, h) => {
  x.save(); if (dir < 0) { x.translate(w, 0); x.scale(-1, 1); }
  x.lineJoin = 'round';
  const bolt = () => { x.beginPath(); x.moveTo(504, 22); x.lineTo(236, 62); x.lineTo(268, 98); x.lineTo(8, 168); x.lineTo(250, 150); x.lineTo(222, 116); x.closePath(); };
  x.strokeStyle = '#7a1200'; x.lineWidth = 16; bolt(); x.stroke();
  const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#ff7a00'); g.addColorStop(0.55, '#ffc400'); g.addColorStop(1, '#fff06a');
  x.fillStyle = g; bolt(); x.fill();
  x.restore();
  x.font = `italic 900 118px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const tx = dir > 0 ? 150 : w - 150;
  x.strokeStyle = '#7a1200'; x.lineWidth = 20; x.strokeText('95', tx, 108);
  x.strokeStyle = '#fff'; x.lineWidth = 9; x.strokeText('95', tx, 108);
  x.fillStyle = '#ffb300'; x.fillText('95', tx, 108);
});
const smilePrint = () => print('smile', 512, 128, (x, w, h) => {
  x.fillStyle = '#16090a'; x.beginPath(); x.moveTo(40, 30); x.quadraticCurveTo(w / 2, 62, w - 40, 30); x.quadraticCurveTo(w - 70, 122, w / 2, 122); x.quadraticCurveTo(70, 122, 40, 30); x.fill();
  x.fillStyle = '#f4f4f4'; x.beginPath(); x.moveTo(70, 40); x.quadraticCurveTo(w / 2, 68, w - 70, 40); x.lineTo(w - 82, 66); x.quadraticCurveTo(w / 2, 94, 82, 66); x.closePath(); x.fill();
  x.fillStyle = '#e2586a'; x.beginPath(); x.ellipse(w / 2, 112, 90, 20, 0, 0, 7); x.fill();
});
const materMouth = () => print('mmouth', 512, 200, (x, w, h) => {
  x.fillStyle = '#2a1509'; x.beginPath(); x.moveTo(30, 40); x.quadraticCurveTo(w / 2, 10, w - 30, 40); x.quadraticCurveTo(w - 60, 190, w / 2, 190); x.quadraticCurveTo(60, 190, 30, 40); x.fill();
  x.fillStyle = '#c66a72'; x.beginPath(); x.ellipse(w / 2, 168, 120, 26, 0, 0, 7); x.fill();
});
function blotches(x, w, h, colors, n, seed, rad = 26) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { x.fillStyle = colors[i % colors.length]; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 6 + rnd() * rad, 5 + rnd() * rad * 0.6, rnd() * 3, 0, 7); x.fill(); }
}
const materDoor = (dir) => print('mdoor' + dir, 384, 256, (x, w, h) => {
  x.fillStyle = '#5fa39c'; rr(x, 14, 12, w - 28, h - 24, 22); x.fill();
  x.save(); rr(x, 14, 12, w - 28, h - 24, 22); x.clip();
  blotches(x, w, h, ['#6f3a1d', '#8a4b2a', '#7d4424', 'rgba(111,58,29,.7)'], 34, dir > 0 ? 7 : 91);
  x.fillStyle = '#5fa39c'; x.globalAlpha = 0.85; x.beginPath(); x.ellipse(w / 2, h / 2, 132, 72, 0, 0, 7); x.fill(); x.globalAlpha = 1;
  x.fillStyle = '#f3ead2'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `900 78px ${FONT}`; x.fillText('TOW', w / 2, h / 2 - 22);
  x.font = `700 30px ${FONT}`; x.fillText('& SALVAGE', w / 2, h / 2 + 44);
  blotches(x, w, h, ['rgba(111,58,29,.8)', 'rgba(138,75,42,.8)'], 16, dir > 0 ? 33 : 57, 12);
  x.restore();
  x.strokeStyle = 'rgba(60,30,12,.7)'; x.lineWidth = 5; rr(x, 14, 12, w - 28, h - 24, 22); x.stroke();
});
const rustPrint = (seed, w2, h2) => print(`rust${seed}`, w2, h2, (x, w, h) => {
  blotches(x, w, h, ['rgba(95,163,156,.9)', 'rgba(95,163,156,.75)', 'rgba(110,56,28,.9)', 'rgba(160,96,52,.8)'], 16, seed, 30);
  x.globalCompositeOperation = 'destination-in';
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.52); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
function spiderMark(x, cx, cy, s, color) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = color; x.strokeStyle = color; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 7;
  x.beginPath(); x.ellipse(0, 20, 15, 30, 0, 0, 7); x.fill();
  x.beginPath(); x.ellipse(0, -18, 12, 15, 0, 0, 7); x.fill();
  for (const sx of [-1, 1]) {
    for (const [y0, mx, my, ex, ey] of [[-12, 34, -34, 44, -72], [-4, 48, -18, 70, -40], [8, 46, 26, 68, 50], [18, 32, 44, 42, 84]]) {
      x.beginPath(); x.moveTo(sx * 8, y0); x.lineTo(sx * mx, my); x.lineTo(sx * ex, ey); x.stroke();
    }
  }
  x.restore();
}
const webHood = () => print('webhood', 512, 320, (x, w, h) => {
  x.lineCap = 'round';
  drawWeb(x, w / 2, h + 10, 190, '#e4002b', 9);
  x.clearRect(w / 2 - 78, 96, 156, 190);
  spiderMark(x, w / 2, 190, 1.25, '#ff1238');
});
const webSide = (dir) => print('webside' + dir, 512, 200, (x, w, h) => {
  x.save(); if (dir < 0) { x.translate(w, 0); x.scale(-1, 1); }
  drawWeb(x, w + 10, -10, 150, '#e4002b', 8);
  x.strokeStyle = '#e4002b'; x.lineWidth = 9; x.lineCap = 'round';
  x.beginPath(); x.moveTo(20, 172); x.lineTo(300, 172); x.lineTo(350, 140); x.stroke();
  spiderMark(x, 150, 92, 0.78, '#ff1238');
  x.restore();
});
const spiderBack = () => print('spiderback', 256, 256, (x, w, h) => { spiderMark(x, w / 2, h / 2 + 6, 1.35, '#ff1238'); });
const sunPrint = () => print('sun', 256, 256, (x, w, h) => {
  x.translate(w / 2, h / 2);
  x.fillStyle = '#fe8a18';
  for (let i = 0; i < 12; i++) { x.rotate(TAU / 12); x.beginPath(); x.moveTo(-18, -74); x.lineTo(0, -122); x.lineTo(18, -74); x.fill(); }
  x.beginPath(); x.arc(0, 0, 76, 0, 7); x.fill();
  x.fillStyle = '#ffb21a'; x.beginPath(); x.arc(0, 0, 64, 0, 7); x.fill();
  x.fillStyle = '#1b1b1b'; rr(x, -50, -26, 44, 28, 10); x.fill(); rr(x, 6, -26, 44, 28, 10); x.fill(); x.fillRect(-10, -22, 20, 7);
  x.strokeStyle = '#1b1b1b'; x.lineWidth = 8; x.lineCap = 'round'; x.beginPath(); x.arc(0, 8, 34, 0.5, Math.PI - 0.5); x.stroke();
});
const buggySide = (dir) => print('bside' + dir, 512, 200, (x, w, h) => {
  x.save(); if (dir < 0) { x.translate(w, 0); x.scale(-1, 1); }
  x.fillStyle = '#fe8a18'; x.beginPath(); x.moveTo(10, 150); x.lineTo(500, 110); x.lineTo(500, 150); x.lineTo(10, 190); x.fill();
  x.fillStyle = '#e4002b'; x.beginPath(); x.moveTo(10, 126); x.lineTo(500, 86); x.lineTo(500, 100); x.lineTo(10, 140); x.fill();
  x.restore();
  x.font = `italic 900 84px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.strokeStyle = '#fff'; x.lineWidth = 14; x.strokeText('SUNNY', w / 2, 62);
  x.fillStyle = '#e4002b'; x.fillText('SUNNY', w / 2, 62);
});
const meshPrint = () => print('mesh', 256, 256, (x, w, h) => {
  x.strokeStyle = '#151515'; x.lineWidth = 10;
  for (let i = 0; i <= 6; i++) { const t = i * w / 6; x.beginPath(); x.moveTo(t, 0); x.lineTo(t, h); x.stroke(); x.beginPath(); x.moveTo(0, t); x.lineTo(w, t); x.stroke(); }
  x.lineWidth = 16; x.strokeRect(0, 0, w, h);
}, { cut: true });
function bobcatWord(x, cx, cy, px, fill, stroke) {
  x.font = `italic 900 ${px}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (stroke) { x.strokeStyle = stroke; x.lineWidth = px * 0.14; x.strokeText('BOBCAT', cx, cy); }
  x.fillStyle = fill; x.fillText('BOBCAT', cx, cy);
}
const bobcatArm = () => print('bcarm', 512, 80, (x, w, h) => { bobcatWord(x, w / 2, h / 2 + 2, 62, '#f4f4f4'); });
const bobcatRear = () => print('bcrear', 512, 320, (x, w, h) => {
  x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1b1b1b'; rr(x, 56, 22, w - 112, 120, 14); x.fill();
  x.fillStyle = '#3a3d42'; for (let i = 0; i < 6; i++) x.fillRect(70, 34 + i * 18, w - 140, 9);
  x.fillStyle = '#e8401c'; x.beginPath(); x.moveTo(0, 168); x.lineTo(w, 168); x.lineTo(w, 196); x.lineTo(0, 196); x.fill();
  x.fillStyle = '#1b1b1b'; x.fillRect(0, 196, w, 8);
  bobcatWord(x, w / 2, 256, 78, '#e8401c', '#1b1b1b');
}, { solid: true });
const bobcatSide = (dir) => print('bcside' + dir, 512, 128, (x, w, h) => {
  x.fillStyle = '#e8401c'; x.fillRect(0, 8, w, 22); x.fillStyle = '#1b1b1b'; x.fillRect(0, 30, w, 7);
  bobcatWord(x, w / 2, 84, 62, '#1b1b1b');
});
const denaliGrille = () => print('dgrille', 512, 256, (x, w, h) => {
  const chrome = x.createLinearGradient(0, 0, 0, h); chrome.addColorStop(0, '#ffffff'); chrome.addColorStop(0.45, '#c9ced6'); chrome.addColorStop(0.55, '#8e949e'); chrome.addColorStop(1, '#eef1f5');
  x.fillStyle = chrome; rr(x, 2, 2, w - 4, h - 4, 30); x.fill();
  x.fillStyle = '#0a0b0d'; rr(x, 20, 20, w - 40, h - 40, 18); x.fill();
  x.save(); rr(x, 20, 20, w - 40, h - 40, 18); x.clip();
  x.strokeStyle = '#d9dde3'; x.lineWidth = 5;
  for (let i = -8; i < 20; i++) { x.beginPath(); x.moveTo(i * 34, 0); x.lineTo(i * 34 + h * 0.6, h); x.stroke(); x.beginPath(); x.moveTo(i * 34 + h * 0.6, 0); x.lineTo(i * 34, h); x.stroke(); }
  x.restore();
  x.fillStyle = chrome; rr(x, 86, 86, w - 172, 84, 12); x.fill();
  x.fillStyle = '#0a0b0d'; rr(x, 94, 94, w - 188, 68, 8); x.fill();
  x.font = `900 58px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f1f3f6'; x.fillText('DENALI', w / 2, 131);
}, { solid: true });
const denaliRear = () => print('drear', 512, 200, (x, w, h) => {
  const chrome = x.createLinearGradient(0, 0, 0, 84); chrome.addColorStop(0, '#ffffff'); chrome.addColorStop(0.5, '#b9bec7'); chrome.addColorStop(1, '#eef1f5');
  x.fillStyle = chrome; rr(x, 4, 4, w - 8, 80, 14); x.fill();
  x.font = `900 60px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#0c0c0e'; x.fillText('DENALI', w / 2, 47);
  x.fillStyle = '#f4f4f4'; rr(x, 166, 108, 180, 84, 10); x.fill();
  x.strokeStyle = '#0c0c0e'; x.lineWidth = 5; rr(x, 170, 112, 172, 76, 8); x.stroke();
  x.font = `900 46px ${FONT}`; x.fillStyle = '#0055bf'; x.fillText('JOJO', w / 2, 152);
});
const denaliBadge = () => print('dbadge', 256, 64, (x, w, h) => {
  x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e6e9ee'; x.fillText('DENALI', w / 2, h / 2 + 2);
});

// ---- shared finishes
const padreSign = () => print('padre', 512, 96, (x, w, h) => {
  x.fillStyle = '#1f6fd1'; rr(x, 4, 4, w - 8, h - 8, 18); x.fill();
  x.font = `900 62px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText('PADRE ☀', w / 2, h / 2 + 3);
}, { solid: true });
const falconTop = () => print('falcontop', 512, 512, (x, w, h) => {
  const c = w / 2;
  x.fillStyle = '#c9ccd0'; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(60,64,70,.55)'; x.lineWidth = 5;
  for (const r of [70, 150, 235]) { x.beginPath(); x.arc(c, c, r, 0, TAU); x.stroke(); }
  for (let i = 0; i < 16; i++) { const a = i * TAU / 16; x.beginPath(); x.moveTo(c + Math.cos(a) * 70, c + Math.sin(a) * 70); x.lineTo(c + Math.cos(a) * 250, c + Math.sin(a) * 250); x.stroke(); }
  x.fillStyle = 'rgba(70,74,80,.55)';
  for (const [a, r, s] of [[0.4, 190, 46], [1.3, 110, 34], [2.2, 200, 52], [3.5, 120, 40], [4.4, 195, 44], [5.3, 170, 36], [5.9, 105, 28], [2.9, 215, 30]]) x.fillRect(c + Math.cos(a) * r - s / 2, c + Math.sin(a) * r - s / 2, s, s * 0.7);
  x.fillStyle = 'rgba(180,70,40,.5)'; x.fillRect(c + 120, c - 40, 60, 26); x.fillRect(c - 190, c + 60, 44, 22);
}, { solid: true });
const DARK = () => plastic(0x23262b, { roughness: 0.6 });
const CHROME = () => plastic(0xe8ebf0, { roughness: 0.14, metalness: 0.3 });
const GLASS = () => plastic(0x2a3a4c, { roughness: 0.04, metalness: 0.35 });
const LAMP = () => plastic(0xfff6c0, { emissive: 0xfff0a0, emissiveIntensity: 0.7 });
const LED = () => plastic(0xffffff, { emissive: 0xdfefff, emissiveIntensity: 0.9 });
const TAIL = () => plastic(0xff3030, { emissive: 0xff0000, emissiveIntensity: 0.7 });
const mkWheel = (r, w, rim, opt) => () => { const wh = wheel(r, w, rim, opt); wh.userData.r = r; return wh; };

const BUILTINS = [
  { id: 'b-lightning', name: 'Lightning McQueen', color: COLORS.red, style: 'stock', stats: { speed: 1.05, turn: 0.97 } },
  { id: 'b-tow', name: 'Mater', color: 0x8a4b2a, style: 'tow', stats: { speed: 0.96, turn: 1.05 } },
  { id: 'b-spider', name: 'Miles Mobile', color: 0x151515, style: 'spider', stats: { speed: 1.02, turn: 1.0 } },
  { id: 'b-buggy', name: 'Sunny Buggy', color: COLORS.yellow, style: 'buggy', stats: { speed: 1.0, turn: 1.01 } },
  { id: 'b-box', name: 'Bobcat', color: COLORS.white, style: 'bobcat', stats: { speed: 0.95, turn: 1.06 } },
  { id: 'b-machine', name: 'Black Denali', color: 0x0d0d10, style: 'denali', stats: { speed: 1.03, turn: 0.97 } },
  { id: 'b-padre', name: 'Padre Cart', color: 0x1f6fd1, style: 'padre', stats: { speed: 0.97, turn: 1.04 } },
  { id: 'b-falcon', name: 'Millennium Falcon', color: 0xc9ccd0, style: 'falcon', stats: { speed: 1.05, turn: 0.96 } },
];

const STYLES = {
  // Red race car: windshield eyes, grin, bolt and 95 on the doors, ducktail wing. Rider pops out of the roof.
  stock(K, color) {
    const red = plastic(color, { roughness: 0.24 }), r = 0.5, Z = 1.38, X = 1.17;
    K.prism(red, [[-2.14, 0.3], [2.1, 0.3], [2.2, 0.4], [2.2, 0.64], [2.1, 0.82], [1.85, 0.95], [1.4, 1.03], [0.8, 1.05], [-1.6, 1.05], [-2.0, 1.1], [-2.2, 1.2], [-2.2, 0.45]], 1.92);
    for (const s of [-1, 1]) {
      K.prism(red, [...underside(-2.1, 2.08, 0.3, [[-Z, r, 0.6], [Z, r, 0.6]]), [2.17, 0.45], [2.15, 0.7], [1.98, 0.98], [1.65, 1.17], [1.3, 1.22], [0.9, 1.14], [0.4, 0.98], [-0.4, 0.98], [-0.85, 1.1], [-1.25, 1.24], [-1.8, 1.24], [-2.12, 1.12], [-2.18, 0.6]], 0.5, s * X);
      K.box(red, 0.26, 0.5, 1.12, s * 0.75, 1.31, -0.45);                             // roof rails
      K.box(GLASS(), 0.03, 0.3, 0.8, s * 0.885, 1.33, -0.45);                          // side windows
      K.side(boltPrint(s), 1.46, 0.57, s, X + 0.25, 0.63, 0);
      K.put(ball(0.2), LAMP(), s * 0.62, 0.9, 1.94, 0.45, 0, 0, [1.15, 0.3, 0.8]);     // headlight stickers
      K.box(TAIL(), 0.5, 0.14, 0.04, s * 0.58, 0.92, -2.2);
      K.box(red, 0.12, 0.34, 0.26, s * 0.72, 1.3, -2.0);                               // wing posts
      K.beam(CHROME(), [s * 0.55, 0.42, -2.1], [s * 0.55, 0.42, -2.3], 0.14, true);    // exhausts
    }
    K.prism(red, [[0.1, 1.05], [0.9, 1.05], [0.28, 1.56], [0.1, 1.56]], 1.76);         // windshield wedge
    K.slope(eyesPrint('#2a7de1', '#d01012'), 1.56, [0.86, 1.083], [0.32, 1.527]);
    K.prism(red, [[-1.9, 1.05], [-1.0, 1.05], [-1.0, 1.56], [-1.15, 1.56], [-1.9, 1.07]], 1.76); // fastback
    K.box(GLASS(), 1.3, 0.03, 0.5, 0, 1.335, -1.515, -0.58);
    K.box(DARK(), 1.3, 0.04, 1.12, 0, 1.06, -0.45);                                    // cockpit floor
    K.box(red, 2.3, 0.1, 0.56, 0, 1.5, -2.0);                                          // wing
    K.studs(red, [-0.8, 0, 0.8], [-2.0], 1.55);
    K.studs(red, [-0.4, 0.4], [1.2], 1.03);
    K.decal(smilePrint(), 1.25, 0.3, [0, 0.49, 2.2], [0, 0, 1], [1, 0, 0]);
    K.wheels(mkWheel(r, 0.44, COLORS.red, { bars: 3, barT: 0.3 }), X, [Z, -Z]);
    return { y: 1.58, z: -0.42 };
  },

  // Rusty tow truck: eyes in the windshield, buck teeth, one working headlight, boom and hook. Rider rides in the bed.
  tow(K, color) {
    const brown = plastic(color, { roughness: 0.5 }), rust = plastic(0x6e3a1f, { roughness: 0.6 }), teal = plastic(0x5fa39c, { roughness: 0.5 }), steel = plastic(0x74777a, { roughness: 0.5 });
    const r = 0.55, Zf = 1.35, Zr = -1.3, X = 1.02;
    K.prism(brown, [...underside(-2.14, 2.14, 0.4, [[Zr, r, 0.67], [Zf, r, 0.67]]), [2.2, 0.5], [2.2, 1.24], [2.12, 1.34], [-2.14, 1.34], [-2.2, 1.26], [-2.2, 0.5]], 2.44);
    K.prism(brown, [[0.5, 1.34], [2.05, 1.34], [2.1, 1.45], [2.06, 1.68], [1.9, 1.8], [0.5, 1.8]], 1.5);             // hood
    K.prism(brown, [[-0.65, 1.34], [0.5, 1.34], [0.42, 2.38], [0.3, 2.46], [-0.55, 2.46], [-0.65, 2.38]], 2.2);      // cab
    K.decal(eyesPrint('#6f8f3a', '#8a4b2a'), 1.9, 0.76, [0, 1.99, 0.452], [0, 0.077, 0.997], [1, 0, 0]);
    K.box(teal, 2.0, 0.1, 0.76, 0, 2.5, -0.12);                                        // faded roof
    K.studs(teal, [-0.8, 0.8], [-0.12], 2.55);
    K.put(cyl(0.15, 0.17, 0.2, 12), plastic(0xff9a1a, { emissive: 0xff7a00, emissiveIntensity: 0.6 }), 0, 2.65, -0.12);
    K.box(DARK(), 1.0, 0.26, 0.04, 0, 1.57, 2.09);                                      // grille
    K.studs(brown, [-0.4, 0.4], [1.2], 1.8);
    K.put(cyl(0.16, 0.16, 0.2, 12), steel, 0, 1.9, 0.85);                               // air cleaner
    K.decal(materMouth(), 1.5, 0.56, [0, 0.86, 2.2], [0, 0, 1], [1, 0, 0]);
    for (const s of [-1, 1]) {
      K.box(plastic(COLORS.white), 0.27, 0.34, 0.1, s * 0.15, 0.93, 2.24);             // buck teeth
      K.put(cyl(0.19, 0.16, 0.34, 12), rust, s * 0.98, 1.53, 1.82, Math.PI / 2);        // headlight pods
      K.put(cyl(0.15, 0.15, 0.04, 12), s > 0 ? LAMP() : DARK(), s * 0.98, 1.53, 2.0, Math.PI / 2);
      K.box(GLASS(), 0.03, 0.5, 0.76, s * 1.105, 2.0, -0.08);
      K.side(materDoor(s), 1.2, 0.8, s, 1.22, 0.87, 0.03);
      K.side(rustPrint(s > 0 ? 5 : 11, 256, 96), 1.3, 0.42, s, 0.75, 1.57, 1.28);
      K.box(rust, 0.14, 0.26, 1.5, s * 1.12, 1.47, -1.42);                              // bed rails
      K.beam(rust, [s * 0.85, 1.36, -1.95], [s * 0.1, 2.36, -2.42], 0.15);              // boom
      K.box(TAIL(), 0.3, 0.16, 0.04, s * 0.85, 1.05, -2.2);
    }
    K.box(steel, 2.1, 0.04, 1.5, 0, 1.36, -1.42);                                       // bed floor
    K.box(rust, 2.38, 0.26, 0.14, 0, 1.47, -0.72);
    K.box(rust, 0.5, 0.16, 0.2, 0, 2.38, -2.43);                                        // boom head
    K.put(cyl(0.13, 0.13, 0.12, 10), steel, 0, 2.3, -2.5, 0, 0, Math.PI / 2);           // pulley
    K.beam(steel, [0, 2.24, -2.56], [0, 1.6, -2.56], 0.05, true);                       // cable
    K.put(cached('hook', () => new THREE.TorusGeometry(0.16, 0.05, 6, 12, Math.PI * 1.45)), steel, 0, 1.44, -2.56, 0, Math.PI / 2, -2.2);
    K.put(cyl(0.09, 0.09, 1.4, 8), steel, 1.0, 2.0, -0.78);                             // exhaust stack
    K.wheels(mkWheel(r, 0.46, 0x9aa7a2, { bars: 2, barT: 0.5 }), X, [Zf, Zr]);
    return { y: 1.6, z: -1.2 };
  },

  // Black and red street racer with web prints and a spider on the back.
  spider(K, color) {
    const blk = plastic(color, { roughness: 0.2 }), red = plastic(0xe4002b, { roughness: 0.25 }), hot = plastic(0xff4040, { emissive: 0xff0000, emissiveIntensity: 0.9 });
    const r = 0.52, Z = 1.38, X = 1.17;
    K.prism(blk, [[-2.12, 0.28], [2.05, 0.28], [2.2, 0.36], [2.2, 0.5], [2.02, 0.7], [1.0, 0.95], [0.6, 1.0], [-2.05, 1.0], [-2.2, 0.92], [-2.2, 0.45]], 1.92);
    for (const s of [-1, 1]) {
      K.prism(blk, [...underside(-2.1, 2.08, 0.28, [[-Z, r, 0.62], [Z, r, 0.62]]), [2.18, 0.4], [2.12, 0.74], [1.95, 1.02], [1.6, 1.23], [1.25, 1.27], [0.85, 1.14], [0.4, 0.92], [-0.3, 0.92], [-0.8, 1.1], [-1.2, 1.28], [-1.85, 1.3], [-2.15, 1.2], [-2.2, 0.6]], 0.5, s * X);
      K.box(blk, 0.3, 0.3, 1.3, s * 0.78, 1.15, -0.45);                                 // cockpit sills
      K.box(red, 0.31, 0.05, 1.3, s * 0.78, 1.3, -0.45);
      K.side(webSide(s), 1.44, 0.56, s, X + 0.25, 0.6, 0);
      K.box(hot, 0.34, 0.12, 0.05, s * X, 0.6, 2.15);                                   // red eyes
      K.box(blk, 0.12, 0.5, 0.3, s * 1.1, 1.53, -1.9);                                  // wing posts
      K.box(blk, 0.06, 0.34, 0.7, s * 1.38, 1.86, -1.92);                               // end plates
      K.beam(CHROME(), [s * 0.5, 0.42, -2.1], [s * 0.5, 0.42, -2.3], 0.16, true);
    }
    K.slope(webHood(), 1.7, [1.98, 0.71], [1.02, 0.945]);
    K.prism(plastic(0x2a0810, { roughness: 0.04, metalness: 0.3 }), [[0.2, 1.0], [0.82, 1.0], [0.32, 1.52], [0.2, 1.52]], 1.62);   // windshield
    K.box(red, 1.7, 0.06, 0.18, 0, 1.54, 0.26);
    K.prism(blk, [[-2.1, 1.0], [-1.1, 1.0], [-1.1, 1.55], [-1.3, 1.55], [-2.1, 1.08]], 1.86);                     // engine cover
    K.slope(spiderBack(), 0.86, [-2.06, 1.105], [-1.34, 1.527]);
    K.box(plastic(0x6a0a18, { roughness: 0.6 }), 1.3, 0.04, 1.3, 0, 1.01, -0.45);      // cockpit floor
    K.box(red, 2.82, 0.1, 0.62, 0, 1.83, -1.92);                                        // wing
    K.studs(red, [-0.8, 0, 0.8], [-1.92], 1.88);
    K.box(red, 2.7, 0.06, 0.32, 0, 0.3, 2.1);                                           // splitter
    K.box(hot, 1.7, 0.1, 0.05, 0, 0.78, -2.2);                                          // tail bar
    K.wheels(mkWheel(r, 0.44, 0xe4002b, { bars: 3, barT: 0.24 }), X, [Z, -Z]);
    return { y: 1.5, z: -0.45 };
  },

  // Yellow dune buggy: fat knobbly tyres, roll cage, bug-eye lamps, engine out the back.
  buggy(K, color) {
    const yel = plastic(color, { roughness: 0.26 }), blk = plastic(0x1b1b1b), dg = plastic(COLORS.dgrey), chr = CHROME();
    const r = 0.72, X = 1.32, Zf = 1.42, Zr = -1.38;
    K.prism(yel, [[-1.55, 0.62], [1.65, 0.62], [2.12, 0.9], [2.15, 1.08], [1.85, 1.28], [0.75, 1.42], [0.6, 1.42], [0.5, 1.2], [-0.95, 1.2], [-1.05, 1.45], [-1.7, 1.45], [-1.85, 1.25]], 1.7);
    K.box(dg, 1.5, 0.08, 3.0, 0, 0.6, 0.05);                                            // skid plate
    K.box(DARK(), 1.4, 0.04, 1.4, 0, 1.21, -0.22);
    for (const z of [Zf, Zr]) K.beam(dg, [-X, r, z], [X, r, z], 0.18, true);            // axles
    const F = [0.72, 2.46, 0.38], B = [0.72, 2.64, -1.0];
    for (const s of [-1, 1]) {
      const m = (p) => [s * p[0], p[1], p[2]];
      K.box(yel, 0.12, 0.26, 1.62, s * 0.79, 1.31, -0.22);                              // cockpit sides
      K.side(buggySide(s), 1.28, 0.5, s, 0.85, 0.93, 0.02);
      K.beam(blk, m([0.79, 1.42, 0.62]), m(F), 0.12, true); K.beam(blk, m([0.79, 1.45, -1.1]), m(B), 0.12, true);
      K.beam(blk, m(F), m(B), 0.12, true); K.beam(blk, m(B), m([0.72, 1.45, -1.74]), 0.12, true);
      K.put(ball(0.075, 8, 6), blk, ...m(F)); K.put(ball(0.075, 8, 6), blk, ...m(B));
      K.put(cyl(0.21, 0.17, 0.24, 14), chr, s * 0.6, 1.52, 1.6, Math.PI / 2);           // bug-eye lamps
      K.put(cyl(0.17, 0.17, 0.04, 14), LAMP(), s * 0.6, 1.52, 1.73, Math.PI / 2);
      K.box(yel, 0.1, 0.16, 0.1, s * 0.6, 1.36, 1.58);
      K.beam(chr, m([0.45, 0.86, 2.28]), m([0.45, 0.86, 2.0]), 0.1, true);
      K.beam(chr, m([0.28, 1.72, -1.58]), m([0.42, 2.08, -2.06]), 0.15, true);          // exhausts
      K.put(cyl(0.13, 0.13, 0.16, 10), chr, s * 0.22, 1.89, -1.34);
      K.box(TAIL(), 0.26, 0.14, 0.04, s * 0.6, 1.33, -1.8, -0.64);
    }
    K.beam(blk, [-F[0], F[1], F[2]], F, 0.12, true); K.beam(blk, [-B[0], B[1], B[2]], B, 0.12, true);
    K.beam(chr, [-0.85, 0.86, 2.28], [0.85, 0.86, 2.28], 0.12, true);                   // bumper
    K.box(dg, 0.9, 0.36, 0.5, 0, 1.63, -1.4);                                           // engine
    K.studs(yel, [-0.65, 0.65], [-1.42], 1.45);
    K.slope(sunPrint(), 0.78, [1.52, 1.322], [0.8, 1.414]);
    K.wheels(mkWheel(r, 0.6, COLORS.orange, { tread: 10, bars: 2, barT: 0.5, rimR: 0.55 }), X, [Zf, Zr]);
    return { y: 1.6, z: -0.3 };
  },

  // Skid-steer loader: white frame, black cage cab, lift arms down to a low bucket.
  bobcat(K, color) {
    const wht = plastic(color, { roughness: 0.3 }), blk = plastic(0x1b1b1b), arm = plastic(0x2c2f34, { roughness: 0.4 }), org = plastic(0xe8401c), steel = plastic(0x3a3d42, { roughness: 0.45 });
    const r = 0.66, X = 1.22, Zf = 0.4, Zr = -1.1;
    K.prism(wht, [[-1.9, 0.45], [0.95, 0.45], [1.08, 0.6], [1.08, 1.05], [0.95, 1.2], [-0.8, 1.2], [-0.85, 1.75], [-1.85, 1.75], [-1.97, 1.62], [-1.97, 0.6]], 1.8);
    K.box(blk, 1.6, 0.26, 0.1, 0, 1.33, 0.9);                                           // front sill
    K.box(blk, 0.9, 0.22, 0.7, 0, 1.31, -0.25);                                         // seat
    K.box(blk, 1.8, 0.12, 0.16, 0, 2.92, 0.9); K.box(blk, 1.8, 0.12, 0.16, 0, 2.92, -0.86); K.box(blk, 1.6, 0.1, 0.12, 0, 2.92, 0.02);
    K.decal(meshPrint(), 1.56, 1.66, [0, 2.92, 0.02], [0, 1, 0], [1, 0, 0]);
    K.studs(blk, [-0.84, 0.84], [-0.86, 0.9], 2.98);
    K.studs(wht, [-0.4, 0.4], [-1.35], 1.75);
    K.decal(bobcatRear(), 1.7, 1.02, [0, 1.11, -1.97], [0, 0, -1], [-1, 0, 0]);
    K.put(cyl(0.08, 0.08, 0.5, 8), blk, 0.6, 2.0, -1.62);                               // exhaust
    for (const s of [-1, 1]) {
      K.box(wht, 0.1, 0.32, 1.75, s * 0.85, 1.36, 0.02);                                // cab lower panels
      K.box(org, 0.03, 0.09, 1.75, s * 0.905, 1.43, 0.02);
      K.box(blk, 0.12, 1.42, 0.12, s * 0.84, 2.2, 0.9); K.box(blk, 0.12, 1.42, 0.12, s * 0.84, 2.2, -0.86);   // cage posts
      K.box(blk, 0.16, 0.12, 1.9, s * 0.84, 2.92, 0.02);
      K.side(meshPrint(), 1.64, 1.34, s, 0.84, 2.19, 0.02);
      K.box(wht, 0.36, 0.95, 0.56, s * 1.08, 1.85, -1.6);                               // arm towers
      K.box(org, 0.37, 0.1, 0.57, s * 1.08, 1.55, -1.6);
      K.box(TAIL(), 0.2, 0.14, 0.04, s * 1.08, 2.05, -1.885);
      K.prism(arm, [[-1.8, 2.36], [1.0, 1.98], [1.38, 1.76], [1.66, 0.5], [1.4, 0.5], [1.14, 1.56], [0.9, 1.7], [-1.8, 2.06]], 0.2, s * 1.36);
      K.decal(bobcatArm(), 1.5, 0.23, [s * 1.46, 2.02, -0.42], [s, 0, 0], [0, s * 0.134, -s]);
      K.put(cyl(0.1, 0.1, 0.6, 10), CHROME(), s * 1.2, 2.2, -1.66, 0, 0, Math.PI / 2);  // pivot pin
      K.beam(arm, [s * 1.2, 1.46, -0.95], [s * 1.2, 1.63, -0.3], 0.15, true);           // lift cylinder
      K.beam(CHROME(), [s * 1.2, 1.63, -0.3], [s * 1.2, 1.82, 0.42], 0.08, true);
      K.prism(steel, [[1.56, 0.98], [2.26, 0.16], [2.26, 0.1], [1.56, 0.1]], 0.07, s * 1.47, 0.015);
      K.box(LED(), 0.2, 0.12, 0.06, s * 0.6, 2.8, 0.98);                                // work lights
    }
    K.box(arm, 2.9, 0.22, 0.16, 0, 0.6, 1.5);
    K.prism(steel, [[1.52, 1.0], [1.6, 1.0], [1.66, 0.3], [1.76, 0.2], [2.28, 0.14], [2.28, 0.09], [1.62, 0.09], [1.54, 0.2]], 3.0, 0, 0.015);
    K.box(plastic(0x9ba19d), 3.0, 0.03, 0.14, 0, 0.14, 2.23);                           // cutting edge
    K.wheels(mkWheel(r, 0.58, COLORS.white, { tread: 10, bars: 2, barT: 0.6, rimR: 0.52 }), X, [Zf, Zr]);
    return { y: 1.62, z: -0.2 };
  },

  // Blue stretch golf cart from South Padre: five benches, white canopy, flashing red and blue roof lights.
  padre(K, color) {
    const blue = plastic(color, { roughness: 0.25 }), white = plastic(0xf2f2ee, { roughness: 0.35 }), cream = plastic(0xe9e4d6, { roughness: 0.5 });
    const deck = plastic(0xb8bec4, { roughness: 0.3, metalness: 0.4 }), blk = DARK(), gl = plastic(0xbfe3ff, { transparent: true, opacity: 0.35, roughness: 0.05 });
    const r = 0.42, X = 0.98, Zf = 1.55, Zr = -1.62;
    // nose and front fenders
    K.prism(blue, [[1.15, 0.36], [2.12, 0.36], [2.2, 0.5], [2.2, 0.78], [2.05, 0.98], [1.6, 1.08], [1.15, 1.08]], 1.86);
    K.box(blk, 1.7, 0.2, 0.12, 0, 0.42, 2.17);                                         // bumper
    // long diamond-plate deck on a blue frame
    K.box(blue, 1.9, 0.2, 3.5, 0, 0.42, -0.5);
    K.box(deck, 1.8, 0.05, 3.5, 0, 0.545, -0.5);
    // benches: driver row then three rows facing forward, last row faces back
    const bench = (z, back) => {
      K.box(blue, 1.56, 0.36, 0.5, 0, 0.75, z);                                         // seat base
      K.box(cream, 1.64, 0.16, 0.56, 0, 1.0, z);                                        // cushion
      K.box(cream, 1.64, 0.5, 0.14, 0, 1.36, z + (back ? 0.24 : -0.24), back ? 0.12 : -0.12);
      for (const s of [-1, 1]) K.beam(blk, [s * 0.86, 1.08, z - 0.22], [s * 0.86, 1.08, z + 0.22], 0.07);   // armrests
    };
    bench(0.78, false); bench(0.02, false); bench(-0.74, false); bench(-1.5, false); bench(-1.86, true);
    // steering wheel and dash
    K.box(blk, 1.6, 0.22, 0.2, 0, 1.16, 1.18);
    K.beam(blk, [0.38, 1.18, 1.12], [0.38, 1.48, 0.98], 0.06, true);
    K.put(cached('cartwheel', () => new THREE.TorusGeometry(0.2, 0.035, 6, 16)), blk, 0.38, 1.5, 0.96, -1.1);
    // canopy on poles, windshield in front
    for (const s of [-1, 1]) {
      K.beam(white, [s * 0.86, 1.1, 1.28], [s * 0.86, 2.5, 1.2], 0.08, true);
      K.beam(white, [s * 0.86, 1.1, -2.05], [s * 0.86, 2.5, -2.05], 0.08, true);
      K.beam(white, [s * 0.86, 1.15, -0.36], [s * 0.86, 2.5, -0.36], 0.06, true);
      K.put(ball(0.12), LAMP(), s * 0.6, 0.86, 2.16, 0, 0, 0, [1.4, 0.8, 0.5]);       // headlights
      K.box(TAIL(), 0.2, 0.12, 0.04, s * 0.7, 0.42, -2.26);
    }
    K.box(gl, 1.68, 0.9, 0.03, 0, 1.68, 1.26, -0.06);
    K.box(white, 1.95, 0.1, 3.62, 0, 2.56, -0.4);                                       // roof
    K.box(white, 2.02, 0.07, 3.7, 0, 2.49, -0.4);
    K.decal(padreSign(), 1.5, 0.28, [0, 2.53, 1.45], [0, 0, 1], [1, 0, 0]);
    K.studs(white, [-0.6, 0, 0.6], [-1.6, -0.4, 0.8], 2.61);
    K.box(blk, 0.9, 0.08, 0.26, 0, 2.65, 1.0);                                          // light bar base
    K.wheels(mkWheel(r, 0.36, 0x2a2d31, { tread: 8, bars: 5, barT: 0.18, rimR: 0.6 }), X, [Zf, Zr]);
    const g = K.g;
    // flashing lights: userData.flash = 0 or 1, the game swaps them a few times a second
    const lamp = (col, x, y, z, ph, sx = 0.34) => {
      const m = new THREE.Mesh(cbox(sx, 0.16, 0.2), plastic(col, { emissive: col, emissiveIntensity: 1.4 }));
      m.position.set(x, y, z); m.userData.flash = ph; g.add(m);
      const off = new THREE.Mesh(cbox(sx * 0.98, 0.15, 0.19), plastic(col, { roughness: 0.3, transparent: true, opacity: 0.55 }));
      off.position.set(x, y, z); off.userData.flash = 1 - ph; g.add(off);
    };
    lamp(0xff2020, -0.22, 2.77, 1.0, 0); lamp(0x2060ff, 0.22, 2.77, 1.0, 1);
    lamp(0xff2020, -0.6, 0.8, 2.15, 1, 0.16); lamp(0x2060ff, 0.6, 0.8, 2.15, 0, 0.16);     // grille flashers
    lamp(0xffb000, -0.85, 2.44, -2.12, 0, 0.18); lamp(0xffb000, 0.85, 2.44, -2.12, 1, 0.18); // rear corner flashers
    return { y: 1.28, z: 0.76 };
  },

  // The Millennium Falcon: saucer hull, front mandibles, side cockpit, radar dish, blue engine glow. Floats.
  falcon(K, color) {
    const hull = plastic(color, { roughness: 0.45 }), dark = plastic(0x6c7076, { roughness: 0.5 }), glow = plastic(0x9fdcff, { emissive: 0x5cc8ff, emissiveIntensity: 1.6 });
    const R = 1.72, cz = -0.48, base = 0.62;
    const prof = [[0, base], [0.9, base + 0.02], [R - 0.2, base + 0.12], [R, base + 0.3], [R + 0.02, base + 0.42], [R - 0.12, base + 0.56], [0.9, base + 0.8], [0.45, base + 0.86], [0, base + 0.88]];
    K.put(cached('falconhull', () => {
      const g = flat(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), 40)), pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * R + 0.2), 0.5 - pos.getZ(i) / (2 * R + 0.2));   // panel lines seen from above
      return g;
    }), new THREE.MeshStandardMaterial({ map: falconTop().map, roughness: 0.45 }), 0, 0, cz);
    // mandibles with the loading slot between them
    for (const s of [-1, 1]) {
      K.prism(hull, [[0.6, base + 0.2], [2.2, base + 0.26], [2.2, base + 0.5], [0.6, base + 0.62]], 0.62, s * 0.62);
      K.box(dark, 0.2, 0.06, 1.0, s * 0.62, base + 0.6, 1.5);
      K.box(dark, 0.5, 0.18, 0.1, s * 0.62, base + 0.38, 2.2);
    }
    K.box(dark, 0.62, 0.3, 0.5, 0, base + 0.42, 0.95);                                  // back of the slot
    // cockpit tube on the right (starboard), open at the top for the pilot
    K.put(cyl(0.42, 0.42, 1.3, 16), hull, -1.38, base + 0.48, 0.55, Math.PI / 2);
    K.put(cyl(0.2, 0.42, 0.5, 16), hull, -1.38, base + 0.48, 1.45, Math.PI / 2);
    K.put(cyl(0.2, 0.2, 0.06, 16), GLASS(), -1.38, base + 0.48, 1.72, Math.PI / 2);
    K.beam(hull, [-0.9, base + 0.45, 0.2], [-1.38, base + 0.48, 0.55], 0.3);
    // radar dish and top turret
    K.put(cyl(0.06, 0.06, 0.3, 8), dark, 0.62, base + 0.95, 0.3);
    K.put(cached('dish', () => new THREE.SphereGeometry(0.42, 16, 8, 0, TAU, 0, 0.9)), plastic(0xe2e4e6, { roughness: 0.35, side: THREE.DoubleSide }), 0.62, base + 1.18, 0.3, -0.5);
    K.put(cyl(0.3, 0.36, 0.16, 16), dark, 0, base + 0.95, cz);
    K.box(dark, 0.8, 0.07, 0.08, 0, base + 1.06, cz + 0.12); K.box(dark, 0.8, 0.07, 0.08, 0, base + 1.06, cz - 0.12);
    // engine glow across the back and a repulsor glow underneath
    K.put(flat(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.18, 30, 1, true, Math.PI * 0.68, Math.PI * 0.64)), glow, 0, base + 0.42, cz);
    K.put(cyl(0.9, 0.9, 0.03, 24), glow, 0, base - 0.02, cz);
    K.studs(hull, [-0.9, 0.9], [cz - 0.8, cz + 0.8], base + 0.6);
    return { y: base + 0.75, z: 0.45, x: -1.38, hover: true };
  },

  // Full-size black SUV: chrome grille and trim, tinted glass, LED lamps, open sunroof for the driver.
  denali(K, color) {
    const blk = plastic(color, { roughness: 0.1 }), chr = CHROME(), gl = GLASS(), led = LED();
    const r = 0.6, X = 1.06, Z = 1.38;
    K.prism(blk, [...underside(-2.14, 2.14, 0.42, [[-Z, r, 0.71], [Z, r, 0.71]]), [2.2, 0.52], [2.2, 1.32], [2.1, 1.44], [1.9, 1.48], [-2.14, 1.48], [-2.2, 1.4], [-2.2, 0.52]], 2.6);
    K.prism(gl, [[0.3, 1.48], [0.9, 1.48], [0.38, 2.24], [0.3, 2.24]], 2.2);            // windshield
    K.box(blk, 2.36, 0.1, 0.22, 0, 2.27, 0.27);                                          // roof, with the sunroof left open
    K.box(blk, 2.36, 0.1, 1.36, 0, 2.27, -1.48);
    K.box(gl, 2.2, 0.62, 0.05, 0, 1.88, -2.14);
    K.box(blk, 2.3, 0.12, 0.08, 0, 1.53, -2.14); K.box(blk, 2.2, 0.06, 0.22, 0, 2.3, -2.2);
    K.box(chr, 1.26, 0.03, 0.04, 0, 2.33, 0.17); K.box(chr, 1.26, 0.03, 0.04, 0, 2.33, -0.81);   // sunroof trim
    K.studs(blk, [-0.4, 0.4], [1.0, 1.8], 1.48);
    K.studs(blk, [-0.4, 0.4], [-1.15, -1.95], 2.32);
    K.decal(denaliGrille(), 1.5, 0.75, [0, 0.93, 2.2], [0, 0, 1], [1, 0, 0]);
    K.box(chr, 1.5, 0.12, 0.07, 0, 0.5, 2.19);                                           // skid plate
    K.decal(denaliRear(), 1.6, 0.62, [0, 1.02, -2.2], [0, 0, -1], [-1, 0, 0]);
    K.box(chr, 2.1, 0.12, 0.08, 0, 0.56, -2.19);
    K.prism(blk, [[-1.95, 2.32], [-1.6, 2.32], [-1.85, 2.46]], 0.08, 0, 0.015);          // antenna fin
    for (const s of [-1, 1]) {
      K.beam(blk, [s * 1.13, 1.48, 0.9], [s * 1.13, 2.27, 0.36], 0.1);                   // A pillars
      K.box(blk, 0.56, 0.1, 0.96, s * 0.9, 2.27, -0.32);
      K.box(chr, 0.04, 0.03, 0.98, s * 0.63, 2.33, -0.32);
      K.box(gl, 0.05, 0.7, 2.5, s * 1.15, 1.87, -0.9);                                   // side glass
      for (const z of [-0.5, -1.4]) K.box(blk, 0.08, 0.7, 0.14, s * 1.165, 1.87, z);
      K.box(blk, 0.1, 0.7, 0.18, s * 1.16, 1.87, -2.08);
      K.box(chr, 0.04, 0.05, 2.5, s * 1.19, 1.515, -0.9);                                // belt line
      K.box(chr, 0.08, 0.06, 2.2, s * 1.07, 2.41, -1.0);                                 // roof rails
      for (const z of [0, -1.0, -2.0]) K.box(chr, 0.08, 0.08, 0.14, s * 1.07, 2.35, z);
      K.box(chr, 0.22, 0.07, 1.3, s * 1.33, 0.47, 0);                                    // running boards
      for (const z of [0.12, -0.5]) K.box(chr, 0.03, 0.05, 0.2, s * 1.305, 1.3, z);      // handles
      K.box(chr, 0.26, 0.16, 0.12, s * 1.4, 1.6, 0.66);                                  // mirrors
      K.side(denaliBadge(), 0.56, 0.14, s, 1.3, 1.02, 0.28);
      K.box(gl, 0.46, 0.68, 0.03, s * 1.02, 0.97, 2.195);                                // headlamp housings
      K.box(led, 0.1, 0.62, 0.05, s * 1.18, 0.97, 2.2); K.box(led, 0.36, 0.09, 0.05, s * 1.0, 1.24, 2.2); K.box(led, 0.36, 0.09, 0.05, s * 1.0, 0.7, 2.2);
      K.box(LAMP(), 0.22, 0.08, 0.05, s * 0.95, 0.5, 2.19);
      K.box(TAIL(), 0.14, 0.72, 0.05, s * 1.2, 1.08, -2.2); K.box(TAIL(), 0.14, 0.5, 0.05, s * 1.1, 1.88, -2.16);
      K.beam(chr, [s * 0.75, 0.46, -2.1], [s * 0.75, 0.46, -2.27], 0.14, true);
    }
    K.wheels(mkWheel(r, 0.5, chr, { bars: 5, barT: 0.16, rimR: 0.74 }), X, [Z, -Z]);
    return { y: 2.08, z: -0.32 };
  },
};

// Returns { obj, seat: {y, z} }; the rider pops out of the car at seat.
function makeBrickCar({ color, style }) {
  const K = kit();
  const seat = (STYLES[style] || STYLES.stock)(K, color);
  const obj = K.done();
  if (seat.hover) obj.userData.hover = true;
  return { obj, seat };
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
// lift: how far (in the scan's own units) the toy floated above the floor it was scanned on.
export function normalize(root, frontYaw, lift = 0) {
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
  inner.position.set(-c.x, -box.min.y + Math.min(1.4, lift * s), -c.z);
  holder.userData.hover = lift * s > 0.15;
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
// with logins switched on, cars added while logged out only last for this browser tab (survive a reload, gone when it closes)
const SESSION = sessionStorage.getItem('jr-session') || Math.random().toString(36).slice(2);
sessionStorage.setItem('jr-session', SESSION);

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
  constructor() { this.cars = []; this.onChange = () => {}; this.onSaveError = () => {}; }

  async init() {
    for (const b of BUILTINS) {
      const { obj, seat } = makeBrickCar(b);
      this.cars.push({ ...b, builtin: true, obj, seat, thumb: renderThumb(obj) });
    }
    let saved = (await dbAll()) || [];
    if (cloud.enabled) {
      // drop cars from tabs that were closed (cars saved before logins existed have no session and are kept until they move to an account)
      // (another tab may still be open, so only clear them out after a day)
      for (const r of saved) if (r.session && r.session !== SESSION && Date.now() - r.createdAt > 864e5) dbDel(r.id);
      saved = saved.filter((r) => !r.session || r.session === SESSION);
    }
    saved.sort((a, b) => a.createdAt - b.createdAt);
    for (const rec of saved) {
      try { await this._addScan(rec); } catch (e) { console.warn('could not load saved car', rec.name, e); }
    }
    if (cloud.user) await this.loggedIn();
  }
  // true when the cars added now are kept after this tab closes
  get saving() { return !cloud.enabled || !!cloud.user; }
  async _save(rec) {
    if (cloud.user) {
      try { await cloud.put(rec); return; } catch (e) { console.warn('cloud save failed', e); this.onSaveError(e); }
    }
    if (cloud.enabled) rec.session = rec.session || SESSION;
    await dbPut(rec);
  }
  async _del(rec) {
    if (rec.cloud && cloud.user) { try { await cloud.del(rec); } catch (e) { console.warn(e); } }
    await dbDel(rec.id);
  }
  // after logging in: move this computer's cars into the account, then load the account's cars
  async loggedIn() {
    let moved = 0;
    for (const c of this.cars.filter((c) => !c.builtin && !c.rec.cloud)) {
      try { delete c.rec.session; await cloud.put(c.rec); await dbDel(c.rec.id); moved++; } catch (e) { console.warn('could not move car to account', c.name, e); }
    }
    let recs = [];
    try { recs = await cloud.list(); } catch (e) { console.warn('could not load account cars', e); this.onSaveError(e); }
    let loaded = 0;
    for (const rec of recs) {
      if (this.get(rec.id)) continue;
      try { await this._addScan(rec); loaded++; } catch (e) { console.warn('could not load account car', rec.name, e); }
    }
    this.onChange();
    return { moved, loaded };
  }
  // after logging out: the account's cars leave this computer
  loggedOut() {
    this.cars = this.cars.filter((c) => c.builtin || !c.rec.cloud);
    this.onChange();
  }

  async _addScan(rec) {
    if (rec.kind === 'recipe') return this._addRecipe(rec);
    const raw = await parseScan(rec.buffer.slice(0));
    const car = { id: rec.id, name: rec.name, builtin: false, rec, raw };
    this._prepare(car);
    await lighten(car.root);
    if (rec.frontYaw == null) rec.frontYaw = guessYaw(car.root);
    this._build(car);
    this.cars.push(car);
    return car;
  }
  // a car designed with Claude/ChatGPT: a brick list (see recipe.js)
  _addRecipe(rec) {
    const r = parseRecipe(rec.text);
    const car = { id: rec.id, name: rec.name, builtin: false, rec, recipe: true, root: buildRecipe(r), lift: 0 };
    if (rec.frontYaw == null) rec.frontYaw = 0;
    this._build(car);
    this.cars.push(car);
    return car;
  }
  get full() { return this.cars.filter((c) => !c.builtin).length >= MAX_CUSTOM; }
  async addRecipe(text) {
    if (this.full) throw new Error(FULL_MSG);
    const r = parseRecipe(text); // throws a kid-friendly message if the code is broken
    const rec = { id: 'r-' + Date.now().toString(36), kind: 'recipe', name: r.name, text, frontYaw: 0, createdAt: Date.now() };
    const car = this._addRecipe(rec);
    await this._save(rec);
    this.onChange();
    return car;
  }
  // auto clean-up (floor, loose bits), unless switched off for this car
  _prepare(car) {
    car.root = car.raw; car.lift = 0; car.cleaned = false;
    if (car.rec.clean === false) return;
    if (!car.cleanRoot) {
      const r = cleanScan(car.raw);
      car.cleanRoot = r.info.ok ? r.root : null;
      car.cleanInfo = r.info;
    }
    if (car.cleanRoot) {
      car.root = car.cleanRoot; car.cleaned = true;
      const i = car.cleanInfo, gap = i.gap - i.cut;
      car.lift = i.floor && gap > i.height * 0.1 ? gap : 0;   // built to float? keep it floating
    }
  }
  _build(car) {
    let { obj, tris, size } = normalize(car.root, car.rec.frontYaw, car.lift);
    if (car.rec.mode === 'brick') {
      const hov = obj.userData.hover, b = brickify(obj);
      obj = new THREE.Group(); obj.add(b); obj.userData.hover = hov;
      tris = b.userData.bricks * 24;
      size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
    }
    let seat = { y: size.y - 0.35, z: -0.3 };
    const mk = car.recipe && obj.getObjectByName('seat');
    if (mk) { obj.updateMatrixWorld(true); const p = mk.getWorldPosition(new THREE.Vector3()); seat = { y: p.y + 0.2, z: p.z }; }
    Object.assign(car, { obj, tris, stats: statsFromSize(size), seat, thumb: renderThumb(obj) });
  }

  async addFromBuffer(buffer, name) {
    if (this.full) throw new Error(FULL_MSG);
    const rec = { id: 's-' + Date.now().toString(36), name: (name || 'My car').slice(0, 20), buffer, frontYaw: null, mode: 'scan', createdAt: Date.now() };
    const car = await this._addScan(rec);
    await this._save(rec);
    this.onChange();
    return car;
  }

  async turn(id, dir) {
    const c = this.get(id);
    if (!c || c.builtin) return;
    c.rec.frontYaw = (c.rec.frontYaw + dir * Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    this._build(c);
    await this._save(c.rec);
    this.onChange();
  }
  // 'scan' or 'brick'
  async setMode(id, mode) {
    const c = this.get(id);
    if (!c || c.builtin || c.recipe || c.rec.mode === mode) return;
    c.rec.mode = mode === 'brick' ? 'brick' : 'scan';
    this._build(c);
    await this._save(c.rec);
    this.onChange();
  }
  // turn the automatic clean-up off if it cut away too much
  async setClean(id, on) {
    const c = this.get(id);
    if (!c || c.builtin || c.recipe) return;
    c.rec.clean = !!on;
    this._prepare(c); await lighten(c.root); this._build(c);
    await this._save(c.rec);
    this.onChange();
  }
  async rename(id, name) {
    const c = this.get(id);
    if (!c || c.builtin) return;
    c.name = c.rec.name = name.slice(0, 20) || 'My car';
    await this._save(c.rec);
    this.onChange();
  }
  async remove(id) {
    const i = this.cars.findIndex((c) => c.id === id);
    if (i < 0 || this.cars[i].builtin) return;
    const [c] = this.cars.splice(i, 1);
    await this._del(c.rec);
    this.onChange();
  }
  get(id) { return this.cars.find((c) => c.id === id); }
  spawn(id) { return (this.get(id) || this.cars[0]).obj.clone(true); }
  list() { return this.cars.map((c) => ({ id: c.id, name: c.name, thumb: c.thumb, mine: !c.builtin, kind: c.recipe ? 'recipe' : c.builtin ? 'builtin' : 'scan', mode: c.rec ? c.rec.mode || 'scan' : null })); }
}
