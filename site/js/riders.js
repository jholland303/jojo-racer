import * as THREE from 'three';
import { plastic } from './bricks.js';

// Toy-brick minifigures. Forward = +Z. Private family project.
// Anatomy follows the real thing: studded head, short neck, trapezoid torso, bent arms
// with C-clip hands, hip plate, two legs. Faces and torsos are printed canvas textures.

const YELLOW = '#f6c927';
const INK = '#141414';
const TAU = Math.PI * 2;
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------- face printing
// The head texture wraps the whole head. Drawing happens in "face units": origin at the
// centre of the face, 100 units = head height, y down. Eyes sit at (+-14, -5).
const FW = 1024, FH = 240, FU = FH / 100;

function eyes(x, o = {}) {
  const rx = o.rx || 4.2, ry = o.ry || 5.6, ex = o.ex || 14, ey = o.ey ?? -5, lk = o.look || 0;
  for (const s of [-1, 1]) {
    if (o.white) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(s * ex, ey, o.white[0], o.white[1], 0, 0, TAU); x.fill(); }
    x.fillStyle = o.iris || INK; x.beginPath(); x.ellipse(s * ex + lk, ey, rx, ry, 0, 0, TAU); x.fill();
    if (o.iris) { x.fillStyle = INK; x.beginPath(); x.ellipse(s * ex + lk, ey, rx * 0.62, ry * 0.62, 0, 0, TAU); x.fill(); }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(s * ex + lk + rx * 0.3, ey - ry * 0.36, rx * 0.36, 0, TAU); x.fill();
    if (o.lash) { x.strokeStyle = INK; x.lineWidth = 1.3; for (const k of [0, 1]) { x.beginPath(); x.moveTo(s * (ex + rx * 0.7), ey - ry * (0.55 - k * 0.5)); x.lineTo(s * (ex + rx + 3.2), ey - ry * (0.95 - k * 0.55)); x.stroke(); } }
  }
}
function brows(x, kind, col = INK) {
  x.strokeStyle = col; x.fillStyle = col;
  for (const s of [-1, 1]) {
    x.beginPath();
    if (kind === 'thick') {            // mischievous: thick, outer end high, inner end low
      x.moveTo(s * 23, -18.5); x.quadraticCurveTo(s * 15, -19.5, s * 6.5, -12.5);
      x.lineTo(s * 7.5, -9); x.quadraticCurveTo(s * 15, -14.5, s * 22.5, -14.8); x.closePath(); x.fill();
    } else if (kind === 'cocky') {     // one raised
      x.lineWidth = 2.3;
      if (s < 0) { x.moveTo(-21, -13.5); x.quadraticCurveTo(-14, -16.5, -7.5, -13.5); }
      else { x.moveTo(7, -15); x.quadraticCurveTo(14, -21.5, 22, -17.5); }
      x.stroke();
    } else if (kind === 'kind') {      // gentle, sloping outwards
      x.lineWidth = 2; x.moveTo(s * 6, -15.5); x.quadraticCurveTo(s * 13, -17.5, s * 23, -11.5); x.stroke();
    } else if (kind === 'tiny') {
      x.lineWidth = 1.5; x.moveTo(s * 10, -16); x.quadraticCurveTo(s * 14, -18, s * 18.5, -16); x.stroke();
    } else {                           // friendly arcs
      x.lineWidth = 2.3; x.moveTo(s * 7.5, -14.5); x.quadraticCurveTo(s * 14, -18.5, s * 21, -14.5); x.stroke();
    }
  }
}
// Open laughing mouth: dark inside, white upper teeth, red tongue.
function openMouth(x, w, h, y, o = {}) {
  const p = new Path2D(); p.moveTo(-w, y); p.quadraticCurveTo(0, y + h * 0.22, w, y);
  p.bezierCurveTo(w * 0.86, y + h * 1.25, -w * 0.86, y + h * 1.25, -w, y); p.closePath();
  x.fillStyle = '#3a0d10'; x.fill(p);
  x.save(); x.clip(p);
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-w, y - 2); x.lineTo(w, y - 2); x.lineTo(w, y + h * 0.2); x.quadraticCurveTo(0, y + h * 0.52, -w, y + h * 0.2); x.fill();
  if (o.tongue !== false) { x.fillStyle = '#e8343f'; x.beginPath(); x.ellipse(0, y + h * 1.02, w * 0.52, h * 0.36, 0, 0, TAU); x.fill(); }
  if (o.lines) { x.strokeStyle = '#8a9096'; x.lineWidth = 0.8; for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(k * w / 3.6, y - 2); x.lineTo(k * w / 3.6, y + h * 0.5); x.stroke(); } }
  x.restore();
  x.strokeStyle = INK; x.lineWidth = 1.7; x.stroke(p);
}
const MOUTH = {
  none() {},
  smile(x) { x.lineWidth = 2.5; x.beginPath(); x.moveTo(-13, 13); x.quadraticCurveTo(0, 25, 13, 13); x.stroke(); },
  happy(x) { openMouth(x, 14.5, 12, 11); },                    // Jojo
  huge(x) { openMouth(x, 21, 19, 7); },                      // G
  turtle(x) { openMouth(x, 17, 11, 12, { tongue: false, lines: true }); },
  smirk(x, o) {
    x.lineWidth = o.bold ? 3 : 2.5; x.beginPath(); x.moveTo(-13, 17.5); x.quadraticCurveTo(3, 21.5, 14, 12); x.stroke();
    x.lineWidth = 1.8; x.beginPath(); x.moveTo(17.5, 6.5); x.quadraticCurveTo(21, 10.5, 18.5, 15); x.stroke();
  },
  tongue(x) {
    x.lineWidth = 2.6; x.beginPath(); x.moveTo(-18, 10.5); x.quadraticCurveTo(0, 23.5, 18, 10.5); x.stroke();
    x.fillStyle = '#f0414e'; x.strokeStyle = '#8a1018'; x.lineWidth = 1.3;
    x.beginPath(); x.moveTo(-3.5, 16.8); x.lineTo(-3.5, 22.5); x.quadraticCurveTo(-3.5, 30, 4, 30); x.quadraticCurveTo(11.5, 30, 11.5, 22.5); x.lineTo(11.5, 16); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(4, 20); x.lineTo(4, 26); x.stroke();
    x.strokeStyle = INK; x.lineWidth = 2.6; x.beginPath(); x.moveTo(-5, 16.6); x.quadraticCurveTo(4, 18.3, 13, 14.3); x.stroke();
  },
  gold(x) {                                                   // gritted teeth, two gold ones
    const w = 22, y = 7, p = new Path2D();
    p.moveTo(-w, y); p.quadraticCurveTo(0, y + 5, w, y);
    p.quadraticCurveTo(w + 3, y + 9, w - 3, y + 15); p.quadraticCurveTo(0, y + 26, -w + 3, y + 15); p.quadraticCurveTo(-w - 3, y + 9, -w, y); p.closePath();
    x.fillStyle = '#fff'; x.fill(p);
    x.save(); x.clip(p);
    x.fillStyle = '#ffb000'; x.fillRect(-13.5, y, 9, 13.5); x.fillRect(4.5, y, 9, 13.5);
    x.fillStyle = '#ffe08a'; x.fillRect(-11.6, y + 4.5, 1.8, 4.5); x.fillRect(6.4, y + 4.5, 1.8, 4.5);
    x.strokeStyle = INK; x.lineWidth = 1.2;
    for (let k = -2.5; k <= 2.5; k++) { x.beginPath(); x.moveTo(k * 9, y - 2); x.lineTo(k * 9, y + 28); x.stroke(); }
    x.lineWidth = 1.5; x.beginPath(); x.moveTo(-w - 3, y + 8.5); x.quadraticCurveTo(0, y + 16.5, w + 3, y + 8.5); x.stroke();
    x.restore();
    x.strokeStyle = INK; x.lineWidth = 2; x.stroke(p);
  },
  pout(x) {
    x.lineWidth = 2.3; x.beginPath(); x.moveTo(-7, 18.5); x.quadraticCurveTo(0, 12.5, 7, 18.5); x.stroke();
    x.lineWidth = 1.5; x.beginPath(); x.moveTo(-3.5, 22.5); x.quadraticCurveTo(0, 24.5, 3.5, 22.5); x.stroke();
  },
  little(x) {
    x.lineWidth = 2; x.beginPath(); x.moveTo(-6.5, 15); x.quadraticCurveTo(0, 21.5, 6.5, 15); x.stroke();
  },
  wise(x) {
    x.lineWidth = 2.2; x.beginPath(); x.moveTo(-12, 17); x.quadraticCurveTo(0, 21.5, 12, 17); x.stroke();
    x.lineWidth = 1.3; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 15, 12.5); x.quadraticCurveTo(s * 17.5, 16.5, s * 15, 20.5); x.stroke(); }
  },
};
function faceTex(d) {
  const f = d.face;
  return canvasTex(FW, FH, (x) => {
    x.fillStyle = d.skin; x.fillRect(0, 0, FW, FH);
    x.translate(FW / 2, FH / 2 + 4 * FU); x.scale(FU * 1.36, FU * 1.3);   // bold: reads from a chase camera
    x.lineCap = 'round'; x.lineJoin = 'round';
    const ink = f.ink || INK;
    if (f.pre) f.pre(x);
    if (f.cheeks) { x.fillStyle = f.cheeks; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 23, 8, 6.5, 5, 0, 0, TAU); x.fill(); } }
    if (!f.noEyes) eyes(x, f.eyes);
    if (f.brows !== 'none') brows(x, f.brows, f.browCol || ink);
    x.strokeStyle = ink; x.fillStyle = ink;
    MOUTH[f.mouth](x, f);
    if (f.post) f.post(x);
  });
}

