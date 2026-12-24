// Leaderboard: 3/2/1 points by typed name, none for computer racers or unfinished ones; survives a reload.
const { chromium } = require('playwright'); const assert = require('assert');
const B = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/', PACK = process.env.PACK;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); const errs = [];
  const open = async (url) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept()); await p.goto(B + url, { waitUntil: 'domcontentloaded' }); return p; };
  const h = await open('index.html?local'); const ready = () => h.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 40000, polling: 250 }); await ready();
  if (PACK) { await h.click('#adultsBtn'); await h.setInputFiles('#packFile', PACK); await h.waitForFunction(() => window.__br.packInfo, null, { polling: 250 }); await h.click('#closeAdults'); }
  const rows = () => h.evaluate(async () => (await import('./js/scores.js')).board().map((x) => `${x.name} ${x.pts}`));
  const before = await rows(); console.log('start:', before.join(', '));
  const p = await open(`play.html?r=${await h.textContent('#code')}&local`);
  await p.fill('#name', 'JOJO'); await p.click('#joinBtn'); await p.waitForSelector('#lobby:not([hidden])');
  // finish the racers in this order; 'me' is the phone, 'cpu' a computer racer
  const race = (order) => h.evaluate((o) => {
    const g = window.__br; g.startRace(); let k = 0; const cpus = g.racers.filter((r) => !r.player), me = g.racers.find((r) => r.player);
    for (const x of o) { const r = x === 'me' ? me : cpus.shift(); r.finished = true; r.finishTime = 60 + k; r.finishOrder = ++k; }
    g.showResults();
  }, order);
  const pts = async () => Number(((await rows()).find((x) => /^jojo /i.test(x)) || 'jojo 0').split(' ').pop()); const s0 = await pts();
  for (const [order, add] of [[['me'], 3], [['cpu', 'me'], 2], [['cpu', 'cpu', 'me'], 1], [['cpu', 'cpu', 'cpu', 'me'], 0], [['cpu'], 0]]) {
    const was = await pts(); await race(order); assert.equal(await pts() - was, add, order.join()); await h.evaluate(() => window.__br.toLobby());
  }
  assert.equal(await pts(), s0 + 6); assert.equal((await rows()).length, before.length + (s0 ? 0 : 1), 'only the phone player is on the board');
  await race(['me']); await h.screenshot({ path: OUT + 'S1-results.png' }); await h.evaluate(() => window.__br.toLobby());
  await h.waitForTimeout(3000); await h.evaluate(() => { document.querySelector('#reward').hidden = true; }); // late prize pop-up
  await h.click('#scoresBtn'); await h.screenshot({ path: OUT + 'S2-board.png' });
  await h.reload(); await ready(); assert.equal(await pts(), s0 + 9, 'kept after reload');
  await h.click('#adultsBtn'); await h.click('#scReset'); assert.equal(await pts(), s0, 'reset');
  assert.deepEqual(errs, []); console.log('scores OK'); await b.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
