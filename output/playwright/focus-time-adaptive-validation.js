const fs = require('fs');
const crypto = require('crypto');
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const FILE = '/Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html';
const FILE_URL = `file://${FILE}`;
const BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const ARTIFACT_ROOT = '/Users/bofriis/Dropbox/workspace/games/output/playwright';
const SAMPLE_MS = 2400;

const sha256 = () => crypto.createHash('sha256').update(fs.readFileSync(FILE)).digest('hex');
const runtime = { pageErrors: [], consoleErrors: [], requestFailures: [] };

const scenarios = [
  {
    id: 'overview', focus: null, expectedRate: 87.9691 / 24, expectedFrame: 'Solar overview',
    tracks: { Mercury: 87.9691, Earth: 365.256, Mars: 686.98, Jupiter: 4332.59, Saturn: 10759.22 }
  },
  {
    id: 'mars', focus: 'mars', expectedRate: 0.31891 / 24, expectedFrame: 'Mars frame',
    tracks: { Phobos: 0.31891, Deimos: 1.26244 }
  },
  {
    id: 'earth', focus: 'earth', expectedRate: (92.7 / 1440) / 24, expectedFrame: 'Earth frame',
    tracks: { Moon: 27.3217, ISS: 92.7 / 1440, Hubble: 95 / 1440, 'GPS reference': 0.4986, 'GEO reference': 0.99727 }
  },
  {
    id: 'jupiter', focus: 'jupiter', expectedRate: 0.41354 / 24, expectedFrame: 'Jupiter frame',
    tracks: { Io: 1.76914, Europa: 3.55118, Ganymede: 7.15455, Callisto: 16.689 }
  },
  {
    id: 'saturn', focus: 'saturn', expectedRate: 0.44401 / 24, expectedFrame: 'Saturn frame',
    tracks: { Mimas: 0.94242, Enceladus: 1.37022, Tethys: 1.8878, Dione: 2.73692, Rhea: 4.51821, Titan: 15.9454, Iapetus: 79.3215 }
  }
];

function regressionSlope(samples) {
  const meanT = samples.reduce((sum, sample) => sum + sample.elapsedMs / 1000, 0) / samples.length;
  const meanDay = samples.reduce((sum, sample) => sum + sample.day, 0) / samples.length;
  let covariance = 0;
  let variance = 0;
  for (const sample of samples) {
    const t = sample.elapsedMs / 1000 - meanT;
    covariance += t * (sample.day - meanDay);
    variance += t * t;
  }
  return covariance / variance;
}

function movement(samples, name) {
  const points = samples.map(sample => sample.labels[name]).filter(point => point?.visible && Number.isFinite(point.x) && Number.isFinite(point.y));
  let path = 0;
  let maxJump = 0;
  let changed = 0;
  for (let index = 1; index < points.length; index++) {
    const step = Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
    path += step;
    maxJump = Math.max(maxJump, step);
    if (step > 0.5) changed++;
  }
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  return {
    visibleSamples: points.length,
    changedSamples: changed,
    pathPxPerSecond: Number((path / (SAMPLE_MS / 1000)).toFixed(2)),
    max40msJumpPx: Number(maxJump.toFixed(2)),
    xSpanPx: xs.length ? Number((Math.max(...xs) - Math.min(...xs)).toFixed(2)) : 0,
    ySpanPx: ys.length ? Number((Math.max(...ys) - Math.min(...ys)).toFixed(2)) : 0
  };
}

async function boot(page) {
  await page.goto(FILE_URL, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 10000 });
  await page.locator('#timeRange').evaluate(input => { input.step = 'any'; });
  await page.waitForTimeout(250);
}