// ---------------------------------------------------------------- torso printing
// One canvas per rider: left half = front, right half = back. Drawn in a 100 x 90 box.
function torsoTex(d) {
  return canvasTex(512, 256, (x) => {
    [d.torso, d.back].forEach((draw, i) => {
      x.save(); x.translate(i * 256, 0); x.scale(2.56, 256 / 90);
      x.beginPath(); x.rect(0, 0, 100, 90); x.clip();
      x.fillStyle = d.shirt; x.fillRect(0, 0, 100, 90);
      x.lineCap = 'round'; x.lineJoin = 'round';
      if (draw) draw(x, d);
      x.restore();
    });
  });
}
const rect = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
const poly = (x, c, pts, stroke, lw = 1.5) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); if (c) { x.fillStyle = c; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.stroke(); } };
const line = (x, c, lw, pts) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
const neck = (x, skin, w = 13, h = 9, trim, lw = 3) => { x.beginPath(); x.ellipse(50, 0, w, h, 0, 0, Math.PI); x.fillStyle = skin; x.fill(); if (trim) { x.strokeStyle = trim; x.lineWidth = lw; x.stroke(); } };
const belt = (x, c, y, h, buckle) => { rect(x, c, 0, y, 100, h); rect(x, 'rgba(0,0,0,.35)', 0, y, 100, 1.2); rect(x, 'rgba(0,0,0,.35)', 0, y + h - 1.2, 100, 1.2); if (buckle) { rect(x, '#2a2a2a', 42.5, y - 1.5, 15, h + 3); rect(x, buckle, 44, y, 12, h); rect(x, c, 47, y + 2.2, 6, h - 4.4); } };

function webLines(x, cx, cy, col, lw = 0.9) {
  const N = 12; x.strokeStyle = col; x.lineWidth = lw;
  const at = (a, r) => [cx + Math.cos(a / N * TAU + 0.26) * r, cy + Math.sin(a / N * TAU + 0.26) * r];
  for (let a = 0; a < N; a++) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(...at(a, 130)); x.stroke(); }
  for (const r of [10, 20, 31, 43, 57, 73, 91]) {
    x.beginPath(); x.moveTo(...at(0, r));
    for (let a = 1; a <= N; a++) x.quadraticCurveTo(...at(a - 0.5, r * 0.8), ...at(a, r));
    x.stroke();
  }
}
function spider(x, cx, cy, k, col) {
  x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 2.3 * k; x.lineJoin = 'miter'; x.lineCap = 'butt';
  const L = [[[0, -5], [13, -12], [16, -27]], [[0, -3], [19, -5], [26, -17]], [[0, 0], [19, 6], [26, 20]], [[0, 3], [12, 13], [15, 29]]];
  for (const s of [-1, 1]) for (const p of L) { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(cx + s * a * k, cy + b * k) : x.moveTo(cx + s * a * k, cy + b * k))); x.stroke(); }
  x.beginPath(); x.ellipse(cx, cy + 6 * k, 4.6 * k, 9 * k, 0, 0, TAU); x.fill();
  x.beginPath(); x.ellipse(cx, cy - 5 * k, 3.8 * k, 4.6 * k, 0, 0, TAU); x.fill();
  x.lineJoin = 'round'; x.lineCap = 'round';
}
function skiJacket(accent, yoke) {
  return (x) => {
    if (yoke) poly(x, accent, [[0, 0], [100, 0], [100, 20], [50, 31], [0, 20]]);
    for (const y of [44, 63]) line(x, '#3b3b42', 1.2, [[0, y], [100, y]]);
    if (!yoke) { line(x, accent, 1.8, [[0, 24], [44, 24]]); line(x, accent, 1.8, [[56, 24], [100, 24]]); }
    rect(x, '#34343b', 0, 0, 100, 9); line(x, '#0c0c0e', 1.2, [[0, 9], [100, 9]]);
    rect(x, '#0c0c0e', 47.5, 0, 5, 90); line(x, '#c3c8ce', 1.7, [[50, 0], [50, 90]]);
    rect(x, '#c3c8ce', 48, 10, 4, 6.5);
    for (const s of [-1, 1]) line(x, '#c3c8ce', 1.8, [[50 + s * 36, 53], [50 + s * 19, 60]]);
    rect(x, yoke ? '#fff' : accent, 64, 33, 13, 4.5);
    line(x, '#0c0c0e', 1.4, [[0, 84], [100, 84]]);
  };
}
function skiBack(accent, yoke) {
  return (x) => {
    if (yoke) poly(x, accent, [[0, 0], [100, 0], [100, 22], [50, 30], [0, 22]]);
    else line(x, accent, 1.8, [[0, 24], [100, 24]]);
    for (const y of [44, 63]) line(x, '#3b3b42', 1.2, [[0, y], [100, y]]);
    rect(x, '#34343b', 0, 0, 100, 9); line(x, '#0c0c0e', 1.2, [[0, 9], [100, 9]]);
    line(x, '#0c0c0e', 1.4, [[0, 84], [100, 84]]);
  };
}

