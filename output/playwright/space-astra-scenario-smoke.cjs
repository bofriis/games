const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const scenarios = {
  'earth-impact': ['chicxulub', 'earth'],
  'clarke-impact': ['clarke-fragment', 'earth'],
  'swift-impact': ['swift-tuttle', 'earth'],
  'phaethon-impact': ['phaethon', 'earth'],
  'dimorphos-impact': ['dimorphos', 'earth'],
  '67p-mars-impact': ['67p', 'mars'],
  'ironfall-impact': ['ironfall', 'earth'],
  'vesta-impact': ['vesta-analogue', 'earth'],
  'theia-impact': ['theia-analogue', 'earth']
};
const selectedScenario = process.argv[2] || 'clarke-impact';
if (!scenarios[selectedScenario]) throw new Error(`Unknown scenario: ${selectedScenario}`);

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(pathToFileURL(path.resolve('space-openai-6.0-astra-ultra.html')).href);
    await page.waitForFunction(() => document.getElementById('boot').classList.contains('done'), null, { timeout: 60000 });
    await page.locator('#encounterToggle').click();
    const rows = [];
    for (const [name, [visitor, target]] of Object.entries(scenarios)) {
      await page.locator('#encounterPreset').selectOption(name);
      rows.push(await page.evaluate(({ name, visitor, target }) => ({
        name,
        ok: document.querySelector('#encounterPreset').value === name &&
          document.querySelector('#encounterVisitor').value === visitor &&
          document.querySelector('#encounterTarget').value === target &&
          document.querySelector('#encounterPassage').value === 'impact' &&
          document.querySelector('#encounterHorizon').value === '1' &&
          document.querySelector('#encounterScenarioNote').textContent.length > 50
      }), { name, visitor, target }));
    }
    await page.screenshot({ path: 'output/playwright/space-astra-new-scenarios-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'output/playwright/space-astra-new-scenarios-mobile.png' });
    const mobile = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('#encounterPreset').selectOption(selectedScenario);
    await page.locator('#encounterImpactRun').click();
    await page.waitForFunction(() => Boolean(solAtlasDiagnostics().nbody.impact?.snapshot), null, { timeout: 120000 });
    await page.screenshot({ path: `output/playwright/space-astra-${selectedScenario}-contact.png` });
    const contact = await page.evaluate(() => {
      const state = solAtlasDiagnostics().nbody;
      return {
        preset: document.querySelector('#encounterPreset').value,
        visitor: document.querySelector('#encounterVisitor').value,
        collision: state.collision?.ids,
        energyJ: state.impact.model.energy.centreOfMassJ,
        mode: state.impact.model.animation.mode,
        bodyCount: state.impact.bodyCount,
        surfaceVisible: !document.querySelector('#impactSurface').hidden,
        error: state.impact.error
      };
    });
    const pass = rows.every(row => row.ok) && mobile.scrollWidth <= mobile.viewportWidth &&
      contact.preset === selectedScenario && contact.visitor === scenarios[selectedScenario][0] &&
      contact.collision?.includes(scenarios[selectedScenario][1]) && contact.collision?.includes('visitor') &&
      contact.energyJ > 0 && contact.bodyCount > 0 && contact.surfaceVisible && !contact.error && errors.length === 0;
    console.log(JSON.stringify({ pass, selection: `${rows.filter(row => row.ok).length}/${rows.length}`, mobile, contact, errors }, null, 2));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
