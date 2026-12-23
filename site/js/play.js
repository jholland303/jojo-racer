import { joinRoom, isLocal, VERSION, scanKind, scanError } from './net.js';
import { SCAN_ON } from './config.js';

{
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)]);
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
const ITEM_SVG = {
  turbo: '<svg viewBox="0 0 40 40"><path d="M6 30 20 16 34 30v-8L20 8 6 22z" fill="#fe8a18"/><path d="M6 38 20 24l14 14v-6L20 18 6 32z" fill="#f5cd2f"/></svg>',
  brick: '<svg viewBox="0 0 40 40"><rect x="4" y="16" width="32" height="18" rx="2" fill="#d01012"/><rect x="8" y="10" width="9" height="7" rx="2" fill="#d01012"/><rect x="23" y="10" width="9" height="7" rx="2" fill="#d01012"/></svg>',
  shield: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#36aebf" opacity=".5" stroke="#0055bf" stroke-width="3"/></svg>',
  rocket: '<svg viewBox="0 0 40 40"><path d="M20 3c6 5 8 12 8 20H12c0-8 2-15 8-20z" fill="#e4002b"/><circle cx="20" cy="14" r="3.5" fill="#fff"/><path d="M12 22l-6 9h8zM28 22l6 9h-8z" fill="#f5cd2f"/><path d="M15 25h10l-5 12z" fill="#fe8a18"/></svg>',
  star: '<svg viewBox="0 0 40 40"><path d="M20 3l5 11 12 1.5-9 8 2.5 12L20 30l-10.5 5.5L12 23.5l-9-8L15 14z" fill="#f5cd2f" stroke="#fe8a18" stroke-width="2"/><circle cx="16.5" cy="19" r="1.8" fill="#111"/><circle cx="23.5" cy="19" r="1.8" fill="#111"/></svg>',
};

// One id per phone so a phone that sleeps gets its own slot back. Test mode runs several
// "phones" as tabs of one browser, so there the id is per tab.
const idStore = isLocal ? sessionStorage : localStorage;
let clientId = null;
try { clientId = idStore.getItem('br-client'); } catch {}
if (!clientId) { clientId = 'p' + Math.random().toString(36).slice(2, 12); try { idStore.setItem('br-client', clientId); } catch {} }
const qs = new URLSearchParams(location.search);
$('#room').value = (qs.get('r') || store.get('br-room') || '').toUpperCase();
$('#name').value = store.get('br-name') || '';
$('#auto').checked = store.get('br-auto') === '1';

let rollTimer = null;
let conn = null, me = null, state = {}, cars = [], riders = [], warnT, wantJoined = false, retryT;
const input = { s: 0, g: 0, b: 0, i: false, r: false };
let gasHeld = false;

function screen(id) {
  for (const s of ['join', 'lobby', 'pad', 'done']) $('#' + s).hidden = s !== id;
  document.body.classList.toggle('racing', id === 'pad');
}
function err(msg) { const e = $('#err'); e.textContent = msg; e.hidden = !msg; }

function connect() {
  const room = $('#room').value.trim().toUpperCase();
  const name = $('#name').value.trim() || 'Racer';
  if (!/^[A-Z]{4}$/.test(room)) { err('Type the 4-letter code from the big screen.'); return; }
  store.set('br-room', room); store.set('br-name', name);
  err('');
  $('#joinBtn').disabled = true; $('#joinBtn').textContent = 'Joining…';
  joinRoom(room, {
    onOpen: (c) => {
      conn = c; wantJoined = true;
      $('#reconnect').hidden = true;
      c.onData(onMsg);
      c.onClose(() => { conn = null; if (wantJoined) { $('#reconnect').hidden = false; clearTimeout(retryT); retryT = setTimeout(connect, 1500); } });
      c.send({ t: 'join', name, clientId, v: VERSION });
    },
    onError: (type) => {
      $('#joinBtn').disabled = false; $('#joinBtn').textContent = 'Join race';
      if (wantJoined) { clearTimeout(retryT); retryT = setTimeout(connect, 2500); return; }
      err(type === 'peer-unavailable' ? 'No game with that code. Check the big screen.' : 'Could not reach the big screen. Turn off any VPN on this phone and the big-screen computer, then try again.');
    },
  });
}
$('#joinBtn').onclick = () => { wake(); connect(); };
$('#room').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

