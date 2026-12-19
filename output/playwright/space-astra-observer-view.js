// Adapted regression verification for the Astra edition; uses preinstalled Playwright.
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const target = 'file:///Users/bofriis/Dropbox/workspace/games/space-openai-6.0-astra-ultra.html';
const artifactRoot = '/Users/bofriis/Dropbox/workspace/games/output/playwright';
const checks = [];
const runtime = { consoleErrors: [], pageErrors: [], requestFailures: [] };

function check(name, pass, evidence) {
  checks.push({ name, pass: Boolean(pass), evidence });
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'} ${name}: ${JSON.stringify(evidence)}\n`);
}

function attachRuntime(page) {
  page.on('console', message => { if (message.type() === 'error') runtime.consoleErrors.push(message.text()); });
  page.on('pageerror', error => runtime.pageErrors.push(String(error)));
  page.on('requestfailed', request => runtime.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));
}

async function waitForAtlas(page) {
  await page.goto(target, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 10000 });
  await page.waitForTimeout(350);
  if ((await page.locator('#playButton').getAttribute('aria-pressed')) === 'true') await page.locator('#playButton').click();
}

async function selectMimasAndObserve(page) {
  await page.locator('#objectSelect').selectOption('mimas');
  await page.locator('#observeButton').click();
  await page.waitForTimeout(900);
}

