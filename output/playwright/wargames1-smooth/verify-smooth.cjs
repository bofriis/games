/* Targeted actual-HTML check: presentation only; no full model suite. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('/Users/bofriis/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = '/Users/bofriis/Library/CloudStorage/Dropbox/workspace/games';
const target = path.join(root, 'wargames1-openai-gpt6.1-xhigh.html');
const out = path.join(root, 'output/playwright/wargames1-smooth');
(async () => {
  const checks = [], errors = [], requests = [];
  const check = (name, ok, detail) => {
    checks.push({ name, passed: !!ok, detail });
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' ' + JSON.stringify(detail) : ''));
  };
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
  const hash = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(45000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
    // Observe the real renderer and model ticks without creating whole-model
    // snapshots in every animation frame or changing their execution order.
    await page.addInitScript(() => {
      let globe, space;
      Object.defineProperty(window, 'WoprGlobe', { configurable: true, get: () => globe, set(value) {
        globe = value;
        const render = value.Scene.prototype.render;
        value.Scene.prototype.render = function (...args) { window.__smoothScene = this; return render.apply(this, args); };
      } });
      Object.defineProperty(window, 'WoprSpace', { configurable: true, get: () => space, set(value) {
        space = value;
        const tick = value.World.prototype.tick;
        value.World.prototype.tick = function (...args) {
          const result = tick.apply(this, args);
          window.__smoothEngineTime = this.time;
          window.__smoothTicks = (window.__smoothTicks || 0) + 1;
          return result;
        };
      } });
      window.__collectMotion = duration => new Promise(resolve => {
        const samples = [], start = performance.now();
        const read = now => {
          const scene = window.__smoothScene, state = scene.snapshot(), sat = scene.geometry?.satellites?.[0];
          if (sat) samples.push({ now, time: state.satelliteTime, engineTime: window.__smoothEngineTime,
            tick: window.__smoothTicks, frames: state.frames, satelliteFrames: state.satelliteFrames,
            position: [...sat.position], asset: sat.asset });
          if (now - start >= duration) resolve(samples); else requestAnimationFrame(read);
        };
        requestAnimationFrame(read);
      });
    });
    await page.goto('file://' + target, { timeout: 120000 });
    await page.waitForFunction(() => !!window.wopr && !!window.__smoothScene);
    const initial = await page.evaluate(() => ({ state: wopr.snapshot(), scene: __smoothScene.snapshot() }));
    check('actual WebGL renderer retained', initial.scene.renderer === 'webgl', { renderer: initial.scene.renderer });
    check('satellite markers reduced to at most 60 percent original width', initial.scene.satelliteMarkerScale > 0 && initial.scene.satelliteMarkerScale <= .6,
      { satelliteMarkerScale: initial.scene.satelliteMarkerScale, originalWidthCssPx: 18, newWidthCssPx: 18 * initial.scene.satelliteMarkerScale });
    const seek = async time => {
      await page.evaluate(t => { const input = document.querySelector('#time-seek'); input.value = t; input.dispatchEvent(new Event('change', { bubbles: true })); }, time);
      await page.waitForFunction(() => !wopr.snapshot().seeking);
    };
    await page.locator('[data-speed="0.08333333333333333"]').click();
    await page.locator('#global-pause').click();
    await page.locator('#map-panel').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1100);
    const motion = await page.evaluate(() => __collectMotion(5000));
    const times = [...new Set(motion.map(s => s.time))], heavy = new Set(motion.map(s => s.frames));
    const betweenTicks = motion.slice(1).filter((s, i) => s.tick === motion[i].tick && s.time > motion[i].time + 1e-10).length;
    const backwards = motion.slice(1).filter((s, i) => s.time < motion[i].time - 1e-9).length;
    const maxLead = Math.max(...motion.map(s => s.time - s.engineTime));
    const maxGap = Math.max(...motion.slice(1).map((s, i) => s.now - motion[i].now));
    check('satellites move on intermediate animation frames between fixed model steps', betweenTicks >= 8 && times.length > heavy.size,
      { samples: motion.length, uniqueMotionTimes: times.length, heavyFrames: heavy.size, betweenTicks, maxFrameGapMs: maxGap });
    check('live interpolation stays monotonic and never predicts future model time', backwards === 0 && maxLead <= 1e-8,
      { backwards, maxLeadHours: maxLead });
    const orbitalError = await page.evaluate(samples => Math.max(...samples.flatMap(s => {
      const expected = WoprGlobe.orbitalGeometry(s.asset, s.time)?.position;
      return expected ? expected.map((x, i) => Math.abs(x - s.position[i])) : [Infinity];
    })), motion);
    check('animated positions stay on the existing analytic orbit at presentation time', orbitalError < 1e-8, { maximumCoordinateError: orbitalError });
    const pauseStart = Date.now();
    await page.locator('#global-pause').click();
    const pauseMs = Date.now() - pauseStart;
    await page.waitForTimeout(160);
    const idleA = await page.evaluate(() => ({ export: JSON.stringify(wopr.exportRun()), spatial: JSON.stringify(wopr.spatialSnapshot()), scene: __smoothScene.snapshot(), state: wopr.snapshot() }));
    await page.waitForTimeout(650);
    const idleB = await page.evaluate(() => ({ export: JSON.stringify(wopr.exportRun()), spatial: JSON.stringify(wopr.spatialSnapshot()), scene: __smoothScene.snapshot(), state: wopr.snapshot() }));
    check('pause stops both model and satellite animation immediately', idleA.export === idleB.export && idleA.spatial === idleB.spatial && idleA.scene.satelliteFrames === idleB.scene.satelliteFrames && idleA.scene.frames === idleB.scene.frames && idleB.state.paused && idleB.state.playback.debtHours === 0 && pauseMs < 3000,
      { pauseMs, frames: [idleA.scene.frames, idleB.scene.frames], satelliteFrames: [idleA.scene.satelliteFrames, idleB.scene.satelliteFrames] });
    check('paused satellite epoch equals exact committed model epoch', Math.abs(idleB.scene.satelliteTime - idleB.state.time) < 1e-9,
      { satelliteTime: idleB.scene.satelliteTime, modelTime: idleB.state.time });
    const resumeEpoch = idleB.scene.satelliteTime;
    await page.locator('#global-pause').click();
    const resumed = await page.evaluate(() => __collectMotion(1350));
    check('resume does not jump backwards from the paused position', resumed.every(s => s.time >= resumeEpoch - 1e-9) && resumed.slice(1).every((s, i) => s.time >= resumed[i].time - 1e-9),
      { pausedEpoch: resumeEpoch, firstEpoch: resumed[0]?.time, finalEpoch: resumed.at(-1)?.time });
    await page.locator('#setup-open').click();
    await page.waitForTimeout(180);
    const modalA = await page.evaluate(() => ({ export: JSON.stringify(wopr.exportRun()), spatial: JSON.stringify(wopr.spatialSnapshot()), scene: __smoothScene.snapshot() }));
    await page.waitForTimeout(500);
    const modalB = await page.evaluate(() => ({ export: JSON.stringify(wopr.exportRun()), spatial: JSON.stringify(wopr.spatialSnapshot()), scene: __smoothScene.snapshot() }));
    check('configuration modal freezes orbital motion and engine state', modalA.export === modalB.export && modalA.spatial === modalB.spatial && modalA.scene.satelliteFrames === modalB.scene.satelliteFrames,
      { satelliteFrames: [modalA.scene.satelliteFrames, modalB.scene.satelliteFrames] });
    await page.locator('[data-close="setup-dialog"]').first().click();
    await page.evaluate(() => { if (!wopr.snapshot().paused) document.querySelector('#global-pause').click(); });
    const replayTime = await page.evaluate(() => Math.floor(wopr.snapshot().time * 4) / 4);
    await seek(replayTime);
    const reference = await page.evaluate(() => JSON.stringify(wopr.exportRun()));
    await seek(0);
    const reset = await page.evaluate(() => ({ time: wopr.snapshot().time, scene: __smoothScene.snapshot() }));
    check('backward timeline seek resets satellite presentation epoch', reset.time === 0 && reset.scene.satelliteTime === 0, reset);
    await seek(replayTime);
    check('visual smoothing preserves exact seeded replay state', await page.evaluate(ref => JSON.stringify(wopr.exportRun()) === ref, reference), { replayTime });
    // The smaller visible marker retains a usable target. Click a visible marker
    // with no overlapping city target, then inspect the actual selected asset.
    await page.locator('#map-panel').scrollIntoViewIfNeeded();
    const hit = await page.evaluate(() => {
      const s = __smoothScene, r = s.overlay.getBoundingClientRect();
      const targets = s.hitTargets || [];
      const sat = targets.find(t => t.kind === 'satellite' && t.x > 40 && t.x < s.width - 40 && t.y > 120 && t.y < s.height - 100 && !targets.some(q => q.kind !== 'satellite' && Math.hypot(q.x - t.x, q.y - t.y) < 18));
      return sat && { id: sat.id, radius: sat.radius, x: sat.x + r.left, y: sat.y + r.top };
    });
    if (hit) {
      await page.mouse.click(hit.x, hit.y);
      const result = await page.evaluate(() => ({ selected: __smoothScene.snapshot().selectedAssetId, dialog: document.querySelector('#incident-dialog').open, text: document.querySelector('#incident-detail').textContent }));
      check('smaller satellites retain selectable hit targets and inspector', hit.radius >= 10 && result.selected === hit.id && result.dialog && result.text.includes(hit.id), { hit, result });
      await page.locator('[data-close="incident-dialog"]').first().click();
    } else check('smaller satellites retain selectable hit targets and inspector', false, 'No isolated visible satellite target found');
    await page.locator('#map-panel').screenshot({ path: path.join(out, 'smaller-satellites-1440.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobile = await page.evaluate(() => {
      const s = __smoothScene;
      const canvas = [...document.querySelectorAll('#map-panel canvas')].find(c => c !== s.surface && c !== s.overlay);
      const b = canvas?.getBoundingClientRect(), base = s.overlay.getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, width: b?.width, height: b?.height, baseWidth: base.width, baseHeight: base.height, pointerEvents: canvas && getComputedStyle(canvas).pointerEvents, pixels: canvas && [canvas.width, canvas.height], dpr: s.dpr };
    });
    check('satellite overlay resizes with mobile canvas and leaves controls interactive', !mobile.overflow && Math.abs(mobile.width - mobile.baseWidth) < 1 && Math.abs(mobile.height - mobile.baseHeight) < 1 && mobile.pointerEvents === 'none' && mobile.pixels[0] === Math.round(mobile.width * mobile.dpr), mobile);
    await page.locator('#map-panel').screenshot({ path: path.join(out, 'smaller-satellites-390.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('[data-speed="24"]').click();
    await page.locator('#global-pause').click();
    await page.waitForTimeout(1100);
    const highStart = Date.now();
    await page.locator('#global-pause').click();
    const highPauseMs = Date.now() - highStart;
    check('high-speed playback retains responsive pause', await page.evaluate(() => wopr.snapshot().paused) && highPauseMs < 3000, { highPauseMs });
    check('no browser exceptions or runtime network requests', errors.length === 0 && requests.length === 0, { errors, requests });
  } catch (error) {
    check('runner completed', false, String(error.stack || error));
  } finally {
    const report = { sha256: hash, browserBackend: 'ANGLE Metal / actual GPU', checkedAt: '2026-10-07', scope: 'Actual WebGL application: marker size, fractional orbital movement, pause/modal/replay, hit targets and mobile sizing.', checks, passed: checks.filter(x => x.passed).length, failed: checks.filter(x => !x.passed).length, errors, requests };
    fs.writeFileSync(path.join(out, 'smooth-checks.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.passed, failed: report.failed, sha256: hash }));
    if (report.failed) process.exitCode = 1;
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