function onMsg(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'reload': {
      // the big screen runs a newer version: fetch this page fresh (once per version)
      const key = 'jr-reload-' + m.v;
      try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { return; }
      const u = new URL(location.href); u.searchParams.set('r', $('#room').value); u.searchParams.set('v', Date.now());
      location.replace(u.toString());
      return;
    }
    case 'welcome':
      me = m;
      document.documentElement.style.setProperty('--c', m.color);
      document.querySelector('meta[name=theme-color]').content = m.color;
      $('#hello').textContent = `Hi ${m.name}!`;
      $('#nm').textContent = m.name;
      $('#joinBtn').disabled = false; $('#joinBtn').textContent = 'Join race';
      break;
    case 'full':
      wantJoined = false;
      $('#joinBtn').disabled = false; $('#joinBtn').textContent = 'Join race';
      screen('join');
      err(m.why === 'race' ? 'A race is on. Join when it ends.' : 'The game is full (4 players).');
      break;
    case 'cars': cars = m.cars || []; drawCars(); if (pv) paintPreview(); break;
    case 'riders': riders = m.riders || []; drawRiders(); break;
    case 'warn': $('#warn').hidden = false; navigator.vibrate?.([80, 60, 80]); clearTimeout(warnT); warnT = setTimeout(() => { $('#warn').hidden = true; }, 2500); break;
    case 'state': state = m; applyState(); paintAi(!!m.ai); break;
    case 'buzz': flash(); break;
    case 'reward': showReward(m); break;
    case 'up-done': upDone('Your car is in the garage!'); if (m.recipe && !$('#chatAdd').hidden) { $('#chatNew').click(); } showPreview(m); break;
    case 'car-ok': showPreview(m); break;
    case 'ai-reply': aiReply(m); break;
    case 'recipe-err': $('#codeMsg').textContent = m.msg; $('#codeMsg').hidden = false; $('#addCode').textContent = 'Add my car!'; break;
    case 'up-err': upDone(m.msg || 'Upload failed.'); break;
  }
}

// a race finished and the family won something new
function showReward(m) {
  $('#rwTitle').textContent = m.title || '🎁 New reward!';
  $('#rwItems').replaceChildren(...(m.items || []).map((x) => {
    const li = document.createElement('li');
    const img = document.createElement('img'); img.src = x.thumb || ''; img.alt = '';
    const b = document.createElement('b'); b.textContent = x.name;
    const sm = document.createElement('small'); sm.textContent = x.kind === 'car' ? 'New car' : 'New racer';
    li.append(img, b, sm); return li;
  }));
  $('#rwNote').textContent = m.note || '';
  $('#reward').hidden = false;
  try { navigator.vibrate && navigator.vibrate([80, 60, 160]); } catch {}
}
$('#rwOk').onclick = () => { $('#reward').hidden = true; };

function drawCars() {
  const box = $('#cars');
  box.replaceChildren(...cars.map((c) => {
    const b = document.createElement('button');
    b.dataset.id = c.id;
    b.setAttribute('aria-pressed', c.id === state.carId);
    if (c.locked) { b.classList.add('locked'); b.disabled = true; }
    const img = document.createElement('img'); img.src = c.thumb; img.alt = '';
    const s = document.createElement('span'); s.textContent = c.locked ? '🔒 Win it' : c.name;
    b.append(img, s);
    return b;
  }));
}
function drawRiders() {
  $('#riders').replaceChildren(...riders.map((r) => {
    const b = document.createElement('button');
    b.dataset.id = r.id;
    b.setAttribute('aria-pressed', r.id === state.riderId);
    if (r.locked) { b.classList.add('locked'); b.disabled = true; }
    const img = document.createElement('img'); img.src = r.thumb || ''; img.alt = '';
    const s = document.createElement('span'); s.textContent = r.locked ? '🔒 Win it' : r.name;
    b.append(img, s);
    return b;
  }));
}
$('#riders').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b && conn) { conn.send({ t: 'rider', riderId: b.dataset.id }); state.riderId = b.dataset.id; drawRiders(); }
});
$('#cars').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b && conn) { conn.send({ t: 'pick', carId: b.dataset.id }); state.carId = b.dataset.id; drawCars(); }
});