async function labelState(page, name) {
  return page.locator(`.space-label[aria-label="Select ${name}"]`).evaluate(label => {
    const rect = label.getBoundingClientRect();
    return {
      visible: label.classList.contains('visible'),
      x: Number((rect.x + rect.width / 2).toFixed(1)),
      y: Number((rect.y + rect.height / 2).toFixed(1)),
      width: Number(rect.width.toFixed(1)),
      height: Number(rect.height.toFixed(1))
    };
  });
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader']
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  attachRuntime(page);

  try {
    await waitForAtlas(page);
    await selectMimasAndObserve(page);

    const observer = await page.evaluate(() => {
      const bar = document.getElementById('observerBar');
      const readout = document.getElementById('observerReadout');
      return {
        origin: document.getElementById('observerOrigin').textContent,
        readout: readout.textContent,
        sunAngle: Number(readout.dataset.sunAngleDeg),
        parentAngle: Number(readout.dataset.parentAngleDeg),
        barVisible: bar.classList.contains('visible') && bar.getAttribute('aria-hidden') === 'false',
        observePressed: document.getElementById('observeButton').getAttribute('aria-pressed'),
        scaleText: document.getElementById('scaleToggle').textContent,
        scalePressed: document.getElementById('scaleToggle').getAttribute('aria-pressed'),
        scaleDisabled: document.getElementById('scaleToggle').disabled,
        parentLabel: document.getElementById('lookParentButton').textContent,
        parentPressed: document.getElementById('lookParentButton').getAttribute('aria-pressed'),
        scaleKey: document.getElementById('scaleKey').innerText
      };
    });
    check(
      'Mimas observer enters a true-angle Saturn-system sky',
      observer.origin.includes('Mimas') && observer.barVisible && observer.observePressed === 'true' &&
        observer.scaleText === 'Observer scale 1:1' && observer.scalePressed === 'true' && observer.scaleDisabled &&
        observer.parentLabel === 'Face Saturn' && observer.parentPressed === 'true' &&
        observer.scaleKey.includes("Mimas's orbit") && observer.scaleKey.includes("Saturn's solar path"),
      observer
    );
    check(
      'Mimas readout reports physically plausible Sun and Saturn angular diameters',
      observer.sunAngle > 0.04 && observer.sunAngle < 0.08 && observer.parentAngle > 30 && observer.parentAngle < 45,
      { sunAngleDeg: observer.sunAngle, saturnAngleDeg: observer.parentAngle, readout: observer.readout }
    );

    const targetPicker = await page.evaluate(() => {
      const select = document.getElementById('observerTargetSelect');
      return {
        value: select.value,
        optionCount: select.options.length,
        objectCount: document.querySelectorAll('#objectSelect option').length,
        hasEarth: [...select.options].some(option => option.value === 'earth'),
        hasISS: [...select.options].some(option => option.value === 'iss'),
        excludesOrigin: ![...select.options].some(option => option.value === 'mimas')
      };
    });
    check(
      'observer target picker offers every other natural and artificial object',
      targetPicker.value === 'saturn' && targetPicker.optionCount === targetPicker.objectCount && targetPicker.hasEarth && targetPicker.hasISS && targetPicker.excludesOrigin,
      targetPicker
    );

    const saturn = await labelState(page, 'Saturn');
    const mimas = await labelState(page, 'Mimas');
    check('parent tracking centres Saturn while the observer body is not drawn over the sky', saturn.visible && Math.abs(saturn.x - 720) < 45 && !mimas.visible, { saturn, mimas });

    const eligibleLabels = await page.locator('.space-label.visible').allTextContents();
    check('focused local sky retains unocculted system context', eligibleLabels.includes('Saturn') && eligibleLabels.some(name => name !== 'Saturn'), eligibleLabels);
    await page.screenshot({ path: `${artifactRoot}/space-astra-observer-mimas-saturn.png`, fullPage: true });

    await page.locator('#lookSunButton').click();
    await page.waitForTimeout(1100);
    const sun = await labelState(page, 'Sun');
    const sunControl = await page.evaluate(() => ({
      sunPressed: document.getElementById('lookSunButton').getAttribute('aria-pressed'),
      parentPressed: document.getElementById('lookParentButton').getAttribute('aria-pressed'),
      readout: document.getElementById('observerReadout').textContent
    }));
    check('Face Sun tracks and centres the true-scale Sun from Mimas', sun.visible && Math.abs(sun.x - 720) < 70 && sunControl.sunPressed === 'true' && sunControl.parentPressed === 'false', { sun, sunControl });
    await page.screenshot({ path: `${artifactRoot}/space-astra-observer-mimas-sun.png`, fullPage: true });

    const angleBeforeZoom = await page.locator('#observerReadout').getAttribute('data-sun-angle-deg');
    await page.mouse.move(720, 450);
    await page.mouse.wheel(0, -700);
    await page.waitForTimeout(650);
    const angleAfterZoom = await page.locator('#observerReadout').getAttribute('data-sun-angle-deg');
    check('observer optical zoom preserves physical angular-size data', angleBeforeZoom === angleAfterZoom, { angleBeforeZoom, angleAfterZoom });

    await page.locator('#exitObserverButton').click();
    await page.waitForTimeout(500);
    const exit = await page.evaluate(() => ({
      barVisible: document.getElementById('observerBar').classList.contains('visible'),
      scaleDisabled: document.getElementById('scaleToggle').disabled,
      scaleText: document.getElementById('scaleToggle').textContent,
      focusPressed: document.getElementById('focusButton').getAttribute('aria-pressed'),
      observePressed: document.getElementById('observeButton').getAttribute('aria-pressed')
    }));
    check('Orbit view exits the sky camera without losing true scale', !exit.barVisible && !exit.scaleDisabled && exit.scaleText === 'True scale 1:1' && exit.focusPressed === 'true' && exit.observePressed === 'false', exit);

    await page.locator('#objectSelect').selectOption('iss');
    await page.locator('#observeButton').click();
    await page.waitForTimeout(1100);
    const issEarth = await page.evaluate(() => {
      const readout = document.getElementById('observerReadout');
      return {
        origin: document.getElementById('observerOrigin').textContent,
        target: document.getElementById('observerTargetSelect').value,
        targetId: readout.dataset.targetId,
        targetAngle: Number(readout.dataset.targetAngleDeg),
        readout: readout.textContent,
        earthShortcut: document.getElementById('lookParentButton').textContent
      };
    });
    const earthFromISS = await labelState(page, 'Earth');
    check(
      'ISS observer starts by looking at Earth with a realistic near-orbit angular size',
      issEarth.origin.includes('ISS') && issEarth.origin.includes('tracking Earth') && issEarth.target === 'earth' &&
        issEarth.targetId === 'earth' && issEarth.targetAngle > 130 && issEarth.targetAngle < 150 &&
        issEarth.readout.startsWith('Earth') && issEarth.earthShortcut === 'Face Earth' &&
        earthFromISS.visible && Math.abs(earthFromISS.x - 720) < 45,
      { issEarth, earthFromISS }
    );
    await page.screenshot({ path: `${artifactRoot}/space-astra-observer-iss-earth.png`, fullPage: true });

    await page.locator('#observerTargetSelect').selectOption('mars');
    await page.waitForTimeout(1100);
    const marsFromISS = await labelState(page, 'Mars');
    const arbitraryTarget = await page.evaluate(() => {
      const readout = document.getElementById('observerReadout');
      return {
        value: document.getElementById('observerTargetSelect').value,
        targetId: readout.dataset.targetId,
        lineOfSight: readout.dataset.lineOfSight,
        occluder: readout.dataset.occluderId,
        origin: document.getElementById('observerOrigin').textContent,
        readout: readout.textContent
      };
    });
    const arbitraryLineOfSight = arbitraryTarget.lineOfSight === 'clear'
      ? marsFromISS.visible && Math.abs(marsFromISS.x - 720) < 60
      : arbitraryTarget.lineOfSight === 'occulted' && arbitraryTarget.occluder === 'earth' && !marsFromISS.visible;
    check(
      'Look at picker retargets the ISS camera to an arbitrary object',
      arbitraryTarget.value === 'mars' && arbitraryTarget.targetId === 'mars' && arbitraryTarget.origin.includes('tracking Mars') &&
        arbitraryTarget.readout.startsWith('Mars') && arbitraryLineOfSight,
      { arbitraryTarget, marsFromISS }
    );
    await page.screenshot({ path: `${artifactRoot}/space-astra-observer-iss-mars.png`, fullPage: true });

    const lroDay = (Date.UTC(2026, 7, 27, 12) - Date.UTC(2000, 0, 1, 12)) / 86400000;
    await page.locator('#timeRange').evaluate((range, value) => {
      range.value = String(value);
      range.dispatchEvent(new Event('input', { bubbles: true }));
    }, lroDay);
    await page.locator('#objectSelect').selectOption('lro');
    await page.locator('#observeButton').click();
    await page.locator('#observerTargetSelect').selectOption('earth');
    await page.waitForTimeout(1200);
    const lroEarthLabel = await labelState(page, 'Earth');
    const lroEarth = await page.evaluate(() => {
      const bar = document.getElementById('observerBar');
      const readout = document.getElementById('observerReadout');
      return {
        origin: document.getElementById('observerOrigin').textContent,
        targetAngle: Number(readout.dataset.targetAngleDeg),
        lineOfSight: readout.dataset.lineOfSight,
        occluder: readout.dataset.occluderId,
        readout: readout.textContent,
        coordinateFrame: bar.dataset.coordinateFrame,
        originMagnitude: Number(bar.dataset.originMagnitudeUnits),
        parentSeparation: Number(bar.dataset.parentSeparationUnits)
      };
    });
    const lineOfSightConsistent = lroEarth.lineOfSight === 'clear'
      ? lroEarthLabel.visible && Math.abs(lroEarthLabel.x - 720) < 60
      : lroEarth.lineOfSight === 'occulted' && lroEarth.occluder === 'moon' && !lroEarthLabel.visible && lroEarth.readout.includes('occulted by Moon');
    check(
      'LRO-to-Earth view reports physical angle and geometric lunar occultation',
      lroEarth.origin.includes('Lunar Reconnaissance Orbiter') && lroEarth.targetAngle > 1.7 && lroEarth.targetAngle < 2.1 && lineOfSightConsistent,
      { lroEarth, lroEarthLabel }
    );
    check(
      'LRO rendering uses a Moon-local floating origin at heliocentric distance',
      lroEarth.coordinateFrame === 'floating-origin' && lroEarth.originMagnitude > 5000 &&
        lroEarth.parentSeparation > .08 && lroEarth.parentSeparation < .11 &&
        lroEarth.parentSeparation / lroEarth.originMagnitude < .00002,
      lroEarth
    );
    await page.screenshot({ path: `${artifactRoot}/space-astra-observer-lro-earth-floating-origin.png`, fullPage: true });

    await page.locator('#timeRange').evaluate((range, value) => {
      range.value = String(value);
      range.dispatchEvent(new Event('input', { bubbles: true }));
    }, lroDay - .5);
    await page.waitForTimeout(180);
    const ephemeris = await page.evaluate(() => window.solAtlasDiagnostics());
    const moonRelative = ephemeris.bodies.moon.physicalPositionKm.map((value, axis) => value - ephemeris.bodies.earth.physicalPositionKm[axis]);
    const horizonsMoon = [300590.4997168587, -6221.77418015986, 255638.3100137514];
    const moonErrorKm = Math.hypot(...moonRelative.map((value, axis) => value - horizonsMoon[axis]));
    const earthMoonMassRatio = .0121505856;
    const emb = ephemeris.bodies.earth.physicalPositionKm.map((value, axis) => value + moonRelative[axis] * earthMoonMassRatio);
    const horizonsEmb = [135154165.0719352, 3260.626884803176, 67700701.72259301];
    const embErrorKm = Math.hypot(...emb.map((value, axis) => value - horizonsEmb[axis]));
    check(
      'analytical Moon vector matches JPL Horizons DE441 at 2026-08-27 00:00 TDB',
      moonErrorKm < 1000,
      { modelKm:moonRelative.map(value => Number(value.toFixed(3))), horizonsKm:horizonsMoon, errorKm:Number(moonErrorKm.toFixed(3)) }
    );
    check(
      'JPL secular Earth-Moon barycentre remains within its published low-precision envelope',
      embErrorKm < 10000,
      { modelKm:emb.map(value => Number(value.toFixed(3))), horizonsKm:horizonsEmb, errorKm:Number(embErrorKm.toFixed(3)) }
    );
    await context.close();

    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const mobilePage = await mobileContext.newPage();
    attachRuntime(mobilePage);
    await waitForAtlas(mobilePage);
    await selectMimasAndObserve(mobilePage);
    const mobile = await mobilePage.evaluate(() => {
      const bar = document.getElementById('observerBar').getBoundingClientRect();
      const panel = document.getElementById('detailPanel').getBoundingClientRect();
      const timeline = document.querySelector('.timeline').getBoundingClientRect();
      const actions = [...document.querySelectorAll('.detail-actions .small-button:not([hidden])')].map(button => {
        const rect = button.getBoundingClientRect();
        return { text: button.textContent.trim(), left: rect.left, right: rect.right, panelLeft: panel.left, panelRight: panel.right };
      });
      return {
        viewportWidth: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        bar: { left: bar.left, right: bar.right, top: bar.top, bottom: bar.bottom },
        panel: { top: panel.top, bottom: panel.bottom },
        timeline: { top: timeline.top, bottom: timeline.bottom },
        actions,
        observerVisible: document.getElementById('observerBar').classList.contains('visible')
      };
    });
    const actionsFit = mobile.actions.every(item => item.left >= item.panelLeft - 1 && item.right <= item.panelRight + 1);
    check(
      'Mimas observer controls fit mobile without panel or timeline overlap',
      mobile.observerVisible && mobile.scrollWidth <= mobile.viewportWidth + 1 && mobile.bar.left >= 0 && mobile.bar.right <= mobile.viewportWidth &&
        mobile.bar.bottom < mobile.panel.top && mobile.panel.bottom <= mobile.timeline.top && actionsFit,
      mobile
    );
    await mobilePage.screenshot({ path: `${artifactRoot}/space-astra-observer-mimas-mobile.png`, fullPage: true });
    await mobileContext.close();

    check('observer-view run has no runtime errors', runtime.consoleErrors.length === 0 && runtime.pageErrors.length === 0 && runtime.requestFailures.length === 0, runtime);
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
