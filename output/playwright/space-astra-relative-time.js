// Adapted regression verification for the Astra edition; uses preinstalled Playwright.
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const target = 'file:///Users/bofriis/Dropbox/workspace/games/space-openai-6.0-astra-ultra.html';
const checks = [];
const runtime = { consoleErrors: [], pageErrors: [], requestFailures: [] };

function check(name, pass, evidence) {
  checks.push({ name, pass: Boolean(pass), evidence });
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'} ${name}: ${JSON.stringify(evidence)}\n`);
}

async function waitForAtlas(page) {
  await page.goto(target, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.locator('#timeRange').evaluate(input => { input.step = 'any'; });
}

async function sampleRate(page, name, focusSelector, expectedRate, expectedFrame, pace = 1) {
  if (focusSelector) await page.locator(focusSelector).click();
  else await page.locator('#overviewButton').click();
  await page.locator(`.speed-button[data-pace="${pace}"]`).click();
  await page.waitForTimeout(180);

  const before = await page.evaluate(() => ({
    day: Number(document.getElementById('timeRange').value),
    now: performance.now(),
    status: document.getElementById('timeStatus').textContent
  }));
  await page.waitForTimeout(1250);
  const after = await page.evaluate(() => ({
    day: Number(document.getElementById('timeRange').value),
    now: performance.now(),
    status: document.getElementById('timeStatus').textContent
  }));

  const elapsedSeconds = (after.now - before.now) / 1000;
  const measuredRate = (after.day - before.day) / elapsedSeconds;
  const expected = expectedRate * pace;
  const relativeError = Math.abs(measuredRate - expected) / expected;
  const evidence = {
    expected: Number(expected.toFixed(6)),
    measured: Number(measuredRate.toFixed(6)),
    relativeError: Number(relativeError.toFixed(3)),
    status: after.status
  };
  check(`${name} uses its relative frame rate at ${pace}x pace`, relativeError < 0.22 && after.status.includes(expectedFrame), evidence);
  return measuredRate;
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader']
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', message => { if (message.type() === 'error') runtime.consoleErrors.push(message.text()); });
  page.on('pageerror', error => runtime.pageErrors.push(String(error)));
  page.on('requestfailed', request => runtime.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));

  try {
    await waitForAtlas(page);

    const controls = await page.evaluate(() => ({
      buttons: [...document.querySelectorAll('.speed-button')].map(button => ({
        label: button.textContent.trim(),
        pace: button.dataset.pace,
        pressed: button.getAttribute('aria-pressed')
      })),
      groupLabel: document.querySelector('.speed-group').getAttribute('aria-label'),
      rangeHint: document.getElementById('timeRangeHint').textContent
    }));
    check(
      'playback controls expose Slow, Normal, and Fast relative pacing',
      controls.buttons.map(item => item.label).join(',') === 'Slow,Normal,Fast' &&
        controls.buttons.find(item => item.label === 'Normal')?.pressed === 'true' &&
        controls.groupLabel.includes('Relative') && controls.rangeHint.includes('date is absolute'),
      controls
    );

    await sampleRate(page, 'Solar overview', null, 87.9691 / 24, 'Solar overview');
    await sampleRate(page, 'Sun', '.rail-button[data-focus="sun"]', 25.38 / 24, 'Sun frame');
    await sampleRate(page, 'Earth', '.rail-button[data-focus="earth"]', (92.7 / 1440) / 24, 'Earth frame');
    await sampleRate(page, 'Moon', '.rail-button[data-focus="moon"]', (92.7 / 1440) / 24, 'Moon frame');
    await page.locator('#objectSelect').selectOption('mimas');
    await sampleRate(page, 'Mimas', '#focusButton', 0.44401 / 24, 'Mimas frame');
    await sampleRate(page, 'Mars', '.rail-button[data-focus="mars"]', 0.31891 / 24, 'Mars frame');
    await sampleRate(page, 'Jupiter', '.rail-button[data-focus="jupiter"]', 0.41354 / 24, 'Jupiter frame');
    await sampleRate(page, 'Saturn', '.rail-button[data-focus="saturn"]', 0.44401 / 24, 'Saturn frame');
    await sampleRate(page, 'Mars slow', '.rail-button[data-focus="mars"]', 0.31891 / 24, 'Mars frame', 0.25);
    await sampleRate(page, 'Mars fast', '.rail-button[data-focus="mars"]', 0.31891 / 24, 'Mars frame', 4);

    const normalButton = page.locator('.speed-button[data-pace="1"]');
    await normalButton.click();
    await page.locator('#playButton').click();
    await page.locator('#timeRange').evaluate(input => {
      input.value = '0';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const scrub = await page.evaluate(() => ({
      value: document.getElementById('timeRange').value,
      status: document.getElementById('timeStatus').textContent,
      date: document.getElementById('dateOutput').textContent,
      playing: document.getElementById('playButton').getAttribute('aria-pressed')
    }));
    check('absolute timeline scrubbing remains independent of relative pacing', scrub.value === '0' && scrub.status.includes('Paused') && scrub.status.includes('Mars frame') && scrub.playing === 'false', scrub);

    await page.locator('.speed-button[data-pace="0.25"]').click();
    const pausedPace = await page.evaluate(() => ({
      playing: document.getElementById('playButton').getAttribute('aria-pressed'),
      slowPressed: document.querySelector('.speed-button[data-pace="0.25"]').getAttribute('aria-pressed'),
      status: document.getElementById('timeStatus').textContent
    }));
    check('changing relative pace preserves an explicit pause', pausedPace.playing === 'false' && pausedPace.slowPressed === 'true' && pausedPace.status.includes('Paused'), pausedPace);
    await context.close();

    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const mobilePage = await mobileContext.newPage();
    await waitForAtlas(mobilePage);
    const mobile = await mobilePage.evaluate(() => ({
      selectVisible: getComputedStyle(document.getElementById('speedSelect')).display !== 'none',
      options: [...document.getElementById('speedSelect').options].map(option => option.textContent),
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      statusRect: document.getElementById('timeStatus').getBoundingClientRect().toJSON(),
      timelineRect: document.querySelector('.timeline').getBoundingClientRect().toJSON()
    }));
    check('relative pace control fits mobile layout', mobile.selectVisible && mobile.options.join(',') === 'Slow,Normal,Fast' && mobile.scrollWidth <= mobile.viewportWidth + 1 && mobile.statusRect.bottom <= mobile.timelineRect.bottom + 1, mobile);
    await mobileContext.close();

    const reducedContext = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
    const reducedPage = await reducedContext.newPage();
    await waitForAtlas(reducedPage);
    await reducedPage.locator('.speed-button[data-pace="4"]').click();
    const reduced = await reducedPage.evaluate(() => ({
      playing: document.getElementById('playButton').getAttribute('aria-pressed'),
      fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed'),
      status: document.getElementById('timeStatus').textContent
    }));
    check('pace changes preserve reduced-motion startup pause', reduced.playing === 'false' && reduced.fastPressed === 'true' && reduced.status.includes('Paused'), reduced);
    await reducedContext.close();

    check('relative-time run has no runtime errors', runtime.consoleErrors.length === 0 && runtime.pageErrors.length === 0 && runtime.requestFailures.length === 0, runtime);
  } finally {
    await context.close();
    await browser.close();
  }

  const failed = checks.filter(item => !item.pass);
  process.stdout.write(`SUMMARY ${checks.length - failed.length}/${checks.length} checks passed\n`);
  process.exitCode = failed.length ? 1 : 0;
})().catch(error => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 2;
});
