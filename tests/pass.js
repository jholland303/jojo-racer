// Overtaking: banner with the passed racer's name on the player's screen, once per pass, not when being overtaken.
const { chromium } = require('playwright'); const assert = require('assert');
const B = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/';
(async () => {
  const b = await chromium.launch(); const h = await b.newPage({ viewport: { width: 1000, height: 600 } }); const errs = []; h.on('pageerror', (e) => errs.push(e.message));
  await h.goto(B + 'index.html?local', { waitUntil: 'domcontentloaded' });
  await h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 40000, polling: 250 });
  await h.click('#addKb'); await h.evaluate(() => { window.__br.startRace(); window.__br.allReady(); });
  await h.waitForFunction(() => window.__br.phase === 'race', null, { timeout: 30000, polling: 100 });
  // drop the player `d` track steps ahead of the leader (or behind the last racer)
  const jump = (d) => h.evaluate((k) => {
    const g = window.__br, me = g.racers.find((r) => r.player), o = g.racers.filter((r) => !r.player).sort((a, c) => (c.dist - a.dist) * Math.sign(k))[0], n = g.track.N, i = (((o.idx + k) % n) + n) % n;
    me.x = g.track.S[i].p.x; me.z = g.track.S[i].p.z; me.idx = i; me.dist = o.dist + k; return me.passN || 0;
  }, d);
  await h.waitForTimeout(6000);
  const n0 = await jump(12);
  await h.waitForFunction((n) => (window.__br.racers.find((r) => r.player).passN || 0) > n, n0, { timeout: 15000, polling: 50 });
  await h.waitForFunction(() => document.querySelector('.pass.on'), null, { timeout: 5000, polling: 50 }); 
  await h.evaluate(() => { for (const [q, t] of [['.pass', 700], ['.place', 280]]) for (const a of document.querySelector(q).getAnimations()) { a.pause(); a.currentTime = t; } }); // hold the banner for the picture
  await h.screenshot({ path: OUT + 'P1-pass.png' }); await h.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  const got = await h.evaluate(() => ({ t: document.querySelector('.pass').textContent, r: window.__br.racers.map((r) => r.name) })); console.log(got.t);
  assert(got.r.some((x) => got.t === `Passed ${x}!`));
  const n1 = await jump(-12); await h.waitForTimeout(2500);
  assert.equal(await h.evaluate(() => window.__br.racers.find((r) => r.player).passN), n1, 'being overtaken shows nothing');
  assert.deepEqual(errs, []); console.log('pass OK'); await b.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