// ---------------------------------------------------------------- the cast
const SPIDEY = '#151518', WEB = '#c8102e', RED = '#f0203c';
const DEFS = {
  jojo: {
    name: 'Jojo', blurb: 'Miles Morales style, mask down. Main character.',
    skin: SPIDEY, shirt: SPIDEY, arm: SPIDEY, hand: '#d8142f', leg: SPIDEY,
    face: {
      mouth: 'none', brows: 'none', noEyes: true,
      // full Spider-Man mask: red web all round the head, big white lenses
      pre: (x) => {
        x.strokeStyle = WEB; x.lineWidth = 1.1;
        const cx = 0, cy = -3, N = 16;
        for (let a = 0; a < N; a++) { const t = a / N * TAU; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(t) * 400, cy + Math.sin(t) * 400); x.stroke(); }
        for (let r = 9; r < 260; r *= 1.38) {
          x.beginPath();
          for (let a = 0; a <= N; a++) {
            const t0 = (a - 1) / N * TAU, t1 = a / N * TAU, tm = (t0 + t1) / 2;
            const p1 = [cx + Math.cos(t1) * r, cy + Math.sin(t1) * r];
            if (a === 0) x.moveTo(...p1); else x.quadraticCurveTo(cx + Math.cos(tm) * r * 0.82, cy + Math.sin(tm) * r * 0.82, ...p1);
          }
          x.stroke();
        }
      },
      post: (x) => {
        for (const s of [-1, 1]) {
          x.beginPath();
          x.moveTo(s * 4, 6);
          x.quadraticCurveTo(s * 5, -14, s * 31, -21);
          x.quadraticCurveTo(s * 34, -2, s * 21, 9);
          x.quadraticCurveTo(s * 12, 13, s * 4, 6);
          x.closePath();
          x.fillStyle = '#ffffff'; x.fill();
          x.strokeStyle = '#000'; x.lineWidth = 3.2; x.stroke();
          x.strokeStyle = RED; x.lineWidth = 1; x.stroke();
        }
      },
    },
    torso: (x) => { webLines(x, 50, 36, WEB); spider(x, 50, 36, 1, RED); },
    back: (x) => { webLines(x, 50, 36, WEB); spider(x, 50, 38, 1.25, RED); },
  },
  captain: {
    name: 'Han Solo', blurb: 'Smirking smuggler pilot.',
    skin: YELLOW, shirt: '#f3efe4', arm: '#f3efe4', hand: YELLOW, leg: '#1c2a4a', stripe: '#d01012',
    face: { mouth: 'smirk', brows: 'cocky', browCol: '#4a2a12' },
    torso: (x) => {
      line(x, '#cfc8b6', 1.1, [[50, 20], [50, 74]]);
      for (const s of [-1, 1]) line(x, '#cfc8b6', 1, [[50 + s * 7, 34], [50 + s * 4, 60]]);
      poly(x, YELLOW, [[41, 0], [59, 0], [50, 23]], '#b9b2a0', 1.4);
      for (const s of [-1, 1]) {
        poly(x, '#1a1a1c', [[50 + s * 50, 0], [50 + s * 17, 0], [50 + s * 10, 74], [50 + s * 50, 74]]);
        line(x, '#55555c', 1.2, [[50 + s * 17, 0], [50 + s * 10, 74]]);
        poly(x, null, [[50 + s * 20, 34], [50 + s * 38, 34], [50 + s * 38, 46], [50 + s * 19, 46]], '#55555c', 1.2);
      }
      belt(x, '#5a3416', 74, 10, '#c9ced4');
    },
    back: (x) => { rect(x, '#1a1a1c', 0, 7, 100, 67); line(x, '#55555c', 1.2, [[50, 7], [50, 74]]); belt(x, '#5a3416', 74, 10); },
    hat: 'hair', hairColor: '#5a3416',
  },
  sage: {
    name: 'Yoda', blurb: 'Tiny, wise, very old.',
    skin: '#8bbf5a', shirt: '#cdb48a', arm: '#cdb48a', hand: '#8bbf5a', leg: '#b89c6c', foot: '#8bbf5a', scale: 0.8,
    face: {
      mouth: 'wise', brows: 'kind', ink: '#22330f', eyes: { rx: 6, ry: 6.6, ey: -3, ex: 15, iris: '#5a4318' },
      pre: (x) => { x.strokeStyle = '#5f8f38'; x.lineWidth = 1.3; for (const [y, w] of [[-29, 15], [-24.5, 19], [-20, 13]]) { x.beginPath(); x.moveTo(-w, y); x.quadraticCurveTo(0, y - 3, w, y); x.stroke(); } },
      post: (x) => { x.strokeStyle = '#5f8f38'; x.lineWidth = 1.2; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 9, 6); x.quadraticCurveTo(s * 15, 9, s * 21, 6); x.stroke(); x.beginPath(); x.moveTo(s * 24, -6); x.lineTo(s * 28, -8); x.moveTo(s * 24, -3); x.lineTo(s * 28, -2); x.stroke(); } },
    },
    torso: (x) => {
      poly(x, '#eadfc2', [[36, 0], [64, 0], [50, 44]]);
      poly(x, '#b89c6c', [[22, 0], [36, 0], [54, 62], [44, 62]], '#8a6f42', 1.3);
      poly(x, '#b89c6c', [[78, 0], [64, 0], [47, 46], [53, 62], [58, 62]], '#8a6f42', 1.3);
      belt(x, '#6b4a2a', 62, 9, '#d6c9a0');
      for (const a of [30, 50, 70]) line(x, '#a88a5c', 1.2, [[a, 73], [a + (a - 50) * 0.1, 90]]);
    },
    back: (x) => { x.beginPath(); x.ellipse(50, 0, 34, 30, 0, 0, Math.PI); x.fillStyle = '#b89c6c'; x.fill(); x.strokeStyle = '#8a6f42'; x.lineWidth = 1.3; x.stroke(); belt(x, '#6b4a2a', 62, 9); },
    hat: 'ears',
  },
  turtle: {
    name: 'Donatello', blurb: 'Brainy ninja turtle with a purple mask.',
    skin: '#43a047', shirt: '#43a047', arm: '#43a047', hand: '#43a047', leg: '#43a047', hip: '#6b3f22', pads: '#6b3f22',
    face: {
      mouth: 'turtle', brows: 'none', eyes: { rx: 2.9, ry: 3.6, ey: -7, white: [7, 6.2] },
      pre: (x) => { rect(x, '#7b3fb0', -220, -17.5, 440, 21); rect(x, '#552a7e', -220, -17.5, 440, 1.4); rect(x, '#552a7e', -220, 2.1, 440, 1.4); },
      post: (x) => { x.strokeStyle = '#552a7e'; x.lineWidth = 1.3; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 14, -7, 7, 6.2, 0, 0, TAU); x.stroke(); } },
    },
    torso: (x) => {
      x.beginPath(); x.roundRect(17, 4, 66, 64, 14); x.fillStyle = '#e6cb78'; x.fill(); x.strokeStyle = '#8a6d2a'; x.lineWidth = 2; x.stroke();
      line(x, '#8a6d2a', 1.5, [[50, 4], [50, 68]]);
      for (const y of [25, 47]) { x.strokeStyle = '#8a6d2a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(17, y); x.quadraticCurveTo(50, y + 4, 83, y); x.stroke(); }
      poly(x, '#6b3f22', [[4, 0], [18, 0], [100, 56], [100, 68]], '#3d2312', 1.3);
      belt(x, '#6b3f22', 69, 11);
      x.beginPath(); x.arc(50, 74.5, 8.5, 0, TAU); x.fillStyle = '#e9e4d4'; x.fill(); x.strokeStyle = '#3d2312'; x.lineWidth = 1.5; x.stroke();
      x.fillStyle = '#7b3fb0'; x.font = 'bold 13px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('D', 50.3, 75.3);
    },
    back: (x) => belt(x, '#6b3f22', 69, 11),
    hat: 'bandana', shell: true,
  },
  dingo: {
    name: 'Dingo', blurb: 'Sly smirk.',
    skin: YELLOW, shirt: '#0055bf', arm: '#0055bf', hand: YELLOW, leg: '#4b4f57',
    face: { mouth: 'smirk', bold: true, brows: 'thick' },
    torso: (x) => {
      neck(x, YELLOW, 13, 9, '#fff', 3);
      x.beginPath(); x.arc(50, 45, 21, 0, TAU); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#003a85'; x.lineWidth = 1.6; x.stroke();
      poly(x, '#ffd21f', [[56, 27], [39, 48], [48, 48], [43, 64], [62, 41], [52, 41]], '#003a85', 1.6);
      rect(x, '#fff', 0, 80, 100, 3);
    },
    back: (x) => { rect(x, '#fff', 0, 0, 100, 3); x.fillStyle = '#fff'; x.font = 'bold 50px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', 50, 44); rect(x, '#fff', 0, 80, 100, 3); },
    hat: 'cap', capColor: '#d01012', hairColor: '#5a3416',
  },
  barry: {
    name: 'Barry', blurb: 'Tongue out, always.',
    skin: YELLOW, shirt: '#00852b', arm: '#00852b', hand: YELLOW, leg: '#2b4c9c',
    face: { mouth: 'tongue', brows: 'thick' },
    torso: (x) => {
      neck(x, '#006a22', 26, 15); neck(x, YELLOW, 13, 9, '#004d18', 1.4);
      line(x, '#004d18', 1.2, [[50, 9], [50, 50]]);
      poly(x, '#007a27', [[23, 50], [77, 50], [88, 79], [12, 79]], '#004d18', 1.7);
      for (const s of [-1, 1]) { line(x, '#fff', 2.2, [[50 + s * 8, 11], [50 + s * 10, 36]]); rect(x, '#c9ced4', 50 + s * 10 - 1.6, 35, 3.2, 5); }
      rect(x, '#006a22', 0, 82, 100, 8); line(x, '#004d18', 1.2, [[0, 82], [100, 82]]);
    },
    back: (x) => { x.beginPath(); x.ellipse(50, 0, 36, 34, 0, 0, Math.PI); x.fillStyle = '#006a22'; x.fill(); x.strokeStyle = '#004d18'; x.lineWidth = 1.5; x.stroke(); rect(x, '#006a22', 0, 82, 100, 8); line(x, '#004d18', 1.2, [[0, 82], [100, 82]]); },
    hat: 'messy', hairColor: '#3b2414', hood: '#00852b',
  },
  nono: {
    name: 'No No', blurb: 'Gritted grin with two gold teeth.',
    skin: YELLOW, shirt: '#1d1d21', arm: '#1d1d21', hand: '#111113', leg: '#3a3d45',
    face: { mouth: 'gold', brows: 'thick' },
    torso: skiJacket('#9ba19d', false), back: skiBack('#9ba19d', false),
    hat: 'beanie', capColor: '#5b6067', cuffColor: '#9ba19d',
  },
  g: {
    name: 'G', blurb: 'The biggest smile on the mountain.',
    skin: YELLOW, shirt: '#1d1d21', arm: '#1d1d21', hand: '#111113', leg: '#24324a',
    face: { mouth: 'huge', brows: 'thick' },
    torso: skiJacket('#e4002b', true), back: skiBack('#e4002b', true),
    hat: 'beanie', capColor: '#e4002b', cuffColor: '#1d1d21', pom: '#f4f4f4',
  },
  quack: {
    name: 'Quack Quack', blurb: 'In his yellow duck suit.',
    skin: '#9a6640', shirt: '#f7c51e', arm: '#f7c51e', hand: '#9a6640', leg: '#f7c51e', foot: '#f08a24', scale: 0.82,
    face: { mouth: 'pout', brows: 'arc', ink: '#1a0e08', eyes: { rx: 5, ry: 6.4, ey: -3, ex: 13 }, cheeks: 'rgba(214,92,74,.32)' },
    torso: (x) => { x.beginPath(); x.ellipse(50, 50, 27, 35, 0, 0, TAU); x.fillStyle = '#fff6d6'; x.fill(); x.strokeStyle = '#d99a00'; x.lineWidth = 1.5; x.stroke(); for (const [a, b] of [[50, 30], [42, 44], [58, 44], [50, 58]]) { x.strokeStyle = '#ecd28a'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(a - 4, b); x.quadraticCurveTo(a, b + 4, a + 4, b); x.stroke(); } },
    back: (x) => { for (const [a, b] of [[50, 26], [38, 40], [62, 40], [50, 54]]) { x.strokeStyle = '#d99a00'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(a - 5, b); x.quadraticCurveTo(a, b + 5, a + 5, b); x.stroke(); } },
    hat: 'duck', tail: '#f7c51e',
  },
  baby: {
    name: 'Baby', blurb: 'The littlest racer, with her pink bow.',
    skin: '#f6d3bd', shirt: '#f7a8c8', arm: '#f7a8c8', hand: '#f6d3bd', leg: '#f7a8c8', foot: '#ffffff', scale: 0.62,
    face: { mouth: 'little', brows: 'tiny', browCol: '#7a4a2a', ink: '#2a1a12', eyes: { rx: 5.6, ry: 7, ey: -3, ex: 14, lash: true }, cheeks: 'rgba(240,96,128,.45)' },
    torso: (x) => {
      for (const s of [-1, 1]) { x.beginPath(); x.ellipse(50 + s * 15, 2, 15, 12, s * 0.25, 0, TAU); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#e080a8'; x.lineWidth = 1.3; x.stroke(); }
      neck(x, '#f6d3bd', 11, 7);
      x.fillStyle = '#e8498a'; x.beginPath(); x.moveTo(50, 60); x.bezierCurveTo(26, 42, 38, 24, 50, 37); x.bezierCurveTo(62, 24, 74, 42, 50, 60); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.beginPath(); for (let a = 0; a < 100; a += 12.5) { x.moveTo(a, 82); x.quadraticCurveTo(a + 6.25, 90, a + 12.5, 82); } x.stroke();
    },
    back: (x) => { rect(x, '#fff', 0, 0, 100, 7); for (const y of [22, 40, 58]) { x.beginPath(); x.arc(50, y, 3.3, 0, TAU); x.fillStyle = '#fff'; x.fill(); } },
    hat: 'bow', hairColor: '#8a5a3c',
  },
};

