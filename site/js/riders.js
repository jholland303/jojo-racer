import * as THREE from 'three';
import { plastic, drawWeb as web } from './bricks.js';

// Toy-brick figures. Forward = +Z. Private family project.

const YELLOW = '#f2c94c';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- faces (front of head is the canvas centre) ----
// Cheeky faces from the family photos: thick slanted brows, small eyes, big mouths.
function cheeky(x, o, cx) {
  x.fillStyle = '#111'; x.strokeStyle = '#111'; x.lineCap = 'round';
  for (const s of [-1, 1]) {
    const ex = cx + s * 24;
    x.lineWidth = 6; x.beginPath(); x.moveTo(ex + s * 12, 34); x.quadraticCurveTo(ex, 36, ex - s * 10, 44); x.stroke();   // slanted brow
    x.beginPath(); x.ellipse(ex, 54, 5, 6.5, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + 1.5, 51.5, 1.8, 0, 7); x.fill(); x.fillStyle = '#111';
  }
  const my = 80;
  if (o.mouth === 'tongue') {                   // Barry: grin with tongue out
    x.lineWidth = 5; x.beginPath(); x.moveTo(cx - 30, my - 6); x.quadraticCurveTo(cx, my + 16, cx + 30, my - 6); x.stroke();
    x.fillStyle = '#e8343f'; x.beginPath(); x.ellipse(cx + 2, my + 12, 10, 13, 0, 0, Math.PI); x.fill(); x.fillRect(cx - 8, my + 2, 20, 10);
    x.strokeStyle = '#8a1018'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx + 2, my + 5); x.lineTo(cx + 2, my + 18); x.stroke();
  }
  if (o.mouth === 'smirk') {                    // Dingo: sly half smile
    x.lineWidth = 5; x.beginPath(); x.moveTo(cx - 22, my + 2); x.quadraticCurveTo(cx + 6, my + 10, cx + 26, my - 8); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(cx + 24, my - 12); x.lineTo(cx + 29, my - 4); x.stroke();
  }
  if (o.mouth === 'grin' || o.mouth === 'gold') {
    // G: big open smile. No No: gritted teeth with two gold ones.
    const top = my - 16, wdt = 34;
    x.fillStyle = '#111'; x.beginPath(); x.moveTo(cx - wdt, top); x.quadraticCurveTo(cx, top + 2, cx + wdt, top); x.quadraticCurveTo(cx, top + 80, cx - wdt, top); x.fill();
    x.save(); x.clip();
    x.fillStyle = '#fff'; x.fillRect(cx - wdt, top, wdt * 2, o.mouth === 'gold' ? 40 : 15);
    if (o.mouth === 'gold') {
      x.fillStyle = '#111'; x.fillRect(cx - wdt, top + 18, wdt * 2, 3);
      x.strokeStyle = '#111'; x.lineWidth = 2; for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(cx + k * 9, top); x.lineTo(cx + k * 9, top + 40); x.stroke(); }
      x.fillStyle = '#f5b400'; x.fillRect(cx - 17, top + 1, 7.5, 16); x.fillRect(cx + 10, top + 22, 7.5, 13);
    } else { x.fillStyle = '#e8343f'; x.beginPath(); x.ellipse(cx, top + 36, 16, 9, 0, 0, 7); x.fill(); }
    x.restore();
  }
}
function face(o) {
  return canvasTex(256, 128, (x, w, h) => {
    x.fillStyle = o.skin; x.fillRect(0, 0, w, h);
    const cx = w / 2;
    if (o.cheeky) { x.save(); x.translate(cx, 64); x.scale(1.45, 1.12); x.translate(-cx, -64); cheeky(x, o, cx); x.restore(); return; }
    if (o.cheeks) { x.fillStyle = 'rgba(240,110,120,.35)'; for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 36, 72, 11, 0, 7); x.fill(); } }
    if (o.mask) { x.fillStyle = o.mask; x.fillRect(0, 34, w, 30); }
    // eyes
    for (const s of [-1, 1]) {
      const ex = cx + s * 22, ey = 50;
      if (o.mask) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ex, ey, 9, 7, 0, 0, 7); x.fill(); }
      const lx = o.look || 0;
      x.fillStyle = '#111'; x.beginPath(); x.ellipse(ex + lx, ey, o.bigEyes ? 7 : 5, o.bigEyes ? 9 : 7, 0, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + lx + 2, ey - 3, 2, 0, 7); x.fill();
      if (o.brows) { x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.moveTo(ex - 9, ey - 15 - (s * o.brows)); x.lineTo(ex + 9, ey - 15 + (s * o.brows)); x.stroke(); }
    }
    x.strokeStyle = '#111'; x.lineWidth = 4; x.lineCap = 'round';
    const my = 82;
    if (o.mouth === 'smile') { x.beginPath(); x.arc(cx, my - 10, 20, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke(); }
    if (o.mouth === 'smirk') { x.beginPath(); x.moveTo(cx - 16, my); x.quadraticCurveTo(cx + 4, my + 6, cx + 20, my - 6); x.stroke(); }
    if (o.mouth === 'pout') { x.fillStyle = '#7a3b2e'; x.beginPath(); x.ellipse(cx, my, 9, 6, 0, 0, 7); x.fill(); }
    if (o.mouth === 'little') { x.beginPath(); x.moveTo(cx - 8, my + 2); x.quadraticCurveTo(cx, my - 3, cx + 8, my + 2); x.stroke(); }
    if (o.mouth === 'wise') { x.beginPath(); x.moveTo(cx - 14, my + 2); x.quadraticCurveTo(cx, my - 4, cx + 14, my + 2); x.stroke(); }
    if (o.mouth === 'grin' || o.mouth === 'gold') {
      x.fillStyle = '#111'; x.beginPath(); x.moveTo(cx - 28, my - 8); x.quadraticCurveTo(cx, my + 34, cx + 28, my - 8); x.closePath(); x.fill();
      x.fillStyle = '#fff'; x.fillRect(cx - 22, my - 8, 44, 9);
      if (o.mouth === 'gold') { x.fillStyle = '#f5b400'; x.fillRect(cx - 12, my - 8, 9, 10); x.fillRect(cx + 4, my - 8, 9, 10); x.strokeStyle = '#a77400'; x.lineWidth = 1.5; x.strokeRect(cx - 12, my - 8, 9, 10); x.strokeRect(cx + 4, my - 8, 9, 10); }
    }
    if (o.mouth === 'tongue') {
      x.fillStyle = '#111'; x.beginPath(); x.ellipse(cx, my - 2, 20, 10, 0, 0, 7); x.fill();
      x.fillStyle = '#ff5c8a'; x.beginPath(); x.ellipse(cx + 4, my + 12, 10, 14, 0.2, 0, 7); x.fill();
      x.strokeStyle = '#c23a62'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx + 4, my + 2); x.lineTo(cx + 5, my + 18); x.stroke();
    }
    if (o.freckles) { x.fillStyle = 'rgba(80,40,10,.45)'; for (const [dx, dy] of [[-30, 66], [-24, 70], [24, 66], [30, 70]]) { x.beginPath(); x.arc(cx + dx, dy, 2, 0, 7); x.fill(); } }
  });
}

