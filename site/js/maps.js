import * as THREE from 'three';
import { COLORS, plastic, brick, studTexture, canvasTexture, drawWeb } from './bricks.js';
import { smooth } from './track.js';

// ---------------- shared prefabs ----------------
const box = (w, h, d, color, extra) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plastic(color, extra)); m.castShadow = true; m.receiveShadow = true; return m; };
const cyl = (r, h, color, seg = 12, r2) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, h, seg), plastic(color)); m.castShadow = true; return m; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const glow = (color, i = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i });

function textTex(text, { w = 512, h = 128, bg = '#d01012', fg = '#fff', font = 'Bangers', size = 80, stroke } = {}) {
  return canvasTexture(w, h, (x) => {
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } else x.clearRect(0, 0, w, h);
    x.font = `${size}px "${font}", "Lilita One", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (stroke) { x.lineWidth = 10; x.strokeStyle = stroke; x.strokeText(text, w / 2, h / 2 + 4); }
    x.fillStyle = fg; x.fillText(text, w / 2, h / 2 + 4);
  });
}
function sign(text, w, h, opt) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTex(text, opt), transparent: !opt.bg, side: opt.double ? THREE.DoubleSide : THREE.FrontSide, emissive: opt.glow ? 0xffffff : 0, emissiveIntensity: opt.glow ? 0.5 : 0, emissiveMap: opt.glow ? textTex(text, opt) : null }));
  return m;
}
function mountain(r, h, color, cap) {
  const g = new THREE.Group();
  const lv = 6;
  for (let i = 0; i < lv; i++) {
    const s = r * (1 - i / lv), b = box(s * 2, h / lv, s * 2, i >= lv - 2 && cap ? cap : color);
    b.position.y = h / lv * (i + 0.5); b.rotation.y = i * 0.3; g.add(b);
  }
  return g;
}
function tree(c1 = COLORS.green, c2 = COLORS.lime) {
  const t = new THREE.Group();
  t.add(at(brick(1.6, 3.6, 1.6, COLORS.brown, false), 0, 1.8, 0));
  [[6.4, 4.4], [4.8, 5.6], [3.2, 6.8], [1.6, 8]].forEach(([w, y], i, a) => t.add(at(brick(w, 1.2, w, i % 2 ? c2 : c1, i === a.length - 1), 0, y, 0)));
  return t;
}
function pine(snow = true) {
  const t = new THREE.Group();
  t.add(at(box(1.2, 3, 1.2, COLORS.brown), 0, 1.5, 0));
  for (let i = 0; i < 4; i++) {
    const w = 7 - i * 1.6;
    t.add(at(box(w, 1.6, w, 0x1e5e35), 0, 3.4 + i * 1.9, 0));
    if (snow) t.add(at(box(w - 0.6, 0.35, w - 0.6, 0xffffff), 0, 4.35 + i * 1.9, 0));
  }
  return t;
}
function palm() {
  const t = new THREE.Group();
  for (let i = 0; i < 8; i++) t.add(at(cyl(0.55 - i * 0.03, 1.4, i % 2 ? 0x8a5a2b : 0x6b4423, 10), Math.sin(i * 0.25) * i * 0.25, 0.7 + i * 1.35, 0));
  const top = new THREE.Vector3(Math.sin(1.75) * 2, 11.2, 0);
  for (let k = 0; k < 7; k++) {
    const leaf = box(0.9, 0.2, 5.5, k % 2 ? 0x2e9e3a : 0x1f7a2c);
    const piv = new THREE.Group(); piv.position.copy(top); piv.rotation.y = (k / 7) * Math.PI * 2;
    leaf.position.set(0, -0.6, 2.4); leaf.rotation.x = 0.45; piv.add(leaf); t.add(piv);
  }
  for (let k = 0; k < 3; k++) t.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), plastic(0x6b4423)), top.x + Math.cos(k * 2) * 0.6, top.y - 0.6, Math.sin(k * 2) * 0.6));
  return t;
}
function water(w, d, color = 0x2f8fd6, opacity = 0.8) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
// a structure straddling the road that you drive through
function gateway(width, height, color, top = color, depth = 6) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(at(box(5, height, depth, color), s * (width / 2 + 2.5), height / 2, 0));
  g.add(at(box(width + 10, 3, depth, top), 0, height + 1.5, 0));
  return g;
}

// ---------------- NEW YORK CITY (spider-hero night) ----------------
function windowsTex(night) {
  return canvasTexture(64, 64, (x, w, h) => {
    x.fillStyle = night ? '#000' : '#fff'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const lit = Math.random() < (night ? 0.55 : 1);
      x.fillStyle = night ? (lit ? ['#ffd27a', '#7fe8ff', '#ff6fb5'][Math.floor(Math.random() * 3)] : '#000') : '#3b5b7a';
      x.fillRect(4 + i * 15, 5 + j * 15, 9, 10);
    }
  });
}
function buildingFactory(night) {
  const map = windowsTex(false), em = windowsTex(night);
  for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; }
  const mats = new Map();
  const mat = (c) => {
    if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, map, emissiveMap: night ? em : null, emissive: night ? 0xffffff : 0, emissiveIntensity: night ? 0.9 : 0, roughness: 0.6 }));
    return mats.get(c);
  };
  const roof = plastic(0x2a2a2e);
  return (w, h, d, c) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv, nrm = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const horizontal = Math.abs(nrm.getX(i)) > 0.5 ? d : w;
      uv.setXY(i, uv.getX(i) * horizontal / 8, uv.getY(i) * h / 8);
    }
    const b = new THREE.Mesh(geo, [mat(c), mat(c), roof, roof, mat(c), mat(c)]);
    b.castShadow = b.receiveShadow = true;
    return b;
  };
}
function lamp(color = 0xfff1b8) {
  const g = new THREE.Group();
  g.add(at(cyl(0.2, 7, 0x2b2d33, 8), 0, 3.5, 0));
  g.add(at(box(0.3, 0.3, 2.2, 0x2b2d33), 0, 7, -1));
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.8), glow(color, 1.4)); bulb.position.set(0, 6.8, -2); g.add(bulb);
  return g;
}
function taxi() {
  const g = new THREE.Group();
  g.add(at(box(2.2, 0.8, 4.2, 0xf5c400), 0, 0.9, 0));
  g.add(at(box(2, 0.7, 2.2, 0xf5c400), 0, 1.65, -0.3));
  g.add(at(box(0.8, 0.3, 0.4, 0xffffff), 0, 2.15, -0.3));
  for (const [x, z] of [[-1.1, 1.3], [1.1, 1.3], [-1.1, -1.3], [1.1, -1.3]]) { const w = cyl(0.5, 0.4, COLORS.black, 12); w.rotation.z = Math.PI / 2; at(w, x, 0.5, z); g.add(w); }
  return g;
}
function webPlane(size, color = '#ffffff') {
  const t = canvasTexture(512, 512, (x, w, h) => { x.clearRect(0, 0, w, h); drawWeb(x, w / 2, h / 2, 180, color, 4); });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
}

const NYC = {
  id: 'nyc', name: 'Spider City NYC', blurb: 'Night city: Brooklyn Bridge, Statue of Liberty, Empire State and a rooftop jump',
  scale: 1.7, seed: 11,
  pts: [[0, 0], [90, 0], [130, 15], [140, 60], [125, 100], [85, 115], [40, 112], [0, 115], [-45, 112], [-80, 95], [-95, 55], [-80, 15], [-45, 2]],
  elev: (u) => 9 * (smooth(0.22, 0.27, u) - smooth(0.37, 0.42, u)) + 10 * (smooth(0.52, 0.57, u) - smooth(0.74, 0.78, u)),
  ramps: [{ u: 0.645, len: 8, h: 1.6, gap: 16, floor: -1 }],
  items: [0.14, 0.46, 0.84],
  pads: [[0.2, 0], [0.628, -6], [0.628, 0], [0.628, 6], [0.92, 4]],
  theme: {
    night: true,
    sky: [[0, '#05041a'], [0.55, '#1a1147'], [1, '#4b1d5e']],
    fog: ['#1a1240', 220, 620], hemi: ['#8a7dff', '#1b1630', 0.9], sun: ['#b9c8ff', 1.3, [-60, 140, 40]],
    ground: '#34373e', road: '#2c2e34', roadGroove: 'rgba(255,210,63,.35)', skirt: '#4a4d55',
    curbs: [0xe4002b, 0x151515], wallColors: [0x151515, 0xe4002b, 0x3a3d45, 0x00b8d9], arch: [0xe4002b, 0x151515],
  },
  decorate(c) {
    const T = c.THREE, b = buildingFactory(true);
    const cols = [0x4a4e69, 0x6d597a, 0x355070, 0x3d405b, 0x5c677d, 0x7a3e48, 0x2f3e46];
    // Empire State Building in the middle of the loop
    const bb0 = c.bounds, cx = (bb0.minX + bb0.maxX) / 2, cz = (bb0.minZ + bb0.maxZ) / 2;
    const esb = new T.Group(); let y0 = 0;
    for (const [w, h] of [[30, 34], [24, 40], [18, 26], [13, 14], [8, 8]]) { esb.add(at(b(w, h, w, 0x8c8577), 0, y0 + h / 2, 0)); y0 += h; }
    const crown = new T.Mesh(new T.CylinderGeometry(2.4, 3.6, 8, 8), glow(0xffd27a, 0.8)); crown.position.y = y0 + 4; esb.add(crown);
    const spire = new T.Mesh(new T.CylinderGeometry(0.25, 1.4, 22, 8), plastic(0xd9d9d9)); spire.position.y = y0 + 19; esb.add(spire);
    const beacon = new T.Mesh(new T.SphereGeometry(1, 10, 8), glow(0xe4002b, 2)); beacon.position.y = y0 + 31; esb.add(beacon);
    esb.position.set(cx, 0, cz); c.group.add(esb); c.reserve(cx, cz, 26);
    c.anim((dt, t) => { beacon.material.emissiveIntensity = 1 + Math.sin(t * 4); });
    // Statue of Liberty on her island in the river
    {
      const mid = c.at(0.32);
      let best = null;
      for (const d of [-130, 130, -170, 170]) { const x = mid.p.x + mid.l.x * d, z = mid.p.z + mid.l.z * d; if (!c.nearTrack(x, z, 40)) { best = [x, z]; break; } }
      if (best) {
        const lib = new T.Group(), stone = 0xb9a68a, cu = 0x6fb59b;
        lib.add(at(cyl(16, 2, 0x5b8c3a, 24), 0, 1, 0));                     // island
        lib.add(at(box(14, 4, 14, stone), 0, 4, 0)); lib.add(at(box(10, 13, 10, stone), 0, 12.5, 0)); lib.add(at(box(7.5, 2, 7.5, stone), 0, 20, 0));
        const fig = new T.Group(); fig.position.y = 21;
        fig.add(at(cyl(3.2, 15, cu, 14, 1.8), 0, 7.5, 0));                  // robe
        fig.add(at(new T.Mesh(new T.SphereGeometry(1.7, 14, 10), plastic(cu)), 0, 16.2, 0)); // head
        for (let k = 0; k < 7; k++) { const sp = new T.Mesh(new T.ConeGeometry(0.3, 2.2, 6), plastic(cu)); const a = -Math.PI / 2 + (k - 3) * 0.35; sp.position.set(Math.cos(a) * 1.6, 17.6, -Math.sin(a) * 1.6 * -1); sp.rotation.set(Math.sin(a) * -0.9, 0, Math.cos(a) * -0.9); fig.add(sp); }
        const arm = new T.Group(); arm.position.set(1.9, 13.6, 0); arm.rotation.z = -0.15;
        arm.add(at(box(1.1, 7, 1.1, cu), 0, 3.5, 0));
        arm.add(at(cyl(0.8, 1.4, 0xd4a017, 10, 0.5), 0, 7.6, 0));
        const flame = new T.Mesh(new T.ConeGeometry(0.9, 2.2, 10), glow(0xffa21a, 2)); flame.position.y = 9.3; arm.add(flame);
        fig.add(arm);
        fig.add(at(box(2.2, 3, 0.6, cu), -2.3, 10.5, 0.8));                 // tablet
        lib.add(fig);
        lib.position.set(best[0], 0, best[1]); lib.rotation.y = Math.atan2(mid.p.x - best[0], mid.p.z - best[1]);
        lib.scale.setScalar(2.4);
        // floodlit at night so she reads against the skyline
        lib.traverse((o) => { if (o.isMesh && o !== flame && o.material.emissive) { o.material = o.material.clone(); o.material.emissive.copy(o.material.color).multiplyScalar(0.55); } });
        c.group.add(lib); c.reserve(best[0], best[1], 60);
        c.anim((dt, t) => { flame.scale.set(1, 0.85 + Math.random() * 0.3, 1); });
      }
    }
    // skyline all around
    c.scatter(120, (k) => {
      const w = 12 + c.rnd() * 14, d = 12 + c.rnd() * 14, h = 18 + c.rnd() * 70;
      const g = new T.Group(); g.add(at(b(w, h, d, cols[k % cols.length]), 0, h / 2, 0));
      if (c.rnd() < 0.3) { g.add(at(cyl(1.8, 3, 0x6b4423, 12), w / 4, h + 3, d / 4)); g.add(at(new T.Mesh(new T.ConeGeometry(2, 1.5, 12), plastic(0x6b4423)), w / 4, h + 5.2, d / 4)); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.add(at(box(0.25, 1.6, 0.25, 0x2b2d33), w / 4 + x, h + 0.8, d / 4 + z)); }
      if (c.rnd() < 0.25) g.add(at(new T.Mesh(new T.BoxGeometry(0.6, 6, 0.6), glow(0xe4002b, 1.2)), 0, h + 3, 0));
      return g;
    }, { r: 14 });
    // street lamps and parked taxis along the road
    for (let u = 0.01; u < 1; u += 0.035) {
      if (u > 0.52 && u < 0.78) continue;
      const side = Math.round(u * 100) % 2 ? 1 : -1, s = c.at(u);
      if (c.gy[s.i] < 1) c.place(lamp(), u, side * (c.half + 2.4), { yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, y: 0 });
    }
    for (const u of [0.05, 0.12, 0.45, 0.88, 0.95]) c.place(taxi(), u, -(c.half + 6), { y: 0, yaw: 0.1 });
    // drive-through tower at the start straight
    const gw = new T.Group();
    for (const s of [-1, 1]) gw.add(at(b(10, 46, 12, 0x3d405b), s * (c.half + 7), 23, 0));
    gw.add(at(b(c.half * 2 + 24, 30, 12, 0x3d405b), 0, 31, 0));
    const neon = sign('JOJO', 16, 4, { bg: '#151515', fg: '#ff2a6d', glow: true, size: 96 }); neon.position.set(0, 13, 6.1); gw.add(neon);
    const neon2 = neon.clone(); neon2.rotation.y = Math.PI; neon2.position.z = -6.1; gw.add(neon2);
    c.place(gw, 0.095, 0, { y: 0 });
    // the bridge: towers, cables, river, webs
    const mid = c.at(0.32), yaw = c.yawAt(0.32);
    const river = water(900, 70, 0x14365c, 0.92); river.position.set(mid.p.x, 0.06, mid.p.z); river.rotation.z = yaw; c.group.add(river);
    c.reserve(mid.p.x, mid.p.z, 40);
    // Brooklyn Bridge style stone towers with twin pointed arches over the road
    for (const u of [0.29, 0.35]) {
      const tw = new T.Group(), stone = 0xa1887f, W = c.half * 2 + 8;
      for (const s of [-1, 1]) tw.add(at(box(4, 22, 5, stone), s * W / 2, 11, 0)); // no pier in the road
      tw.add(at(box(W + 4, 9, 5.4, stone), 0, 26.5, 0));
      tw.add(at(box(W + 6, 1.2, 6, 0x8d6e63), 0, 31.6, 0));
      for (const s of [-1, 1]) for (const f of [-1, 1]) { const arch = new T.Mesh(new T.ConeGeometry(W / 5, 6, 4), plastic(0x0d0a1f)); arch.rotation.y = Math.PI / 4; arch.position.set(s * W / 4, 26, f * 2.75); arch.scale.set(1, 1, 0.12); tw.add(arch); }
      tw.add(at(new T.Mesh(new T.BoxGeometry(1.2, 1.2, 1.2), glow(0xe4002b, 2)), 0, 33, 0));
      c.place(tw, u, 0, { y: c.gy[c.at(u).i] - 0.05 });
      c.place(sign('BROOKLYN BRIDGE', 14, 2.2, { bg: '#0d0a1f', fg: '#ffd27a', size: 70, glow: true }), u, 0, { y: c.gy[c.at(u).i] + 26.5, yaw: 0 }).position.addScaledVector(c.at(u).t, -2.8);
    }
    for (const u of [0.29, 0.35]) {
      const wb = webPlane(c.half * 2 + 2); c.place(wb, u + 0.004, 0, { y: c.gy[c.at(u).i] + 11 });
    }
    const cableMat = plastic(0xd9d9d9);
    for (const s of [-1, 1]) for (let k = 0; k < 13; k++) {
      const u = 0.29 + k * 0.005, p = c.at(u), top = c.at(0.29);
      const a = p.p.clone().addScaledVector(p.l, s * (c.half + 3)).setY(c.gy[p.i] + 1.5);
      const tp = (k < 6 ? top : c.at(0.35)); const bpos = tp.p.clone().addScaledVector(tp.l, s * (c.half + 4)).setY(c.gy[tp.i] + 30);
      const len = a.distanceTo(bpos);
      const cb = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, len, 4), cableMat);
      cb.position.copy(a).add(bpos).multiplyScalar(0.5); cb.lookAt(bpos); cb.rotateX(Math.PI / 2); c.group.add(cb);
    }
    // rooftops under the elevated stretch
    for (let u = 0.575; u < 0.745; u += 0.0125) {
      const s = c.at(u);
      if (c.gy[s.i] < 8) continue;
      if (u > 0.645 && u < 0.668) continue; // the gap
      const h = c.gy[s.i] - 0.05;
      const blk = b(c.half * 2 + 4.4, h, 12.6, cols[Math.floor(u * 400) % cols.length]);
      c.place(blk, u, 0, { y: h / 2 });
    }
    const alley = c.at(0.656); c.reserve(alley.p.x, alley.p.z, 20);
    // web strung across the rooftop gap
    const gwb = webPlane(26); c.place(gwb, 0.656, 0, { y: 4, yaw: Math.PI / 2 });
    // graffiti wall + spider billboard
    const graf = new T.Group();
    graf.add(at(box(30, 9, 1.2, 0x5c4d7d), 0, 4.5, 0));
    const gs = sign('JOJO RACER', 28, 7, { bg: null, fg: '#ffd23f', stroke: '#e4002b', size: 100, font: 'Bangers' }); gs.position.set(0, 4.5, 0.65); graf.add(gs);
    c.place(graf, 0.985, c.half + 10, { y: 0, yaw: -Math.PI / 2 });
    const bb = new T.Group();
    bb.add(at(cyl(0.4, 16, 0x2b2d33), 0, 8, 0));
    const face = new T.Mesh(new T.PlaneGeometry(18, 9), new T.MeshStandardMaterial({ map: canvasTexture(512, 256, (x, w, h) => { x.fillStyle = '#151515'; x.fillRect(0, 0, w, h); drawWeb(x, 130, 128, 90, '#e4002b', 5); x.fillStyle = '#00e1ff'; x.font = '72px Bangers, sans-serif'; x.textAlign = 'center'; x.fillText('SPIDER', 360, 110); x.fillStyle = '#ff2a6d'; x.fillText('CITY', 360, 190); }), emissive: 0xffffff, emissiveIntensity: 0.35, emissiveMap: null }));
    face.position.set(0, 18, 0.3); bb.add(face);
    c.place(bb, 0.47, c.half + 16, { y: 0, yaw: -Math.PI / 2 });
    // moon
    const moon = new T.Mesh(new T.SphereGeometry(30, 24, 16), new T.MeshBasicMaterial({ color: 0xfff5d6 }));
    moon.position.set(-300, 230, -380); c.group.add(moon);
  },
};

// ---------------- SOUTH PADRE ISLAND (beach + underwater tunnel) ----------------
const SHORE = 142;
function fish(color) {
  const g = new THREE.Group();
  g.add(box(0.8, 1.2, 2, color));
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.2, 4), plastic(color)); tail.rotation.x = -Math.PI / 2; tail.position.z = -1.4; g.add(tail);
  g.add(at(box(0.84, 0.3, 0.3, 0x111111), 0, 0.2, 0.7));
  return g;
}
function shark() {
  const g = new THREE.Group();
  g.add(box(2.4, 2.4, 9, 0x8a9aa5));
  g.add(at(box(2.2, 1, 8, 0xe8eef2), 0, -1, 0.2));
  const fin = new THREE.Mesh(new THREE.ConeGeometry(1, 2.6, 4), plastic(0x8a9aa5)); fin.position.set(0, 2.4, -0.5); g.add(fin);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.6, 4), plastic(0x8a9aa5)); tail.rotation.x = -Math.PI / 2; tail.position.z = -5.6; g.add(tail);
  for (const s of [-1, 1]) g.add(at(box(0.1, 0.4, 0.4, 0x111111), s * 1.21, 0.4, 3.6));
  g.add(at(box(1.6, 0.2, 0.2, 0xffffff), 0, -0.4, 4.4));
  return g;
}
function coral() {
  const g = new THREE.Group();
  const cs = [0xff6f61, 0xffb347, 0xc56cf0, 0xff4f9a, 0x4fd1c5];
  for (let i = 0; i < 5; i++) g.add(at(cyl(0.4, 1.5 + Math.random() * 3, cs[i % cs.length], 8), Math.random() * 3 - 1.5, 1.5, Math.random() * 3 - 1.5));
  return g;
}
function umbrella(c1, c2) {
  const g = new THREE.Group();
  g.add(at(cyl(0.12, 4, 0xffffff, 6), 0, 2, 0));
  const top = new THREE.Mesh(new THREE.ConeGeometry(3, 1.2, 8), [plastic(c1)]);
  top.position.y = 4.2; g.add(top);
  g.add(at(box(2, 0.1, 4, c2), 2.2, 0.06, 0.5));
  return g;
}
const PADRE = {
  id: 'padre', name: 'South Padre Island', blurb: 'Beach race with an underwater tunnel and a pier jump',
  scale: 1.5, seed: 5,
  pts: [[0, 0], [60, -10], [110, 0], [140, 30], [150, 70], [130, 110], [90, 125], [50, 115], [20, 85], [-20, 90], [-60, 80], [-90, 50], [-85, 15], [-50, -5]],
  elev: (u, p) => -7 * smooth(SHORE, SHORE + 26, p.z),
  baseY: (x, z) => (z > SHORE ? -10 : 0),
  noWallIf: (i, y) => y < -2.2,
  ramps: [{ u: 0.9, len: 9, h: 2.2, gap: 18, floor: -1 }],
  items: [0.18, 0.5, 0.76],
  pads: [[0.35, 0], [0.882, -6], [0.882, 0], [0.882, 6], [0.64, 4]],
  water: { level: 0, region: (x, z) => z > SHORE },
  theme: {
    sky: [[0, '#1e88e5'], [0.6, '#6ec6ff'], [1, '#d4f3ff']],
    fog: ['#bfeaff', 260, 700], hemi: ['#ffffff', '#d8c48a', 1.4], sun: ['#fff6e0', 2.4, [-80, 170, 60]],
    ground: null, road: '#b9bec4', skirt: '#d9c48f',
    curbs: [0xfe8a18, 0xffffff], wallColors: [0x36aebf, 0xff6f61, 0xf5cd2f, 0xffffff], arch: [0x36aebf, 0xffffff],
  },
  decorate(c) {
    const T = c.THREE;
    // sand (land) and sea floor
    const sand = new T.Mesh(new T.PlaneGeometry(1600, 800 + SHORE), new T.MeshStandardMaterial({ map: (() => { const t = studTexture('#e8d39a'); t.repeat.set(800, 471); return t; })(), roughness: 0.8 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0, (SHORE - 800) / 2); sand.receiveShadow = true; c.group.add(sand);
    const floorM = new T.Mesh(new T.PlaneGeometry(1600, 800), new T.MeshStandardMaterial({ map: (() => { const t = studTexture('#c9b27a'); t.repeat.set(800, 400); return t; })() }));
    floorM.rotation.x = -Math.PI / 2; floorM.position.set(0, -10, SHORE + 400); c.group.add(floorM);
    const bank = new T.Mesh(new T.PlaneGeometry(1600, 10), plastic(0xd9c48f)); bank.position.set(0, -5, SHORE); c.group.add(bank);
    const sea = water(1600, 800, 0x1e9bd7, 0.55); sea.position.set(0, -0.05, SHORE + 400); c.group.add(sea);
    const surf = new T.Mesh(new T.PlaneGeometry(1600, 3), plastic(0xffffff)); surf.rotation.x = -Math.PI / 2; surf.position.set(0, 0.03, SHORE - 1); c.group.add(surf);
    // glass tunnel over the underwater road
    const R = c.half + 2.5, pos = [], idx = [], M = 14;
    const ids = []; for (let i = 0; i < c.N; i++) if (c.gy[i] < -2) ids.push(i);
    ids.forEach((i, n) => {
      const s = c.S[i];
      for (let k = 0; k <= M; k++) { const a = (k / M) * Math.PI; const v = s.p.clone().addScaledVector(s.l, Math.cos(a) * R); v.y = c.gy[i] + Math.sin(a) * R * 0.75; pos.push(v.x, v.y, v.z); }
      if (n && ids[n - 1] === i - 1) for (let k = 0; k < M; k++) { const a0 = (n - 1) * (M + 1) + k, b0 = n * (M + 1) + k; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    });
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tg.setIndex(idx); tg.computeVertexNormals();
    c.group.add(new T.Mesh(tg, new T.MeshStandardMaterial({ color: 0xbff3ff, transparent: true, opacity: 0.18, side: T.DoubleSide, roughness: 0.05, depthWrite: false })));
    ids.forEach((i, n) => { if (n % 8) return; const s = c.S[i]; const rib = new T.Mesh(new T.TorusGeometry(R, 0.3, 6, 18, Math.PI), plastic(0xf5cd2f)); rib.position.copy(s.p); rib.rotation.y = Math.atan2(s.t.x, s.t.z) + Math.PI / 2; rib.scale.y = 0.75; c.group.add(rib); });
    // sea life
    const tunnel = ids.map((i) => c.S[i]);
    const school = [];
    for (let k = 0; k < 26; k++) {
      const f = fish([0xff8c00, 0xf5cd2f, 0x36aebf, 0xff4f9a, 0xffffff][k % 5]);
      const s = tunnel[Math.floor(c.rnd() * tunnel.length)];
      f.userData = { cx: s.p.x, cz: s.p.z, r: R + 4 + c.rnd() * 10, y: -8 + c.rnd() * 7, sp: 0.4 + c.rnd() * 0.6, ph: c.rnd() * 6 };
      c.group.add(f); school.push(f);
    }
    const sh = shark(); c.group.add(sh);
    const sc = tunnel[Math.floor(tunnel.length / 2)] || c.S[0];
    c.anim((dt, t) => {
      for (const f of school) { const d = f.userData, a = t * d.sp + d.ph; f.position.set(d.cx + Math.cos(a) * d.r, d.y + Math.sin(a * 2) * 0.5, d.cz + Math.sin(a) * d.r); f.rotation.y = -a; }
      const a = t * 0.25; sh.position.set(sc.p.x + Math.cos(a) * 34, -4, sc.p.z + Math.sin(a) * 34); sh.rotation.y = -a;
    });
    for (let k = 0; k < 40; k++) { const s = tunnel[Math.floor(c.rnd() * tunnel.length)]; if (!s) break; const side = c.rnd() < 0.5 ? 1 : -1; const cr = coral(); cr.position.copy(s.p).addScaledVector(s.l, side * (R + 3 + c.rnd() * 14)); cr.position.y = -10; c.group.add(cr); }
    // beach life
    c.scatter(28, () => palm(), { r: 4, where: (x, z) => z < SHORE - 10, scale: [0.9, 1.3] });
    c.scatter(22, (k) => umbrella([0xff6f61, 0x36aebf, 0xf5cd2f, 0x00852b][k % 4], [0xffffff, 0xfe8a18][k % 2]), { r: 4, where: (x, z) => z < SHORE - 4 && z > SHORE - 60 });
    // sandcastle you drive through
    const castle = gateway(c.half * 2 + 2, 9, 0xe8c87a, 0xd9b45f);
    for (let k = -4; k <= 4; k++) castle.add(at(box(2, 1.6, 6.2, 0xd9b45f), k * 3.4, 12.6, 0));
    for (const s of [-1, 1]) { castle.add(at(cyl(3.2, 14, 0xe8c87a, 10), s * (c.half + 7), 7, 0)); const cone = new T.Mesh(new T.ConeGeometry(3.6, 4, 10), plastic(0xff6f61)); cone.position.set(s * (c.half + 7), 16, 0); castle.add(cone); }
    c.place(castle, 0.07, 0, { y: 0 });
    // inlet under the pier jump
    const gapS = c.at(0.912);
    const inlet = water(90, 26, 0x1e9bd7, 0.9); inlet.position.set(gapS.p.x, 0.05, gapS.p.z); inlet.rotation.z = c.yawAt(0.912); c.group.add(inlet);
    c.reserve(gapS.p.x, gapS.p.z, 18);
    for (const s of [-1, 1]) for (const u of [0.887, 0.897]) c.place(at(box(0.8, 4, 0.8, 0x8a5a2b), 0, 0, 0), u, s * (c.half - 1), { y: c.gy[c.at(u).i] - 2 });
    // lifeguard tower + sign
    const lg = new T.Group();
    for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) lg.add(at(box(0.4, 6, 0.4, 0xffffff), x, 3, z));
    lg.add(at(box(4.4, 3, 4.4, 0xff6f61), 0, 7.5, 0)); lg.add(at(box(5, 0.5, 5, 0xffffff), 0, 9.2, 0));
    c.place(lg, 0.3, -(c.half + 14), { y: 0 });
    const sp = new T.Group(); sp.add(at(box(0.6, 6, 0.6, 0x8a5a2b), -9, 3, 0)); sp.add(at(box(0.6, 6, 0.6, 0x8a5a2b), 9, 3, 0));
    const st = sign('SOUTH PADRE ISLAND', 20, 4, { bg: '#36aebf', fg: '#fff', size: 72, font: 'Bangers' }); st.position.y = 6; sp.add(st);
    c.place(sp, 0.985, c.half + 9, { y: 0, yaw: -Math.PI / 2 });
    // gulls
    const gulls = [];
    for (let k = 0; k < 6; k++) { const g = new T.Group(); g.add(box(0.5, 0.4, 1.2, 0xffffff)); for (const s of [-1, 1]) g.add(at(box(1.8, 0.1, 0.6, 0xdddddd), s * 1, 0.1, 0)); g.userData.ph = k; c.group.add(g); gulls.push(g); }
    c.anim((dt, t) => gulls.forEach((g) => { const a = t * 0.3 + g.userData.ph; g.position.set(Math.cos(a) * 120, 30 + Math.sin(t + g.userData.ph) * 3, 60 + Math.sin(a) * 90); g.rotation.y = -a; }));
  },
};

// ---------------- BRECKENRIDGE (Old Town, gondola, slopeside hotel, ice) ----------------
function victorian(color, trim, w, h, label) {
  const g = new THREE.Group();
  g.add(at(box(w, h, 9, color), 0, h / 2, 0));
  g.add(at(box(w + 0.6, 1.4, 0.6, trim), 0, h + 0.7, 4.6));            // false-front cornice
  g.add(at(box(w + 0.4, 0.4, 9.4, 0xffffff), 0, h + 0.2, 0));          // snow on the roof
  g.add(at(box(w, 0.25, 0.3, trim), 0, h * 0.5, 4.55));                // floor trim
  const win = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, emissive: 0xffc070, emissiveIntensity: 0.35 });
  for (const x of [-w / 4, w / 4]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.2), win); m.position.set(x, h * 0.72, 4.55); g.add(m); }
  const shop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, h * 0.3, 0.2), win); shop.position.set(0, h * 0.25, 4.55); g.add(shop);
  g.add(at(box(1.4, 2.6, 0.3, trim), w * 0.38, 1.3, 4.6));             // door
  const awn = box(w * 0.8, 0.25, 2, trim); awn.position.set(0, h * 0.45, 5.4); awn.rotation.x = 0.35; g.add(awn);
  if (label) { const sg = sign(label, w * 0.8, 1.2, { bg: '#fff8e7', fg: '#5a3416', size: 60, font: 'Georgia' }); sg.position.set(0, h * 0.58, 4.7); g.add(sg); }
  return g;
}
function lodge() {
  // big slopeside hotel: stone base, timber floors, warm windows, gables
  const g = new THREE.Group(), W = 46, D = 18;
  g.add(at(box(W, 6, D, 0x8d7f73), 0, 3, 0));
  g.add(at(box(W, 14, D - 1, 0x7a4b2a), 0, 13, 0));
  const win = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, emissive: 0xffc070, emissiveIntensity: 0.6 });
  for (let fl = 0; fl < 3; fl++) for (let k = 0; k < 9; k++) for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 0.2), win); m.position.set(-W / 2 + 3.5 + k * 4.9, 9 + fl * 4.2, sd * (D / 2 - 0.4)); g.add(m); }
  for (const x of [-W / 3, 0, W / 3]) {
    const gable = new THREE.Mesh(new THREE.ConeGeometry(9, 7, 4), plastic(0x3b2a20)); gable.rotation.y = Math.PI / 4; gable.scale.set(1, 1, 1.3); gable.position.set(x, 23.5, 0); g.add(gable);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(8.6, 6.4, 4), plastic(0xffffff)); cap.rotation.y = Math.PI / 4; cap.scale.set(1, 0.4, 1.3); cap.position.set(x, 25.8, 0); g.add(cap);
  }
  g.add(at(box(W + 1, 0.6, D + 1, 0x3b2a20), 0, 20, 0));
  const sg = sign('SLOPESIDE LODGE', 20, 2.6, { bg: '#3b2a20', fg: '#ffd27a', size: 72, glow: true, font: 'Georgia' }); sg.position.set(0, 7.5, D / 2 + 0.1); g.add(sg);
  for (const x of [-6, 6]) g.add(at(box(1.2, 1.2, 1.2, 0xffd27a), x, 4, D / 2 + 0.4));
  return g;
}
function skier(color) {
  const g = new THREE.Group();
  g.add(at(box(0.8, 1.2, 0.5, color), 0, 1.2, 0));
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), plastic(0xf2c94c)), 0, 2.1, 0));
  for (const x of [-0.25, 0.25]) g.add(at(box(0.15, 0.08, 2.4, 0x1b1b1b), x, 0.05, 0));
  return g;
}

// ---------------- (formerly Brakes Ridge) ----------------
const BRAKES = {
  id: 'brakes', name: 'Breckenridge', blurb: 'Old Town Main Street, gondola, slopeside hotel, ski jump and an ice lake',
  scale: 1.6, seed: 23,
  pts: [[0, 0], [70, -15], [120, 0], [150, 40], [140, 85], [100, 100], [70, 80], [40, 100], [0, 120], [-50, 110], [-85, 80], [-90, 35], [-55, 5]],
  elev: (u) => 16 * smooth(0.12, 0.36, u) - 14 * smooth(0.41, 0.53, u) - 2 * smooth(0.55, 0.61, u)
    + (u > 0.80 && u < 0.88 ? 2.6 * Math.sin(Math.PI * (u - 0.80) / 0.04) ** 2 : 0),
  ramps: [{ u: 0.405, len: 10, h: 2.4 }],
  zones: [{ from: 0.63, to: 0.79, type: 'ice' }],
  noWalls: [[0.18, 0.24]],
  items: [0.1, 0.5, 0.86],
  pads: [[0.3, 0], [0.585, 0], [0.95, -4]],
  theme: {
    sky: [[0, '#7fa7d8'], [0.6, '#c9dcf0'], [1, '#f1f6fb']],
    fog: ['#e3ecf5', 160, 520], hemi: ['#ffffff', '#b8c7d9', 1.5], sun: ['#ffffff', 1.9, [-70, 150, 50]],
    ground: '#f2f6fb', road: '#8d97a3', skirt: '#dfe8f2',
    curbs: [0xd01012, 0xffffff], wallColors: [0xffffff, 0xbfe6ff, 0x0055bf, 0xffffff], arch: [0x0055bf, 0xffffff],
  },
  decorate(c) {
    const T = c.THREE;
    // Old Town Main Street: colourful Victorian storefronts on both sides
    const shops = [[0xd04a3a, 0xffffff, 'GENERAL STORE'], [0x2f6fb5, 0xffffff, 'CANDY'], [0xf2c94c, 0x7a4b2a, 'BAKERY'], [0x4a8f4a, 0xffffff, 'SKI SHOP'], [0x8e5bb5, 0xffffff, 'TOYS'], [0xe08a3c, 0xffffff, 'COCOA'], [0x3aa6a0, 0xffffff, 'BOOKS'], [0xc94f7c, 0xffffff, 'FUDGE']];
    let shopN = 0;
    for (let u = 0.895; u < 0.985; u += 0.0095) for (const side of [-1, 1]) {
      const [col, trim, label] = shops[shopN++ % shops.length];
      const h = 8 + ((shopN * 7) % 4);
      const v = victorian(col, trim, 9, h, label);
      c.place(v, u, side * (c.half + 7), { y: 0, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      const q = c.at(u); c.reserve(q.p.x + q.l.x * side * (c.half + 7), q.p.z + q.l.z * side * (c.half + 7), 7);
    }
    // string lights across the street
    for (let u = 0.9; u < 0.985; u += 0.019) {
      const q = c.at(u), a = q.p.clone().addScaledVector(q.l, c.half + 2).setY(7), b = q.p.clone().addScaledVector(q.l, -(c.half + 2)).setY(7);
      for (let k = 0; k <= 12; k++) { const f = k / 12, bulb = new T.Mesh(new T.SphereGeometry(0.22, 6, 4), glow([0xff4f4f, 0xffd27a, 0x4fd1ff, 0x7dff7d][k % 4], 1.5)); bulb.position.lerpVectors(a, b, f); bulb.position.y -= Math.sin(f * Math.PI) * 1.4; c.group.add(bulb); }
      for (const side of [1, -1]) { const pole = box(0.3, 7.2, 0.3, 0x1b1b1b); c.place(pole, u, side * (c.half + 2), { y: 3.6 }); }
    }
    const ms = sign('MAIN STREET', 9, 1.6, { bg: '#1f5a2e', fg: '#fff', size: 70 });
    c.place(ms, 0.892, c.half + 3, { y: 4.5, yaw: Math.PI });
    // slopeside hotel, ski run and gondola up the peak
    const hs = c.at(0.94);
    let side = 0, B, P;
    for (const sd of [1, -1]) {
      const b0 = hs.p.clone().addScaledVector(hs.l, sd * (c.half + 48)).setY(0);
      const p0 = hs.p.clone().addScaledVector(hs.l, sd * (c.half + 270)).setY(0);
      if (!c.nearTrack(b0.x, b0.z, 30) && !c.nearTrack(p0.x, p0.z, 110)) { side = sd; B = b0; P = p0; break; }
    }
    if (side) {
      const out = hs.l.clone().multiplyScalar(side), along = hs.t.clone();
      const peakH = 90;
      const peak = mountain(95, peakH, 0x8a96a6, 0xffffff); peak.position.copy(P); c.group.add(peak); c.reserve(P.x, P.z, 100);
      // ski run: a white ramp from half way up the peak down to the hotel
      const top = P.clone().addScaledVector(out, -40).setY(peakH * 0.55), bot = B.clone().addScaledVector(out, 14).setY(0.2);
      const len = top.distanceTo(bot);
      const run = new T.Mesh(new T.BoxGeometry(26, 1, len), plastic(0xffffff)); run.position.lerpVectors(top, bot, 0.5);
      run.lookAt(top); c.group.add(run);
      for (let k = 0; k < 14; k++) { const pt = pine(true); const f = (k % 7) / 7 + 0.05, sd2 = k < 7 ? -1 : 1; pt.position.lerpVectors(bot, top, f).addScaledVector(along, sd2 * 17); pt.position.y -= 3; c.group.add(pt); }
      const skiers = [0xd01012, 0x1f6fd1, 0xf5cd2f, 0x00a843].map((col) => { const sk = skier(col); c.group.add(sk); return sk; });
      c.anim((dt, t) => skiers.forEach((sk, k) => { const f = ((t * 0.04 + k / 4) % 1); sk.position.lerpVectors(top, bot, f); sk.position.addScaledVector(along, Math.sin(t * 1.5 + k * 2) * 7); sk.position.y += 0.6; sk.lookAt(bot.x, sk.position.y - 3, bot.z); }));
      // the hotel right at the bottom of the run
      const hotel = lodge(); hotel.position.copy(B); hotel.lookAt(hs.p.x, 0, hs.p.z); c.group.add(hotel); c.reserve(B.x, B.z, 30);
      // gondola: base station beside the hotel, top station on the peak
      const gb = B.clone().addScaledVector(along, 34).setY(0), gt = P.clone().addScaledVector(along, 34).addScaledVector(out, -20);
      gt.y = peakH * 0.85;
      for (const [pt, h] of [[gb, 0], [gt, gt.y]]) {
        const st = new T.Group();
        st.add(at(box(10, 7, 12, 0x6b3f22), 0, 3.5, 0)); const rf = new T.Mesh(new T.ConeGeometry(8.5, 4, 4), plastic(0x2f5d3a)); rf.rotation.y = Math.PI / 4; rf.position.y = 9; st.add(rf);
        st.position.copy(pt).setY(h - (h ? 7 : 0)); c.group.add(st);
      }
      c.reserve(gb.x, gb.z, 12);
      const A = gb.clone().setY(8), Z = gt.clone().setY(gt.y + 1);
      const dir = Z.clone().sub(A), L = dir.length(); dir.normalize();
      const sideV = new T.Vector3().crossVectors(dir, new T.Vector3(0, 1, 0)).normalize();
      for (const o of [-1.6, 1.6]) { const cable = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, L, 4), plastic(0x333333)); cable.position.lerpVectors(A, Z, 0.5).addScaledVector(sideV, o); cable.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); c.group.add(cable); }
      for (let k = 1; k < 5; k++) { const f = k / 5, pt = A.clone().lerp(Z, f); const tw = new T.Group(); tw.add(at(box(1, pt.y, 1, 0x9ba19d), 0, pt.y / 2, 0)); tw.add(at(box(5, 0.6, 0.8, 0x9ba19d), 0, pt.y, 0)); tw.position.set(pt.x, 0, pt.z); tw.lookAt(pt.x + sideV.x, 0, pt.z + sideV.z); c.group.add(tw); }
      const cabins = [];
      const cols = [0xd01012, 0xf5cd2f, 0x1f6fd1, 0x00a843, 0xfe8a18, 0x8e5bb5];
      for (let k = 0; k < 12; k++) {
        const cab = new T.Group();
        cab.add(at(box(0.15, 1.4, 0.15, 0x333333), 0, -0.7, 0));
        cab.add(at(box(2, 2, 2, cols[k % cols.length]), 0, -2.4, 0));
        const gl = new T.Mesh(new T.BoxGeometry(2.05, 0.9, 1.6), new T.MeshStandardMaterial({ color: 0x9fd3ff, roughness: 0.1 })); gl.position.y = -2; cab.add(gl);
        c.group.add(cab); cabins.push(cab);
      }
      c.anim((dt, t) => cabins.forEach((cab, k) => {
        const f = (t * 0.03 + k / 12) % 1, up = f < 0.5, g = up ? f * 2 : (1 - f) * 2;
        cab.position.lerpVectors(A, Z, g).addScaledVector(sideV, up ? -1.6 : 1.6);
      }));
    }
    c.scatter(70, () => pine(true), { r: 4, scale: [0.8, 1.5] });
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; const m = mountain(60 + c.rnd() * 40, 80 + c.rnd() * 60, 0x8a96a6, 0xffffff); m.position.set(Math.cos(a) * 420 + 20, 0, Math.sin(a) * 360 + 80); c.group.add(m); }
    // ice tunnel through the mountain
    for (let u = 0.18; u < 0.24; u += 0.004) {
      const g = new T.Group(); const y = 0;
      for (const s of [-1, 1]) for (let r = 0; r < 5; r++) g.add(at(box(2, 1.6, 4.2, r % 2 ? 0xbfe6ff : 0xffffff), s * (c.half + 1.5), y + 0.8 + r * 1.6, 0));
      g.add(at(box(c.half * 2 + 5, 1.6, 4.2, 0xe8f4ff), 0, 8.8, 0));
      c.place(g, u, 0);
    }
    const tin = c.at(0.21); const hill = mountain(28, 30, 0x8a96a6, 0xffffff); hill.position.copy(tin.p).setY(0).addScaledVector(tin.l, c.half + 34); c.group.add(hill);
    // ice lake under the slippery section
    const mid = c.at(0.71); const lake = new T.Mesh(new T.CircleGeometry(95, 48), new T.MeshStandardMaterial({ color: 0xcdeeff, roughness: 0.05, metalness: 0.2 }));
    lake.rotation.x = -Math.PI / 2; lake.position.set(mid.p.x, 0.02, mid.p.z); c.group.add(lake); c.reserve(mid.p.x, mid.p.z, 60);
    const snowman = () => { const g = new T.Group(); [[1.6, 1.6], [1.2, 4.2], [0.85, 6.1]].forEach(([r, y]) => g.add(at(new T.Mesh(new T.SphereGeometry(r, 14, 10), plastic(0xffffff)), 0, y, 0))); const n = new T.Mesh(new T.ConeGeometry(0.2, 1, 8), plastic(0xfe8a18)); n.rotation.x = Math.PI / 2; n.position.set(0, 6.1, 1); g.add(n); g.add(at(cyl(0.6, 1, 0x1b1b1b), 0, 7.2, 0)); return g; };
    for (const [u, lat] of [[0.66, 16], [0.72, -18], [0.76, 15], [0.05, -(c.half + 10)]]) c.place(snowman(), u, lat, { y: 0, yaw: Math.PI / 2 });
    // ski-jump flags
    for (const s of [-1, 1]) { const f = new T.Group(); f.add(at(cyl(0.15, 5, 0xffffff, 6), 0, 2.5, 0)); f.add(at(box(0.1, 1.2, 1.8, 0xd01012), 0, 4.3, 0.9)); c.place(f, 0.402, s * (c.half + 0.5), { y: c.gy[c.at(0.402).i] }); }
    // cabin with chimney smoke
    const cab = new T.Group(); cab.add(at(box(12, 6, 9, 0x6b3f22), 0, 3, 0)); const roof = new T.Mesh(new T.ConeGeometry(9, 4, 4), plastic(0xffffff)); roof.rotation.y = Math.PI / 4; roof.position.y = 8; roof.scale.z = 0.8; cab.add(roof); cab.add(at(box(1.6, 4, 1.6, 0x8d6e63), 3, 8.5, 0));
    const puffs = []; for (let k = 0; k < 6; k++) { const p = new T.Mesh(new T.SphereGeometry(0.8, 8, 6), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); cab.add(p); puffs.push(p); }
    c.place(cab, 0.03, c.half + 34, { y: 0 });
    c.anim((dt, t) => puffs.forEach((p, k) => { const f = (t * 0.3 + k / 6) % 1; p.position.set(3 + f * 2, 10.5 + f * 8, 0); p.scale.setScalar(0.6 + f * 1.6); p.material.opacity = 0.7 * (1 - f); }));
    // falling snow
    const n = 2500, g = new T.BufferGeometry(), arr = new Float32Array(n * 3);
    const bb = c.bounds;
    for (let i = 0; i < n; i++) { arr[i * 3] = bb.minX - 60 + c.rnd() * (bb.maxX - bb.minX + 120); arr[i * 3 + 1] = c.rnd() * 60; arr[i * 3 + 2] = bb.minZ - 60 + c.rnd() * (bb.maxZ - bb.minZ + 120); }
    g.setAttribute('position', new T.BufferAttribute(arr, 3));
    const pts = new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 0.5 }));
    c.group.add(pts);
    c.anim((dt) => { for (let i = 0; i < n; i++) { arr[i * 3 + 1] -= dt * 6; arr[i * 3] += Math.sin(arr[i * 3 + 1] * 0.2) * dt; if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 60; } g.attributes.position.needsUpdate = true; });
  },
};

// ---------------- CHULA VISTA RANCH ----------------
function cow() {
  const g = new THREE.Group();
  const tex = canvasTexture(64, 64, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#1b1b1b'; for (const [a, b, r] of [[14, 18, 10], [44, 40, 12], [40, 10, 7], [16, 50, 8]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } });
  const bm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2, 4), bm); body.position.y = 2.4; body.castShadow = true; g.add(body);
  g.add(at(box(1.6, 1.6, 1.8, 0xffffff), 0, 3, 2.6));
  g.add(at(box(1.2, 0.8, 0.6, 0xf3a6b5), 0, 2.5, 3.55));
  for (const s of [-1, 1]) { g.add(at(box(0.3, 0.6, 0.3, 0xe8e0c8), s * 0.7, 4.1, 2.4)); g.add(at(box(0.6, 0.3, 0.3, 0x1b1b1b), s * 1, 3.5, 2.5)); }
  for (const [x, z] of [[-0.7, 1.4], [0.7, 1.4], [-0.7, -1.4], [0.7, -1.4]]) g.add(at(box(0.5, 1.5, 0.5, 0xffffff), x, 0.75, z));
  return g;
}
function deer() {
  const g = new THREE.Group();
  g.add(at(box(1.4, 1.4, 3, 0x9b6a3c), 0, 2.4, 0));
  g.add(at(box(0.7, 1.6, 0.7, 0x9b6a3c), 0, 3.6, 1.3));
  g.add(at(box(0.8, 0.8, 1.3, 0x9b6a3c), 0, 4.4, 1.8));
  g.add(at(box(0.5, 0.4, 0.4, 0xffffff), 0, 2.8, -1.6));
  for (const s of [-1, 1]) { const a = new THREE.Group(); a.add(at(box(0.15, 1.4, 0.15, 0xe8dcc0), 0, 0.7, 0)); a.add(at(box(0.15, 0.15, 0.8, 0xe8dcc0), 0, 1.0, 0.3)); a.add(at(box(0.6, 0.15, 0.15, 0xe8dcc0), s * 0.3, 1.3, 0)); a.position.set(s * 0.3, 4.8, 1.7); a.rotation.z = -s * 0.3; g.add(a); }
  for (const [x, z] of [[-0.45, 1.1], [0.45, 1.1], [-0.45, -1.1], [0.45, -1.1]]) g.add(at(box(0.3, 1.8, 0.3, 0x7a5230), x, 0.9, z));
  return g;
}
function shepherd(halo) {
  const g = new THREE.Group();
  const tan = 0xc68a4c, blk = 0x1e1a17;
  g.add(at(box(1.4, 1.3, 3.2, tan), 0, 1.9, 0));
  g.add(at(box(1.45, 0.6, 2.4, blk), 0, 2.4, -0.2));              // black saddle
  const head = new THREE.Group(); head.position.set(0, 2.9, 1.9); g.add(head);
  head.add(box(1.2, 1.1, 1.2, tan));
  head.add(at(box(0.8, 0.6, 1.0, blk), 0, -0.2, 0.9));            // muzzle
  head.add(at(box(0.3, 0.3, 0.2, 0x111111), 0, 0, 1.45));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 4), plastic(blk)); e.position.set(s * 0.38, 0.9, -0.1); head.add(e); head.add(at(box(0.18, 0.18, 0.05, 0x111111), s * 0.3, 0.2, 0.61)); }
  for (const [x, z] of [[-0.45, 1.2], [0.45, 1.2], [-0.45, -1.2], [0.45, -1.2]]) g.add(at(box(0.4, 1.4, 0.4, tan), x, 0.7, z));
  const tail = new THREE.Group(); tail.position.set(0, 2.2, -1.6); tail.add(at(box(0.3, 0.3, 1.6, tan), 0, -0.3, -0.7)); tail.add(at(box(0.32, 0.32, 0.4, blk), 0, -0.45, -1.4)); tail.rotation.x = 0.5; g.add(tail);
  g.userData.tail = tail;
  if (halo) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 10, 28), new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffc400, emissiveIntensity: 1.2, metalness: 0.3 }));
    h.rotation.x = Math.PI / 2; h.position.set(0, 4.5, 1.9); g.add(h); g.userData.halo = h;
  }
  return g;
}
function barn(width) {
  // cream steel barn with stone base, dark roof, three cupolas; you drive through the end doors
  const g = new THREE.Group(), L = 36, H = 11, cream = 0xe8dfc0, stone = 0x8d7f73, roofC = 0x4a3b33;
  const sideX = width / 2 + 3;
  for (const s of [-1, 1]) {
    g.add(at(box(2, H, L, cream), s * sideX, H / 2, 0));
    g.add(at(box(2.2, 2, L + 0.2, stone), s * sideX, 1, 0));
    for (const z of [-10, 0, 10]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 2.4), new THREE.MeshStandardMaterial({ color: 0x9fd3ff, emissive: 0xffc070, emissiveIntensity: 0.25 })), s * (sideX + 1.05), 6, z));
    const lower = box(9, 0.8, L + 2, roofC); lower.position.set(s * (sideX + 3), H + 0.4, 0); lower.rotation.z = s * -0.25; g.add(lower);
  }
  // upper clerestory box with windows and roof
  g.add(at(box(width + 4, 6, L, cream), 0, H + 3, 0));
  for (const z of [-12, -4, 4, 12]) for (const s of [-1, 1]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 2.2), new THREE.MeshStandardMaterial({ color: 0x9fd3ff })), s * (width / 2 + 2.1), H + 3.4, z));
  const roof = box(width + 7, 1, L + 2, roofC); roof.position.y = H + 6.5; g.add(roof);
  // end walls with big openings
  for (const e of [-1, 1]) {
    g.add(at(box(width + 8, 5, 1, cream), 0, H + 0.5 + 2.5 - 2.5, e * L / 2));
    const header = box(width + 8, 3, 1, cream); header.position.set(0, H - 1, e * L / 2); g.add(header);
  }
  // cupolas with copper roofs
  for (const z of [-11, 0, 11]) {
    g.add(at(box(3, 3, 3, 0xffffff), 0, H + 8.5, z));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.4, 4), plastic(0xc77b4a)); cap.rotation.y = Math.PI / 4; cap.position.set(0, H + 11.2, z); g.add(cap);
  }
  const vane = box(0.15, 0.8, 1.6, 0xc77b4a); vane.position.set(0, H + 13, 0); g.add(vane);
  // side roll-up door + pergola on the outside
  g.add(at(box(0.2, 7, 6, 0xffffff), -(sideX + 1.05), 3.5, -11));
  const perg = new THREE.Group();
  for (const [x, z] of [[0, 0], [8, 0], [0, 14], [8, 14]]) perg.add(at(box(0.6, 5, 0.6, 0xd98b3a), x, 2.5, z));
  for (let k = 0; k < 8; k++) perg.add(at(box(9, 0.3, 0.4, 0xd98b3a), 4, 5.2, k * 2));
  perg.position.set(sideX + 2, 0, -2); g.add(perg);
  return g;
}
function pavilion(width) {
  // open gable roof on wood columns with stone bases and warm lights
  const g = new THREE.Group(), L = 30, H = 9, wood = 0xb4532a, roofC = 0x2f5d3a;
  const x = width / 2 + 2;
  for (const s of [-1, 1]) for (const z of [-12, 0, 12]) {
    g.add(at(box(2.4, 1.6, 2.4, 0x8d7f73), s * x, 0.8, z));
    g.add(at(box(1.6, H, 1.6, wood), s * x, H / 2 + 1, z));
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.3), glow(0xffd27a, 1.6)), s * (x - 0.9), 6.5, z));
  }
  for (const s of [-1, 1]) { const r = box(x + 4, 0.6, L + 4, roofC); r.position.set(s * (x + 4) / 2, H + 4.2, 0); r.rotation.z = s * -0.42; g.add(r); }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2 * x + 6, L + 2), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb050, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  under.rotation.x = Math.PI / 2; under.position.y = H + 1.6; g.add(under);
  for (let k = -3; k <= 3; k++) g.add(at(box(2 * x, 0.5, 0.5, wood), 0, H + 1.2, k * 5));
  return g;
}
function signWall() {
  const g = new THREE.Group();
  g.add(at(box(26, 6, 1.4, 0xe9dfc4), 0, 3, 0));
  g.add(at(box(26.6, 0.6, 1.8, 0xd8c7a2), 0, 6.2, 0));
  const t = canvasTexture(1024, 256, (x, w, h) => {
    x.fillStyle = '#e9dfc4'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#5a4630'; x.textAlign = 'center';
    x.font = 'italic 110px Georgia, "Times New Roman", serif'; x.fillText('Chula Vista', w / 2, 120);
    x.font = 'bold 70px Georgia, serif'; x.fillText('R  A  N  C  H', w / 2, 215);
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(25, 5.6), new THREE.MeshStandardMaterial({ map: t })); p.position.set(0, 3, 0.71); g.add(p);
  for (let k = 0; k < 14; k++) { const f = new THREE.Group(); f.add(at(box(0.15, 1, 0.15, 0x2e7d32), 0, 0.5, 0)); f.add(at(box(0.7, 0.5, 0.7, [0xff4f9a, 0xf5cd2f, 0xff6f61, 0xc56cf0][k % 4]), 0, 1.1, 0)); f.position.set(-12 + k * 1.8, 0, 1.6 + (k % 2) * 0.8); g.add(f); }
  return g;
}
function hay() { const g = new THREE.Group(); g.add(at(box(3, 1.6, 2, 0xe0b84a), 0, 0.8, 0)); g.add(at(box(3.02, 0.2, 2.02, 0xb8862e), 0, 0.8, 0)); return g; }
function windmill() {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(at(box(1.6 - i * 0.18, 3, 1.6 - i * 0.18, 0x9ba19d), 0, 1.5 + i * 3, 0));
  const rotor = new THREE.Group(); rotor.position.set(0, 18.5, 1.2);
  for (let k = 0; k < 12; k++) { const b = box(0.6, 3.2, 0.1, 0xd9d9d9); b.position.y = 2; const p = new THREE.Group(); p.rotation.z = (k / 12) * Math.PI * 2; p.add(b); rotor.add(p); }
  g.add(rotor); g.add(at(box(0.2, 1.4, 3, 0xd9d9d9), 0, 18.5, -2));
  g.userData.rotor = rotor;
  return g;
}

const RANCH = {
  id: 'ranch', name: 'Chula Vista Ranch', blurb: 'Dirt roads, cows and deer, a hay-bale jump, drive through the barn and the pavilion',
  scale: 1.6, seed: 31,
  pts: [[0, 0], [70, -5], [120, 15], [140, 55], [120, 95], [80, 105], [45, 90], [20, 110], [-25, 115], [-70, 95], [-90, 55], [-75, 15], [-40, 0]],
  elev: (u) => 4 * (smooth(0.40, 0.46, u) - smooth(0.52, 0.58, u)),
  ramps: [{ u: 0.8, len: 10, h: 2.6 }],
  noWalls: [[0.245, 0.295], [0.62, 0.66]],
  items: [0.15, 0.45, 0.72],
  pads: [[0.36, 0], [0.785, -5], [0.785, 5], [0.93, 4]],
  theme: {
    sky: [[0, '#2b3a67'], [0.5, '#c86b4a'], [0.75, '#f6a04d'], [1, '#ffd27a']],
    fog: ['#f3b27a', 220, 640], hemi: ['#ffe0b8', '#6b5a3a', 1.3], sun: ['#ffb066', 2.6, [-160, 80, 40]],
    ground: '#a5b85a', road: '#9b7652', roadGroove: 'rgba(80,50,20,.25)', skirt: '#8a6a48',
    curbs: [0x8a6a48, 0x6b4f33], walls: 'fence', wallColors: [0xffffff, 0xffffff], arch: [0x6b3f22, 0xe8dfc0],
  },
  decorate(c) {
    const T = c.THREE;
    // the barn and the pavilion straddle the road
    c.place(barn(c.half * 2 + 2), 0.27, 0, { y: 0 });
    const bs = c.at(0.27); c.reserve(bs.p.x, bs.p.z, 34);
    c.place(pavilion(c.half * 2 + 2), 0.64, 0, { y: 0 });
    const pv = c.at(0.64); c.reserve(pv.p.x, pv.p.z, 30);
    // entry sign + flowers
    c.place(signWall(), 0.988, -(c.half + 10), { y: 0, yaw: Math.PI / 2 });
    // the three German Shepherds by the start, watching the race
    const dogs = [];
    for (const [u, sc, halo] of [[0.012, 1.7, true], [0.02, 1.25, true], [0.026, 0.75, false]]) {
      const d = shepherd(halo); d.scale.setScalar(sc);
      c.place(d, u, -(c.half + 7), { y: 0, yaw: Math.PI / 2 });
      dogs.push(d);
    }
    c.anim((dt, t) => dogs.forEach((d, k) => { d.userData.tail.rotation.y = Math.sin(t * 9 + k) * 0.6; if (d.userData.halo) { d.userData.halo.position.y = 4.5 + Math.sin(t * 2 + k) * 0.12; d.userData.halo.rotation.z = t; } }));
    const ds = c.at(0.02); c.reserve(ds.p.x + ds.l.x * -(c.half + 7), ds.p.z + ds.l.z * -(c.half + 7), 10);
    // hay bales line the jump
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) c.place(hay(), 0.794, s * (c.half + 2 + k * 3.2), { y: 0, yaw: Math.PI / 2 });
    // animals, trees, hay, windmill
    c.scatter(10, () => cow(), { r: 5 });
    c.scatter(6, () => deer(), { r: 5 });
    c.scatter(26, () => tree(0x2e7d32, 0x558b2f), { r: 5, scale: [0.8, 1.3] });
    c.scatter(14, () => hay(), { r: 3 });
    const wm = windmill(); c.place(wm, 0.5, -(c.half + 26), { y: 0, yaw: Math.PI / 2 });
    c.anim((dt) => { wm.userData.rotor.rotation.z += dt * 1.5; });
    // Front Range to the west
    for (let k = 0; k < 9; k++) { const m = mountain(50 + c.rnd() * 40, 70 + c.rnd() * 50, 0x5c6b8a, k % 2 ? 0xffffff : null); m.position.set(-430 - c.rnd() * 60, 0, -300 + k * 85); c.group.add(m); }
  },
};

export const MAPS = [NYC, PADRE, BRAKES, RANCH];
export const getMap = (id) => MAPS.find((m) => m.id === id) || MAPS[0];
