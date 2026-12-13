import * as THREE from 'three';
import { COLORS, plastic, brick, studGeo, studTexture, canvasTexture, STUD_H } from './bricks.js';

// Track 1: "Backyard Baseplate". Centerline control points (x, z), scaled.
const TRACKS = {
  backyard: {
    name: 'Backyard Baseplate',
    scale: 1.6,
    pts: [[0, 0], [50, -5], [95, 5], [125, 35], [130, 75], [105, 105], [70, 100], [50, 75], [25, 70],
      [0, 95], [-35, 115], [-75, 100], [-95, 60], [-80, 20], [-45, 2]],
    items: [0.2, 0.5, 0.78],
    pads: [[0.36, 0], [0.64, -4], [0.92, 4]],
  },
};

export const ROAD_W = 20;   // road width
export const CURB = 1.2;    // curb width each side (drivable)

export function buildTrack(scene, id = 'backyard') {
  const def = TRACKS[id];
  const curve = new THREE.CatmullRomCurve3(
    def.pts.map(([x, z]) => new THREE.Vector3(x * def.scale, 0, z * def.scale)), true, 'centripetal');
  const length = curve.getLength();
  const N = Math.round(length);
  const S = [];
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const p = curve.getPointAt(u), t = curve.getTangentAt(u).setY(0).normalize();
    S.push({ p, t, l: new THREE.Vector3(t.z, 0, -t.x), d: u * length });
  }
  const group = new THREE.Group();
  scene.add(group);

  // ground: green studded baseplate
  const gtex = studTexture('#2f9a3e');
  gtex.repeat.set(800, 800);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.6 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // road ribbon (grey tiles)
  const rtex = canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#6a6f76'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#5a5f66'; x.fillRect(0, 0, w, 6); x.fillRect(0, 0, 6, h);
    x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(10, 10, w - 20, h - 20);
  });
  rtex.wrapS = rtex.wrapT = THREE.RepeatWrapping;
  const half = ROAD_W / 2 + CURB;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = S[i % N], d = i === N ? length : s.d;
    const a = s.p.clone().addScaledVector(s.l, half), b = s.p.clone().addScaledVector(s.l, -half);
    pos.push(a.x, 0.04, a.z, b.x, 0.04, b.z);
    uv.push(0, d / 4, (half * 2) / 4, d / 4);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  rg.setIndex(idx);
  rg.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const road = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: rtex, roughness: 0.55, side: THREE.DoubleSide }));
  road.receiveShadow = true;
  group.add(road);

  // curbs (red/white flat bricks) and walls (two rows of coloured bricks), instanced
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const step = 2, count = Math.floor(N / step);
  const curbGeo = new THREE.BoxGeometry(CURB, 0.32, 1.96);
  const wallGeo = new THREE.BoxGeometry(1, 1.2, 1.96);
  const curbs = new THREE.InstancedMesh(curbGeo, plastic(0xffffff), count * 2);
  const walls = new THREE.InstancedMesh(wallGeo, plastic(0xffffff), count * 4);
  const studs = new THREE.InstancedMesh(studGeo, plastic(0xffffff), count * 2 * 2);
  let ci = 0, wi = 0, si = 0;
  const wallCols = [COLORS.red, COLORS.yellow, COLORS.blue, COLORS.white, COLORS.green];
  for (let k = 0; k < count; k++) {
    const s = S[k * step];
    const yaw = Math.atan2(s.t.x, s.t.z);
    for (const side of [1, -1]) {
      dummy.rotation.set(0, yaw, 0);
      dummy.position.copy(s.p).addScaledVector(s.l, side * (ROAD_W / 2 + CURB / 2)).setY(0.16);
      dummy.updateMatrix();
      curbs.setMatrixAt(ci, dummy.matrix);
      curbs.setColorAt(ci++, col.setHex(k % 2 ? COLORS.red : COLORS.white));
      for (let row = 0; row < 2; row++) {
        dummy.position.copy(s.p).addScaledVector(s.l, side * (half + 0.5)).setY(0.6 + row * 1.2);
        dummy.updateMatrix();
        walls.setMatrixAt(wi, dummy.matrix);
        walls.setColorAt(wi++, col.setHex(wallCols[(k + row * 2 + (side > 0 ? 0 : 3)) % wallCols.length]));
        if (row === 1) for (const o of [-0.45, 0.45]) {
          dummy.position.copy(s.p).addScaledVector(s.l, side * (half + 0.5)).addScaledVector(s.t, o).setY(2.4 + STUD_H / 2);
          dummy.updateMatrix();
          studs.setMatrixAt(si, dummy.matrix);
          studs.setColorAt(si++, col.setHex(wallCols[(k + 2 + (side > 0 ? 0 : 3)) % wallCols.length]));
        }
      }
    }
  }
  for (const m of [curbs, walls, studs]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }

  // start line + arch
  const s0 = S[0], yaw0 = Math.atan2(s0.t.x, s0.t.z);
  const chk = canvasTexture(256, 32, (x, w, h) => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
      x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16);
    }
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W + CURB * 2, 2.5), new THREE.MeshStandardMaterial({ map: chk }));
  line.rotation.x = -Math.PI / 2;
  const lineHolder = new THREE.Group();
  lineHolder.add(line);
  lineHolder.position.copy(s0.p).setY(0.06);
  lineHolder.rotation.y = yaw0;
  group.add(lineHolder);
  const arch = new THREE.Group();
  for (const side of [-1, 1]) for (let r = 0; r < 7; r++) {
    const b = brick(2, 1.2, 2, r % 2 ? COLORS.white : COLORS.red, false);
    b.position.set(side * (half + 1.6), 0.6 + r * 1.2, 0);
    arch.add(b);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 5.2, 2.4, 1.2), [
    plastic(COLORS.red), plastic(COLORS.red), plastic(COLORS.red), plastic(COLORS.red),
    new THREE.MeshStandardMaterial({ map: canvasTexture(512, 64, (x, w, h) => {
      x.fillStyle = '#d01012'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#fff'; x.font = 'bold 44px "Lilita One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('BRICK RACERS', w / 2, h / 2 + 2);
    }) }), plastic(COLORS.red)]);
  banner.position.y = 9.6;
  banner.castShadow = true;
  arch.add(banner);
  arch.position.copy(s0.p);
  arch.rotation.y = yaw0 + Math.PI; // banner text faces approaching racers
  group.add(arch);

  // grandstand with block figures, outside the start straight
  const stand = new THREE.Group();
  for (let tier = 0; tier < 3; tier++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(40, 1.2 * (tier + 1), 3), plastic(tier % 2 ? COLORS.grey : COLORS.dgrey));
    b.position.set(0, 0.6 * (tier + 1), tier * 3);
    b.castShadow = b.receiveShadow = true;
    stand.add(b);
    for (let f = 0; f < 12; f++) {
      const fig = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.6), plastic([COLORS.red, COLORS.blue, COLORS.green, COLORS.orange, COLORS.white, COLORS.azure][(f + tier) % 6]));
      body.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 12), plastic(COLORS.yellow));
      head.position.y = 1.35;
      fig.add(body, head);
      fig.position.set(-17 + f * 3.1 + (tier % 2) * 1.2, 1.2 * (tier + 1), tier * 3);
      fig.userData.bob = Math.random() * 6;
      fig.castShadow = true;
      stand.add(fig);
    }
  }
  const sp = S[Math.floor(N * 0.035)];
  stand.position.copy(sp.p).addScaledVector(sp.l, half + 8);
  stand.rotation.y = Math.atan2(sp.t.x, sp.t.z) + Math.PI / 2;
  group.add(stand);

  // trees, kept off the road
  const near = (x, z, r) => S.some((s) => (s.p.x - x) ** 2 + (s.p.z - z) ** 2 < r * r);
  let rs = 7;
  const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  for (let n = 0, tries = 0; n < 60 && tries < 600; tries++) {
    const x = -260 + rnd() * 520, z = -150 + rnd() * 400;
    if (near(x, z, half + 9)) continue;
    if (stand.position.distanceTo(new THREE.Vector3(x, 0, z)) < 30) continue;
    const t = new THREE.Group();
    const trunk = brick(1.6, 3.6, 1.6, COLORS.brown, false); trunk.position.y = 1.8; t.add(trunk);
    const lv = [[6.4, 4.4], [4.8, 5.6], [3.2, 6.8], [1.6, 8]];
    lv.forEach(([w, y], i) => { const b = brick(w, 1.2, w, i % 2 ? COLORS.lime : COLORS.green, i === lv.length - 1); b.position.y = y; t.add(b); });
    t.position.set(x, 0, z);
    t.rotation.y = rnd() * 6;
    t.scale.setScalar(0.9 + rnd() * 0.6);
    group.add(t);
    n++;
  }

  // item bricks
  const items = [];
  const itemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, emissive: 0x222222, transparent: true, opacity: 0.92 });
  for (const f of def.items) for (const lat of [-6, 0, 6]) {
    const s = S[Math.floor(f * N)];
    const m = brick(2, 1.2, 2, 0xffffff);
    m.traverse((o) => { if (o.isMesh) o.material = itemMat; });
    m.position.copy(s.p).addScaledVector(s.l, lat).setY(1.4);
    group.add(m);
    items.push({ mesh: m, pos: m.position.clone(), cool: 0 });
  }

  // boost pads
  const pads = [];
  const ptex = canvasTexture(128, 256, (x, w, h) => {
    x.fillStyle = '#fe8a18'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffe14d';
    for (let i = 0; i < 3; i++) { x.beginPath(); const y = 30 + i * 75; x.moveTo(14, y + 50); x.lineTo(w / 2, y); x.lineTo(w - 14, y + 50); x.lineTo(w - 14, y + 70); x.lineTo(w / 2, y + 22); x.lineTo(14, y + 70); x.fill(); }
  });
  for (const [f, lat] of def.pads) {
    const i = Math.floor(f * N), s = S[i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), new THREE.MeshStandardMaterial({ map: ptex, emissive: 0x803000, emissiveIntensity: 0.6 }));
    const h = new THREE.Group(); h.add(m);
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI;
    h.position.copy(s.p).addScaledVector(s.l, lat).setY(0.07);
    h.rotation.y = Math.atan2(s.t.x, s.t.z);
    group.add(h);
    pads.push({ pos: h.position.clone(), t: s.t.clone(), l: s.l.clone() });
  }

  // nearest sample search around a hint index (cars move < 1 sample per step)
  function nearest(x, z, hint, span = 30) {
    let best = hint, bd = Infinity;
    for (let o = -span; o <= span; o++) {
      const i = (hint + o + N) % N, p = S[i].p;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function nearestGlobal(x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < N; i++) { const p = S[i].p, d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  // grid: 2 columns, rows behind the line
  function gridSlot(k) {
    const i = (N - 6 - Math.floor(k / 2) * 7) % N, s = S[i];
    return { i, pos: s.p.clone().addScaledVector(s.l, k % 2 ? -4.5 : 4.5), yaw: Math.atan2(s.t.x, s.t.z) };
  }
  let tAnim = 0;
  function update(dt) {
    tAnim += dt;
    for (const it of items) {
      it.cool = Math.max(0, it.cool - dt);
      it.mesh.visible = it.cool === 0;
      it.mesh.rotation.y += dt * 1.6;
      it.mesh.position.y = 1.4 + Math.sin(tAnim * 3 + it.pos.x) * 0.25;
    }
    itemMat.color.setHSL((tAnim * 0.15) % 1, 0.85, 0.6);
    stand.children.forEach((c) => { if (c.userData.bob !== undefined) c.position.y = Math.floor(c.position.y / 1.2) * 1.2 + Math.max(0, Math.sin(tAnim * 6 + c.userData.bob)) * 0.35; });
  }
  return { S, N, length, half, items, pads, nearest, nearestGlobal, gridSlot, update, name: def.name, group };
}
