const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const target = 'file:///Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html';
const artifactRoot = '/Users/bofriis/Dropbox/workspace/games/output/playwright';
const checks = [];
const runtime = { desktop: { console: [], pageErrors: [], requestFailures: [] }, mobile: { console: [], pageErrors: [], requestFailures: [] } };

function check(name, pass, evidence) {
  checks.push({ name, pass: Boolean(pass), evidence });
  const symbol = pass ? 'PASS' : 'FAIL';
  process.stdout.write(`${symbol} ${name}: ${JSON.stringify(evidence)}\n`);
}

function attachRuntimeCapture(page, bucket) {
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) {
      bucket.console.push({ type: message.type(), text: message.text() });
    }
  });
  page.on('pageerror', error => bucket.pageErrors.push(String(error)));
  page.on('requestfailed', request => bucket.requestFailures.push({
    url: request.url(),
    error: request.failure()?.errorText || 'unknown'
  }));
}

async function waitForAtlas(page) {
  await page.goto(target, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 10000 });
  await page.waitForTimeout(500);
}

async function webglStats(page) {
  return page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => {
      const canvas = document.getElementById('space');
      const gl = canvas?.getContext('webgl2');
      if (!gl) {
        resolve({ context: false });
        return;
      }
      gl.finish();
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let variedPixels = 0;
      let minLuma = 255;
      let maxLuma = 0;
      const colors = new Set();
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const luma = Math.round(.2126 * r + .7152 * g + .0722 * b);
        minLuma = Math.min(minLuma, luma);
        maxLuma = Math.max(maxLuma, luma);
        if (Math.abs(r - 2) + Math.abs(g - 3) + Math.abs(b - 7) > 12) variedPixels++;
        if ((i / 4) % 97 === 0 && colors.size < 10000) colors.add(`${r},${g},${b}`);
      }
      resolve({
        context: true,
        width,
        height,
        variedPixels,
        variedRatio: Number((variedPixels / (width * height)).toFixed(6)),
        sampledColors: colors.size,
        lumaRange: maxLuma - minLuma,
        version: gl.getParameter(gl.VERSION),
        renderer: gl.getParameter(gl.RENDERER)
      });
    });
  }));
}

async function visibleLabelPositions(page) {
  return page.locator('.space-label.visible').evaluateAll(labels => Object.fromEntries(labels.map(label => {
    const rect = label.getBoundingClientRect();
    return [label.getAttribute('aria-label'), { x: rect.x, y: rect.y, width: rect.width, height: rect.height }];
  })));
}

function commonMovement(before, after) {
  let maximum = 0;
  let compared = 0;
  for (const [name, first] of Object.entries(before)) {
    const second = after[name];
    if (!second) continue;
    compared++;
    maximum = Math.max(maximum, Math.hypot(second.x - first.x, second.y - first.y));
  }
  return { compared, maximum: Number(maximum.toFixed(2)) };
}

