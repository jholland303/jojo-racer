// Login flow against the in-browser stand-in for Supabase (?mockcloud): session-only cars, log in, move cars, reload, log out.
const { chromium } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/';
const t = fs.readFileSync(__dirname + '/../site/car-prompt.txt', 'utf8');
let code = t.slice(t.indexOf('{ "jojoracer"')); code = code.slice(0, code.indexOf('```'));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  const open = async (url) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); await p.goto(B + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); return p; };
  const ready = (h) => h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 120000 });
  const mine = (h) => h.evaluate(() => window.__br.garage.cars.filter((c) => !c.builtin).map((c) => c.name + (c.rec.cloud ? '[cloud]' : '')));
  let h = await open('index.html?local&mockcloud'); await ready(h);
  console.log('acctBtn:', await h.textContent('#acctBtn'), 'hidden', await h.$eval('#acctBtn', (e) => e.hidden));
  const room = await h.textContent('#code');
  const p = await open(`play.html?r=${room}&local`); await p.setViewportSize({ width: 390, height: 844 });
  await p.fill('#name', 'Jojo'); await p.click('#joinBtn'); await p.waitForSelector('#lobby:not([hidden])');
  await p.click('#makeCar');
  if (!(await p.isVisible('#aiOff')) || await p.isVisible('#goAI')) throw new Error('logged-out phone should ask for a login, with no scan guide');
  await p.click('#aiOutWrap summary');
  await p.fill('#code', code); await p.click('#addCode');
  try { await p.waitForSelector('#preview:not([hidden])', { timeout: 60000 }); } catch (e) { console.log('FAIL', await p.textContent('#codeMsg'), await p.textContent('#addCode'), errs); process.exit(1); }
  console.log('phone save note visible:', await p.isVisible('#pvSave'));
  await p.screenshot({ path: OUT + 'L1-phone-note.png' });
  await h.click('#openGarage'); await h.waitForTimeout(500);
  console.log('garage banner:', await h.textContent('#acct'));
  await h.screenshot({ path: OUT + 'L2-garage-out.png' });
  await h.click('#closeGarage');
  // reload same tab: kept for the session
  await h.reload(); await ready(h); console.log('after reload:', await mine(h));
  // another tab = another session: not there
  const h2 = await open('index.html?local&mockcloud'); await ready(h2); console.log('new tab:', await mine(h2)); await h2.close();
  // log in on the first tab
  await h.click('#acctBtn'); await h.fill('#lgEmail', 'test@example.com'); await h.fill('#lgPw', 'nope123');
  await h.click('#lgIn'); await h.waitForSelector('#lgMsg:not([hidden])'); console.log('bad pw:', await h.textContent('#lgMsg'));
  await h.screenshot({ path: OUT + 'L3-login.png' });
  await h.fill('#lgPw', 'racer123'); await h.click('#lgIn');
  await h.waitForFunction(() => window.__br.cloud.user && window.__br.garage.cars.some((c) => c.rec && c.rec.cloud), null, { timeout: 30000 });
  console.log('after login:', await mine(h), '| toast:', await h.textContent('#toast'), '| btn:', await h.textContent('#acctBtn'));
  // new tab, still logged in: account cars load
  await p.close(); await h.close();
  const h3 = await open('index.html?local&mockcloud'); await ready(h3);
  await h3.waitForFunction(() => window.__br.garage.cars.some((c) => c.rec && c.rec.cloud), null, { timeout: 30000 });
  console.log('new tab logged in:', await mine(h3));
  await h3.evaluate(() => window.__br.garage.rename(window.__br.garage.cars.find((c) => c.rec && c.rec.cloud).id, 'Zoom'));
  console.log('rows:', await h3.evaluate(() => localStorage.getItem('jr-mock-rows').match(/"name":"[^"]+"/g)));
  h3.on('dialog', (d) => d.accept());
  // family pack: the owner loads the file in Grown-ups and shares it with the family account
  const PACK = process.env.PACK || __dirname + '/fixtures/test-pack.js';
  await h3.click('#adultsBtn'); await h3.waitForSelector('#adults[open]');
  await h3.setInputFiles('#packFile', PACK);
  await h3.waitForFunction(() => window.__br.packInfo && window.__br.cloud && localStorage.getItem('jr-mock-pack'), null, { timeout: 120000 });
  console.log('pack:', await h3.evaluate(() => JSON.stringify(window.__br.packInfo)), '| cars:', await h3.evaluate(() => window.__br.garage.cars.filter((c) => c.builtin).map((c) => c.name).join(', ')));
  // family members
  await h3.waitForSelector('#adFamily:not([hidden])');
  await h3.fill('#memEmail', 'kid@example.com'); await h3.click('#memAdd');
  await h3.waitForFunction(() => /kid@example.com/.test(document.querySelector('#memList').textContent));
  console.log('members:', await h3.textContent('#memList'));
  await h3.screenshot({ path: OUT + 'L4-grownups.png' });
  await h3.click('#closeAdults');
  // a new tab without the local copy gets the pack from the family account
  await h3.evaluate(() => localStorage.removeItem('jr-family-pack'));
  const h4 = await open('index.html?local&mockcloud'); await ready(h4);
  await h4.waitForFunction(() => window.__br.packInfo, null, { timeout: 120000 });
  console.log('pack in new tab from:', await h4.evaluate(() => window.__br.packInfo.where), '| has Green Cart:', await h4.evaluate(() => window.__br.garage.cars.some((c) => c.name === 'Green Cart')));
  await h4.close();
  // AI designer on a phone (family login on the big screen)
  const room3 = await h3.textContent('#code');
  const ph = await open(`play.html?r=${room3}&local`); await ph.setViewportSize({ width: 390, height: 844 });
  await ph.fill('#name', 'Santi'); await ph.click('#joinBtn'); await ph.waitForSelector('#lobby:not([hidden])');
  console.log('riders on phone:', await ph.$$eval('#riders button', (b) => b.map((x) => x.textContent.trim()).join(', ')));
  await ph.click('#makeCar'); await ph.waitForSelector('#shots', { timeout: 10000 });   // straight to the 3 photos
  await ph.waitForSelector('#aiChat:not([hidden])', { timeout: 10000 });
  await ph.fill('#chatText', 'a blue race car with big wheels'); await ph.click('#chatSend');
  await ph.waitForSelector('.bub.ai img', { timeout: 60000 });
  await ph.fill('#chatText', 'done'); await ph.click('#chatSend');
  await ph.waitForFunction(() => document.querySelector('#chatAdd.pulse'), null, { timeout: 60000 });
  await ph.screenshot({ path: OUT + 'L5-phone-ai.png' });
  console.log('ai chat:', await ph.$$eval('.bub', (b) => b.map((x) => x.textContent.trim()).join(' | ')));
  await ph.click('#chatAdd');
  await ph.waitForSelector('#preview:not([hidden])', { timeout: 60000 });
  console.log('ai car added:', await ph.inputValue('#pvName'), '| saved note shown:', await ph.isVisible('#pvSave'));
  // copy a real car from 3 photos: the button waits for all three, and the AI gets them in one request
  await ph.click('#pvDone'); await ph.click('#makeCar'); await ph.waitForSelector('#shots');   // a finished car starts a fresh one
  await h3.evaluate(() => { const c = window.__br.cloud, f = c.aiChat; c.aiChat = (b) => { window.__sent = b; return f(b); }; });
  const px = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  for (let i = 0; i < 3; i++) {
    if (!(await ph.isDisabled('#shotsGo'))) throw new Error('3-photo button on too early');
    await ph.setInputFiles(`#shots label:nth-child(${i + 1}) input`, { name: 'p.png', mimeType: 'image/png', buffer: px });
    await ph.waitForFunction((n) => document.querySelectorAll('#shots .got').length === n, i + 1);
  }
  await ph.screenshot({ path: OUT + 'L6-phone-photos.png' });
  await ph.click('#shotsGo'); await ph.waitForSelector('#chatAdd:not([hidden])', { timeout: 60000 });
  const sent = await h3.evaluate(() => window.__sent.messages.filter((x) => x.image).map((x) => x.text.slice(0, 24)));
  if (sent.length !== 3) throw new Error('expected 3 photos, AI got ' + sent.length);
  console.log('3 photos sent:', sent.join(' | '));
  await ph.close();
  // log out
  await h3.click('#openGarage'); await h3.click('[data-acct="out"]');
  await h3.waitForFunction(() => !window.__br.cloud.user);
  await h3.waitForTimeout(500);
  console.log('after logout:', await mine(h3), '| banner:', await h3.textContent('#acct'));
  // someone not in the family can log in but nothing is saved to the account
  await h3.click('#closeGarage'); await h3.click('#acctBtn'); await h3.fill('#lgEmail', 'stranger@example.com'); await h3.fill('#lgPw', 'racer123'); await h3.click('#lgIn');
  await h3.waitForFunction(() => window.__br.cloud.user && window.__br.cloud.user.email === 'stranger@example.com' && !window.__br.cloud.member, null, { timeout: 30000 });
  console.log('stranger toast:', await h3.textContent('#toast'), '| saving:', await h3.evaluate(() => window.__br.garage.saving));
  await h3.evaluate(() => window.__br.cloud.signOut());
  // the garage holds 20 custom cars
  const full = await h3.evaluate(async (code) => {
    const g = window.__br.garage; let n = 0;
    while (!g.full) { await g.addRecipe(code.replace('Red Rocket', 'Car ' + n++)); }
    try { await g.addRecipe(code); return 'no limit!'; } catch (e) { return g.cars.filter((c) => !c.builtin).length + ' cars: ' + e.message; }
  }, code);
  console.log('limit:', full);
  console.log('ERRORS:', errs.filter((e) => !/WebGL|GPU stall/.test(e)));
  await b.close();
})();