export const RIDERS = Object.entries(DEFS).map(([id, d]) => ({ id, name: d.name, blurb: d.blurb }));

const m = (c) => plastic(new THREE.Color(c).getHex());
const m2 = (c) => plastic(new THREE.Color(c).getHex(), { side: THREE.DoubleSide });

// ---------------------------------------------------------------- shared geometry
const geos = new Map();
const geo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const UP = new THREE.Vector3(0, 1, 0);

// Head: cylinder with rounded top and bottom edges. Texture v follows height so print stays undistorted.
const HR = 0.34, HH = 0.25;
function headGeo() {
  return geo('head', () => {
    const rt = 0.11, rb = 0.07, pts = [new THREE.Vector2(0, -HH)];
    for (let k = 0; k <= 4; k++) { const a = -Math.PI / 2 + (k / 4) * Math.PI / 2; pts.push(new THREE.Vector2(HR - rb + Math.cos(a) * rb, -HH + rb + Math.sin(a) * rb)); }
    for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; pts.push(new THREE.Vector2(HR - rt + Math.cos(a) * rt, HH - rt + Math.sin(a) * rt)); }
    pts.push(new THREE.Vector2(0, HH));
    const g = new THREE.LatheGeometry(pts, 36, Math.PI);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) + HH) / (2 * HH));
    g.computeVertexNormals();
    return g;
  });
}

