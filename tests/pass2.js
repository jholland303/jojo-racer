// Split screen: once a "Passed ..!" banner has slid away it must not be visible on a neighbour's part of the screen.
const { chromium } = require('playwright'); const assert = require('assert');
const B = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/';
(async () => {
  const b = await chromium.launch(); const h = await b.newPage({ viewport: { width: 1000, height: 600 } });
  await h.goto(B + 'index.html?local', { waitUntil: 'domcontentloaded' });
  await h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 40000, polling: 250 });
  await h.click('#addKb'); await h.click('#addKb');
  // two more players, so the screen is split into four with neighbours side by side
  await h.evaluate(() => { const P = window.__br.players; P.push({ ...P[0], slot: 2, name: 'Three' }, { ...P[1], slot: 3, name: 'Four' }); window.__br.startRace(); window.__br.allReady(); });
  await h.waitForFunction(() => window.__br.phase === 'race', null, { timeout: 30000, polling: 100 });
  assert.equal(await h.locator('.vp').count(), 4);
  await h.evaluate(() => window.__br.racers.filter((r) => r.player).forEach((r) => { r.passed = 'Quack'; r.passN = (r.passN || 0) + 1; r.passT = 99; }));
  // share of each banner that is really on screen, after clipping
  const seen = () => h.evaluate(() => new Promise((ok) => { const o = new IntersectionObserver((e) => { o.disconnect(); ok(e.map((x) => x.intersectionRatio)); }); document.querySelectorAll('.pass').forEach((p) => o.observe(p)); }));
  await h.waitForFunction(() => document.querySelectorAll('.pass.on').length === 4, null, { timeout: 5000, polling: 50 });
  await h.evaluate(() => document.querySelectorAll('.pass').forEach((p) => p.getAnimations().forEach((a) => { a.pause(); a.currentTime = 700; })));
  assert((await seen()).every((v) => v > 0.9), 'banner shows while passing');
  await h.screenshot({ path: OUT + 'P2-during.png' });
  await h.evaluate(() => document.querySelectorAll('.pass').forEach((p) => p.getAnimations().forEach((a) => a.finish())));
  await h.waitForTimeout(300); await h.screenshot({ path: OUT + 'P2-after.png' });
  const left = await seen(); console.log('visible after:', left);
  assert(left.every((v) => v === 0), 'banner gone after passing');
  console.log('pass2 OK'); await b.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
