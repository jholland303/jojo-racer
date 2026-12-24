// Rewards: 4 riders + 4 cars to start; each finished race unlocks more (2 for the first); phones see locks and the reward pop-up.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/', PACK = process.env.PACK;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  const open = async (url) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(B + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); return p; };
  const h = await open('index.html?local');
  await h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 120000 });
  await h.evaluate(() => localStorage.removeItem('jr-unlocks')); await h.reload();
  await h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 120000 });
  h.on('dialog', (d) => d.accept());
  if (PACK) { await h.click('#adultsBtn'); await h.setInputFiles('#packFile', PACK); await h.waitForFunction(() => window.__br.packInfo, null, { timeout: 120000 }); await h.click('#closeAdults'); }
  const room = await h.textContent('#code');
  const p = await open(`play.html?r=${room}&local`); await p.setViewportSize({ width: 390, height: 844 });
  await p.fill('#name', 'Jojo'); await p.click('#joinBtn'); await p.waitForSelector('#lobby:not([hidden])');
  await p.waitForTimeout(800);
  const lists = async () => ({
    riders: await p.$$eval('#riders button:not(.locked) span', (x) => x.map((e) => e.textContent).join(', ')),
    cars: await p.$$eval('#cars button:not(.locked) span', (x) => x.map((e) => e.textContent).join(', ')),
    locked: await p.$$eval('#riders button.locked, #cars button.locked', (x) => x.length),
  });
  console.log('start:', JSON.stringify(await lists()));
  await p.screenshot({ path: OUT + 'R1-phone-locks.png' });
  const order = await h.evaluate(async () => (await import('./js/unlocks.js')).lockedQueue(window.__br.garage.cars).map((x) => x.name));
  console.log('unlock order:', order.join(' > '));
  const all = [];
  for (let race = 1; race <= order.length; race++) {
    await h.evaluate(() => { window.__br.startRace(); window.__br.showResults(); });
    await h.waitForSelector('#reward:not([hidden])', { timeout: 10000 });
    const got = await h.$$eval('#rwItems b', (x) => x.map((e) => e.textContent));
    all.push(...got);
    console.log(`race ${race}:`, await h.textContent('#rwTitle'), got.join(' + '), '|', await h.textContent('#rwNote'));
    if (race === 1) { await h.screenshot({ path: OUT + 'R2-tv-reward.png' }); await p.waitForSelector('#reward:not([hidden])'); await p.screenshot({ path: OUT + 'R3-phone-reward.png' }); await p.click('#rwOk'); }
    await h.click('#rwOk'); await h.evaluate(() => window.__br.toLobby());
    if (!(await h.$eval('#rwNote', (e) => /more to unlock/.test(e.textContent)))) break;
  }
  if (all.join() !== order.join()) errs.push('prizes came out of order: ' + all.join(' > '));
  await h.screenshot({ path: OUT + 'R4-last.png' });
  await p.waitForTimeout(600);
  console.log('end:', JSON.stringify(await lists()));
  await h.evaluate(() => { window.__br.startRace(); window.__br.showResults(); }); await h.waitForTimeout(3500);
  console.log('after all unlocked, popup shown:', await h.isVisible('#reward'));
  console.log('ERRORS:', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})();
