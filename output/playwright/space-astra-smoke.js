// Adapted regression verification for the Astra edition; uses preinstalled Playwright.
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const target = 'file:///Users/bofriis/Dropbox/workspace/games/space-openai-6.0-astra-ultra.html';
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

function surfaceMapWarnings(bucket) {
  return bucket.console.filter(item => /Surface map unavailable|Could not upload .* WebGL texture/.test(item.text));
}

async function desktopPass(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  attachRuntimeCapture(page, runtime.desktop);
  await waitForAtlas(page);

  check('desktop title', (await page.title()) === 'Sol Atlas Astra — Interactive 3D Solar System', await page.title());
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

  await page.waitForFunction(() => window.solAtlasDiagnostics().surfaceMaps.readyCount >= 8, null, { timeout: 10000 });
  const surfaceCatalog = await page.evaluate(() => {
    const diagnostics = window.solAtlasDiagnostics().surfaceMaps;
    const earth = diagnostics.bodies.earth;
    const moon = diagnostics.bodies.moon;
    return {
      catalogCount: diagnostics.catalogCount,
      readyCount: diagnostics.readyCount,
      failedCount: diagnostics.failedCount,
      dynamicAtmospheres: diagnostics.dynamicAtmospheres,
      earth,
      moon,
      titan: diagnostics.bodies.titan,
      embeddedCount: Object.keys(window.SOL_SURFACE_MAP_DATA || {}).length,
      sourceText: document.getElementById('surfaceSource').innerText,
      sourceHref: document.getElementById('surfaceSourceLink').href
    };
  });
  check('surface catalog loads observation-derived maps under file URL', surfaceCatalog.catalogCount === 27 && surfaceCatalog.readyCount >= 8 && surfaceCatalog.failedCount === 0 && surfaceCatalog.embeddedCount >= 27 && surfaceCatalog.earth.state === 'ready' && surfaceCatalog.earth.width === surfaceCatalog.earth.height * 2 && surfaceCatalog.moon.state === 'ready' && surfaceCatalog.moon.width >= 1024 && surfaceCatalog.moon.delivery === 'embedded-offline' && surfaceCatalog.titan.state === 'idle' && surfaceCatalog.dynamicAtmospheres.includes('saturn'), surfaceCatalog);
  check('Earth details expose natural-colour map provenance', surfaceCatalog.sourceText.includes('Blue Marble 2002') && surfaceCatalog.sourceText.includes('NASA/GSFC') && surfaceCatalog.sourceHref.includes('science.nasa.gov/earth/earth-observatory/the-blue-marble'), { text: surfaceCatalog.sourceText, href: surfaceCatalog.sourceHref });

  await page.locator('#objectSelect').selectOption('titan');
  await page.waitForFunction(() => window.solAtlasDiagnostics().surfaceMaps.bodies.titan.state === 'ready', null, { timeout: 10000 });
  const titanMap = await page.evaluate(() => ({
    diagnostics: window.solAtlasDiagnostics().surfaceMaps.bodies.titan,
    text: document.getElementById('surfaceSource').innerText,
    href: document.getElementById('surfaceSourceLink').href
  }));
  check('major moon map lazy-loads with NASA provenance', titanMap.diagnostics.state === 'ready' && titanMap.diagnostics.width >= 1024 && titanMap.diagnostics.delivery === 'embedded-offline' && titanMap.text.includes('Cassini 938 nm global mosaic') && titanMap.href.includes('titan-mosaic-the-surface-under-the-haze'), titanMap);

  const mappedIds = await page.evaluate(() => window.solAtlasDiagnostics().surfaceMaps.ids);
  for (const id of mappedIds) {
    await page.locator('#objectSelect').selectOption(id);
    await page.waitForFunction(bodyId => window.solAtlasDiagnostics().surfaceMaps.bodies[bodyId].state === 'ready', id, { timeout: 10000 });
  }
  const mapSweep = await page.evaluate(() => {
    const maps = window.solAtlasDiagnostics().surfaceMaps;
    return {
      readyCount: maps.readyCount,
      failedCount: maps.failedCount,
      invalid: Object.entries(maps.bodies).filter(([, map]) => map.state !== 'ready' || map.width !== map.height * 2 || map.delivery !== 'embedded-offline').map(([id, map]) => ({ id, ...map }))
    };
  });
  check('all mapped planets and moons decode as 2:1 textures', mapSweep.readyCount === 27 && mapSweep.failedCount === 0 && mapSweep.invalid.length === 0, mapSweep);

  await page.locator('#objectSelect').selectOption('saturn');
  const atmosphereDisclosure = await page.evaluate(() => ({
    text: document.getElementById('surfaceSource').innerText,
    linkHidden: document.getElementById('surfaceSourceLink').hidden,
    mapped: window.solAtlasDiagnostics().surfaceMaps.ids.includes('saturn')
  }));
  check('gas giant without fixed surface stays dynamically modelled', atmosphereDisclosure.text.includes('Dynamic atmosphere model') && atmosphereDisclosure.linkHidden && !atmosphereDisclosure.mapped, atmosphereDisclosure);

  const probeCatalog = await page.evaluate(() => {
    const group = [...document.querySelectorAll('#objectSelect optgroup')].find(item => item.label.startsWith('Historic probes'));
    return {
      count: group?.querySelectorAll('option').length || 0,
      names: [...(group?.querySelectorAll('option') || [])].map(option => option.textContent),
      diagnostics: window.solAtlasDiagnostics().probeCatalog
    };
  });
  check('historic probe catalog exposes ten missions', probeCatalog.count === 10 && probeCatalog.diagnostics.count === 10 && probeCatalog.names.includes('Voyager 1') && probeCatalog.names.includes('Parker Solar Probe'), probeCatalog);

  await page.locator('#objectSelect').selectOption('new-horizons');
  await page.waitForTimeout(250);
  const probeDetails = await page.evaluate(() => ({
    name: document.getElementById('objectName').textContent,
    sectionVisible: document.getElementById('probeSection').classList.contains('visible'),
    milestoneCount: document.querySelectorAll('#probeTimeline .probe-event').length,
    source: document.getElementById('probeSource').href,
    disclosure: document.querySelector('#probeSection .probe-disclosure').textContent,
    markerVisible: document.querySelector('[aria-label="Select New Horizons"]')?.classList.contains('visible'),
    probe: window.solAtlasDiagnostics().spacecraft['new-horizons']
  }));
  check('New Horizons detail exposes route provenance and finite position', probeDetails.name === 'New Horizons' && probeDetails.sectionVisible && probeDetails.milestoneCount === 4 && probeDetails.source.includes('science.nasa.gov/mission/new-horizons') && probeDetails.disclosure.includes('not live tracking') && probeDetails.markerVisible && probeDetails.probe.trajectoryKind === 'mission-keyframes' && probeDetails.probe.physicalPositionKm.every(Number.isFinite), probeDetails);

  const plutoEncounterDay = (Date.UTC(2015, 6, 14, 12) - Date.UTC(2000, 0, 1, 12)) / 86400000;
  await page.locator('#timeRange').evaluate((slider, day) => {
    slider.value = String(day);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, plutoEncounterDay);
  await page.waitForTimeout(250);
  const plutoStage = await page.evaluate(() => {
    const diagnostics = window.solAtlasDiagnostics();
    const probe = diagnostics.spacecraft['new-horizons'];
    const pluto = diagnostics.bodies.pluto;
    return {
      stage: probe.missionStage,
      currentMilestone: document.querySelector('#probeTimeline .probe-event.current strong')?.textContent,
      separationKm: Math.hypot(...probe.physicalPositionKm.map((value, index) => value - pluto.physicalPositionKm[index]))
    };
  });
  check('mission timeline reaches New Horizons Pluto encounter', plutoStage.stage === 'Pluto system flyby' && plutoStage.currentMilestone === 'Pluto system flyby' && plutoStage.separationKm < 1, plutoStage);

  const probeSweep = await page.evaluate(() => {
    const slider = document.getElementById('timeRange');
    const dates = ['1900-01-01', '1977-09-05', '2000-01-01', '2026-01-01', '2100-01-01'];
    return dates.map(date => {
      const day = (Date.parse(`${date}T12:00:00Z`) - Date.UTC(2000, 0, 1, 12)) / 86400000;
      slider.value = String(day);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      const probes = Object.fromEntries(Object.entries(window.solAtlasDiagnostics().spacecraft)
        .filter(([, craft]) => craft.trajectoryKind === 'mission-keyframes'));
      return {
        date,
        finite: Object.values(probes).every(craft => [...craft.position, ...craft.physicalPositionKm].every(Number.isFinite)),
        stages: Object.fromEntries(Object.entries(probes).map(([id, craft]) => [id, craft.missionStage]))
      };
    });
  });
  check('all probe trajectories remain finite across timeline bounds', probeSweep.every(sample => sample.finite) && probeSweep[0].stages['voyager-1'] === 'Pre-launch' && probeSweep.at(-1).stages.cassini === 'Mission complete', probeSweep);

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
    names: await page.locator('#siteList .site-button strong').allInnerTexts(),
    surface: await page.locator('#surfaceSource').innerText(),
    map: await page.evaluate(() => window.solAtlasDiagnostics().surfaceMaps.bodies.moon)
  };
  check('focus Moon reveals LRO map and landing list', landingState.current === 'true' && landingState.name === 'Moon' && landingState.visible && landingState.total === 10 && landingState.names.includes('Apollo 11') && landingState.names.includes("Chang'e 4") && landingState.surface.includes('LRO global colour mosaic') && landingState.map.state === 'ready', landingState);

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

  const encounterCatalog = await page.evaluate(() => ({
    visitors: [...document.querySelectorAll('#encounterVisitor option')].map(option => option.textContent),
    targets: document.querySelectorAll('#encounterTarget option').length,
    sliderType: document.getElementById('encounterProgress').type,
    diagnostics: window.solAtlasDiagnostics().encounter
  }));
  check('Encounter Lab exposes rogue objects and a scrub timeline', encounterCatalog.diagnostics.catalogCount === 14 && encounterCatalog.visitors.includes('Rogue Jupiter') && encounterCatalog.visitors.includes('Rogue Sun-like star') && encounterCatalog.targets === 36 && encounterCatalog.sliderType === 'range', encounterCatalog);

  await page.locator('#encounterVisitor').selectOption('rogue-jupiter');
  await page.locator('#encounterPassage').selectOption('near');
  await page.locator('#encounterTarget').selectOption('sun');
  await page.locator('#encounterHorizon').selectOption('30');
  await page.locator('#encounterVisualScale').selectOption('auto');
  await page.locator('#encounterRun').click();
  await page.locator('#encounterProgress').evaluate(slider => {
    slider.value = '0.75';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => window.solAtlasDiagnostics().encounter.cameraMode === 'system');
  await page.waitForTimeout(1000);
  const reaction = await page.evaluate(() => {
    const diagnostics = window.solAtlasDiagnostics();
    const responses = diagnostics.encounter.gravityResponses;
    const mercury = responses.find(response => response.bodyId === 'mercury');
    return {
      cameraMode: diagnostics.encounter.cameraMode,
      progress: diagnostics.encounter.reactionProgress,
      reactionTimeDays: diagnostics.encounter.reactionTimeDays,
      visualScale: diagnostics.encounter.visualScale,
      responseModel: diagnostics.encounter.responseModel,
      responses,
      mercuryMoved: Math.hypot(...mercury.displayedRenderPosition.map((value, index) => value - diagnostics.bodies.mercury.position[index])),
      phase: document.getElementById('reactionPhase').textContent,
      moment: document.getElementById('reactionMoment').textContent,
      state: document.getElementById('encounterState').textContent,
      viewButton: document.getElementById('encounterSystemView').textContent,
      tableRows: document.querySelectorAll('#gravityTable .gravity-row').length,
      sliderDisabled: document.getElementById('encounterProgress').disabled
    };
  });
  const validTracks = reaction.responses.filter(response => response.perturbedSamples > 0);
  check('reaction view samples and animates all eight planetary outcomes', reaction.cameraMode === 'system' && reaction.progress === 0.5 && reaction.reactionTimeDays === 15 && reaction.responses.length === 8 && validTracks.length === 8 && validTracks.every(response => response.baselineSamples >= 61 && response.perturbedSamples >= 61 && Number.isFinite(response.currentShiftKm) && response.displayedRenderPosition.every(Number.isFinite)) && reaction.mercuryMoved > 1, reaction);
  check('reaction UI reports live aftermath and Sun recoil row', reaction.phase === 'Aftermath' && reaction.moment.includes('T+15 d') && reaction.state === 'Paused aftermath' && reaction.viewButton === 'Target view' && reaction.tableRows === 10 && !reaction.sliderDisabled && reaction.responseModel.includes('finite-mass scattering'), reaction);

  await page.locator('#encounterVisualScale').selectOption('100');
  const scaledReaction = await page.evaluate(() => ({
    scale: window.solAtlasDiagnostics().encounter.visualScale,
    note: document.getElementById('reactionScaleNote').textContent,
    disclosure: [...document.querySelectorAll('.encounter-disclosure')].map(node => node.textContent).join(' ')
  }));
  check('visual amplification is explicit and leaves table values physical', scaledReaction.scale === 100 && scaledReaction.note.includes('×100') && scaledReaction.disclosure.includes('table values remain physical'), scaledReaction);
  await page.locator('#encounterVisualScale').selectOption('auto');

  await page.locator('#encounterSystemView').click();
  const targetView = await page.evaluate(() => ({
    mode: window.solAtlasDiagnostics().encounter.cameraMode,
    button: document.getElementById('encounterSystemView').textContent
  }));
  await page.locator('#encounterSystemView').click();
  const restoredReactionView = await page.evaluate(() => window.solAtlasDiagnostics().encounter.cameraMode);
  check('target and reaction views can be toggled during aftermath', targetView.mode === 'target' && targetView.button === 'Reaction view' && restoredReactionView === 'system', { targetView, restoredReactionView });

  const reactionFrame = await webglStats(page);
  check('reaction view remains a nonblank WebGL frame', reactionFrame.context && reactionFrame.variedPixels > 100 && reactionFrame.lumaRange > 20 && reactionFrame.sampledColors > 5, reactionFrame);

  await page.screenshot({ path: `${artifactRoot}/space-astra-smoke-desktop.png`, fullPage: true });
  await page.waitForTimeout(100);
  check('desktop runtime has no page/console/request or map errors', runtime.desktop.pageErrors.length === 0 && runtime.desktop.console.filter(item => item.type === 'error').length === 0 && runtime.desktop.requestFailures.length === 0 && surfaceMapWarnings(runtime.desktop).length === 0, runtime.desktop);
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
      panelTimelineOverlap: Math.max(0, Math.min(panelRect.bottom, timelineRect.bottom) - Math.max(panelRect.top, timelineRect.top)),
      surface: document.getElementById('surfaceSource').innerText,
      mapState: window.solAtlasDiagnostics().surfaceMaps.bodies.moon.state
    };
  });
  check('mobile focus Moon opens mapped landing details without overflow', moonState.name === 'Moon' && moonState.panelOpen && moonState.landingVisible && moonState.landingCount === 10 && moonState.scrollWidth <= moonState.viewportWidth + 1 && moonState.panelTimelineOverlap === 0 && moonState.surface.includes('LRO global colour mosaic') && moonState.mapState === 'ready', moonState);

  await page.locator('#objectSelect').selectOption('new-horizons');
  await page.waitForTimeout(250);
  const mobileProbe = await page.evaluate(() => {
    const panel = document.getElementById('detailPanel');
    const timeline = document.querySelector('.timeline');
    const panelRect = panel.getBoundingClientRect();
    const timelineRect = timeline.getBoundingClientRect();
    return {
      name: document.getElementById('objectName').textContent,
      panelOpen: panel.classList.contains('open'),
      probeVisible: document.getElementById('probeSection').classList.contains('visible'),
      milestones: document.querySelectorAll('#probeTimeline .probe-event').length,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      panelTimelineOverlap: Math.max(0, Math.min(panelRect.bottom, timelineRect.bottom) - Math.max(panelRect.top, timelineRect.top))
    };
  });
  check('mobile probe timeline fits above transport controls', mobileProbe.name === 'New Horizons' && mobileProbe.panelOpen && mobileProbe.probeVisible && mobileProbe.milestones === 4 && mobileProbe.scrollWidth <= mobileProbe.viewportWidth + 1 && mobileProbe.panelTimelineOverlap === 0, mobileProbe);

  await page.locator('#encounterVisitor').selectOption('rogue-jupiter');
  await page.locator('#encounterPassage').selectOption('near');
  await page.locator('#encounterTarget').selectOption('sun');
  await page.locator('#encounterHorizon').selectOption('30');
  await page.locator('#encounterRun').click();
  await page.locator('#encounterProgress').evaluate(slider => {
    slider.value = '0.75';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => window.solAtlasDiagnostics().encounter.cameraMode === 'system');
  await page.locator('#encounterToggle').click();
  await page.waitForTimeout(500);
  const mobileReaction = await page.evaluate(() => {
    const panel = document.getElementById('detailPanel');
    const timeline = document.querySelector('.timeline');
    const controls = document.querySelector('.reaction-controls');
    const panelRect = panel.getBoundingClientRect();
    const timelineRect = timeline.getBoundingClientRect();
    const controlsRect = controls.getBoundingClientRect();
    const encounter = window.solAtlasDiagnostics().encounter;
    return {
      panelOpen: panel.classList.contains('open'),
      cameraMode: encounter.cameraMode,
      reactionProgress: encounter.reactionProgress,
      responseCount: encounter.gravityResponses.length,
      phase: document.getElementById('reactionPhase').textContent,
      moment: document.getElementById('reactionMoment').textContent,
      tableRows: document.querySelectorAll('#gravityTable .gravity-row').length,
      progressType: document.getElementById('encounterProgress').type,
      progressDisabled: document.getElementById('encounterProgress').disabled,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      controlsInPanel: controlsRect.left >= panelRect.left && controlsRect.right <= panelRect.right,
      panelTimelineOverlap: Math.max(0, Math.min(panelRect.bottom, timelineRect.bottom) - Math.max(panelRect.top, timelineRect.top))
    };
  });
  check('mobile reaction view exposes the scrubbed eight-planet aftermath', mobileReaction.panelOpen && mobileReaction.cameraMode === 'system' && mobileReaction.reactionProgress === 0.5 && mobileReaction.responseCount === 8 && mobileReaction.phase === 'Aftermath' && mobileReaction.moment.includes('T+15 d') && mobileReaction.tableRows === 10 && mobileReaction.progressType === 'range' && !mobileReaction.progressDisabled, mobileReaction);
  check('mobile reaction controls fit above the timeline without overflow', mobileReaction.scrollWidth <= mobileReaction.viewportWidth + 1 && mobileReaction.controlsInPanel && mobileReaction.panelTimelineOverlap === 0, mobileReaction);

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

  await page.screenshot({ path: `${artifactRoot}/space-astra-smoke-mobile.png`, fullPage: true });
  check('mobile runtime has no page/console/request or map errors', runtime.mobile.pageErrors.length === 0 && runtime.mobile.console.filter(item => item.type === 'error').length === 0 && runtime.mobile.requestFailures.length === 0 && surfaceMapWarnings(runtime.mobile).length === 0, runtime.mobile);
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