function torsoTex(base, draw) {
  return canvasTex(128, 128, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); draw && draw(x, w, h); });
}

function skiJacket(accent) {
  return (x, w, h) => {
    x.fillStyle = '#2a2a2e'; x.fillRect(w / 2 - 2, 0, 4, h);                     // zip
    x.fillStyle = accent; x.fillRect(w - 26, 10, 10, 4);                           // logo
    x.strokeStyle = '#3a3a40'; x.lineWidth = 3; x.beginPath(); x.moveTo(14, 70); x.lineTo(44, 70); x.moveTo(w - 44, 70); x.lineTo(w - 14, 70); x.stroke();
    x.fillStyle = '#3a3a40'; x.fillRect(0, 0, w, 8);                               // collar
  };
}
const DEFS = {
  jojo: {
    name: 'Jojo', blurb: 'Miles Morales style, mask up. Main character.',
    skin: '#8d5524', shirt: '#151515', arm: '#151515', hand: '#151515', leg: '#151515',
    face: { mouth: 'smile', brows: 2 },
    torso: (x, w, h) => { web(x, w / 2, h / 2, 34, '#e4002b', 2.5); x.fillStyle = '#e4002b'; x.beginPath(); x.ellipse(w / 2, h / 2, 7, 10, 0, 0, 7); x.fill(); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { x.strokeStyle = '#e4002b'; x.lineWidth = 3; x.beginPath(); x.moveTo(w / 2, h / 2 - 3 + i * 3); x.lineTo(w / 2 + s * 20, h / 2 - 16 + i * 10); x.stroke(); } },
    hat: 'mask',
  },
  captain: {
    name: 'Han Solo', blurb: 'Smirking smuggler pilot.',
    skin: YELLOW, shirt: '#f4f1e8', arm: '#f4f1e8', hand: YELLOW, leg: '#1c2a4a',
    face: { mouth: 'smirk', brows: -2 },
    torso: (x, w, h) => { x.fillStyle = '#1b1b1b'; x.fillRect(0, 0, 38, h); x.fillRect(w - 38, 0, 38, h); x.fillStyle = '#d9d2c0'; x.fillRect(58, 0, 12, 40); },
    hat: 'hair', hairColor: '#5a3416',
  },
  sage: {
    name: 'Yoda', blurb: 'Tiny, wise, very old.',
    skin: '#8bbf5a', shirt: '#cdb48a', arm: '#cdb48a', hand: '#8bbf5a', leg: '#a88a5c', scale: 0.8,
    face: { mouth: 'wise', bigEyes: true },
    torso: (x, w, h) => { x.fillStyle = '#a88a5c'; x.beginPath(); x.moveTo(30, 0); x.lineTo(w / 2, 70); x.lineTo(w - 30, 0); x.fill(); x.fillStyle = '#6b4a2a'; x.fillRect(0, 86, w, 12); },
    hat: 'ears',
  },
  turtle: {
    name: 'Ninja Turtle', blurb: 'Shell-backed ninja with a blue mask.',
    skin: '#3f9b3f', shirt: '#3f9b3f', arm: '#3f9b3f', hand: '#3f9b3f', leg: '#3f9b3f',
    face: { mouth: 'grin', mask: '#1f6fd1' },
    torso: (x, w, h) => { x.fillStyle = '#d8c27a'; x.beginPath(); x.roundRect(22, 8, w - 44, h - 16, 20); x.fill(); x.strokeStyle = '#a88f45'; x.lineWidth = 3; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(26, 8 + i * 28); x.lineTo(w - 26, 8 + i * 28); x.stroke(); } x.fillStyle = '#6b3f22'; x.fillRect(0, 96, w, 12); },
    hat: 'bandana', shell: true,
  },
  dingo: {
    name: 'Dingo', blurb: 'Sly smirk.',
    skin: YELLOW, shirt: '#0055bf', arm: '#0055bf', hand: YELLOW, leg: '#4a4a4a',
    face: { cheeky: true, mouth: 'smirk' },
    torso: (x, w, h) => { x.fillStyle = '#f5cd2f'; x.fillRect(w / 2 - 3, 0, 6, h); x.fillStyle = '#fe8a18'; x.fillRect(16, 30, 26, 6); x.fillRect(w - 42, 30, 26, 6); },
    hat: 'cap', capColor: '#d01012',
  },
  barry: {
    name: 'Barry', blurb: 'Tongue out, always.',
    skin: YELLOW, shirt: '#00852b', arm: '#00852b', hand: YELLOW, leg: '#2b4c9c',
    face: { cheeky: true, mouth: 'tongue' },
    torso: (x, w, h) => { x.fillStyle = '#006a22'; x.beginPath(); x.roundRect(30, 74, w - 60, 34, 8); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(52, 0); x.lineTo(54, 30); x.moveTo(76, 0); x.lineTo(74, 30); x.stroke(); },
    hat: 'messy',
  },
  nono: {
    name: 'No No', blurb: 'Gritted grin with two gold teeth.',
    skin: YELLOW, shirt: '#1b1b1b', arm: '#1b1b1b', hand: '#1b1b1b', leg: '#2f2f35',
    face: { cheeky: true, mouth: 'gold' },
    torso: skiJacket('#9ba19d'),
  },
  g: {
    name: 'G', blurb: 'The biggest smile on the mountain.',
    skin: YELLOW, shirt: '#1b1b1b', arm: '#1b1b1b', hand: '#1b1b1b', leg: '#24324a',
    face: { cheeky: true, mouth: 'grin' },
    torso: skiJacket('#e4002b'),
  },
  quack: {
    name: 'Quack Quack', blurb: 'In his yellow duck suit.',
    skin: '#9a6640', shirt: '#f7c51e', arm: '#f7c51e', hand: '#9a6640', leg: '#f7c51e',
    face: { mouth: 'pout', bigEyes: true, look: -4 },
    torso: (x, w, h) => { x.fillStyle = '#ffe36b'; x.beginPath(); x.ellipse(w / 2 - 10, h * 0.6, 26, 40, 0.2, 0, 7); x.fill(); },
    hat: 'duck', scale: 0.82,
  },
  baby: {
    name: 'Baby', blurb: 'The littlest racer, with her pink bow.',
    skin: '#f2cdb4', shirt: '#f7b6cf', arm: '#f7b6cf', hand: '#f2cdb4', leg: '#f7b6cf',
    face: { mouth: 'little', bigEyes: true, brows: -1, cheeks: true },
    torso: (x, w, h) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w / 2 - 20, 0); x.lineTo(w / 2, 22); x.lineTo(w / 2 + 20, 0); x.fill(); x.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(w / 2, 46 + k * 22, 4, 0, 7); x.fill(); } },
    hat: 'bow', scale: 0.62,
  },
};

