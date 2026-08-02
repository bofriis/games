const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const FILE_URL = 'file:///Users/bofriis/Dropbox/workspace/games/space-openai-5.6-sol-ultra.html';
const BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const SAMPLE_MS = 2400;

const scenarios = [
  {
    id: 'overview',
    focus: null,
    tracks: {
      Mercury: 87.9691,
      Venus: 224.701,
      Earth: 365.256,
      Mars: 686.98,
      Jupiter: 4332.59,
      Saturn: 10759.22
    }
  },
  {
    id: 'mars',
    focus: 'mars',
    tracks: { Phobos: 0.31891, Deimos: 1.26244 }
  },
  {
    id: 'earth',
    focus: 'earth',
    tracks: {
      Moon: 27.3217,
      ISS: 92.7 / 1440,
      Hubble: 95 / 1440,
      'GPS reference': 0.4986,
      'GEO reference': 0.99727
    }
  },
  {
    id: 'jupiter',
    focus: 'jupiter',
    tracks: { Io: 1.76914, Europa: 3.55118, Ganymede: 7.15455, Callisto: 16.689 }
  },
  {
    id: 'saturn',
    focus: 'saturn',
    tracks: {
      Mimas: 0.94242,
      Enceladus: 1.37022,
      Tethys: 1.8878,
      Dione: 2.73692,
      Rhea: 4.51821,
      Titan: 15.9454,
      Iapetus: 79.3215
    }
  }
];

function regressionSlope(samples) {
  const usable = samples.filter(sample => Number.isFinite(sample.day));
  const meanTime = usable.reduce((sum, sample) => sum + sample.elapsedMs / 1000, 0) / usable.length;
  const meanDay = usable.reduce((sum, sample) => sum + sample.day, 0) / usable.length;
  let numerator = 0;
  let denominator = 0;
  for (const sample of usable) {
    const time = sample.elapsedMs / 1000 - meanTime;
    numerator += time * (sample.day - meanDay);
    denominator += time * time;
  }
  return numerator / denominator;
}

function trackMetrics(samples, name) {
  const positions = samples
    .map(sample => sample.labels[name])
    .filter(position => position?.visible && Number.isFinite(position.x) && Number.isFinite(position.y));
  let path = 0;
  let maxJump = 0;
  let changed = 0;
  for (let index = 1; index < positions.length; index++) {
    const distance = Math.hypot(positions[index].x - positions[index - 1].x, positions[index].y - positions[index - 1].y);
    path += distance;
    maxJump = Math.max(maxJump, distance);
    if (distance > 0.5) changed++;
  }
  const xs = positions.map(position => position.x);
  const ys = positions.map(position => position.y);
  return {
    visibleSamples: positions.length,
    changedSamples: changed,
    pathPx: Number(path.toFixed(1)),
    pathPxPerSecond: Number((path / (SAMPLE_MS / 1000)).toFixed(1)),
    maxSampleJumpPx: Number(maxJump.toFixed(1)),
    xSpanPx: xs.length ? Number((Math.max(...xs) - Math.min(...xs)).toFixed(1)) : 0,
    ySpanPx: ys.length ? Number((Math.max(...ys) - Math.min(...ys)).toFixed(1)) : 0
  };
}

