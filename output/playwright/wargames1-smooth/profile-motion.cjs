const fs = require('fs'), path = require('path');
const { chromium } = require('/Users/bofriis/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = '/Users/bofriis/Library/CloudStorage/Dropbox/workspace/games';
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const reports = [];
  for (const mode of ['software', 'webgl']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      window.__costs = {};
      window.__recordCost = (name, time) => {
        const c = window.__costs[name] ||= { calls: 0, total: 0, max: 0 };
        c.calls++; c.total += time; c.max = Math.max(c.max, time);
      };
      for (const [globalName, cls, methods] of [
        ['WoprGlobe', 'Scene', ['render', 'repaint', 'buildGeometry', 'drawOverlay', 'drawSoftware', 'animate']],
        ['WoprSpaceView', 'Scene', ['render']],
        ['WoprSpace', 'World', ['tick', 'snapshot']]
      ]) {
        let ref;
        Object.defineProperty(window, globalName, { configurable: true, get: () => ref, set(value) {
          ref = value;
          for (const name of methods) {
            const original = value[cls].prototype[name];
            if (!original) continue;
            value[cls].prototype[name] = function (...args) {
              const start = performance.now();
              try { return original.apply(this, args); }
              finally { __recordCost(globalName + '.' + name, performance.now() - start); }
            };
          }
        } });
      }
      const request = requestAnimationFrame;
      window.requestAnimationFrame = callback => request(now => {
        const start = performance.now();
        try { return callback(now); }
        finally { __recordCost('RAF.' + callback.name, performance.now() - start); }
      });
    });
    await page.goto('file://' + root + '/wargames1-openai-gpt6.1-xhigh.html' + (mode === 'software' ? '?renderer=software' : ''), { timeout: 120000 });
    await page.waitForFunction(() => !!window.wopr);
    await page.locator('#map-panel').scrollIntoViewIfNeeded();
    await page.locator('[data-speed="0.08333333333333333"]').click();
    await page.evaluate(() => { __costs = {}; document.querySelector('#global-pause').click(); });
    await page.waitForTimeout(5000);
    const result = await page.evaluate(() => {
      document.querySelector('#global-pause').click();
      return { costs: __costs, state: wopr.snapshot().renderer };
    });
    reports.push({ mode, ...result });
    console.log(JSON.stringify(reports.at(-1), null, 2));
    await page.close();
  }
  fs.writeFileSync(path.join(root, 'output/playwright/wargames1-smooth/profile-motion.json'), JSON.stringify(reports, null, 2));
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
