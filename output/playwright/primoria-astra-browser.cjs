'use strict';
// Run with the locally available Playwright module. CHROMIUM can override its bundled browser.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve(__dirname, '../../PRIMORIA-REPITILIAN-openai-6.3astra-ultra.html')).href;
const errors = [];
let checks = 0;
const check = (v, msg) => { assert.ok(v, msg); checks++; };
const shot = (page, name) => page.screenshot({path: path.join(__dirname, 'astra-63-' + name + '.png')});
async function open(browser, width, height, mode = 'desktop') {
  const mobile = mode === 'mobile';
  const page = await browser.newPage({offline: true, viewport: {width, height}, isMobile: mobile, hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1, reducedMotion: mobile ? 'reduce' : 'no-preference'});
  page.setDefaultTimeout(7500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
  if (mode === '8bit') {
    await page.addInitScript(() => {
      const ext = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function(name) {
        return name === 'EXT_color_buffer_float' ? null : ext.call(this, name);
      };
    });
  }
  await page.goto(url);
  await page.waitForFunction(() => document.getElementById('ocean').width !== 300 || !document.getElementById('message').hidden);
  check(await page.isHidden('#message'), 'WebGL startup ' + errors.join(' '));
  check(await page.evaluate(() => document.getElementById('ocean').getContext('webgl2').getError() === 0), 'GL draw');
  check(await page.evaluate(() => [...document.querySelectorAll('nav button')].every(b => {
    const rect = b.getBoundingClientRect();
    return rect.x >= 0 && rect.right <= innerWidth && rect.width >= 36 && rect.bottom <= innerHeight;
  })), 'navigation fits ' + width);
  return page;
}

async function desktop(browser) {
  const page = await open(browser, 1360, 840);
  const key = k => page.keyboard.press(k);
  const click = id => page.click('#' + id);
  const pressed = async id => (await page.getAttribute('#' + id, 'aria-pressed')) === 'true';
  const image = async () => { await page.waitForTimeout(120); return page.screenshot(); };
  await page.evaluate(() => {
    const draw = Renderer.prototype.draw;
    Renderer.prototype.draw = function(ocean, view, ...args) {
      window.cameraCheck = [ocean.tick, view.x, view.y, view.depth, view.h, view.pitch, view.yaw];
      draw.call(this, ocean, view, ...args);
    };
  });
  await key('Space');
  check(await pressed('pause'), 'pause');
  await shot(page, 'desktop');
  const start = await image();
  const initial = await page.evaluate(() => window.cameraCheck);
  check((await image()).equals(start), 'pause freezes water');
  await key('t');
  await page.waitForSelector('#tracking');
  check(await pressed('follow'), 'follow');
  check(/#\d+/.test(await page.innerText('#tracking')), 'subject identity');
  await shot(page, 'track');
  await key('r');
  check(await pressed('follow'), 'orbit while following');
  await key('Escape');
  check(!(await pressed('follow')), 'drop follow');
  await key('Home');
  await page.waitForFunction(() => window.cameraCheck[4] === 690);
  assert.deepEqual(await page.evaluate(() => window.cameraCheck), initial);
  await page.setViewportSize({width:1360,height:690});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(() => {
    const draw = Renderer.prototype.draw;
    Renderer.prototype.draw = function(ocean, view, ...args) {
      draw.call(this, ocean, view, ...args);
      if (view.pitch !== 0 || view.x !== 5000 || view.y !== 5000) return;
      const gl = this.gl;
      const frame = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, frame);
      if (window.overhead) {
        window.changed = frame.reduce((n, x, i) => n + (x !== window.overhead[i]), 0);
      } else window.overhead = frame;
    };
  });
  await click('top-view');
  await page.mouse.move(512, 420);
  const overhead = await image();
  const pose = await page.evaluate(() => window.cameraCheck);
  // Travel one whole world along both axes through the actual drag handler.
  await page.mouse.down({button:'right'});
  const travel = 10000;
  await page.mouse.move(512 - travel/2, 420 - travel/2);
  check(!(await image()).equals(overhead), 'moved to the other side of the ocean');
  await shot(page, 'open-water');
  await page.mouse.move(512 - travel, 420 - travel);
  await page.waitForTimeout(140);
  await page.mouse.up({button:'right'});
  await page.mouse.move(512, 420);
  await page.waitForFunction(() => window.changed !== undefined);
  const returned = await page.evaluate(() => window.cameraCheck);
  assert.deepEqual(returned, pose);
  const changed = await page.evaluate(() => window.changed);
  check(changed === 0, 'periodic ocean after full pan, changed channels ' + changed);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1360,height:840});
  await key('Home');
  for (let i=0; i<31; i++) await key('r');
  await shot(page, 'underwater');
  await key('Home');
  await key('d');
  await page.waitForSelector('#conditions:not(:empty)');
  check((await page.innerText('#conditions')).includes('units/s'), 'current');
  await click('sample');
  await page.waitForSelector('#track-selected:enabled');
  await click('track-selected');
  check(await page.isHidden('#panel') && await pressed('follow'), 'follow from inspector');
  await key('ArrowLeft');
  check(!(await pressed('follow')), 'pan releases');
  await key('Home');
  await key('d');
  await page.selectOption('#speed', '.25');
  check((await page.inputValue('#speed')) === '.25', 'slow motion');
  await click('pulse');
  await key('Escape');
  check(!(await image()).equals(start), 'visible pulse');
  await key('d');
  await page.selectOption('#speed', '12');
  await click('pause');
  await page.waitForFunction(() => document.getElementById('solar-phase').textContent === 'Night', null, {timeout: 75000});
  await click('pause');
  await key('Escape');
  await shot(page, 'night');
  check(!(await image()).equals(start), 'night differs');
  await key('d');
  await page.locator('summary').filter({hasText:'World seed'}).click();
  const [download] = await Promise.all([page.waitForEvent('download'), click('save')]);
  const data = fs.readFileSync(await download.path());
  const snapshot = JSON.parse(data);
  check(snapshot.tick > 1000 && snapshot.bodies.length > 0, 'simulation and export');
  console.log('night tick', snapshot.tick, 'population', snapshot.bodies.length, 'snapshot bytes', data.length);
  const restore = buffer => page.setInputFiles('#snapshot-file', {name:'world.json', mimeType:'application/json', buffer});
  await restore(Buffer.from('{}'));
  await page.waitForFunction(() => document.getElementById('snapshot-status').textContent.includes('could not'));
  await restore(data);
  await page.waitForFunction(() => document.getElementById('snapshot-status').textContent === 'Snapshot restored.');
  check(await page.evaluate(tick => JSON.parse(localStorage.getItem('viva-primoria-reptilian-astra:7')).tick === tick, snapshot.tick), 'local copy');
  check(await page.evaluate(() => !localStorage.getItem('viva-primoria-reptilian:7')), 'isolated 6.2 storage');
  await key('Escape');
  await key('Home');
  await key('r');
  for (let i=0; i<12; i++) await key('r');
  await shot(page, 'night-side');
  await click('top-view');
  check(await pressed('top-view'), 'top view');
  await click('move-mode');
  const before = await image();
  await page.mouse.move(600,415);
  await page.mouse.down();
  await page.mouse.move(728,394,{steps:5});
  await page.mouse.up();
  check(!(await image()).equals(before), 'pan');
  await page.evaluate(() => {
    const ext = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 450);
  });
  await page.waitForSelector('#message');
  await page.waitForSelector('#message', {state:'hidden'});
  check(await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getError() === 0), 'GL recovery');
  await key('Home');
  await key('d');
  await page.selectOption('#speed', '1');
  await click('pause');
  await key('Escape');
  await key('t');
  await page.waitForSelector('#tracking');
  const firstFrame = await image();
  await page.waitForTimeout(600);
  check(!(await image()).equals(firstFrame), 'live tracked action');
  await key('Home');
  await page.waitForTimeout(500);
  const fps = await page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    const start = await frame();
    let end = start, frames = 0;
    while (end - start < 1500) { end = await frame(); frames++; }
    return Math.round(1000 * frames / (end - start));
  });
  console.log('Desktop animation callbacks per second at night, 1360x840',fps);
  await key('d');
  await page.locator('summary').filter({hasText:'Water and optics'}).click();
  await page.check('#circle');
  await key('Escape');
  await shot(page, 'circle');
  await key('Space');
  // Isolate division, then use the real file importer and tracking controls.
  const dividing = await page.evaluate(() => {
    const world = new Ocean(69, false);
    const parent = world.makeBody(0, 5000, 5000, .5);
    parent.mass = adultMass(parent.genes);
    parent.energy = reserveLimit(parent.mass);
    parent.age = 45;
    parent.recent = 1;
    parent.neck = NECK_TIME - .25;
    world.bodies.push(parent);
    world.account.initial = world.ledger().total;
    return JSON.stringify(makeSnapshot(world));
  });
  await restore(Buffer.from(dividing));
  await page.waitForFunction(() => document.getElementById('seed').value === '69');
  await key('t');
  await page.waitForFunction(() => document.getElementById('tracking').textContent.includes('#1 '));
  await key('Space');
  await page.waitForFunction(() => document.getElementById('tracking').textContent.includes('#2 '));
  check(await pressed('follow'), 'follow continues through fission');
  await page.close();
}