async function pauseAndZero(page) {
  const play = page.locator('#playButton');
  if ((await play.getAttribute('aria-pressed')) === 'true') await play.click();
  await page.locator('#timeRange').evaluate(input => {
    input.value = '0';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function measureScenario(page, scenario) {
  await boot(page);
  await pauseAndZero(page);
  if (scenario.focus) await page.locator(`.rail-button[data-focus="${scenario.focus}"]`).click();
  else await page.locator('#overviewButton').click();
  await page.waitForTimeout(1600);

  await page.locator('.speed-button[data-pace="1"]').click();
  await page.locator('#playButton').click();
  const names = Object.keys(scenario.tracks);
  const samples = await page.evaluate(({ names, duration }) => new Promise(resolve => {
    const input = document.getElementById('timeRange');
    const labels = Object.fromEntries(names.map(name => [name, document.querySelector(`.space-label[aria-label="Select ${name}"]`)]));
    const result = [];
    const start = performance.now();
    let next = 0;
    const frame = now => {
      const elapsedMs = now - start;
      if (elapsedMs >= next) {
        const positions = {};
        for (const [name, label] of Object.entries(labels)) {
          positions[name] = label ? {
            visible: label.classList.contains('visible'),
            x: Number.parseFloat(label.style.left),
            y: Number.parseFloat(label.style.top)
          } : null;
        }
        result.push({ elapsedMs, day: Number(input.value), labels: positions });
        next += 40;
      }
      if (elapsedMs < duration) requestAnimationFrame(frame);
      else resolve(result);
    };
    requestAnimationFrame(frame);
  }), { names, duration: SAMPLE_MS });

  const state = await page.evaluate(() => ({
    status: document.getElementById('timeStatus').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    pace: [...document.querySelectorAll('.speed-button')].find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.pace,
    date: document.getElementById('dateOutput').textContent,
    day: Number(document.getElementById('timeRange').value)
  }));
  await page.locator('#playButton').click();

  const measuredRate = regressionSlope(samples);
  const tracks = {};
  for (const [name, period] of Object.entries(scenario.tracks)) {
    tracks[name] = {
      periodDays: period,
      measuredOrbitsPerSecond: Number((measuredRate / period).toFixed(5)),
      measuredSecondsPerOrbit: Number((period / measuredRate).toFixed(2)),
      preFixOrbitsPerSecondAt30Days: Number((30 / period).toFixed(3)),
      ...movement(samples, name)
    };
  }
  return {
    scenario: scenario.id,
    expectedFrame: scenario.expectedFrame,
    expectedDaysPerSecond: Number(scenario.expectedRate.toFixed(7)),
    measuredDaysPerSecond: Number(measuredRate.toFixed(7)),
    relativeError: Number((Math.abs(measuredRate - scenario.expectedRate) / scenario.expectedRate).toFixed(4)),
    sampleSeconds: Number(((samples.at(-1).elapsedMs - samples[0].elapsedMs) / 1000).toFixed(3)),
    sliderDeltaDays: Number((samples.at(-1).day - samples[0].day).toFixed(7)),
    state,
    tracks
  };
}

async function stateSemantics(page) {
  await boot(page);
  await pauseAndZero(page);
  await page.locator('.rail-button[data-focus="mars"]').click();

  const pausedBeforePace = await page.evaluate(() => ({
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    day: Number(document.getElementById('timeRange').value),
    status: document.getElementById('timeStatus').textContent
  }));
  await page.locator('.speed-button[data-pace="0.25"]').click();
  await page.waitForTimeout(220);
  const pausedAfterPace = await page.evaluate(() => ({
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    day: Number(document.getElementById('timeRange').value),
    status: document.getElementById('timeStatus').textContent,
    slowPressed: document.querySelector('.speed-button[data-pace="0.25"]').getAttribute('aria-pressed')
  }));

  await page.locator('.rail-button[data-focus="moon"]').click();
  await page.waitForTimeout(200);
  await page.locator('#siteList .site-button', { hasText: 'Apollo 11' }).click();
  const landingBeforePace = await page.evaluate(() => ({
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    status: document.getElementById('timeStatus').textContent,
    active: document.querySelector('#siteList .site-button[aria-current="true"]')?.textContent.trim()
  }));
  await page.locator('.speed-button[data-pace="4"]').click();
  await page.waitForTimeout(220);
  const landingAfterPace = await page.evaluate(() => ({
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    status: document.getElementById('timeStatus').textContent,
    active: document.querySelector('#siteList .site-button[aria-current="true"]')?.textContent.trim(),
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));

  await page.locator('#reverseButton').click();
  await page.locator('.rail-button[data-focus="saturn"]').click();
  await page.waitForTimeout(120);
  const reverseSaturn = await page.evaluate(() => ({
    status: document.getElementById('timeStatus').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));
  await page.locator('.rail-button[data-focus="earth"]').click();
  const reverseEarth = await page.evaluate(() => ({
    status: document.getElementById('timeStatus').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));

  await page.locator('#timeRange').evaluate(input => {
    input.value = '0';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const scrub = await page.evaluate(() => ({
    day: Number(document.getElementById('timeRange').value),
    date: document.getElementById('dateOutput').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    status: document.getElementById('timeStatus').textContent,
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));

  await page.locator('#todayButton').click();
  const todayPaused = await page.evaluate(() => ({
    date: document.getElementById('dateOutput').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    status: document.getElementById('timeStatus').textContent
  }));
  await page.locator('#playButton').click();
  await page.locator('#todayButton').click();
  const todayPlaying = await page.evaluate(() => ({
    date: document.getElementById('dateOutput').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    status: document.getElementById('timeStatus').textContent
  }));

  await page.locator('#playButton').click();
  await page.locator('#reverseButton').click();
  const reverseFromPaused = await page.evaluate(() => ({
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    status: document.getElementById('timeStatus').textContent
  }));
  await page.locator('#playButton').click();

  await page.selectOption('#objectSelect', 'geo-demo');
  await page.locator('#focusButton').click();
  const geoContext = await page.evaluate(() => ({
    object: document.getElementById('objectName').textContent,
    status: document.getElementById('timeStatus').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));

  await page.selectOption('#objectSelect', 'ceres');
  await page.locator('#focusButton').click();
  const asteroidContext = await page.evaluate(() => ({
    object: document.getElementById('objectName').textContent,
    status: document.getElementById('timeStatus').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));

  await page.locator('#overviewButton').click();
  const overviewContext = await page.evaluate(() => ({
    status: document.getElementById('timeStatus').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    fastPressed: document.querySelector('.speed-button[data-pace="4"]').getAttribute('aria-pressed')
  }));

  return {
    pausedToPace: { before: pausedBeforePace, after: pausedAfterPace },
    landingToPace: { before: landingBeforePace, after: landingAfterPace },
    focusPreservesDirectionAndPace: { saturn: reverseSaturn, earth: reverseEarth },
    scrub,
    today: { paused: todayPaused, playing: todayPlaying },
    reverseFromPaused,
    contexts: { geo: geoContext, asteroid: asteroidContext, overview: overviewContext }
  };
}

(async () => {
  const startHash = sha256();
  const browser = await chromium.launch({
    executablePath: BRAVE,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'no-preference', offline: true });
  const page = await context.newPage();
  page.on('pageerror', error => runtime.pageErrors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') runtime.consoleErrors.push(message.text()); });
  page.on('requestfailed', request => runtime.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));

  const environment = await (async () => {
    await boot(page);
    return page.evaluate(async () => ({ userAgent: navigator.userAgent, brave: Boolean(navigator.brave) && await navigator.brave.isBrave() }));
  })();

  const rates = [];
  try {
    for (const scenario of scenarios) {
      rates.push(await measureScenario(page, scenario));
      if (scenario.id === 'mars' || scenario.id === 'saturn') {
        await page.screenshot({ path: `${ARTIFACT_ROOT}/focus-time-${scenario.id}-normal.png`, fullPage: true });
      }
    }
    const semantics = await stateSemantics(page);
    const endHash = sha256();
    const result = {
      startHash,
      endHash,
      hashStable: startHash === endHash,
      browserVersion: browser.version(),
      environment,
      sampleMs: SAMPLE_MS,
      rates,
      semantics,
      runtime
    };
    process.stdout.write(`RESULTS_JSON=${JSON.stringify(result)}\n`);
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