// Trapezoid torso. Group 0 = printed front and back, group 1 = plain sides.
function torsoGeo() {
  return geo('torso', () => {
    const wb = 0.49, wt = 0.385, h = 0.88, z = 0.25, P = [], UV = [];
    const quad = (a, b, c, d, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...[a, b, c, d][k]); UV.push(...uv[k]); } };
    const u0 = 0.5 * (0.5 - wt / wb / 2), u1 = 0.5 - u0, no = [[0, 0], [0, 0], [0, 0], [0, 0]];
    quad([-wb, 0, z], [wb, 0, z], [wt, h, z], [-wt, h, z], [[0, 0], [0.5, 0], [u1, 1], [u0, 1]]);
    quad([wb, 0, -z], [-wb, 0, -z], [-wt, h, -z], [wt, h, -z], [[0.5, 0], [1, 0], [0.5 + u1, 1], [0.5 + u0, 1]]);
    quad([wb, 0, z], [wb, 0, -z], [wt, h, -z], [wt, h, z], no);
    quad([-wb, 0, -z], [-wb, 0, z], [-wt, h, z], [-wt, h, -z], no);
    quad([-wt, h, z], [wt, h, z], [wt, h, -z], [-wt, h, -z], no);
    quad([-wb, 0, -z], [wb, 0, -z], [wb, 0, z], [-wb, 0, z], no);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.addGroup(0, 12, 0); g.addGroup(12, 24, 1);
    g.computeVertexNormals();
    return g;
  });
}

