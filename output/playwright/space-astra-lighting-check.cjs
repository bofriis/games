const fs = require('fs');
const assert = require('assert/strict');
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');

const htmlPath = '/Users/bofriis/Dropbox/workspace/games/space-openai-6.0-astra-ultra.html';
const shaderSource = fs.readFileSync(htmlPath, 'utf8').match(/const eclipseGLSL = `([\s\S]*?)`;/)[1];
const artifactRoot = '/Users/bofriis/Dropbox/workspace/games/output/playwright';

(async () => {
  const browser = await chromium.launch({ headless:true, args:['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport:{ width:1440, height:1000 }, reducedMotion:'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`file://${htmlPath}`);
  await page.waitForFunction(() => typeof window.solAtlasLightingDiagnostics?.snapshot === 'function');
  await page.waitForFunction(() => window.solAtlasDiagnostics().surfaceMaps.bodies.earth.state === 'ready');
  await page.waitForTimeout(350);
  const result = await page.evaluate(source => {
    const canvas = new OffscreenCanvas(1, 1), gl = canvas.getContext('webgl2');
    const compile = (type, shaderSource) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, shaderSource);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, `#version 300 es
      void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0, 1); }`));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      uniform vec3 toSun; uniform vec3 toOcc; uniform float sunRadius; uniform float occRadius;
      out vec4 result;
      ${source}
      void main() { result = vec4(vec3(solarDiscVisibility(toSun, sunRadius, toOcc, occRadius)), 1); }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const locations = Object.fromEntries(['toSun','toOcc','sunRadius','occRadius'].map(name => [name, gl.getUniformLocation(program, name)]));
    const a = Math.asin(.01), occ = (angle, distance=100) => [Math.sin(angle)*distance, 0, Math.cos(angle)*distance];
    const cases = [
      ['unobscured', occ(3*a), 1, 1],
      ['total', occ(0), 2, 0],
      ['annular', occ(0), .5, .75],
      ['partial equal discs', occ(a), 1, 1-(2*Math.PI/3-Math.sqrt(3)/2)/Math.PI],
      ['occluder behind sun', occ(0, 2000), 100, 1],
      ['occluder behind observer', [0,0,-100], 20, 1],
      ['large planet penumbral limb', occ(Math.asin(.8)), 80, .5]
    ];
    const checks = cases.map(([name, toOcc, radius, expected]) => {
      gl.uniform3fv(locations.toSun, [0,0,1000]); gl.uniform1f(locations.sunRadius, 10);
      gl.uniform3fv(locations.toOcc, toOcc); gl.uniform1f(locations.occRadius, radius);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pixel = new Uint8Array(4); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const gpu = pixel[0]/255;
      const cpu = window.solAtlasLightingDiagnostics.solarDiscVisibility([0,0,1000], 10, toOcc, radius);
      return { name, expected, gpu, cpu, pass:Math.abs(gpu-expected)<.012 && Math.abs(cpu-expected)<.002 };
    });
    return { checks, shaderGlError:gl.getError(), atlas:window.solAtlasLightingDiagnostics.snapshot() };
  }, shaderSource);
  for (const check of result.checks) {
    console.log(`${check.pass ? 'PASS' : 'FAIL'} ${check.name}: expected=${check.expected} CPU=${check.cpu} GPU=${check.gpu}`);
    assert(check.pass, check.name);
  }
  assert.equal(result.shaderGlError, 0);
  assert.equal(result.atlas.glError, 0);
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(`PASS atlas shaders and uniforms: ${Object.keys(result.atlas.bodies).length} bodies, WebGL error 0`);
  await page.screenshot({ path:`${artifactRoot}/space-astra-lighting-overview.png` });
  if (await page.locator('#playButton').getAttribute('aria-pressed') === 'true') await page.locator('#playButton').click();
  for (const [id, zoomSteps] of [['saturn',3], ['earth',10], ['moon',0]]) {
    await page.locator(`.rail-button[data-focus="${id}"]`).click();
    await page.locator('#space').focus();
    for (let step=0; step<zoomSteps; step++) await page.keyboard.press('+');
    await page.waitForTimeout(1800);
    await page.screenshot({ path:`${artifactRoot}/space-astra-lighting-${id}.png` });
    assert.equal(await page.evaluate(() => window.solAtlasLightingDiagnostics.snapshot().glError), 0);
  }
  assert.equal(errors.length, 0, errors.join('\n'));
  // NASA's 2025-09-07 total lunar eclipse: geometry should put the Moon in
  // Earth's umbra even with compressed atlas orbit spacing.
  await page.locator('#epochInput').fill('2025-09-07T18:12');
  await page.locator('#epochApply').click();
  await page.waitForTimeout(350);
  const lunarEclipse = await page.evaluate(() => window.solAtlasLightingDiagnostics.snapshot().bodies.moon);
  assert(lunarEclipse.occluderIds.includes('earth'), 'Earth selected as physical lunar occluder');
  assert(lunarEclipse.centreSunVisibility < .02, '2025 total lunar eclipse geometry');
  console.log(`PASS dated lunar eclipse: ${JSON.stringify(lunarEclipse)}`);
  await page.screenshot({ path:`${artifactRoot}/space-astra-lighting-lunar-eclipse.png` });
  console.log(JSON.stringify({ runtimeErrors:errors, lightingModel:result.atlas.model }));
  await browser.close();
})().catch(error => { console.error(error); process.exitCode=1; });
