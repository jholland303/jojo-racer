// Login flow against the in-browser stand-in for Supabase (?mockcloud): session-only cars, log in, move cars, reload, log out.
const { chromium } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/';
const t = fs.readFileSync(__dirname + '/../site/car-prompt.txt', 'utf8');
let code = t.slice(t.indexOf('{ "jojoracer"')); code = code.slice(0, code.indexOf('```'));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  const open = async (url) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); await p.goto(B + url); return p; };
  const ready = (h) => h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 120000 });
  const mine = (h) => h.evaluate(() => window.__br.garage.cars.filter((c) => !c.builtin).map((c) => c.name + (c.rec.cloud ? '[cloud]' : '')));
  let h = await open('index.html?local&mockcloud'); await ready(h);
  console.log('acctBtn:', await h.textContent('#acctBtn'), 'hidden', await h.$eval('#acctBtn', (e) => e.hidden));
  const room = await h.textContent('#code');
  const p = await open(`play.html?r=${room}&local`); await p.setViewportSize({ width: 390, height: 844 });
  await p.fill('#name', 'Jojo'); await p.click('#joinBtn'); await p.waitForSelector('#lobby:not([hidden])');
  await p.click('#makeCar'); await p.click('#goAI');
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
  const h3 = await open('index.html?local&mockcloud'); await ready(h3);
  await h3.waitForFunction(() => window.__br.garage.cars.some((c) => c.rec && c.rec.cloud), null, { timeout: 30000 });
  console.log('new tab logged in:', await mine(h3));
  await h3.evaluate(() => window.__br.garage.rename(window.__br.garage.cars.find((c) => c.rec && c.rec.cloud).id, 'Zoom'));
  console.log('rows:', await h3.evaluate(() => localStorage.getItem('jr-mock-rows').match(/"name":"[^"]+"/g)));
  // log out
  h3.on('dialog', (d) => d.accept());
  await h3.click('#openGarage'); await h3.click('[data-acct="out"]');
  await h3.waitForFunction(() => !window.__br.cloud.user);
  await h3.waitForTimeout(500);
  console.log('after logout:', await mine(h3), '| banner:', await h3.textContent('#acct'));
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