async function sampleScenario(browser, scenario) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    offline: true
  });
  const page = await context.newPage();
  const runtime = { pageErrors: [], consoleErrors: [], failedRequests: [] };
  page.on('pageerror', error => runtime.pageErrors.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error') runtime.consoleErrors.push(message.text());
  });
  page.on('requestfailed', request => runtime.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));

  await page.goto(FILE_URL, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 10000 });
  await page.waitForTimeout(300);

  const play = page.locator('#playButton');
  if ((await play.getAttribute('aria-pressed')) === 'true') await play.click();
  const range = page.locator('#timeRange');
  await range.evaluate(element => {
    element.value = '0';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });

  if (scenario.focus) {
    await page.locator(`.rail-button[data-focus="${scenario.focus}"]`).click();
  } else {
    await page.locator('#overviewButton').click();
  }
  await page.waitForTimeout(1800);

  const focusState = await page.evaluate(focusId => ({
    current: focusId ? document.querySelector(`.rail-button[data-focus="${focusId}"]`)?.getAttribute('aria-current') : null,
    currentRail: [...document.querySelectorAll('.rail-button[aria-current="true"]')].map(button => button.dataset.focus),
    objectName: document.getElementById('objectName').textContent,
    playing: document.getElementById('playButton').getAttribute('aria-pressed'),
    range: Number(document.getElementById('timeRange').value),
    status: document.getElementById('timeStatus').textContent
  }), scenario.focus);

  await page.locator('.speed-button[data-speed="30"]').click();
  const playbackStart = await page.evaluate(() => ({
    status: document.getElementById('timeStatus').textContent,
    activeMonth: document.querySelector('.speed-button[data-speed="30"]').getAttribute('aria-pressed'),
    range: Number(document.getElementById('timeRange').value),
    date: document.getElementById('dateOutput').textContent
  }));

  const names = Object.keys(scenario.tracks);
  const samples = await page.evaluate(({ names, duration }) => new Promise(resolve => {
    const rangeElement = document.getElementById('timeRange');
    const labels = Object.fromEntries(names.map(name => [name, document.querySelector(`.space-label[aria-label="Select ${name}"]`)]));
    const records = [];
    const started = performance.now();
    let nextSample = 0;
    function frame(now) {
      const elapsedMs = now - started;
      if (elapsedMs >= nextSample) {
        const positions = {};
        for (const [name, label] of Object.entries(labels)) {
          positions[name] = label ? {
            visible: label.classList.contains('visible'),
            x: Number.parseFloat(label.style.left),
            y: Number.parseFloat(label.style.top)
          } : null;
        }
        records.push({ elapsedMs, day: Number(rangeElement.value), labels: positions });
        nextSample += 40;
      }
      if (elapsedMs < duration) requestAnimationFrame(frame);
      else resolve(records);
    }
    requestAnimationFrame(frame);
  }), { names, duration: SAMPLE_MS });

  if ((await play.getAttribute('aria-pressed')) === 'true') await play.click();
  const playbackEnd = await page.evaluate(() => ({
    range: Number(document.getElementById('timeRange').value),
    date: document.getElementById('dateOutput').textContent,
    status: document.getElementById('timeStatus').textContent
  }));

  const slope = regressionSlope(samples);
  const tracks = {};
  for (const [name, periodDays] of Object.entries(scenario.tracks)) {
    tracks[name] = {
      configuredPeriodDays: periodDays,
      derivedOrbitsPerSecond: Number((slope / periodDays).toFixed(3)),
      derivedRealMsPerOrbit: Number((periodDays / slope * 1000).toFixed(1)),
      ...trackMetrics(samples, name)
    };
  }

  const result = {
    scenario: scenario.id,
    focusState,
    playbackStart,
    playbackEnd,
    sampleCount: samples.length,
    sampleWallSeconds: Number(((samples.at(-1).elapsedMs - samples[0].elapsedMs) / 1000).toFixed(3)),
    sliderDeltaDays: Number((samples.at(-1).day - samples[0].day).toFixed(3)),
    fittedDaysPerSecond: Number(slope.toFixed(3)),
    tracks,
    runtime
  };
  await context.close();
  return result;
}

(async () => {
  const browser = await chromium.launch({
    executablePath: BRAVE,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const browserVersion = browser.version();
  const results = [];
  try {
    for (const scenario of scenarios) {
      const result = await sampleScenario(browser, scenario);
      results.push(result);
      process.stdout.write(`SCENARIO ${scenario.id} ${JSON.stringify(result)}\n`);
    }
  } finally {
    await browser.close();
  }
  process.stdout.write(`RESULTS_JSON=${JSON.stringify({ browserVersion, sampleMs: SAMPLE_MS, results })}\n`);
})().catch(error => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