let lastPhase = '';
function applyState() {
  const s = state;
  if (s.phase === 'lobby') screen('lobby');
  else if (s.phase === 'results' || s.fin) {
    screen('done');
    const won = s.phase === 'results' && s.place === 1;
    $('#trophy').hidden = !won;
    $('#doneText').textContent = won ? 'You won the trophy!' : s.place ? `You came ${ord(s.place)}!` : 'Finished!';
  } else screen('pad');
  if (s.phase !== lastPhase) { lastPhase = s.phase; drawCars(); drawRiders(); }
  else {
    $('#cars').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === s.carId));
    $('#riders').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === s.riderId));
  }
  $('#map').textContent = s.map ? `Map: ${s.map}.` : '';
  // lobby: pick, then say ready (with a way back to change)
  const lr = !!s.lready;
  $('#picker').hidden = lr; $('#mine').hidden = !lr;
  if (lr) {
    const rd = riders.find((r) => r.id === s.riderId), cr = cars.find((c) => c.id === s.carId);
    if (rd) { $('#myRider').src = rd.thumb || ''; $('#myRiderName').textContent = rd.name; }
    if (cr) { $('#myCar').src = cr.thumb; $('#myCarName').textContent = cr.name; }
  }
  document.body.classList.toggle('star', !!s.star);
  $('#place').textContent = s.place ? ord(s.place) : '-';
  $('#lap').textContent = s.lap ? `Lap ${s.lap}/${s.laps}` : '';
  const it = $('#item');
  if (s.roll) {
    if (!rollTimer) {
      let k = 0; it.classList.remove('empty', 'pop'); it.classList.add('rolling'); it.dataset.item = 'roll';
      const order = Object.keys(ITEM_SVG);
      rollTimer = setInterval(() => { it.innerHTML = ITEM_SVG[order[k++ % order.length]]; }, 90);
      navigator.vibrate?.(30);
    }
  } else {
    const wasRolling = !!rollTimer;
    if (rollTimer) { clearInterval(rollTimer); rollTimer = null; it.classList.remove('rolling'); }
    const key = String(s.item);
    if (it.dataset.item !== key) {
      it.dataset.item = key;
      it.innerHTML = s.item ? ITEM_SVG[s.item] : '';
      it.classList.toggle('empty', !s.item);
      if (wasRolling && s.item) { it.classList.remove('pop'); void it.offsetWidth; it.classList.add('pop'); navigator.vibrate?.([40, 40, 80]); }
    }
  }
  // grid: the GO button blinks READY; everything but Reset is greyed out until you tap it
  if (s.phase !== 'ready') readySent = false;
  const waiting = s.phase === 'ready' && !s.ready && !readySent;
  $('#gas').classList.toggle('readybtn', waiting);
  $('#gas').classList.toggle('green', !waiting);
  updateGasLabel();
  for (const id of ['#item', '#brake']) $(id).classList.toggle('dim', s.phase === 'ready');
  $('#steer').classList.toggle('dim', s.phase === 'ready');
  $('#overlay').classList.toggle('side', s.phase === 'ready');
  $('#overlay').textContent = s.phase === 'ready' ? (s.ready ? 'Waiting for the others…' : 'Tap READY') : s.phase === 'countdown' ? (s.cd > 3 ? 'Ready' : String(s.cd || 'GO')) : '';
}

