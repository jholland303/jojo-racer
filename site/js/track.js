import * as THREE from 'three';
import { COLORS, plastic, brick, studGeo, studTexture, canvasTexture, STUD_H } from './bricks.js';

export const ROAD_W = 20;   // road width
export const CURB = 1.2;    // curb width each side (drivable)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export { smooth };

// Build a track from a map definition (see maps.js). Returns geometry, physics data and hooks.
export function buildTrack(scene, def) {
  const th = def.theme;
  const curve = new THREE.CatmullRomCurve3(
    def.pts.map(([x, z]) => new THREE.Vector3(x * def.scale, 0, z * def.scale)), true, 'centripetal');
  const length = curve.getLength();
  const N = Math.round(length);
  const S = [];
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const p = curve.getPointAt(u), t = curve.getTangentAt(u).setY(0).normalize();
    S.push({ p, t, l: new THREE.Vector3(t.z, 0, -t.x), d: u * length, u, i });
  }
  const U = (u) => ((Math.round(u * N) % N) + N) % N;
  const half = ROAD_W / 2 + CURB;

  // ---- heights, zones, voids ----
  const gy = new Float32Array(N), isVoid = new Uint8Array(N), floor = new Float32Array(N), noWall = new Uint8Array(N), ramp = new Uint8Array(N);
  const zone = new Array(N).fill('');
  for (let i = 0; i < N; i++) gy[i] = def.elev ? def.elev(S[i].u, S[i].p) : 0;
  const base = Float32Array.from(gy);
  for (const r of def.ramps || []) {
    const a = U(r.u), len = r.len || 10;
    for (let k = 0; k <= len; k++) { const i = (a - len + k + N) % N; gy[i] += r.h * (k / len); ramp[i] = 1; }
    for (let k = 1; k <= (r.gap || 0); k++) { const i = (a + k) % N; isVoid[i] = 1; floor[i] = r.floor ?? -1; noWall[i] = 1; }
  }
  for (const z of def.zones || []) for (let i = U(z.from); i !== U(z.to); i = (i + 1) % N) zone[i] = z.type;
  for (const [a, b] of def.noWalls || []) for (let i = U(a); i !== U(b); i = (i + 1) % N) noWall[i] = 1;
  for (let i = 0; i < N; i++) { S[i].p.y = gy[i]; if (def.noWallIf && def.noWallIf(i, gy[i], S[i])) noWall[i] = 1; }

  const group = new THREE.Group();
  scene.add(group);
  const anims = [];

  // ---- ground ----
  if (th.ground) {
    const gtex = studTexture(th.ground);
    gtex.repeat.set(800, 800);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.7 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);
  }

  // ---- road, ramp stripes, special surfaces, skirts ----
  const tile = (base, groove, extra) => {
    const t = canvasTexture(256, 256, (x, w, h) => {
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      x.fillStyle = groove; x.fillRect(0, 0, w, 6); x.fillRect(0, 0, 6, h);
      x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(10, 10, w - 20, h - 20);
      extra && extra(x, w, h);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const mats = {
    road: new THREE.MeshStandardMaterial({ map: tile(th.road, th.roadGroove || 'rgba(0,0,0,.18)'), roughness: 0.6 }),
    ramp: new THREE.MeshStandardMaterial({ map: tile('#fe8a18', '#c25a00', (x, w, h) => { x.fillStyle = '#ffd21a'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 64, w, 26); }), roughness: 0.45 }),
    ice: new THREE.MeshStandardMaterial({ map: tile('#bfe6ff', '#9fd0f2', (x, w, h) => { x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(30, 200); x.lineTo(120, 90); x.lineTo(220, 140); x.stroke(); }), roughness: 0.05, metalness: 0.1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x2f8fd6, transparent: true, opacity: 0.85, roughness: 0.1 }),
    skirt: new THREE.MeshStandardMaterial({ map: tile(th.skirt || '#9ba19d', 'rgba(0,0,0,.2)'), roughness: 0.5, side: THREE.DoubleSide }),
  };
  const buckets = {};
  const quad = (key, a, b, c, d, ua, ub, va, vb) => {
    const B = buckets[key] || (buckets[key] = { pos: [], uv: [], nrm: [], idx: [] });
    const o = B.pos.length / 3;
    for (const v of [a, b, c, d]) B.pos.push(v.x, v.y, v.z);
    B.uv.push(ua, va, ub, va, ua, vb, ub, vb);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    if (n.y < 0 && key !== 'skirt') n.negate();
    for (let k = 0; k < 4; k++) B.nrm.push(n.x, n.y, n.z);
    B.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); // counter-clockwise from above: faces up
  };
  const W2 = half + 1.2;
  const edge = (i, side, y) => S[i].p.clone().addScaledVector(S[i].l, side * W2).setY(y);
  const baseY = (x, z) => (def.baseY ? def.baseY(x, z) : 0);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    if (isVoid[i] || isVoid[j]) continue;
    const key = ramp[i] && ramp[j] && gy[j] >= gy[i] ? 'ramp' : (zone[i] === 'ice' ? 'ice' : zone[i] === 'water' ? 'water' : 'road');
    const yi = gy[i] + 0.04, yj = gy[j] + 0.04;
    const di = S[i].d / 4, dj = (j === 0 ? length : S[j].d) / 4;
    quad(key, edge(i, 1, yi), edge(i, -1, yi), edge(j, 1, yj), edge(j, -1, yj), 0, (W2 * 2) / 4, di, dj);
    // skirts down to the ground on raised road
    for (const side of [1, -1]) {
      const a = edge(i, side, yi), b = edge(j, side, yj);
      const ba = baseY(a.x, a.z), bb = baseY(b.x, b.z);
      if (yi - ba > 0.3 || yj - bb > 0.3) quad('skirt', a, b, a.clone().setY(ba), b.clone().setY(bb), di, dj, yi / 4, ba / 4);
    }
  }
  for (const [key, B] of Object.entries(buckets)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nrm, 3));
    g.setIndex(B.idx);
    const mesh = new THREE.Mesh(g, mats[key]);
    mesh.receiveShadow = true;
    if (key === 'skirt') mesh.castShadow = true;
    group.add(mesh);
  }

  // ---- ramps: hazard-striped sides, a lip, and arrow boards so they read as ramps ----
  const hazard = canvasTexture(128, 64, (x, w, h) => { x.fillStyle = '#f5cd2f'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b1b1b'; for (let k = -2; k < 6; k++) { x.beginPath(); x.moveTo(k * 32, h); x.lineTo(k * 32 + 16, h); x.lineTo(k * 32 + 48, 0); x.lineTo(k * 32 + 32, 0); x.fill(); } });
  hazard.wrapS = hazard.wrapT = THREE.RepeatWrapping;
  const hzMat = new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.5, side: THREE.DoubleSide });
  const arrowTex = canvasTexture(128, 128, (x, w, h) => { x.fillStyle = '#fe8a18'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(64, 14); x.lineTo(114, 70); x.lineTo(84, 70); x.lineTo(84, 114); x.lineTo(44, 114); x.lineTo(44, 70); x.lineTo(14, 70); x.closePath(); x.fill(); });
  for (const r of def.ramps || []) {
    const a = U(r.u), len = r.len || 10, pos = [], uv = [], idx = [];
    const wq = (p0, p1, p2, p3, u0, u1, v0, v1) => { const o = pos.length / 3; for (const v of [p0, p1, p2, p3]) pos.push(v.x, v.y, v.z); uv.push(u0, v0, u1, v0, u0, v1, u1, v1); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
    for (let k = 0; k < len; k++) {
      const i = (a - len + k + N) % N, j = (i + 1) % N;
      for (const side of [1, -1]) {
        const ti = edge(i, side, gy[i] + 0.06), tj = edge(j, side, gy[j] + 0.06);
        wq(ti, tj, ti.clone().setY(base[i] - 0.05), tj.clone().setY(base[j] - 0.05), k / 2, (k + 1) / 2, 0, 1);
      }
    }
    // lip: the vertical face at the top edge
    const L = edge(a, 1, gy[a] + 0.06), R = edge(a, -1, gy[a] + 0.06);
    wq(L, R, L.clone().setY(base[a] - 0.05), R.clone().setY(base[a] - 0.05), 0, W2 / 2, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, hzMat); m.castShadow = true; group.add(m);
    // arrow boards on both sides before the ramp
    const sb = S[(a - len - 4 + N) % N];
    for (const side of [1, -1]) {
      const post = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.3), plastic(0x1b1b1b)); pole.position.y = 1.6; post.add(pole);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshStandardMaterial({ map: arrowTex, emissive: 0x552200, side: THREE.DoubleSide })); board.position.y = 3.6; post.add(board);
      post.position.copy(sb.p).addScaledVector(sb.l, side * (half + 1.6)).setY(gy[sb.i]);
      post.rotation.y = Math.atan2(sb.t.x, sb.t.z) + Math.PI;
      group.add(post);
    }
  }

  // ---- curbs and walls (instanced) ----
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const step = 2, count = Math.floor(N / step);
  const curbs = new THREE.InstancedMesh(new THREE.BoxGeometry(CURB, 0.32, 1.96), plastic(0xffffff), count * 2);
  let ci = 0;
  const wallCols = th.wallColors || [COLORS.red, COLORS.yellow, COLORS.blue, COLORS.white, COLORS.green];
  const fence = th.walls === 'fence';
  const walls = new THREE.InstancedMesh(fence ? new THREE.BoxGeometry(0.5, 1.8, 0.5) : new THREE.BoxGeometry(1, 1.2, 1.96), plastic(0xffffff), count * 4);
  const rails = fence ? new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.3, 2.05), plastic(0xffffff), count * 4) : null;
  const studs = fence ? null : new THREE.InstancedMesh(studGeo, plastic(0xffffff), count * 4);
  let wi = 0, si = 0, ri = 0;
  for (let k = 0; k < count; k++) {
    const i = k * step, s = S[i];
    if (isVoid[i]) continue;
    const yaw = Math.atan2(s.t.x, s.t.z), y0 = gy[i];
    for (const side of [1, -1]) {
      dummy.rotation.set(0, yaw, 0);
      dummy.position.copy(s.p).addScaledVector(s.l, side * (ROAD_W / 2 + CURB / 2)).setY(y0 + 0.16);
      dummy.updateMatrix();
      curbs.setMatrixAt(ci, dummy.matrix);
      curbs.setColorAt(ci++, col.setHex(th.curbs[k % 2]));
      if (noWall[i]) continue;
      if (fence) {
        if (k % 2 === 0) {
          dummy.position.copy(s.p).addScaledVector(s.l, side * (half + 0.6)).setY(y0 + 0.9);
          dummy.updateMatrix(); walls.setMatrixAt(wi, dummy.matrix); walls.setColorAt(wi++, col.setHex(wallCols[0]));
        }
        for (const ry of [0.8, 1.5]) {
          dummy.position.copy(s.p).addScaledVector(s.l, side * (half + 0.6)).addScaledVector(s.t, 1).setY(y0 + ry);
          dummy.updateMatrix(); rails.setMatrixAt(ri, dummy.matrix); rails.setColorAt(ri++, col.setHex(wallCols[1] ?? wallCols[0]));
        }
      } else {
        for (let row = 0; row < 2; row++) {
          dummy.position.copy(s.p).addScaledVector(s.l, side * (half + 0.5)).setY(y0 + 0.6 + row * 1.2);
          dummy.updateMatrix();
          walls.setMatrixAt(wi, dummy.matrix);
          const c = wallCols[(k + row * 2 + (side > 0 ? 0 : 3)) % wallCols.length];
          walls.setColorAt(wi++, col.setHex(c));
          if (row === 1) for (const o of [-0.45, 0.45]) {
            dummy.position.copy(s.p).addScaledVector(s.l, side * (half + 0.5)).addScaledVector(s.t, o).setY(y0 + 2.4 + STUD_H / 2);
            dummy.updateMatrix(); studs.setMatrixAt(si, dummy.matrix); studs.setColorAt(si++, col.setHex(c));
          }
        }
      }
    }
  }
  curbs.count = ci; walls.count = wi;
  if (studs) studs.count = si;
  if (rails) rails.count = ri;
  for (const m of [curbs, walls, studs, rails]) if (m) { m.castShadow = true; m.receiveShadow = true; group.add(m); }

  // ---- start line + arch ----
  const s0 = S[0], yaw0 = Math.atan2(s0.t.x, s0.t.z);
  const chk = canvasTexture(256, 32, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); } });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W + CURB * 2, 2.5), new THREE.MeshStandardMaterial({ map: chk }));
  line.rotation.x = -Math.PI / 2;
  const lh = new THREE.Group(); lh.add(line); lh.position.copy(s0.p).setY(gy[0] + 0.07); lh.rotation.y = yaw0; group.add(lh);
  const arch = new THREE.Group();
  const ac = th.arch || [COLORS.red, COLORS.white];
  for (const side of [-1, 1]) for (let r = 0; r < 7; r++) { const b = brick(2, 1.2, 2, ac[r % 2], false); b.position.set(side * (half + 1.6), 0.6 + r * 1.2, 0); arch.add(b); }
  const bannerTex = canvasTexture(512, 64, (x, w, h) => {
    x.fillStyle = '#' + new THREE.Color(ac[0]).getHexString(); x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff'; x.font = '46px "Bangers", "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('JOJO RACER', w / 2, h / 2 + 2);
  });
  const bm = plastic(ac[0]);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 5.2, 2.4, 1.2), [bm, bm, bm, bm, new THREE.MeshStandardMaterial({ map: bannerTex }), bm]);
  banner.position.y = 9.6; banner.castShadow = true; arch.add(banner);
  arch.position.copy(s0.p); arch.rotation.y = yaw0 + Math.PI;
  group.add(arch);

  // ---- free-space bookkeeping for scenery ----
  const reserved = [];
  const nearTrack = (x, z, r) => S.some((s) => (s.p.x - x) ** 2 + (s.p.z - z) ** 2 < r * r);
  const free = (x, z, r) => !nearTrack(x, z, half + r) && !reserved.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + r) ** 2);
  const reserve = (x, z, r) => reserved.push({ x, z, r });
  reserve(arch.position.x, arch.position.z, 6);

  // podium spot: right of the start straight
  const ps = S[U(0.05)];
  const podium = { pos: ps.p.clone().addScaledVector(ps.l, -(half + 24)).setY(0), yaw: Math.atan2(-ps.l.x, -ps.l.z) + Math.PI };
  reserve(podium.pos.x, podium.pos.z, 16);

  // grandstand left of the start straight
  if (def.grandstand !== false) {
    const stand = new THREE.Group();
    const fans = [];
    for (let tier = 0; tier < 3; tier++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(40, 1.2 * (tier + 1), 3), plastic(tier % 2 ? COLORS.grey : COLORS.dgrey));
      b.position.set(0, 0.6 * (tier + 1), tier * 3); b.castShadow = b.receiveShadow = true; stand.add(b);
      for (let f = 0; f < 12; f++) {
        const fig = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.6), plastic([COLORS.red, COLORS.blue, COLORS.green, COLORS.orange, COLORS.white, COLORS.azure][(f + tier) % 6]));
        body.position.y = 0.55;
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 12), plastic(COLORS.yellow)); head.position.y = 1.35;
        fig.add(body, head);
        fig.position.set(-17 + f * 3.1 + (tier % 2) * 1.2, 1.2 * (tier + 1), tier * 3);
        fig.userData.base = fig.position.y; fig.userData.bob = Math.random() * 6;
        stand.add(fig); fans.push(fig);
      }
    }
    const sp = S[U(0.035)];
    stand.position.copy(sp.p).setY(0).addScaledVector(sp.l, half + 8);
    stand.rotation.y = Math.atan2(sp.t.x, sp.t.z) + Math.PI / 2;
    group.add(stand);
    reserve(stand.position.x, stand.position.z, 24);
    anims.push((dt, t) => fans.forEach((f) => { f.position.y = f.userData.base + Math.max(0, Math.sin(t * 6 + f.userData.bob)) * 0.35; }));
  }

  // ---- item bricks ----
  const items = [];
  const itemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, emissive: 0x333333, transparent: true, opacity: 0.92 });
  const qTex = canvasTexture(64, 64, (x, w, h) => { x.fillStyle = 'rgba(255,255,255,0)'; x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '52px "Bangers", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', w / 2, h / 2 + 3); });
  for (const f of def.items) for (const lat of [-6, 0, 6]) {
    const s = S[U(f)];
    const m = brick(2, 1.2, 2, 0xffffff);
    m.traverse((o) => { if (o.isMesh) o.material = itemMat; });
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: qTex, transparent: true }));
      q.position.set(Math.sin(rot) * 1.01, 0, Math.cos(rot) * 1.01); q.rotation.y = rot; m.add(q);
    }
    m.position.copy(s.p).addScaledVector(s.l, lat).setY(gy[s.i] + 1.4);
    group.add(m);
    items.push({ mesh: m, pos: m.position.clone(), cool: 0 });
  }

  // ---- boost pads ----
  const pads = [];
  const ptex = canvasTexture(128, 256, (x, w, h) => {
    x.fillStyle = '#fe8a18'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffe14d';
    for (let i = 0; i < 3; i++) { x.beginPath(); const y = 30 + i * 75; x.moveTo(14, y + 50); x.lineTo(w / 2, y); x.lineTo(w - 14, y + 50); x.lineTo(w - 14, y + 70); x.lineTo(w / 2, y + 22); x.lineTo(14, y + 70); x.fill(); }
  });
  const padMat = new THREE.MeshStandardMaterial({ map: ptex, emissive: 0x803000, emissiveIntensity: 0.6 });
  for (const [f, lat] of def.pads) {
    const i = U(f), s = S[i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), padMat);
    const h = new THREE.Group(); h.add(m);
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI;
    h.position.copy(s.p).addScaledVector(s.l, lat).setY(gy[i] + 0.09);
    h.rotation.y = Math.atan2(s.t.x, s.t.z);
    group.add(h);
    pads.push({ pos: h.position.clone(), t: s.t.clone(), l: s.l.clone() });
  }

  // ---- helpers for physics ----
  function nearest(x, z, hint, span = 30) {
    let best = hint, bd = Infinity;
    for (let o = -span; o <= span; o++) {
      const i = (hint + o + N) % N, p = S[i].p;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function gridSlot(k) {
    const i = (N - 6 - Math.floor(k / 2) * 7) % N, s = S[i];
    return { i, pos: s.p.clone().addScaledVector(s.l, k % 2 ? -4.5 : 4.5), yaw: Math.atan2(s.t.x, s.t.z) };
  }
  // first solid sample at or after i (respawn after falling)
  function solidAfter(i) { let k = i; for (let n = 0; n < N && isVoid[k]; n++) k = (k + 1) % N; return (k + 2) % N; }

  // ---- scenery ----
  let rs = def.seed || 7;
  const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const ctx = {
    THREE, group, S, N, half, gy, U, rnd, free, reserve, nearTrack, def,
    at: (u) => S[U(u)],
    yawAt: (u) => { const s = S[U(u)]; return Math.atan2(s.t.x, s.t.z); },
    place(obj, u, lat = 0, opt = {}) {
      const s = S[U(u)];
      obj.position.copy(s.p).addScaledVector(s.l, lat);
      obj.position.y = opt.y ?? (Math.abs(lat) <= half + 1 ? gy[s.i] : 0);
      obj.rotation.y = Math.atan2(s.t.x, s.t.z) + (opt.yaw || 0);
      group.add(obj);
      return obj;
    },
    scatter(n, make, opt = {}) {
      const [x0, x1, z0, z1] = opt.area || [bounds.minX - 120, bounds.maxX + 120, bounds.minZ - 120, bounds.maxZ + 120];
      const r = opt.r || 4, out = [];
      for (let k = 0, tries = 0; k < n && tries < n * 40; tries++) {
        const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
        if (opt.where && !opt.where(x, z)) continue;
        if (!free(x, z, r)) continue;
        const o = make(k);
        o.position.set(x, opt.y ?? 0, z);
        o.rotation.y = rnd() * Math.PI * 2;
        if (opt.scale) o.scale.multiplyScalar(opt.scale[0] + rnd() * (opt.scale[1] - opt.scale[0]));
        group.add(o); out.push(o);
        reserve(x, z, r * 0.8);
        k++;
      }
      return out;
    },
    anim: (fn) => anims.push(fn),
  };
  const xs = S.map((s) => s.p.x), zs = S.map((s) => s.p.z);
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  ctx.bounds = bounds;
  if (def.decorate) def.decorate(ctx);

  let tAnim = 0;
  function update(dt) {
    tAnim += dt;
    for (const it of items) {
      it.cool = Math.max(0, it.cool - dt);
      it.mesh.visible = it.cool === 0;
      it.mesh.rotation.y += dt * 1.6;
      it.mesh.position.y = it.pos.y + Math.sin(tAnim * 3 + it.pos.x) * 0.25;
    }
    itemMat.color.setHSL((tAnim * 0.15) % 1, 0.85, 0.6);
    for (const a of anims) a(dt, tAnim);
  }
  function underwater(x, y, z) { return !!(def.water && y < def.water.level && def.water.region(x, z)); }
  function dispose() {
    scene.remove(group);
    group.traverse((o) => { if (o.geometry && o.geometry !== studGeo) o.geometry.dispose(); });
  }
  return { S, N, length, half, gy, zone, isVoid, floor, items, pads, nearest, gridSlot, solidAfter, update, underwater, dispose, group, def, bounds, podium, name: def.name };
}