async function desktopPass(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  attachRuntimeCapture(page, runtime.desktop);
  await waitForAtlas(page);

  check('desktop title', (await page.title()) === 'Sol Atlas — Interactive 3D Solar System', await page.title());
  const startup = await page.evaluate(() => ({
    boot: document.getElementById('boot').className,
    error: document.getElementById('errorScreen').className,
    errorVisible: document.getElementById('errorScreen').classList.contains('visible')
  }));
  check('desktop startup without fallback error', !startup.errorVisible && startup.boot.includes('done'), startup);

  const gl = await webglStats(page);
  check('desktop WebGL2 nonblank frame', gl.context && gl.variedPixels > 100 && gl.lumaRange > 20 && gl.sampledColors > 5, gl);

  const inventory = await page.evaluate(() => ({
    options: document.querySelectorAll('#objectSelect option').length,
    labels: document.querySelectorAll('.space-label').length,
    visibleLabels: document.querySelectorAll('.space-label.visible').length,
    buttons: document.querySelectorAll('button').length,
    unnamedVisibleButtons: [...document.querySelectorAll('button')].filter(button => {
      const style = getComputedStyle(button);
      const rect = button.getBoundingClientRect();
      const visible = style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      const name = button.getAttribute('aria-label') || button.textContent.trim();
      return visible && !name;
    }).length
  }));
  check('desktop object/control inventory', inventory.options >= 40 && inventory.labels === inventory.options && inventory.visibleLabels >= 8 && inventory.buttons >= 25 && inventory.unnamedVisibleButtons === 0, inventory);

  const essential = ['#scaleToggle', '#labelsToggle', '#orbitsToggle', '#infoToggle', '.rail-button[data-focus="earth"]', '.rail-button[data-focus="moon"]', '#timeRange', '#playButton', '#detailPanel'];
  const essentialVisibility = {};
  for (const selector of essential) essentialVisibility[selector] = await page.locator(selector).isVisible();
  check('desktop essential controls visible', Object.values(essentialVisibility).every(Boolean), essentialVisibility);

  const labelsToggle = page.locator('#labelsToggle');
  await labelsToggle.click();
  await page.waitForTimeout(100);
  const hiddenLabels = await page.locator('.space-label.visible').count();
  const labelsOff = await labelsToggle.getAttribute('aria-pressed');
  await labelsToggle.click();
  await page.waitForTimeout(150);
  const restoredLabels = await page.locator('.space-label.visible').count();
  check('labels toggle hides and restores labels', labelsOff === 'false' && hiddenLabels === 0 && restoredLabels >= 8, { labelsOff, hiddenLabels, restoredLabels });

  const playButton = page.locator('#playButton');
  if ((await playButton.getAttribute('aria-pressed')) === 'true') await playButton.click();
  check('time can be paused for deterministic interaction', (await playButton.getAttribute('aria-pressed')) === 'false', {
    pressed: await playButton.getAttribute('aria-pressed'),
    status: await page.locator('#timeStatus').innerText()
  });

  const earthButton = page.locator('.rail-button[data-focus="earth"]');
  await earthButton.click();
  await page.waitForTimeout(1000);
  const earthState = {
    current: await earthButton.getAttribute('aria-current'),
    name: await page.locator('#objectName').textContent(),
    focus: await page.locator('#focusButton').textContent(),
    visibleLabels: await page.locator('.space-label.visible').allTextContents()
  };
  check('focus Earth updates selection and local labels', earthState.current === 'true' && earthState.name === 'Earth' && earthState.focus === 'Focus Earth' && earthState.visibleLabels.includes('Moon'), earthState);

  const beforeDrag = await visibleLabelPositions(page);
  await page.mouse.move(940, 390);
  await page.mouse.down();
  await page.mouse.move(1015, 430, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  const afterDrag = await visibleLabelPositions(page);
  const dragMovement = commonMovement(beforeDrag, afterDrag);
  check('canvas drag rotates camera', dragMovement.compared >= 2 && dragMovement.maximum > 4, dragMovement);

  const beforeWheel = await visibleLabelPositions(page);
  await page.mouse.move(940, 390);
  await page.mouse.wheel(0, -600);
  await page.waitForTimeout(1000);
  const afterWheel = await visibleLabelPositions(page);
  const wheelMovement = commonMovement(beforeWheel, afterWheel);
  check('canvas wheel zoom changes projection', wheelMovement.compared >= 2 && wheelMovement.maximum > 1, wheelMovement);

  const timeRange = page.locator('#timeRange');
  await timeRange.focus();
  await page.keyboard.press('Home');
  await page.waitForTimeout(150);
  const timeState = {
    value: await timeRange.inputValue(),
    min: await timeRange.getAttribute('min'),
    date: await page.locator('#dateOutput').textContent(),
    status: await page.locator('#timeStatus').textContent()
  };
  check('time slider moves simulation to start date', timeState.value === timeState.min && timeState.date === '1 January 1900' && timeState.status.startsWith('Paused'), timeState);

  const scaleToggle = page.locator('#scaleToggle');
  const scaleBefore = { text: await scaleToggle.textContent(), pressed: await scaleToggle.getAttribute('aria-pressed') };
  await scaleToggle.click();
  await page.waitForTimeout(200);
  const scaleTrue = {
    text: await scaleToggle.textContent(),
    pressed: await scaleToggle.getAttribute('aria-pressed'),
    key: await page.locator('#scaleKey').innerText()
  };
  await scaleToggle.click();
  const scaleRestored = { text: await scaleToggle.textContent(), pressed: await scaleToggle.getAttribute('aria-pressed') };
  check('scale toggle enters true scale and restores explore scale', scaleBefore.pressed === 'false' && scaleTrue.pressed === 'true' && scaleTrue.text === 'True scale 1:1' && scaleTrue.key.includes('True distance scale') && scaleRestored.pressed === 'false' && scaleRestored.text === 'Explore distances', { scaleBefore, scaleTrue, scaleRestored });

  const moonButton = page.locator('.rail-button[data-focus="moon"]');
  await moonButton.click();
  await page.waitForTimeout(1000);
  const landingState = {
    current: await moonButton.getAttribute('aria-current'),
    name: await page.locator('#objectName').innerText(),
    visible: await page.locator('#landingSection').evaluate(section => section.classList.contains('visible')),
    total: await page.locator('#siteList .site-button').count(),
    names: await page.locator('#siteList .site-button strong').allInnerTexts()
  };
  check('focus Moon reveals landing list', landingState.current === 'true' && landingState.name === 'Moon' && landingState.visible && landingState.total === 10 && landingState.names.includes('Apollo 11') && landingState.names.includes("Chang'e 4"), landingState);

  await page.locator('[data-site-filter="human"]').click();
  const crewedCount = await page.locator('#siteList .site-button').count();
  await page.locator('[data-site-filter="robotic"]').click();
  const roboticCount = await page.locator('#siteList .site-button').count();
  await page.locator('[data-site-filter="all"]').click();
  check('landing filters separate crewed and robotic missions', crewedCount === 6 && roboticCount === 4, { crewedCount, roboticCount });

  const apollo11 = page.locator('#siteList .site-button', { hasText: 'Apollo 11' });
  await apollo11.click();
  await page.waitForTimeout(250);
  const siteState = {
    current: await page.locator('#siteList .site-button', { hasText: 'Apollo 11' }).getAttribute('aria-current'),
    announcement: await page.locator('#liveRegion').innerText()
  };
  check('landing site button focuses Apollo 11', siteState.current === 'true' && siteState.announcement.includes('Apollo 11'), siteState);

  await page.screenshot({ path: `${artifactRoot}/space-solar-smoke-desktop.png`, fullPage: true });
  await page.waitForTimeout(100);
  check('desktop runtime has no page/console/request errors', runtime.desktop.pageErrors.length === 0 && runtime.desktop.console.filter(item => item.type === 'error').length === 0 && runtime.desktop.requestFailures.length === 0, runtime.desktop);
  await context.close();
}

async function mobilePass(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  attachRuntimeCapture(page, runtime.mobile);
  await waitForAtlas(page);

  const startup = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    errorVisible: document.getElementById('errorScreen').classList.contains('visible'),
    bootDone: document.getElementById('boot').classList.contains('done')
  }));
  check('mobile startup and no horizontal overflow', startup.bootDone && !startup.errorVisible && startup.scrollWidth <= startup.width + 1, startup);

  const gl = await webglStats(page);
  check('mobile WebGL2 nonblank frame', gl.context && gl.variedPixels > 50 && gl.lumaRange > 20 && gl.sampledColors > 5, gl);

  const mobileSelectors = ['#scaleToggle', '.rail-button[data-focus="earth"]', '.rail-button[data-focus="moon"]', '#timeline, .timeline', '#timeRange', '#playButton'];
  const mobileVisibility = {};
  for (const selector of mobileSelectors) mobileVisibility[selector] = await page.locator(selector).first().isVisible();
  check('mobile essential controls visible', Object.values(mobileVisibility).every(Boolean), mobileVisibility);

  const earthButton = page.locator('.rail-button[data-focus="earth"]');
  await earthButton.click();
  await page.waitForTimeout(600);
  const earthState = { current: await earthButton.getAttribute('aria-current'), name: await page.locator('#objectName').innerText() };
  check('mobile focus Earth works', earthState.current === 'true' && earthState.name === 'Earth', earthState);

  const moonButton = page.locator('.rail-button[data-focus="moon"]');
  await moonButton.click();
  await page.waitForTimeout(700);
  const moonState = await page.evaluate(() => {
    const panel = document.getElementById('detailPanel');
    const timeline = document.querySelector('.timeline');
    const panelRect = panel.getBoundingClientRect();
    const timelineRect = timeline.getBoundingClientRect();
    return {
      name: document.getElementById('objectName').textContent,
      panelOpen: panel.classList.contains('open'),
      landingVisible: document.getElementById('landingSection').classList.contains('visible'),
      landingCount: document.querySelectorAll('#siteList .site-button').length,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      panelTimelineOverlap: Math.max(0, Math.min(panelRect.bottom, timelineRect.bottom) - Math.max(panelRect.top, timelineRect.top))
    };
  });
  check('mobile focus Moon opens landing details without overflow', moonState.name === 'Moon' && moonState.panelOpen && moonState.landingVisible && moonState.landingCount === 10 && moonState.scrollWidth <= moonState.viewportWidth + 1 && moonState.panelTimelineOverlap === 0, moonState);

  const bounds = await page.evaluate(() => {
    const selectors = ['#scaleToggle', '.rail-button[data-focus="earth"]', '.rail-button[data-focus="moon"]', '.timeline', '#timeRange'];
    return Object.fromEntries(selectors.map(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return [selector, {
        x: Number(rect.x.toFixed(1)), y: Number(rect.y.toFixed(1)), width: Number(rect.width.toFixed(1)), height: Number(rect.height.toFixed(1)),
        inViewport: rect.left >= -1 && rect.right <= innerWidth + 1 && rect.top >= -1 && rect.bottom <= innerHeight + 1
      }];
    }));
  });
  check('mobile key controls stay within viewport', Object.values(bounds).every(item => item.inViewport), bounds);

  await page.screenshot({ path: `${artifactRoot}/space-solar-smoke-mobile.png`, fullPage: true });
  check('mobile runtime has no page/console/request errors', runtime.mobile.pageErrors.length === 0 && runtime.mobile.console.filter(item => item.type === 'error').length === 0 && runtime.mobile.requestFailures.length === 0, runtime.mobile);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader']
  });
  try {
    await desktopPass(browser);
    await mobilePass(browser);
  } finally {
    await browser.close();
  }
  const failed = checks.filter(item => !item.pass);
  process.stdout.write(`SUMMARY ${checks.length - failed.length}/${checks.length} checks passed\n`);
  process.stdout.write(`RESULTS_JSON=${JSON.stringify({ checks, runtime, failed: failed.map(item => item.name) })}\n`);
  process.exitCode = failed.length ? 1 : 0;
})().catch(error => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 2;
});
