import * as THREE from 'three';

export const COLORS = {
  red: 0xd01012, blue: 0x0055bf, yellow: 0xf5cd2f, green: 0x00852b,
  white: 0xf4f4f4, black: 0x1b1b1b, orange: 0xfe8a18, grey: 0x9ba19d,
  dgrey: 0x5b6067, brown: 0x6b3f22, lime: 0xa5ca18, azure: 0x36aebf,
};

const matCache = new Map();
export function plastic(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0, ...extra }));
  }
  return matCache.get(key);
}

export const STUD_R = 0.24, STUD_H = 0.18, PITCH = 0.8;
export const studGeo = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 12);

// A brick: box w x h x l (l along Z) with studs on top in a PITCH grid.
export function brick(w, h, l, color, studs = true) {
  const g = new THREE.Group();
  const m = plastic(color);
  const box = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, h, l - 0.02), m);
  box.castShadow = box.receiveShadow = true;
  g.add(box);
  if (studs) {
    const nx = Math.max(1, Math.round(w / PITCH)), nz = Math.max(1, Math.round(l / PITCH));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const s = new THREE.Mesh(studGeo, m);
      s.position.set((i - (nx - 1) / 2) * PITCH, h / 2 + STUD_H / 2, (j - (nz - 1) / 2) * PITCH);
      s.castShadow = true;
      g.add(s);
    }
  }
  return g;
}

// Canvas texture of a studded baseplate, one stud per tile.
export function studTexture(base, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  const r = size * 0.3, cx = size / 2, cy = size / 2;
  x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.arc(cx + size * 0.05, cy + size * 0.06, r, 0, 7); x.fill();
  x.fillStyle = base; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  const gr = x.createRadialGradient(cx - r * 0.4, cy - r * 0.4, 1, cx, cy, r);
  gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Spider-web pattern on a 2D canvas context.
export function drawWeb(x, cx, cy, r, color, lw = 2) {
  x.strokeStyle = color; x.lineWidth = lw;
  for (let a = 0; a < 8; a++) {
    x.beginPath(); x.moveTo(cx, cy);
    x.lineTo(cx + Math.cos(a * Math.PI / 4) * r * 1.4, cy + Math.sin(a * Math.PI / 4) * r * 1.4); x.stroke();
  }
  for (let k = 1; k <= 4; k++) {
    x.beginPath();
    for (let a = 0; a <= 8; a++) {
      const px = cx + Math.cos(a * Math.PI / 4) * r * k / 3, py = cy + Math.sin(a * Math.PI / 4) * r * k / 3;
      if (a) x.quadraticCurveTo(cx + Math.cos((a - 0.5) * Math.PI / 4) * r * k / 3.6, cy + Math.sin((a - 0.5) * Math.PI / 4) * r * k / 3.6, px, py); else x.moveTo(px, py);
    }
    x.stroke();
  }
}

// Vertical gradient for scene.background.
export function skyTexture(stops) {
  return canvasTexture(4, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
}