// Moulded shell that hugs the head: hair, caps, hoods. `line(phi)` is the lower edge height
// around the head (phi 0 = front), `bump(phi, s)` sculpts it ([dr, dy]).
function shellGeo(key, o) {
  return geo('shell-' + key, () => {
    const { R = 0.372, top = 0.615, y0 = 0.4, seg = 40, rows = 11, line: ln, bump, inset = 0.04 } = o;
    const PW = 0.7, pos = [], uv = [], idx = [], edge = [];
    const prof = (s) => {
      if (s <= 0.5) { const a = s * Math.PI; return [R * Math.pow(Math.sin(a), PW), y0 + (top - y0) * Math.pow(Math.max(0, Math.cos(a)), PW)]; }
      return [R, y0 - (s - 0.5) * 2 * y0];
    };
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, phi = (u - 0.5) * TAU, yl = Math.min(top - 1e-3, ln(phi));
      const sEnd = yl >= y0 ? Math.acos(Math.pow((yl - y0) / (top - y0), 1 / PW)) / Math.PI : 0.5 + 0.5 * (y0 - yl) / y0;
      for (let j = 0; j <= rows + 1; j++) {
        const v = Math.min(1, j / rows), s = v * sEnd;
        let [r, y] = prof(s);
        if (bump) { const b = bump(phi, s, v); r += b[0]; y += b[1]; }
        if (j === rows) edge.push([r, y, phi]);
        if (j > rows) { const k = Math.max(0, r - inset) / (r || 1); r *= k; if (s < 0.5) y -= inset * 0.6; }
        pos.push(Math.sin(phi) * r, y, Math.cos(phi) * r); uv.push(u, 1 - v);
      }
    }
    const W = rows + 2;
    for (let i = 0; i < seg; i++) for (let j = 0; j <= rows; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal;                      // weld the seam at the back
    for (let j = 0; j < W; j++) { const a = j, b = seg * W + j, nx = n.getX(a) + n.getX(b), ny = n.getY(a) + n.getY(b), nz = n.getZ(a) + n.getZ(b), l = Math.hypot(nx, ny, nz) || 1; n.setXYZ(a, nx / l, ny / l, nz / l); n.setXYZ(b, nx / l, ny / l, nz / l); }
    g.userData.edge = edge;
    return g;
  });
}
// A rolled rim following a shell's lower edge.
function rimGeo(key, shell, rad, out = 0.012) {
  return geo('rim-' + key, () => {
    const e = shell.userData.edge.slice(0, -1).filter((_, i) => i % 2 === 0);
    const curve = new THREE.CatmullRomCurve3(e.map(([r, y, phi]) => new THREE.Vector3(Math.sin(phi) * (r + out), y, Math.cos(phi) * (r + out))), true);
    return new THREE.TubeGeometry(curve, 40, rad, 6, true);
  });
}

function limb(parent, a, b, ra, rb, mat) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length();
  const mesh = new THREE.Mesh(geo(`cyl${ra}-${rb}-${L.toFixed(3)}`, () => new THREE.CylinderGeometry(rb, ra, L, 12)), mat);
  mesh.position.copy(A).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  mesh.castShadow = true; parent.add(mesh);
  return mesh;
}
const ball = (r, w = 12, h = 8) => geo(`ball${r}-${w}`, () => new THREE.SphereGeometry(r, w, h));
function add(parent, g, mat, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); parent.add(o); return o; }

// C-clip hand: open ring, gap facing down the arm.
const handGeo = () => geo('hand', () => { const gap = 1.75, g = new THREE.TorusGeometry(0.096, 0.046, 8, 14, TAU - gap); g.rotateZ(-Math.PI / 2 + gap / 2); return g; });

