const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || "/tmp/";
const BASE = process.env.BASE || "http://localhost:8765/";
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  const watch = (p, tag) => {
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${tag}] ${m.type()}: ${m.text()}`); });
    p.on('pageerror', (e) => errs.push(`[${tag}] PAGEERROR ${e.message}`));
  };
  const host = await ctx.newPage(); watch(host, 'host');
  await host.goto(BASE + 'index.html?local');
  await host.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 60000 });
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code').textContent), null, { timeout: 20000 });
  const code = await host.textContent('#code');
  console.log('room', code);
  await host.waitForTimeout(1500);
  await host.screenshot({ path: OUT + '1-lobby-empty.png' });

  const phones = [];
  for (const nm of ['Santi', 'Leo']) {
    const p = await ctx.newPage(); watch(p, nm);
    await p.setViewportSize({ width: 852, height: 393 });
    await p.goto(BASE + `play.html?r=${code}&local`);
    await p.fill('#name', nm);
    await p.click('#joinBtn');
    await p.waitForSelector('#lobby:not([hidden])', { timeout: 10000 });
    phones.push(p);
  }
  await phones[0].waitForSelector('#cars button');
  console.log('cars on phone:', await phones[0].$$eval('#cars button', (b) => b.length));
  // phone 1 makes a car with the AI designer: paste the code Claude/ChatGPT gave
  {
    const t = require('fs').readFileSync(__dirname + '/../site/car-prompt.txt', 'utf8');
    let code = t.slice(t.indexOf('{ "jojoracer"')); code = code.slice(0, code.indexOf('```'));
    await phones[0].click('#makeCar');
    await phones[0].click('#goAI');
    await phones[0].click('#next'); await phones[0].click('#next');
    await phones[0].fill('#code', '{"name":"oops","bricks":[]}');
    await phones[0].click('#addCode');
    await phones[0].waitForSelector('#codeMsg:not([hidden])', { timeout: 30000 });
    console.log('bad code message:', await phones[0].textContent('#codeMsg'));
    await phones[0].fill('#code', 'Here is your car!\n```json\n' + code + '\n```');
    await phones[0].click('#addCode');
    await phones[0].waitForSelector('#preview:not([hidden])', { timeout: 60000 });
    await phones[0].waitForFunction(() => document.querySelector('#pvScanOnly').hidden && /code/.test(document.querySelector('#pvMsg').textContent), null, { timeout: 30000 });
    console.log('AI car preview:', await phones[0].textContent('#pvMsg'), '| name', await phones[0].inputValue('#pvName'));
    await phones[0].screenshot({ path: OUT + '1b-phone-ai-car.png' });
    await phones[0].click('#pvDone');
  }
  // phone 2 uploads a scan
  // a photo is refused with a clear message
  await phones[1].setInputFiles('#file', { name: 'IMG_1758.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]) });
  await phones[1].waitForFunction(() => /photo/.test(document.querySelector('#upMsg').textContent));
  console.log('photo upload message:', await phones[1].textContent('#upMsg'));
  // a real GLB whose name has no extension (as iPhone Files sometimes gives) is accepted
  await phones[1].setInputFiles('#file', { name: 'Scan 12-13', mimeType: 'application/octet-stream', buffer: require('fs').readFileSync(process.env.GLB) });
  for (let w = 0; w < 20; w++) { await host.waitForTimeout(3000); const m = await phones[1].textContent('#upMsg'); console.log('upMsg', m, await host.textContent('#toast')); if (/garage|fail|read|big/i.test(m)) break; } console.log(errs.join('\n'));
  console.log('upload result:', await phones[1].textContent('#upMsg'));
  // the preview after upload: brick version, then back, then close
  await phones[1].waitForSelector('#preview:not([hidden])', { timeout: 60000 });
  console.log('preview:', await phones[1].textContent('#pvMsg'));
  await phones[1].screenshot({ path: OUT + '2a-phone-preview.png' });
  await phones[1].click('#pvMode');
  await host.waitForFunction(() => window.__br.garage.cars.some((c) => !c.builtin && c.rec.mode === 'brick'), null, { timeout: 120000 });
  await phones[1].waitForFunction(() => document.querySelector('#pvMode').getAttribute('aria-pressed') === 'true', null, { timeout: 60000 });
  await phones[1].screenshot({ path: OUT + '2b-phone-brick.png' });
  console.log('brick version ok');
  await phones[1].click('#pvDone');
  await phones[0].click('#cars button:nth-child(4)');
  await phones[1].waitForSelector('#riders button');
  await phones[1].click('#riders button:nth-child(5)');
  await host.waitForTimeout(800);
  await phones[1].screenshot({ path: OUT + '2-phone-lobby.png' });
  await host.screenshot({ path: OUT + '3-lobby-players.png' });
  console.log('players', await host.evaluate(() => window.__br.players.map((p) => `${p.slot}:${p.name}:${p.carId}:${p.riderId}`)));

  // garage dialog
  await host.click('#openGarage');
  await host.waitForTimeout(500);
  await host.screenshot({ path: OUT + '4-garage.png' });
  await host.click('#closeGarage');

  // start; phones use auto-gas
  for (const p of phones) await p.check('#auto');
  // nobody ready yet: Start shows who we are waiting on
  await host.click('#start');
  await host.waitForSelector('#waitMsg:not([hidden])');
  console.log('wait msg:', await host.textContent('#waitMsg'));
  await host.screenshot({ path: OUT + '3b-lobby-waiting.png' });
  await phones[0].click('#lready');
  await phones[0].waitForSelector('#mine:not([hidden])');
  await phones[0].click('#change');
  await phones[0].waitForSelector('#picker:not([hidden])');
  for (const p of phones) { await p.click('#lready'); await p.waitForSelector('#mine:not([hidden])'); }
  await host.waitForFunction(() => document.querySelectorAll('#slots .ok').length === 2 && document.querySelector('#waitMsg').hidden);
  await phones[1].screenshot({ path: OUT + '3c-phone-ready.png' });
  await host.screenshot({ path: OUT + '3d-lobby-ready.png' });
  console.log('lobby: both ready');
  await host.click('#start');
  await host.waitForTimeout(2000);
  await phones[0].screenshot({ path: OUT + '5-phone-countdown.png' });
  await host.waitForFunction(() => window.__br.phase === 'ready', null, { timeout: 30000 });
  await phones[0].screenshot({ path: OUT + '5b-phone-ready.png' });
  await host.screenshot({ path: OUT + '5c-host-ready.png' });
  for (const p of phones) await p.waitForSelector('#gas.readybtn');
  await phones[0].screenshot({ path: OUT + '5d-phone-ready-btn.png' });
  for (const p of phones) await p.click('#gas', { force: true });
  await phones[0].waitForSelector('#gas.green');
  await host.waitForFunction(() => window.__br.phase !== 'ready', null, { timeout: 30000 });
  console.log('all phones READY -> countdown');
  await host.waitForFunction(() => window.__br.phase === 'race', null, { timeout: 90000 });
  // steer a bit on phone 0
  await host.waitForTimeout(6000);
  await host.screenshot({ path: OUT + '6-race.png' });
  await phones[0].screenshot({ path: OUT + '7-phone-race.png' });
  const st = await host.evaluate(() => window.__br.racers.map((r) => ({ n: r.name, dist: Math.round(r.dist), v: Math.round(r.v), place: r.place, item: r.item })));
  console.log('racers', JSON.stringify(st));
  // fps estimate
  const fps = await host.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); })(); }));
  console.log('fps (software GL, headless)', fps);
  // fast-forward: teleport humans near the finish to test results
  await host.evaluate(() => { const b = window.__br; b.racers.forEach((r) => { r.dist = 3 * b.track.N - 30 + r.k; }); });
  await host.waitForFunction(() => window.__br.phase === 'results', null, { timeout: 120000 });
  await host.waitForTimeout(600);
  await host.screenshot({ path: OUT + '8-results.png' });
  await phones[0].screenshot({ path: OUT + '9-phone-done.png' });
  console.log('ERRORS:\n' + errs.filter((e) => !/GPU stall|swiftshader|WebGL|THREE.WebGLRenderer|Automatic fallback/i.test(e)).join('\n'));
  await browser.close();
})().catch((e) => { console.error('TEST FAIL', e); process.exit(1); });
