import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Clean-up for phone scans (Scaniverse etc.), all in the browser:
//  1. find the floor the toy stood on (a big flat plane under everything) and cut it away,
//     along with anything below it and the fuzzy carpet just above it,
//  2. keep the toy itself (the biggest connected piece) and drop loose bits,
//  3. stand it level on Y = 0,
//  4. thin out very heavy scans so races stay smooth.
// And "brickify": rebuild a cleaned car out of toy bricks with studs.

const UP = new THREE.Vector3(0, 1, 0);

function collect(root) {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const g = o.geometry.clone();
    for (const k of Object.keys(g.morphAttributes || {})) delete g.morphAttributes[k];
    g.applyMatrix4(o.matrixWorld);
    if (!g.index) { const n = g.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
    parts.push({ g, material: o.material });
  });
  return parts;
}

export function cleanScan(root) {
  const parts = collect(root);
  if (!parts.length) return { root, info: { ok: false } };
  // ---- per-triangle centroid, normal, area
  let T = 0;
  for (const p of parts) T += p.g.index.count / 3;
  const cx = new Float32Array(T), cy = new Float32Array(T), cz = new Float32Array(T);
  const nx = new Float32Array(T), ny = new Float32Array(T), nz = new Float32Array(T), ar = new Float32Array(T);
  const tPart = new Uint16Array(T), tIdx = new Uint32Array(T);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  let t = 0, totalArea = 0;
  const box = new THREE.Box3();
  parts.forEach((p, pi) => {
    const pos = p.g.attributes.position, idx = p.g.index.array;
    p.g.computeBoundingBox(); box.union(p.g.boundingBox);
    for (let i = 0; i < idx.length; i += 3, t++) {
      a.fromBufferAttribute(pos, idx[i]); b.fromBufferAttribute(pos, idx[i + 1]); c.fromBufferAttribute(pos, idx[i + 2]);
      cx[t] = (a.x + b.x + c.x) / 3; cy[t] = (a.y + b.y + c.y) / 3; cz[t] = (a.z + b.z + c.z) / 3;
      e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
      const l = e1.length(); ar[t] = l / 2; totalArea += l / 2;
      if (l > 0) { nx[t] = e1.x / l; ny[t] = e1.y / l; nz[t] = e1.z / l; }
      tPart[t] = pi; tIdx[t] = i;
    }
  });
  const diag = box.getSize(new THREE.Vector3()).length() || 1;
  const eps = diag * 0.008;

  // ---- 1. floor: RANSAC over a sample of triangles, near-horizontal planes only,
  //         and almost nothing may lie below it (so a car roof never counts as the floor)
  const S = Math.min(T, 6000), sample = new Uint32Array(S);
  for (let i = 0; i < S; i++) sample[i] = Math.floor(Math.random() * T);
  const low = [...sample].sort((i, j) => cy[i] - cy[j]).slice(0, Math.ceil(S * 0.5));
  let sampleArea = 0; for (const i of sample) sampleArea += ar[i];
  let best = null;
  const n = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  for (let it = 0; it < 400; it++) {
    const i0 = low[Math.floor(Math.random() * low.length)], i1 = low[Math.floor(Math.random() * low.length)], i2 = low[Math.floor(Math.random() * low.length)];
    p0.set(cx[i0], cy[i0], cz[i0]); p1.set(cx[i1], cy[i1], cz[i1]); p2.set(cx[i2], cy[i2], cz[i2]);
    n.subVectors(p1, p0).cross(e2.subVectors(p2, p0));
    if (n.lengthSq() < 1e-12) continue;
    n.normalize(); if (n.y < 0) n.negate();
    if (n.y < Math.cos(THREE.MathUtils.degToRad(25))) continue;
    const d = n.dot(p0);
    let inA = 0, belowA = 0;
    for (const i of sample) {
      const h = n.x * cx[i] + n.y * cy[i] + n.z * cz[i] - d;
      if (Math.abs(h) < eps) inA += ar[i]; else if (h < 0) belowA += ar[i];
    }
    if (belowA > sampleArea * 0.08) continue;
    if (!best || inA > best.score) best = { n: n.clone(), d, score: inA };
  }
  let floor = null;
  if (best && best.score > sampleArea * 0.03) {
    // refine the height: median over the inliers
    const hs = [];
    for (const i of sample) { const h = best.n.x * cx[i] + best.n.y * cy[i] + best.n.z * cz[i] - best.d; if (Math.abs(h) < eps) hs.push(h); }
    hs.sort((x, y) => x - y);
    floor = { n: best.n, d: best.d + (hs[hs.length >> 1] || 0) };
  }

  const keep = new Uint8Array(T).fill(1);
  let floorCut = 0;
  if (floor) {
    const N = floor.n;
    for (let i = 0; i < T; i++) {
      const h = N.x * cx[i] + N.y * cy[i] + N.z * cz[i] - floor.d;
      const flat = Math.abs(N.x * nx[i] + N.y * ny[i] + N.z * nz[i]) > 0.6;
      // the floor itself, anything under it, and flat-lying carpet fuzz just above it
      if (h < eps * 1.5 || (flat && h < eps * 3.5)) { keep[i] = 0; floorCut++; }
    }
  }

  // ---- 2. connected pieces (vertices welded by position so seams join up)
  const q = diag * 2e-4, weld = new Map();
  const vid = parts.map((p) => {
    const pos = p.g.attributes.position, out = new Int32Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      const k = Math.round(pos.getX(v) / q) + ',' + Math.round(pos.getY(v) / q) + ',' + Math.round(pos.getZ(v) / q);
      let id = weld.get(k); if (id === undefined) { id = weld.size; weld.set(k, id); }
      out[v] = id;
    }
    return out;
  });
  const par = new Int32Array(weld.size); for (let i = 0; i < par.length; i++) par[i] = i;
  const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let i = 0; i < T; i++) {
    if (!keep[i]) continue;
    const idx = parts[tPart[i]].g.index.array, V = vid[tPart[i]], j = tIdx[i];
    const r0 = find(V[idx[j]]), r1 = find(V[idx[j + 1]]), r2 = find(V[idx[j + 2]]);
    par[r1] = r0; par[find(r2)] = r0;
  }
  const comp = new Map(); // root -> {area, box}
  const tRoot = new Int32Array(T).fill(-1);
  for (let i = 0; i < T; i++) {
    if (!keep[i]) continue;
    const r = find(vid[tPart[i]][parts[tPart[i]].g.index.array[tIdx[i]]]); tRoot[i] = r;
    let C = comp.get(r); if (!C) comp.set(r, C = { area: 0, box: new THREE.Box3() });
    C.area += ar[i]; C.box.expandByPoint(a.set(cx[i], cy[i], cz[i]));
  }
  let main = null; for (const C of comp.values()) if (!main || C.area > main.area) main = C;
  if (!main) return { root, info: { ok: false } };
  // keep other sizeable pieces that sit over the main one (e.g. parts sitting on top of it)
  const msz = main.box.getSize(new THREE.Vector3()), m = 0.15;
  const over = (C) => { const c0 = C.box.getCenter(a); return c0.x > main.box.min.x - msz.x * m && c0.x < main.box.max.x + msz.x * m && c0.z > main.box.min.z - msz.z * m && c0.z < main.box.max.z + msz.z * m; };
  const keepRoot = new Set();
  for (const [r, C] of comp) if (C === main || (C.area > main.area * 0.03 && over(C))) keepRoot.add(r);
  let kept = 0, bits = 0, keptArea = 0;
  for (let i = 0; i < T; i++) {
    if (!keep[i]) continue;
    if (!keepRoot.has(tRoot[i])) { keep[i] = 0; bits++; } else { kept++; keptArea += ar[i]; }
  }
  // nothing sensible left: hand back the scan untouched
  if (kept < 50 || keptArea < totalArea * 0.02) return { root, info: { ok: false } };

  // ---- 3. rebuild compact meshes, levelled so the floor is Y = 0
  const rot = new THREE.Quaternion();
  if (floor) rot.setFromUnitVectors(floor.n, UP);
  const out = new THREE.Group();
  parts.forEach((p, pi) => {
    const src = p.g, idx = src.index.array, remap = new Int32Array(src.attributes.position.count).fill(-1), newIdx = [];
    let nv = 0;
    for (let i = 0; i < T; i++) {
      if (tPart[i] !== pi || !keep[i]) continue;
      for (let k = 0; k < 3; k++) { const v = idx[tIdx[i] + k]; if (remap[v] < 0) remap[v] = nv++; newIdx.push(remap[v]); }
    }
    if (!newIdx.length) return;
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) {
      const arr = new attr.array.constructor(nv * attr.itemSize);
      for (let v = 0; v < remap.length; v++) if (remap[v] >= 0) for (let k = 0; k < attr.itemSize; k++) arr[remap[v] * attr.itemSize + k] = attr.array[v * attr.itemSize + k];
      g.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize, attr.normalized));
    }
    g.setIndex(nv > 65535 ? new THREE.BufferAttribute(Uint32Array.from(newIdx), 1) : new THREE.BufferAttribute(Uint16Array.from(newIdx), 1));
    if (floor) { g.applyQuaternion(rot); g.translate(0, -floor.d, 0); }
    if (!g.attributes.normal) g.computeVertexNormals();
    out.add(new THREE.Mesh(g, p.material));
  });
  const ob = new THREE.Box3().setFromObject(out);
  // gap: lowest point of the toy above the floor; cut: the band above the floor removed as carpet fuzz
  return { root: out, info: { ok: true, floor: !!floor, floorCut, bits, kept, total: T, gap: floor ? Math.max(0, ob.min.y) : 0, cut: eps * 3.5, height: ob.max.y - Math.min(0, ob.min.y) } };
}

