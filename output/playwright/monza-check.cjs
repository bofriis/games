const assert = require('node:assert/strict');
const { chromium } = require('/Users/bofriis/.npm/_npx/361ceb562f3b3235/node_modules/playwright-core');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/Users/bofriis/Library/Caches/ms-playwright/chromium-1229/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', r => errors.push(r.url() + ': ' + r.failure().errorText));
    await page.goto('file:///Users/bofriis/Dropbox/workspace/games/racing-monza.html?test=1');
    await page.waitForFunction(() => window.__monzaTest && !document.getElementById('start').disabled);
    await page.locator('#start').click();
    await page.waitForTimeout(200);
    const initial = await page.evaluate(() => { __monzaTest.step(1); return __monzaTest.state(); });
    assert.equal(initial.wheelContacts, 4);
    assert.equal(initial.audioState, 'running');
    const fast = await page.evaluate(() => { __monzaTest.step(6, { throttle: 1, brake: 0, steer: 0 }); return __monzaTest.state(); });
    assert(fast.speed > 110 && fast.speed < 180, 'Plausible GT acceleration');
    assert(fast.gear > 1, 'Automatic gearbox shifts');
    const slow = await page.evaluate(() => { __monzaTest.step(4, { throttle: 0, brake: 1, steer: 0 }); return __monzaTest.state(); });
    assert(slow.speed < 2, 'Braking stops the car');
    const audio = await page.evaluate(() => __monzaTest.audioLevel());
    assert(audio > 0, 'Audio produces a signal');
    await page.locator('#sound').click();
    assert.equal(await page.evaluate(() => __monzaTest.state().audioMuted), true);
    await page.locator('#sound').click();

    await page.locator('#recover').click();
    const reset = await page.evaluate(() => __monzaTest.state());
    assert(reset.speed < 1 && !reset.valid && reset.gear === 1);
    const turn = await page.evaluate(() => {
      __monzaTest.place(50);
      __monzaTest.step(2, { throttle: 1, brake: 0, steer: 0 });
      const before = __monzaTest.state();
      __monzaTest.step(.5, { throttle: .3, brake: 0, steer: 1 });
      return { before, after: __monzaTest.state() };
    });
    assert(turn.after.quaternion.y > turn.before.quaternion.y, 'Left steering turns left');
    const collision = await page.evaluate(() => {
      __monzaTest.place(50, 9, 8, -Math.PI / 2);
      __monzaTest.step(1, { throttle: 0, brake: 0, steer: 0 });
      return __monzaTest.state();
    });
    assert(collision.collisions > 0, 'Barriers collide with the car');
    assert(!collision.valid, 'Off-track driving invalidates the lap');

    await page.locator('#recover').click();
    await page.locator('#pause').click();
    const paused = await page.evaluate(() => __monzaTest.state());
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(300);
    await page.keyboard.up('ArrowUp');
    assert.deepEqual(await page.evaluate(() => __monzaTest.state().position), paused.position, 'Pause freezes physics');
    await page.locator('#start').click();
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => __monzaTest.state().speed > 5);
    await page.keyboard.up('ArrowUp');
    assert((await page.evaluate(() => __monzaTest.state())).speed > 5, 'Actual keyboard input drives');
    await page.locator('#settings').click();
    assert(await page.locator('#options').isVisible());
    await page.locator('#automatic').uncheck();
    await page.locator('#line').uncheck();
    await page.locator('#close').click();
    await page.waitForTimeout(180);
    const oldGear = await page.evaluate(() => __monzaTest.state().gear);
    await page.keyboard.press('KeyE');
    assert.equal(await page.evaluate(() => __monzaTest.state().gear), oldGear + 1);
    await page.locator('#settings').click();
    await page.locator('#automatic').check();
    await page.locator('#line').check();
    await page.locator('#close').click();

    await page.evaluate(() => { __monzaTest.place(5); });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(__dirname, 'monza-desktop.png') });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      const bounds = await page.locator('.tools').boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width < width);
      await page.screenshot({ path: path.join(__dirname, `monza-${width}.png`) });
    }
    const pixels = await page.evaluate(async () => {
      const source = document.getElementById('view');
      const url = await new Promise(resolve => requestAnimationFrame(() => resolve(source.toDataURL())));
      const image = new Image(); image.src = url; await image.decode();
      const copy = document.createElement('canvas'); copy.width = 320; copy.height = 200;
      const ctx = copy.getContext('2d'); ctx.drawImage(image, 0, 0, 320, 200);
      const data = ctx.getImageData(0, 0, 320, 200).data;
      let lit = 0; const colors = new Set();
      for (let i = 0; i < data.length; i += 4) { if (data[i] + data[i + 1] + data[i + 2] > 90) lit++; colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]); }
      return { lit, colors: colors.size };
    });
    assert(pixels.lit > 15000 && pixels.colors > 1000, 'Detailed nonblank canvas');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ initial, fast, slow, turn: { before: turn.before.quaternion, after: turn.after.quaternion }, collision: collision.collisions, audio, pixels, errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