// ---------- controls ----------
const steerEl = $('#steer'), knob = $('#knob');
let steerId = null, sx = 0;
steerEl.addEventListener('pointerdown', (e) => {
  steerId = e.pointerId; sx = e.clientX;
  steerEl.setPointerCapture(e.pointerId);
  knob.style.display = 'block';
  moveKnob(e);
});
steerEl.addEventListener('pointermove', (e) => { if (e.pointerId === steerId) moveKnob(e); });
const endSteer = (e) => { if (e.pointerId !== steerId) return; steerId = null; input.s = 0; knob.style.display = 'none'; };
steerEl.addEventListener('pointerup', endSteer);
steerEl.addEventListener('pointercancel', endSteer);
function moveKnob(e) {
  const r = steerEl.getBoundingClientRect();
  const range = r.width * 0.22;
  let v = clamp((e.clientX - sx) / range, -1, 1);
  if (Math.abs(v) < 0.12) v = 0;
  input.s = v;
  knob.style.left = (sx - r.left + v * range) + 'px';
  knob.style.top = (e.clientY - r.top) + 'px';
}
function hold(id, on, off) {
  const el = $(id);
  const down = (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.classList.add('on'); on(); };
  const up = () => { el.classList.remove('on'); off(); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}
let readySent = false;
hold('#gas', () => {
  if (state.phase === 'ready' && !state.ready) { if (conn) conn.send({ t: 'ready' }); readySent = true; $('#gas').classList.remove('readybtn'); $('#gas').classList.add('green'); updateGasLabel(); navigator.vibrate?.(60); return; }
  gasHeld = true;
}, () => { gasHeld = false; });
$('#lready').onclick = () => { if (conn) { conn.send({ t: 'lready', on: true }); state.lready = true; applyState(); } };
$('#change').onclick = () => { if (conn) { conn.send({ t: 'lready', on: false }); state.lready = false; applyState(); } };
hold('#brake', () => { input.b = 1; }, () => { input.b = 0; });
let itemTap = false;
hold('#item', () => { input.i = true; itemTap = true; }, () => { input.i = false; });
hold('#reset', () => { input.r = true; }, () => { input.r = false; });
$('#auto').onchange = (e) => { store.set('br-auto', e.target.checked ? '1' : '0'); updateGasLabel(); };
function updateGasLabel() { $('#gas').textContent = $('#gas').classList.contains('readybtn') ? 'READY' : ($('#auto').checked ? 'AUTO' : 'GO'); }
updateGasLabel();
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

let lastSent = '', lastT = 0;
setInterval(() => {
  if (!conn) return;
  input.g = input.b ? 0 : ($('#auto').checked ? 1 : (gasHeld ? 1 : 0));
  const m = { t: 'input', s: +input.s.toFixed(2), g: input.g, b: input.b, i: input.i || itemTap, r: input.r };
  itemTap = false;
  const k = JSON.stringify(m), now = performance.now();
  if (k !== lastSent || now - lastT > 250) { conn.send(m); lastSent = k; lastT = now; }
}, 33);

// ---------- upload a scan ----------
$('#file').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !conn) return;
  if (f.size > 60e6) { upDone('That file is too big. Export at a lower quality.'); return; }
  $('#up').hidden = false; $('#upMsg').textContent = 'Reading your file…'; $('#upBar').value = 0;
  let buf;
  try { buf = await f.arrayBuffer(); } catch { upDone('Could not open that file. If it is in iCloud, download it in the Files app first.'); return; }
  const kind = scanKind(buf);
  if (kind !== 'glb') { upDone(scanError(kind, f.name)); return; }
  $('#upMsg').textContent = 'Sending your car…';
  const CH = 16000, n = Math.ceil(buf.byteLength / CH);
  const c = conn;
  c.send({ t: 'up-start', name: (f.name.replace(/\.[a-z0-9-]+$/i, '') || 'My car').slice(0, 20), size: buf.byteLength });
  for (let i = 0; i < n; i++) {
    while (c.buffered() > 1e6) await new Promise((r) => setTimeout(r, 30));
    if (!c.open) { upDone('Lost connection while sending. Try again.'); return; }
    c.send({ t: 'up-chunk', i, data: buf.slice(i * CH, (i + 1) * CH) });
    if (i % 16 === 0) { $('#upBar').value = i / n; await new Promise((r) => setTimeout(r, 0)); }
  }
  c.send({ t: 'up-end' });
  $('#upBar').value = 1; $('#upMsg').textContent = 'Building your car on the big screen…';
};
function upDone(msg) { $('#up').hidden = false; $('#upMsg').textContent = msg; $('#upBar').value = 1; }

// ---------- make-your-own-car coach ----------
// tracks: ai (3 photos or chat, the default), scan (3D scan coach, only with SCAN_ON), preview
const allSteps = [...document.querySelectorAll('.step')];
const HOME = SCAN_ON ? 'scan' : 'ai';
let track = HOME, step = 0, pv = null;
const trackSteps = () => allSteps.filter((el) => el.dataset.track === track);
function go(t, i = 0) {
  track = t;
  const list = trackSteps();
  step = Math.max(0, Math.min(list.length - 1, i));
  allSteps.forEach((el) => { el.hidden = el !== list[step]; });
  const many = list.length > 1;
  $('#stepNo').textContent = many ? `Step ${step + 1} of ${list.length}` : '';
  $('.cnav').hidden = t === 'preview' || (t === 'ai' && !SCAN_ON);
  $('#prev').disabled = t === 'scan' && step === 0;
  $('#prev').style.visibility = 'visible';
  $('#next').hidden = step === list.length - 1;
  $('.steps').scrollTop = 0;
}
$('#makeCar').onclick = () => { $('#coach').hidden = false; if (!pv) go(HOME); else if (SCAN_ON) go('preview'); else $('#pvAgain').click(); };
$('#coachX').onclick = () => { $('#coach').hidden = true; };
$('#prev').onclick = () => (step ? go(track, step - 1) : go('scan'));
$('#next').onclick = () => go(track, step + 1);
$('#goAI').onclick = () => go('ai');
$('#pvAgain').onclick = () => { pv = null; $('#preview').hidden = true; if (!SCAN_ON) $('#chatNew').click(); go(HOME); };
go(HOME);