// ---------------------------------------------------------------- per-rider materials (cached)
const kits = new Map();
function kit(id, d) {
  if (!kits.has(id)) {
    kits.set(id, {
      face: new THREE.MeshStandardMaterial({ map: faceTex(d), roughness: 0.34 }),
      torso: new THREE.MeshStandardMaterial({ map: torsoTex(d), roughness: 0.34 }),
    });
  }
  return kits.get(id);
}
let _maskMat, _shellMat;
function maskMat() {
  return _maskMat || (_maskMat = new THREE.MeshStandardMaterial({
    roughness: 0.38, side: THREE.DoubleSide,
    map: canvasTex(512, 256, (x, w, h) => {
      x.fillStyle = SPIDEY; x.fillRect(0, 0, w, h);
      x.strokeStyle = WEB; x.lineWidth = 3;
      const N = 14, sx = w / N;
      for (let i = 0; i <= N; i++) { x.beginPath(); x.moveTo(i * sx + sx / 2, 0); x.lineTo(i * sx + sx / 2, h); x.stroke(); }
      for (const y of [58, 112, 168, 226]) { x.beginPath(); for (let i = -1; i <= N; i++) { x.moveTo(i * sx + sx / 2, y); x.quadraticCurveTo(i * sx + sx, y + 20, i * sx + sx * 1.5, y); } x.stroke(); }
      for (const s of [-1, 1]) {                      // the mask's eye lenses, pushed up onto the forehead
        x.beginPath(); x.moveTo(w / 2 + s * 9, 222); x.quadraticCurveTo(w / 2 + s * 14, 150, w / 2 + s * 58, 112);
        x.quadraticCurveTo(w / 2 + s * 64, 196, w / 2 + s * 34, 226); x.closePath();
        x.fillStyle = '#f7f7f7'; x.fill(); x.strokeStyle = RED; x.lineWidth = 6; x.lineJoin = 'round'; x.stroke();
      }
    }),
  }));
}
function shellMat() {
  return _shellMat || (_shellMat = new THREE.MeshStandardMaterial({
    roughness: 0.4,
    map: canvasTex(256, 128, (x, w, h) => {
      x.fillStyle = '#2f6b2f'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#3d7f3a'; x.fillRect(0, h * 0.3, w, h * 0.4);
      x.strokeStyle = '#1c431c'; x.lineWidth = 4;
      for (const y of [h * 0.3, h * 0.7]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
      for (let i = 0; i < 6; i++) { const a = i * w / 6; x.beginPath(); x.moveTo(a, h * 0.3); x.lineTo(a, h * 0.7); x.moveTo(a + w / 12, h * 0.7); x.lineTo(a + w / 12, h); x.stroke(); }
      x.fillStyle = '#6b4a22'; x.fillRect(0, h - 14, w, 14);
    }),
  }));
}

// ---------------------------------------------------------------- headgear
const HAT = {
  mask(head) {
    const sh = shellGeo('mask', { top: 0.63, line: (p) => mix(0.405, 0.2, ss(1.3, 2.6, Math.abs(p))) });
    add(head, sh, maskMat());
    add(head, rimGeo('mask', sh, 0.042), m(SPIDEY));
  },
  hair(head, d) {       // swept, feathered, side parted
    const sh = shellGeo('swept', {
      R: 0.378, top: 0.65, rows: 13,
      line: (p) => { const a = Math.abs(p); return a > 2.1 ? mix(0.13, 0.05, ss(2.1, 2.7, a)) : mix(0.445 + 0.03 * Math.sin(p * 1.6 + 0.5), 0.13, ss(0.7, 1.25, a)); },
      bump: (p, s) => { const k = ss(0.12, 0.45, s); return [k * (0.016 * Math.sin(5 * p + s * 9) + 0.035 * Math.exp(-((p - 0.35) ** 2) / 0.25) * ss(0.3, 0.5, s)), k * 0.012 * Math.sin(5 * p + s * 9 + 1)]; },
    });
    add(head, sh, m2(d.hairColor));
  },
  messy(head, d) {
    const sh = shellGeo('messy', {
      R: 0.38, top: 0.64, seg: 48, rows: 13,
      line: (p) => { const a = Math.abs(p); return mix(0.44 + 0.035 * Math.sin(p * 9 + 1), 0.16 + 0.04 * Math.sin(p * 11), ss(0.75, 1.3, a)); },
      bump: (p, s) => { const k = ss(0.08, 0.4, s); return [k * 0.034 * Math.abs(Math.sin(6 * p + s * 11)), k * 0.02 * Math.sin(7 * p + 2)]; },
    });
    const mat = m2(d.hairColor);
    add(head, sh, mat);
    const cone = geo('tuft', () => { const g = new THREE.ConeGeometry(0.085, 0.3, 6); g.translate(0, 0.12, 0); return g; });
    for (const [a, r, tilt] of [[0.3, 0.2, 0.9], [1.5, 0.22, 0.8], [2.8, 0.2, 0.7], [4.0, 0.22, 0.85], [5.2, 0.2, 0.75], [0, 0.03, 0.2], [0.9, 0.27, 1.25]]) {
      const t = add(head, cone, mat, Math.sin(a) * r, 0.59, Math.cos(a) * r);
      t.rotation.set(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt);
    }
  },
  cap(head, d) {
    const sh = shellGeo('cap', { top: 0.69, line: (p) => mix(0.425, 0.4, ss(1.2, 2.4, Math.abs(p))) });
    const mat = m2(d.capColor);
    add(head, sh, mat);
    add(head, ball(0.045, 8, 6), mat, 0, 0.69, 0);
    const brim = add(head, geo('brim', () => {
      const s = new THREE.Shape(); s.moveTo(-0.32, 0); s.bezierCurveTo(-0.32, 0.46, 0.32, 0.46, 0.32, 0); s.lineTo(-0.32, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10 });
      g.rotateX(Math.PI / 2); return g;
    }), mat, 0, 0.46, -0.18);
    brim.rotation.set(-0.12, Math.PI, 0);   // worn backwards: keeps the face clear
    // hair showing under the cap at the back and sides
    add(head, shellGeo('underhair', { R: 0.362, top: 0.6, line: (p) => mix(0.5, 0.14, ss(1.0, 1.5, Math.abs(p))) }), m2(d.hairColor));
  },
  beanie(head, d) {
    const hat = new THREE.Group(); hat.rotation.x = -0.1; head.add(hat);
    add(hat, shellGeo('beanie', { R: 0.376, top: 0.76, y0: 0.47, line: () => 0.4 }), m2(d.capColor));
    add(hat, geo('cuff', () => new THREE.LatheGeometry([[0.36, -0.065], [0.4, -0.055], [0.41, 0], [0.4, 0.055], [0.36, 0.065]].map(([a, b]) => new THREE.Vector2(a, b)), 36)), m(d.cuffColor), 0, 0.45, 0);
    if (d.pom) add(hat, ball(0.105, 12, 8), m(d.pom), 0, 0.82, 0);
  },
  ears(head, d) {
    const ear = (s) => geo('ear' + s, () => {
      const sp = new THREE.Shape(); sp.moveTo(0, -0.1); sp.quadraticCurveTo(0.3, -0.07, 0.56, 0.09); sp.quadraticCurveTo(0.26, 0.15, 0, 0.13); sp.lineTo(0, -0.1);
      const g = new THREE.ExtrudeGeometry(sp, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 });
      g.translate(0, 0, -0.025); if (s < 0) g.rotateY(Math.PI); return g;
    });
    for (const s of [-1, 1]) { const e = add(head, ear(s), m(d.skin), s * 0.3, 0.32, -0.02); e.rotation.set(0, s * 0.25, s * 0.12); }
    for (const [a, y] of [[2.2, 0.47], [2.75, 0.5], [3.3, 0.51], [3.85, 0.5], [4.4, 0.47]]) { const w = add(head, ball(0.09, 8, 6), m('#efeee6'), Math.sin(a) * 0.3, y, Math.cos(a) * 0.3); w.scale.set(1, 0.75, 0.6); w.rotation.y = a; }
  },
  bandana(head) {
    const blue = m('#7b3fb0');
    add(head, ball(0.075, 10, 6), blue, 0, 0.34, -0.37).scale.set(1.2, 0.9, 0.8);
    const tail = geo('tail', () => { const g = new THREE.CylinderGeometry(0.03, 0.075, 0.34, 4); g.translate(0, -0.17, 0); g.scale(1, 1, 0.3); return g; });
    for (const s of [-1, 1]) { const t = add(head, tail, blue, s * 0.03, 0.34, -0.4); t.rotation.set(-0.75 - s * 0.2, 0, s * 0.45); }
  },
  duck(head) {
    const yel = '#f7c51e';
    const sh = shellGeo('duck', {
      R: 0.41, top: 0.69, y0: 0.42, rows: 13, inset: 0.075,
      line: (p) => { const a = Math.abs(p); return a < 1.25 ? 0.02 + 0.41 * Math.sqrt(Math.max(0, 1 - (a / 1.25) ** 2.6)) : 0.02; },
    });
    add(head, sh, m2(yel));
    add(head, rimGeo('duck', sh, 0.03, 0), m(yel));
    const bill = add(head, ball(0.18, 14, 10), m('#f08a24'), 0, 0.5, 0.41); bill.scale.set(1.25, 0.36, 1.05); bill.rotation.x = 0.12;
    for (const s of [-1, 1]) {
      add(head, ball(0.062, 10, 8), m('#ffffff'), s * 0.16, 0.6, 0.3);
      add(head, ball(0.034, 8, 6), m('#111111'), s * 0.165, 0.607, 0.345);
    }
    const cone = geo('quiff', () => new THREE.ConeGeometry(0.05, 0.2, 6));
    for (let k = -1; k <= 1; k++) { const t = add(head, cone, m(yel), k * 0.06, 0.75, -0.02 - Math.abs(k) * 0.02); t.rotation.set(-0.3, 0, -k * 0.5); }
  },
  bow(head, d) {
    add(head, shellGeo('babyhair', { R: 0.362, top: 0.6, line: (p) => { const a = Math.abs(p); return mix(0.47 + 0.02 * Math.cos(p * 6), 0.2, ss(0.8, 1.5, a)); } }), m2(d.hairColor));
    const band = add(head, geo('band', () => new THREE.TorusGeometry(0.368, 0.03, 8, 36)), m('#ffffff'), 0, 0.43, 0); band.rotation.x = Math.PI / 2 - 0.36;
    const pink = m('#ff5fa2');
    const bow = add(head, geo('bow', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.035); s.bezierCurveTo(0.1, 0.2, 0.3, 0.22, 0.29, 0.04); s.bezierCurveTo(0.3, -0.16, 0.1, -0.16, 0, -0.035);
      s.bezierCurveTo(-0.1, -0.16, -0.3, -0.16, -0.29, 0.04); s.bezierCurveTo(-0.3, 0.22, -0.1, 0.2, 0, 0.035);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 8 });
      g.translate(0, 0, -0.025); return g;
    }), pink, 0, 0.64, 0.27);
    bow.rotation.x = -0.3;
    const knot = add(head, ball(0.07, 10, 8), m('#e8498a'), 0, 0.635, 0.31); knot.scale.set(0.9, 1.15, 0.9);
  },
};