async function mobile(browser) {
  for (const [width, height] of [[393,852], [320,568]]) {
    const page = await open(browser,width,height,'mobile');
    await page.tap('#open-panel');
    await page.tap('#pause');
    check(await page.evaluate(() => {
      const panel = document.getElementById('panel');
      return panel.scrollWidth <= panel.clientWidth && panel.getBoundingClientRect().right <= innerWidth;
    }), 'panel fits');
    await shot(page, 'panel-' + width);
    await page.tap('#close-panel');
    await shot(page, 'mobile-' + width);
    await page.tap('#follow');
    await page.waitForSelector('#tracking');
    check(await page.isVisible('#tracking'), 'touch follow');
    await page.tap('#zoom-in');
    await page.tap('#follow');
    check(await page.isHidden('#tracking'), 'touch release');
    await page.touchscreen.tap(width / 2, height / 2);
    await page.waitForSelector('#tracking');
    check(await page.isVisible('#tracking'), 'tap a swimmer');
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM, headless: true});
  try {
    await desktop(browser);
    await mobile(browser);
    const fallback = await open(browser, 1050, 720, '8bit');
    await shot(fallback, '8bit');
    await fallback.close();
    check(errors.length === 0, errors.join('\n'));
    console.log(checks, 'offline Chromium checks passed plus snapshot rejection/restore and WebGL loss/recovery.');
  } finally { await browser.close(); }
})().catch(err => {console.error(err, errors); process.exitCode = 1;});