// ---- 4. thin heavy scans (meshoptimizer, loaded only when needed)
let simp;
export async function lighten(root, maxTris = 120000) {
  let tris = 0; root.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  if (tris <= maxTris) return { root, tris, before: tris };
  try {
    if (!simp) simp = import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_simplifier.module.js').then(async (m) => { await m.MeshoptSimplifier.ready; return m.MeshoptSimplifier; });
    const S = await simp, ratio = maxTris / tris;
    let after = 0;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry; if (!g.index) return;
      const pos = g.attributes.position;
      const posArr = pos.array instanceof Float32Array && pos.itemSize === 3 && !pos.isInterleavedBufferAttribute ? pos.array : Float32Array.from({ length: pos.count * 3 }, (_, i) => pos.getComponent(Math.floor(i / 3), i % 3));
      const [idx] = S.simplify(Uint32Array.from(g.index.array), posArr, 3, Math.max(300, Math.floor(g.index.count * ratio / 3) * 3), 0.02, ['LockBorder']);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      after += idx.length / 3;
    });
    return { root, tris: after, before: tris };
  } catch (e) { console.warn('could not thin the scan', e); return { root, tris, before: tris }; }
}

// ---- brickify: rebuild a normalized car out of studded bricks
const PALETTE = [0xf4f4f4, 0x9ba19d, 0x646765, 0x1b1b1b, 0xc91a09, 0x7c1a1a, 0xfe8a18, 0xf5cd2f, 0xe4cd9e, 0x00852b, 0x73dca1, 0x0055bf, 0x5a93db, 0x36aebf, 0x582a12, 0xa0522d, 0xe95da2, 0x81007b, 0xbbe90b];
const PAL = PALETTE.map((h) => new THREE.Color(h));
const PALS = PALETTE.map((h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]); // sRGB
const _s = {};
// nearest brick colour, compared in sRGB (how it looks), returns a palette index
function snapIdx(col) {
  col.getRGB(_s, THREE.SRGBColorSpace);
  let best = 0, bd = 1e9;
  for (let i = 0; i < PALS.length; i++) { const c = PALS[i]; const d = 0.30 * (c[0] - _s.r) ** 2 + 0.59 * (c[1] - _s.g) ** 2 + 0.11 * (c[2] - _s.b) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
const pixCache = new WeakMap();
function pixels(tex) {
  if (!tex || !tex.image) return null;
  if (pixCache.has(tex)) return pixCache.get(tex);
  let data = null;
  try {
    const img = tex.image, w = Math.min(img.width, 1024), h = Math.min(img.height, 1024);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    data = { w, h, d: x.getImageData(0, 0, w, h).data, flipY: tex.flipY };
  } catch {}
  pixCache.set(tex, data);
  return data;
}
let brickGeo, studGeo;
export function brickify(holder, { cell = 0.33 } = {}) {
  holder.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(holder), size = bb.getSize(new THREE.Vector3());
  const hgt = cell * 1.1;
  const NX = Math.max(1, Math.ceil(size.x / cell)), NY = Math.max(1, Math.ceil(size.y / hgt)), NZ = Math.max(1, Math.ceil(size.z / cell));
  const ox = bb.min.x + (size.x - NX * cell) / 2, oz = bb.min.z + (size.z - NZ * cell) / 2, oy = bb.min.y;
  const key = (i, j, k) => (j * NZ + k) * NX + i;
  const P = PALETTE.length, acc = new Uint16Array(NX * NY * NZ * P), hits = new Uint16Array(NX * NY * NZ), samples = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
  const ua = new THREE.Vector2(), ub = new THREE.Vector2(), uc = new THREE.Vector2();
  const col = new THREE.Color();
  holder.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, pos = g.attributes.position, uv = g.attributes.uv, vc = g.attributes.color;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const px = pixels(mat && mat.map), base = mat && mat.color ? mat.color : new THREE.Color(1, 1, 1);
    const idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count;
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx[t] : t, i1 = idx ? idx[t + 1] : t + 1, i2 = idx ? idx[t + 2] : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
      const area = p.subVectors(b, a).cross(c.clone().sub(a)).length() / 2;
      const ns = Math.min(40, 1 + Math.floor(area / (cell * cell * 0.08)));
      if (uv) { ua.fromBufferAttribute(uv, i0); ub.fromBufferAttribute(uv, i1); uc.fromBufferAttribute(uv, i2); }
      for (let s = 0; s < ns; s++) {
        let r1 = Math.random(), r2 = Math.random(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const r0 = 1 - r1 - r2;
        p.set(a.x * r0 + b.x * r1 + c.x * r2, a.y * r0 + b.y * r1 + c.y * r2, a.z * r0 + b.z * r1 + c.z * r2);
        const i = Math.floor((p.x - ox) / cell), j = Math.min(NY - 1, Math.floor((p.y - oy) / hgt)), k = Math.floor((p.z - oz) / cell);
        if (i < 0 || i >= NX || j < 0 || k < 0 || k >= NZ) continue;
        if (px && uv) {
          const u = ua.x * r0 + ub.x * r1 + uc.x * r2, v = ua.y * r0 + ub.y * r1 + uc.y * r2;
          const X = Math.min(px.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * px.w)));
          const vv = v - Math.floor(v), Y = Math.min(px.h - 1, Math.max(0, Math.floor((px.flipY ? 1 - vv : vv) * px.h)));
          const o4 = (Y * px.w + X) * 4;
          col.setRGB(px.d[o4] / 255, px.d[o4 + 1] / 255, px.d[o4 + 2] / 255, THREE.SRGBColorSpace); // scans: the photo texture is the colour
        } else if (vc) col.fromBufferAttribute(vc, i0).multiply(base);
        else col.copy(base);
        samples.push(key(i, j, k), col.r, col.g, col.b);
      }
    }
  });
  // scans are textured darker than the toy looks: lift everything so the average is mid-bright
  let lum = 0, ns = samples.length / 4;
  for (let t = 0; t < samples.length; t += 4) lum += 0.2126 * samples[t + 1] + 0.7152 * samples[t + 2] + 0.0722 * samples[t + 3];
  const gain = ns ? Math.min(3, Math.max(1, 0.22 / (lum / ns))) : 1;
  for (let t = 0; t < samples.length; t += 4) {
    col.setRGB(Math.min(1, samples[t + 1] * gain), Math.min(1, samples[t + 2] * gain), Math.min(1, samples[t + 3] * gain));
    const kk = samples[t], q = kk * P + snapIdx(col);
    if (acc[q] < 65535) acc[q]++;
    if (hits[kk] < 65535) hits[kk]++;
  }
  // solid columns: fill from the lowest to the highest brick in each column
  const filled = new Uint8Array(NX * NY * NZ), colr = new Array(NX * NY * NZ);
  for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) {
    let lo = -1, hi = -1;
    for (let j = 0; j < NY; j++) if (hits[key(i, j, k)] > 0) { if (lo < 0) lo = j; hi = j; }
    if (lo < 0) continue;
    let last = null;
    for (let j = hi; j >= lo; j--) {
      const kk = key(i, j, k);
      if (hits[kk] > 0) { let bi = 0; for (let c = 1; c < P; c++) if (acc[kk * P + c] > acc[kk * P + bi]) bi = c; last = PAL[bi]; }
      filled[key(i, j, k)] = 1; colr[key(i, j, k)] = last;
    }
  }
  const at = (i, j, k) => i >= 0 && i < NX && j >= 0 && j < NY && k >= 0 && k < NZ && filled[key(i, j, k)];
  const bricks = [], studs = [];
  for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    if (!at(i, j, k)) continue;
    const exposed = !at(i - 1, j, k) || !at(i + 1, j, k) || !at(i, j - 1, k) || !at(i, j + 1, k) || !at(i, j, k - 1) || !at(i, j, k + 1);
    if (!exposed) continue;
    const x = ox + (i + 0.5) * cell, y = oy + (j + 0.5) * hgt, z = oz + (k + 0.5) * cell;
    bricks.push([x, y, z, colr[key(i, j, k)]]);
    if (!at(i, j + 1, k)) studs.push([x, y + hgt / 2, z, colr[key(i, j, k)]]);
  }
  brickGeo = brickGeo || new RoundedBoxGeometry(1, 1, 1, 1, 0.06);
  studGeo = studGeo || new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12).translate(0, 0.1, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0 });
  const out = new THREE.Group();
  const bm = new THREE.InstancedMesh(brickGeo, mat, Math.max(1, bricks.length));
  const sm = new THREE.InstancedMesh(studGeo, mat, Math.max(1, studs.length));
  const M = new THREE.Matrix4(), sc = new THREE.Vector3(), qn = new THREE.Quaternion();
  bricks.forEach(([x, y, z, c], i) => { bm.setMatrixAt(i, M.compose(p.set(x, y, z), qn, sc.set(cell * 0.97, hgt * 0.97, cell * 0.97))); bm.setColorAt(i, c); });
  studs.forEach(([x, y, z, c], i) => { sm.setMatrixAt(i, M.compose(p.set(x, y - hgt * 0.015, z), qn, sc.set(cell, cell, cell))); sm.setColorAt(i, c); });
  bm.count = bricks.length; sm.count = studs.length;
  for (const m of [bm, sm]) { m.castShadow = true; m.computeBoundingBox?.(); m.computeBoundingSphere(); out.add(m); }
  out.userData.bricks = bricks.length;
  return out;
}