// Build a figure. pose: 'seated' (upper body only) or 'standing'.
export function makeRider(id, pose = 'seated') {
  if (!DEFS[id]) id = 'jojo';
  const d = DEFS[id], K = kit(id, d);
  const fig = new THREE.Group();
  fig.userData.rider = id;

  // ---- hips and legs
  const legs = new THREE.Group();
  const legMat = m(d.leg), footMat = m(d.foot || d.leg);
  const legBox = geo('leg', () => new THREE.BoxGeometry(0.46, 0.67, 0.5));
  const legTop = geo('legtop', () => { const g = new THREE.CylinderGeometry(0.236, 0.236, 0.46, 16); g.rotateZ(Math.PI / 2); return g; });
  const footBox = geo('foot', () => new THREE.BoxGeometry(0.46, 0.18, 0.63));
  for (const s of [-1, 1]) {
    add(legs, legBox, legMat, s * 0.245, 0.515, 0).castShadow = true;
    add(legs, legTop, legMat, s * 0.245, 0.85, 0);
    add(legs, footBox, footMat, s * 0.245, 0.09, 0.065);
    if (d.stripe) add(legs, geo('stripe', () => new THREE.BoxGeometry(0.02, 0.84, 0.1)), m(d.stripe), s * 0.48, 0.6, 0);
    if (d.pads) add(legs, geo('pad', () => new THREE.BoxGeometry(0.36, 0.15, 0.04)), m(d.pads), s * 0.245, 0.56, 0.255);
  }
  add(legs, geo('crotch', () => new THREE.BoxGeometry(0.05, 0.4, 0.42)), m(d.hip || d.leg), 0, 0.8, 0);
  add(legs, geo('hips', () => new THREE.BoxGeometry(0.98, 0.13, 0.5)), m(d.hip || d.leg), 0, 1.025, 0);
  legs.visible = pose !== 'seated';
  fig.add(legs);

  // ---- torso
  const up = new THREE.Group(); up.position.y = 1.09; fig.add(up);
  const torso = new THREE.Mesh(torsoGeo(), [K.torso, m(d.shirt)]);
  torso.castShadow = true; up.add(torso);

  // ---- arms: shoulder ball, bent sleeve, wrist, C-clip hand
  const arms = [];
  const armMat = m(d.arm), handMat = m(d.hand);
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.535, 0.73, 0);
    add(piv, ball(0.15), armMat);
    const el = [s * 0.075, -0.34, 0.0], wr = [s * 0.085, -0.57, 0.075];
    limb(piv, [0, 0, 0], el, 0.145, 0.125, armMat);
    add(piv, geo('elbow', () => new THREE.SphereGeometry(0.132, 14, 10)), armMat, ...el);
    limb(piv, el, wr, 0.125, 0.112, armMat);
    limb(piv, wr, [s * 0.088, -0.665, 0.105], 0.078, 0.07, handMat);
    const hand = add(piv, handGeo(), handMat, s * 0.09, -0.755, 0.135); hand.rotation.x = -0.3;
    piv.rotation.x = pose === 'seated' ? -0.9 : 0; // seated: hands on the wheel
    up.add(piv); arms.push(piv);
  }

  // ---- head
  const head = new THREE.Group(); head.position.y = 0.88; up.add(head);
  const skin = m(d.skin);
  const h = add(head, headGeo(), K.face, 0, 0.3, 0); h.castShadow = true;
  add(head, geo('neck', () => new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16)), skin, 0, 0.03, 0);
  const stud = add(head, geo('hstud', () => new THREE.CylinderGeometry(0.17, 0.17, 0.1, 16)), skin, 0, 0.59, 0);
  if (d.hat && d.hat !== 'bandana') stud.visible = false;
  if (HAT[d.hat]) HAT[d.hat](head, d);

  // ---- extras on the body
  if (d.shell) {
    const sh = add(up, geo('tshell', () => { const g = new THREE.SphereGeometry(0.6, 20, 10, 0, TAU, 0, Math.PI / 2); g.rotateX(-Math.PI / 2); g.scale(0.9, 0.84, 0.5); return g; }), shellMat(), 0, 0.44, -0.24);
    sh.castShadow = true;
  }
  if (d.hood) { const hd = add(up, ball(0.3, 14, 10), m(d.hood), 0, 0.8, -0.2); hd.scale.set(1.15, 0.6, 0.62); }
  if (d.tail) { const t = add(up, geo('dtail', () => new THREE.ConeGeometry(0.13, 0.3, 8)), m(d.tail), 0, 0.14, -0.33); t.rotation.x = -2.0; }

  fig.scale.setScalar(d.scale || 1);
  fig.userData.arms = arms;
  fig.userData.head = head;
  return fig;
}

// Gold trophy. Its base sits 0.42 above the origin so it clears hair and hats when held overhead.
export function makeTrophy() {
  const root = new THREE.Group(), g = new THREE.Group();
  g.position.y = 0.42; root.add(g);
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5c518, metalness: 0.7, roughness: 0.25, emissive: 0x3a2a00 });
  const pts = [[0, 0], [0.42, 0], [0.42, 0.12], [0.14, 0.2], [0.1, 0.5], [0.16, 0.6], [0.5, 0.75], [0.56, 1.25], [0.5, 1.27], [0.44, 0.8], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), gold); cup.castShadow = true; g.add(cup);
  for (const s of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 16, Math.PI), gold); hd.position.set(s * 0.56, 1.0, 0); hd.rotation.z = -s * Math.PI / 2; g.add(hd); }
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), plastic(0x1b1b1b)); base.position.y = -0.15; g.add(base);
  return root;
}