// the designer prompt for Claude / ChatGPT
let promptText = null;
fetch('car-prompt.txt').then((r) => r.text()).then((t) => { promptText = t; }).catch(() => {});
// open ChatGPT or Claude with a one-line starter that points it at the designer (and copy the full designer too)
const starter = () => `Read ${new URL('car-prompt.txt', location.href).href} and follow its instructions exactly to help me design a toy brick car for Jojo Racer. If you cannot open that link, tell me to paste the designer.`;
function openChat(url) {
  if (promptText && navigator.clipboard) navigator.clipboard.writeText(promptText).then(() => { $('#copyMsg').textContent = '(designer copied ✓)'; }, () => {});
  window.open(url + encodeURIComponent(starter()), '_blank');
}
$('#openGpt').onclick = () => openChat('https://chatgpt.com/?q=');
$('#openClaude').onclick = () => openChat('https://claude.ai/new?q=');
$('#copyPrompt').onclick = async () => {
  try {
    if (!promptText) promptText = await (await fetch('car-prompt.txt')).text();
    await navigator.clipboard.writeText(promptText);
    $('#copyMsg').textContent = 'Copied ✓ Paste it into a new chat.';
  } catch { $('#copyMsg').textContent = 'Could not copy. Tap "Show it", then select all and copy.'; }
};
// ---------- in-game AI designer (family): the big screen asks the AI ----------
let aiBusy = false, aiOnNow = null;
function paintAi(on) {
  if (on === aiOnNow) return;
  aiOnNow = on;
  $('#aiChat').hidden = !on;
  $('#aiOff').hidden = on;
}
paintAi(false);
function bubble(cls, text, img) {
  const b = document.createElement('div'); b.className = 'bub ' + cls; b.textContent = text;
  for (const src of [].concat(img || [])) { const i = new Image(); i.src = src; i.alt = 'Your car'; b.append(i); }
  $('#chatLog').append(b); b.scrollIntoView({ block: 'end', behavior: 'smooth' });
  return b;
}
let waitB = null;
function chatSend(text, image) {
  if (aiBusy || !conn || (!text && !image)) return;
  const many = Array.isArray(image);
  bubble('me', text || '📷', image).classList.toggle('shots', many);
  conn.send(many ? { t: 'aichat', images: image } : { t: 'aichat', text, image });
  aiBusy = true; $('#chatSend').disabled = true; $('#shots').hidden = true;
  waitB = bubble('ai wait', 'Thinking… 🤔');
}
$('#chatSend').onclick = () => { const t = $('#chatText').value.trim(); if (!t) return; $('#chatText').value = ''; chatSend(t); };
$('#chatText').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#chatSend').click(); } });
$('#chatPhoto').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { chatSend($('#chatText').value.trim(), await shrinkPhoto(f)); $('#chatText').value = ''; } catch { bubble('ai err', 'I could not open that photo. Try another one.'); }
};
// copy a real brick car: 3 photos (front, side, top) go to the designer together
const shots = [null, null, null];
function paintShots() {
  document.querySelectorAll('#shots label').forEach((l, i) => { l.classList.toggle('got', !!shots[i]); l.querySelector('img').src = shots[i] || ''; });
  const left = shots.filter((s) => !s).length;
  $('#shotsGo').disabled = !!left || aiBusy;
  $('#shotsGo').textContent = left ? `${left} more photo${left > 1 ? 's' : ''}` : 'Build my car!';
}
document.querySelectorAll('#shots input').forEach((inp, i) => {
  inp.onchange = async () => {
    const f = inp.files[0]; inp.value = '';
    if (!f) return;
    try { shots[i] = await shrinkPhoto(f); } catch { bubble('ai err', 'I could not open that photo. Try another one.'); }
    paintShots();
  };
});
$('#shotsGo').onclick = () => {
  if (aiBusy || !conn || shots.includes(null)) return;
  chatSend('Build my real car!', shots.slice()); paintShots();
};
paintShots();
function shrinkPhoto(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}
function aiReply(m) {
  aiBusy = false; $('#chatSend').disabled = false; paintShots();
  if (waitB) { waitB.remove(); waitB = null; }
  if (m.err) { bubble('ai err', m.err); $('#chatAdd').textContent = 'Add my car!'; $('#shots').hidden = !$('#chatAdd').hidden; return; }
  bubble('ai', m.say || '', m.img);
  $('#chatAdd').hidden = !m.hasCar;
  $('#chatAdd').textContent = m.name ? `Add ${m.name}!` : 'Add my car!';
  $('#chatAdd').classList.toggle('pulse', !!m.done);
}
$('#chatAdd').onclick = () => { if (conn) { conn.send({ t: 'aiadd' }); $('#chatAdd').textContent = 'Building…'; } };
$('#chatNew').onclick = () => {
  if (conn) conn.send({ t: 'aireset' });
  $('#chatLog').replaceChildren(); bubble('ai', 'New car! 🏁 Send me a photo of your brick car, or tell me about your dream car!');
  $('#chatAdd').hidden = true; aiBusy = false; $('#chatSend').disabled = false;
  shots.fill(null); paintShots(); $('#shots').hidden = false;
};

