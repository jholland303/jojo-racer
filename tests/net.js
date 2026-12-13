const { chromium } = require('playwright');
const OUT = process.env.OUT || "/tmp/";
const BASE = process.env.BASE || "http://localhost:8765/";
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const tv = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  tv.on('pageerror', (e) => errs.push('tv ' + e.message));
  await tv.goto(BASE);
  await tv.waitForFunction(() => /Ready|No connection/.test(document.querySelector('#netStatus').textContent), null, { timeout: 60000 });
  console.log('tv status:', await tv.textContent('#netStatus'));
  const code = await tv.textContent('#code');
  const ph = await (await b.newContext({ viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true })).newPage();
  ph.on('pageerror', (e) => errs.push('phone ' + e.message));
  await ph.goto(BASE + 'play.html?r=' + code);
  await ph.fill('#name', 'Cousin');
  await ph.click('#joinBtn');
  try { await ph.waitForSelector('#lobby:not([hidden])', { timeout: 30000 }); console.log('phone joined over WebRTC'); }
  catch { console.log('phone join failed:', await ph.textContent('#err')); }
  await tv.click('#addKb');
  console.log('players', await tv.evaluate(() => window.__br.players.map((p) => p.name + '/' + p.kind)));
  await ph.click('#lready');
  await tv.waitForFunction(() => window.__br.players.every((p) => p.lobbyReady), null, { timeout: 15000 });
  await tv.click('#start');
  await tv.waitForFunction(() => window.__br.phase === 'ready', null, { timeout: 30000 });
  await ph.waitForSelector('#gas.readybtn', { timeout: 15000 });
  await ph.click('#gas', { force: true });
  await tv.waitForTimeout(1500);
  console.log('after phone READY, phase =', await tv.evaluate(() => window.__br.phase), 'ready =', await tv.evaluate(() => window.__br.racers.map((r) => r.ready).join()));
  await tv.keyboard.press('Space');
  await tv.waitForFunction(() => window.__br.phase !== 'ready', null, { timeout: 30000 });
  console.log('all ready -> countdown');
  await tv.waitForFunction(() => window.__br.phase === 'race', null, { timeout: 90000 });
  // phone: press gas via touch on GO and steer by dragging
  const gas = await ph.$('#gas'); const gb = await gas.boundingBox();
  await ph.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await ph.mouse.down();
  await tv.keyboard.down('KeyW');
  await tv.waitForTimeout(5000);
  const r = await tv.evaluate(() => window.__br.racers.map((r) => r.name + ' v=' + Math.round(r.v) + ' dist=' + Math.round(r.dist)));
  console.log(r);
  await tv.screenshot({ path: OUT + '10-net-race.png' });
  console.log('errors', errs);
  await b.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
