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
function face(o) {
  return canvasTex(256, 128, (x, w, h) => {
    x.fillStyle = o.skin; x.fillRect(0, 0, w, h);
    const cx = w / 2;
    if (o.mask) { x.fillStyle = o.mask; x.fillRect(0, 34, w, 30); }
    // eyes
    for (const s of [-1, 1]) {
      const ex = cx + s * 22, ey = 50;
      if (o.mask) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ex, ey, 9, 7, 0, 0, 7); x.fill(); }
      x.fillStyle = '#111'; x.beginPath(); x.ellipse(ex, ey, o.bigEyes ? 7 : 5, o.bigEyes ? 9 : 7, 0, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + 2, ey - 3, 2, 0, 7); x.fill();
      if (o.brows) { x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.moveTo(ex - 9, ey - 15 - (s * o.brows)); x.lineTo(ex + 9, ey - 15 + (s * o.brows)); x.stroke(); }
    }
    x.strokeStyle = '#111'; x.lineWidth = 4; x.lineCap = 'round';
    const my = 82;
    if (o.mouth === 'smile') { x.beginPath(); x.arc(cx, my - 10, 20, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke(); }
    if (o.mouth === 'smirk') { x.beginPath(); x.moveTo(cx - 16, my); x.quadraticCurveTo(cx + 4, my + 6, cx + 20, my - 6); x.stroke(); }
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
    name: 'Dingo', blurb: 'Big smile, two gold teeth.',
    skin: YELLOW, shirt: '#0055bf', arm: '#0055bf', hand: YELLOW, leg: '#4a4a4a',
    face: { mouth: 'gold', brows: 1, freckles: true },
    torso: (x, w, h) => { x.fillStyle = '#f5cd2f'; x.fillRect(w / 2 - 3, 0, 6, h); x.fillStyle = '#fe8a18'; x.fillRect(16, 30, 26, 6); x.fillRect(w - 42, 30, 26, 6); },
    hat: 'cap', capColor: '#d01012',
  },
  barry: {
    name: 'Barry', blurb: 'Tongue out, always.',
    skin: YELLOW, shirt: '#00852b', arm: '#00852b', hand: YELLOW, leg: '#2b4c9c',
    face: { mouth: 'tongue', bigEyes: true },
    torso: (x, w, h) => { x.fillStyle = '#006a22'; x.beginPath(); x.roundRect(30, 74, w - 60, 34, 8); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(52, 0); x.lineTo(54, 30); x.moveTo(76, 0); x.lineTo(74, 30); x.stroke(); },
    hat: 'messy',
  },
};

export const RIDERS = Object.entries(DEFS).map(([id, d]) => ({ id, name: d.name, blurb: d.blurb }));

const m = (c) => plastic(new THREE.Color(c).getHex());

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
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 24, 1, false, Math.PI), [fmat, m(d.skin), m(d.skin)]);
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