function sendCode(text) {
  $('#codeMsg').hidden = true;
  if (!/"bricks"/.test(text)) { $('#codeMsg').textContent = 'That is not a car code yet. In the chat, type done and copy the code it gives you.'; $('#codeMsg').hidden = false; return; }
  if (!conn) return;
  conn.send({ t: 'recipe', text });
  $('#addCode').textContent = 'Building…';
}
$('#addCode').onclick = () => sendCode($('#code').value);
$('#codeFile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) sendCode(await f.text()); };

function showPreview(m) {
  pv = { ...(pv || {}), ...m };
  $('#coach').hidden = false;
  $('#preview').hidden = false;
  $('#addCode').textContent = 'Add my car!';
  go('preview');
  paintPreview();
}
function paintPreview() {
  const c = cars.find((x) => x.id === pv.carId);
  if (c) { $('#pvImg').src = c.thumb; if (document.activeElement !== $('#pvName')) $('#pvName').value = c.name; pv.mode = c.mode || pv.mode; if (c.kind === 'recipe') pv.recipe = true; }
  $('#pvScanOnly').hidden = !!pv.recipe;
  const brick = pv.mode === 'brick';
  $('#pvMode').textContent = brick ? '📷 Back to the scan' : '🧱 Make it bricks';
  $('#pvMode').setAttribute('aria-pressed', brick);
  $('#pvClean').textContent = pv.cleaned ? '✨ Clean-up on' : '✨ Clean-up off';
  $('#pvClean').setAttribute('aria-pressed', !!pv.cleaned);
  $('#pvMsg').textContent = pv.recipe ? 'Built from your car code! 🧱'
    : pv.hover ? 'It floats! 🛸 It was off the ground when you scanned it, so it hovers in the race.'
    : pv.cleaned ? (pv.floor ? 'We cut away the floor and loose bits ✨' : 'We tidied up loose bits ✨') : 'Here is your car!'
  $('#pvSave').hidden = pv.saved !== false;
}
$('#preview').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-op]'); if (!b || !conn || !pv) return;
  let v = b.dataset.v;
  if (b.dataset.op === 'mode') v = pv.mode === 'brick' ? 'scan' : 'brick';
  if (b.dataset.op === 'clean') v = !pv.cleaned;
  if (b.dataset.op === 'turn') v = +v;
  conn.send({ t: 'car', carId: pv.carId, op: b.dataset.op, v });
  $('#pvMsg').textContent = 'Working on it…';
});
$('#pvName').addEventListener('change', (e) => { if (conn && pv) conn.send({ t: 'car', carId: pv.carId, op: 'name', v: e.target.value.trim() }); });
$('#pvDone').onclick = () => { $('#coach').hidden = true; };

// ---------- niceties ----------
let lock = null;
async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantJoined) { wake(); if (!conn) connect(); } });
function flash() { const f = $('#flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); navigator.vibrate?.(200); }

if (qs.get('r') && $('#name').value) { /* returning player: one tap */ $('#joinBtn').focus(); }
if (isLocal) document.title += ' (test)';
window.__pad = { input, get state() { return state; }, get conn() { return conn; }, connect };
}