export const RIDERS = Object.entries(DEFS).map(([id, d]) => ({ id, name: d.name, blurb: d.blurb }));

const m = (c) => plastic(new THREE.Color(c).getHex());

// Head with rounded top and bottom edges. Texture v follows height so the face stays undistorted.
let _head;
function headGeo() {
  if (_head) return _head;
  const R = 0.34, H = 0.25, rt = 0.1, rb = 0.05, pts = [new THREE.Vector2(0, -H)];
  for (let k = 0; k <= 4; k++) { const a = -Math.PI / 2 + (k / 4) * Math.PI / 2; pts.push(new THREE.Vector2(R - rb + Math.cos(a) * rb, -H + rb + Math.sin(a) * rb)); }
  for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; pts.push(new THREE.Vector2(R - rt + Math.cos(a) * rt, H - rt + Math.sin(a) * rt)); }
  pts.push(new THREE.Vector2(0, H));
  const g = new THREE.LatheGeometry(pts, 32, Math.PI);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) + H) / (2 * H));
  g.computeVertexNormals();
  return (_head = g);
}

// Build a figure. pose: 'seated' (upper body only) or 'standing'.
export function makeRider(id, pose = 'seated') {
  const d = DEFS[id] || DEFS.jojo;
  const fig = new THREE.Group();
  fig.userData.rider = id;
  const legs = new THREE.Group();
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.85, 0.5), m(d.leg));
    l.position.set(s * 0.24, 0.43, 0); l.castShadow = true; legs.add(l);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.62), m(d.leg)); f.position.set(s * 0.24, 0.09, 0.06); legs.add(f);
  }
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.5), m(d.leg)); hips.position.y = 0.97; legs.add(hips);
  legs.visible = pose !== 'seated';
  fig.add(legs);

  const up = new THREE.Group(); up.position.y = 1.09; fig.add(up);
  const tmat = new THREE.MeshStandardMaterial({ map: torsoTex(d.shirt, d.torso), roughness: 0.35 });
  const plain = m(d.shirt);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.88, 0.5), [plain, plain, plain, plain, tmat, plain]);
  torso.position.y = 0.44; torso.castShadow = true; up.add(torso);
  const arms = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.6, 0.76, 0);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.72, 10), m(d.arm));
    a.position.y = -0.34; a.rotation.z = s * 0.12; a.castShadow = true; piv.add(a);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), m(d.hand)); hand.position.set(s * 0.04, -0.74, 0.05); piv.add(hand);
    piv.rotation.x = pose === 'seated' ? -0.9 : 0; // seated: hands on the wheel
    up.add(piv); arms.push(piv);
  }
  const head = new THREE.Group(); head.position.y = 0.88; up.add(head);
  const fmat = new THREE.MeshStandardMaterial({ map: face({ ...d.face, skin: d.skin }), roughness: 0.35 });
  const h = new THREE.Mesh(headGeo(), fmat);
  h.position.y = 0.3; h.castShadow = true; head.add(h);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), m(d.skin)); neck.position.y = 0.03; head.add(neck);
  const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), m(d.skin)); stud.position.y = 0.62; head.add(stud);

  if (d.hat === 'mask') {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 24, 1, false, Math.PI), [new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (x, w, hh) => { x.fillStyle = '#151515'; x.fillRect(0, 0, w, hh); for (let i = 0; i < 8; i++) web(x, i * 36 + 18, 32, 14, '#e4002b', 1.5); }), roughness: 0.4 }), m('#151515'), m('#151515')]);
    roll.position.y = 0.47; head.add(roll);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.14, 24), m('#151515')); top.position.y = 0.64; head.add(top);
    stud.visible = false;
  }
  if (d.hat === 'hair') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m(d.hairColor));
    hair.position.y = 0.52; hair.scale.y = 0.6; head.add(hair);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.2), m(d.hairColor)); back.position.set(0, 0.42, -0.28); head.add(back);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.12), m(d.hairColor)); fringe.position.set(-0.05, 0.56, 0.3); fringe.rotation.z = 0.2; head.add(fringe);
    stud.visible = false;
  }
  if (d.hat === 'ears') {
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 10), m(d.skin));
      ear.rotation.z = -s * (Math.PI / 2 - 0.25); ear.position.set(s * 0.65, 0.42, -0.02); ear.scale.z = 0.5; head.add(ear);
    }
    for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), m('#f2f2f2')); w.position.set(-0.2 + i * 0.1, 0.6, -0.1 - (i % 2) * 0.1); w.rotation.z = (i - 2) * 0.25; head.add(w); }
  }
  if (d.hat === 'bandana') {
    for (const s of [-1, 1]) { const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.04), m('#1f6fd1')); tail.position.set(s * 0.1, 0.2, -0.38); tail.rotation.z = s * 0.4; head.add(tail); }
  }
  if (d.hat === 'cap') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.2, 24), m(d.capColor)); cap.position.y = 0.6; head.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.36), m(d.capColor)); brim.position.set(0, 0.52, -0.46); head.add(brim);
    stud.visible = false;
  }
  if (d.hat === 'messy') {
    for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 6), m('#1b1b1b')); const a = (i / 9) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.22, 0.62, Math.sin(a) * 0.22 - 0.03); sp.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); head.add(sp); }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.12, 16), m('#1b1b1b')); top.position.y = 0.58; head.add(top);
    stud.visible = false;
  }
  if (d.hat === 'duck') {
    const yel = m('#f7c51e');
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.47), yel); dome.position.y = 0.34; head.add(dome);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.46, 24, 1, true, 1.05, Math.PI * 2 - 2.1), yel); back.position.y = 0.3; head.add(back);
    back.material = plastic(new THREE.Color('#f7c51e').getHex(), { side: THREE.DoubleSide });
    const beak = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), m('#f08a24')); beak.scale.set(1.2, 0.5, 1); beak.position.set(0, 0.78, 0.32); head.add(beak);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), m('#111111')); e.position.set(sx * 0.18, 0.8, 0.33); head.add(e); }
    for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), m('#f08a24')); t.position.set((k - 1) * 0.08, 0.86, -0.05); t.rotation.z = (k - 1) * 0.4; head.add(t); }
    stud.visible = false;
  }
  if (d.hat === 'bow') {
    for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), m('#2a1a12')); const a = (i / 6) * Math.PI * 2; t.position.set(Math.cos(a) * 0.14, 0.6, Math.sin(a) * 0.14); t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); head.add(t); }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.035, 8, 32), m('#ffffff')); band.rotation.x = Math.PI / 2 - 0.35; band.position.y = 0.47; head.add(band);
    const pink = m('#ff7fb2');
    for (const sx of [-1, 1]) { const loop = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), pink); loop.scale.set(1.3, 0.8, 0.5); loop.position.set(0.12 + sx * 0.15, 0.6, 0.26); head.add(loop); }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), pink); knot.position.set(0.12, 0.6, 0.3); head.add(knot);
    stud.visible = false;
  }
  if (d.shell) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m('#2d6a2d'));
    sh.rotation.x = -Math.PI / 2; sh.scale.set(0.95, 0.55, 0.95); sh.position.set(0, 0.45, -0.25); up.add(sh);
  }
  fig.scale.setScalar(d.scale || 1);
  fig.userData.arms = arms;
  fig.userData.head = head;
  return fig;
}

// Gold trophy
export function makeTrophy() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5c518, metalness: 0.7, roughness: 0.25, emissive: 0x3a2a00 });
  const pts = [[0, 0], [0.42, 0], [0.42, 0.12], [0.14, 0.2], [0.1, 0.5], [0.16, 0.6], [0.5, 0.75], [0.56, 1.25], [0.5, 1.27], [0.44, 0.8], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), gold); cup.castShadow = true; g.add(cup);
  for (const s of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 16, Math.PI), gold); hd.position.set(s * 0.56, 1.0, 0); hd.rotation.z = -s * Math.PI / 2; g.add(hd); }
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), plastic(0x1b1b1b)); base.position.y = -0.15; g.add(base);
  return g;
}
