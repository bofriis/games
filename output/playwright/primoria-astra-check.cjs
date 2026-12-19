'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function simulation(edition, extras = '') {
  const filename = path.resolve(__dirname, `../../PRIMORIA-REPITILIAN-openai-${edition}.html`);
  const html = fs.readFileSync(filename, 'utf8');
  const read = id => html.split(`<script id="${id}">`)[1].split('</script>')[0];
  return new Function(read('ecology') + read('viewer').split('(() => {')[0]
    + `\nreturn {Ocean, makeSnapshot, readSnapshot, ${extras}};`)();
}

const { Ocean, makeSnapshot, readSnapshot, DAY_SECONDS, dayPhase, daylight, bloomAt, SIZE, STEP, CELL, FIELD, currentAt } =
  simulation('6.3astra-ultra', 'DAY_SECONDS, dayPhase, daylight, bloomAt, SIZE, STEP, CELL, FIELD, currentAt');
const copy = data => JSON.parse(JSON.stringify(data));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} vs ${b}`);
const balanced = world => assert.ok(Math.abs(world.ledger().error) < .001, JSON.stringify(world.ledger()));

// Exercise the current format on every checkout and the older export when installed.
function checkImport(source) {
  const world = new source.Ocean(7);
  world.settings.defence = .23;
  world.pulse = { x: 4451, y: 5012, time: world.time };
  for (let i = 0; i < 10; i++) world.advance();
  const snapshot = copy(source.makeSnapshot(world));
  assert.ok(snapshot.absorptions.length && snapshot.bonds.length && snapshot.wakes.length);
  const imported = readSnapshot(copy(snapshot));
  assert.deepEqual(copy(makeSnapshot(imported)), snapshot);
  return imported;
}
const imported = checkImport({ Ocean, makeSnapshot });
if (fs.existsSync(path.resolve(__dirname, '../../PRIMORIA-REPITILIAN-openai-6.2sol-xhigh.html'))) {
  checkImport(simulation('6.2sol-xhigh'));
  console.log('Passed 6.2 snapshot import.');
} else {
  console.log('Skipped 6.2 snapshot import because the optional 6.2 HTML is absent.');
}
for (let i = 0; i < 17; i++) imported.advance();
const resumed = readSnapshot(copy(makeSnapshot(imported)));
for (let i = 0; i < 25; i++) { imported.advance(); resumed.advance(); }
assert.deepEqual(copy(makeSnapshot(imported)), copy(makeSnapshot(resumed)));
balanced(resumed);

const noon = (.5 - dayPhase(0)) * DAY_SECONDS;
const midnight = noon + DAY_SECONDS / 2;
near(daylight(noon), 1);
near(daylight(midnight), 0);
for (const time of [noon, noon + DAY_SECONDS / 4, midnight, midnight + DAY_SECONDS / 4]) {
  const phaseShift = dayPhase(time + DAY_SECONDS) - dayPhase(time);
  near(phaseShift, Math.round(phaseShift)); // Midnight can round to either side of the wrap.
  near(daylight(time), daylight(time + DAY_SECONDS));
  const level = bloomAt(15, 4990, time);
  assert.ok(level >= 0 && level <= 1);
  near(level, bloomAt(15 + SIZE, 4990, time));
  near(level, bloomAt(15, 4990 - SIZE, time));
}

// Isolate local production from diffusion, variable bed capacity and grazing.
function growthAt(time) {
  const world = new Ocean(7, false);
  world.tick = Math.round(time / STEP);
  world.nutrient.fill(0);
  world.capacity.fill(1);
  world.advanceField();
  balanced(world);
  const bloom = world.nutrient.map((_, i) =>
    bloomAt((i % FIELD + .5) * CELL, (Math.floor(i / FIELD) + .5) * CELL, world.time));
  const peak = bloom.indexOf(Math.max(...bloom)), dip = bloom.indexOf(Math.min(...bloom));
  assert.ok(world.nutrient[peak] > world.nutrient[dip]);
  return world.account.regrowth;
}
assert.ok(growthAt(noon) > growthAt(midnight));

// Keep food and threats out of the comparison. Change one cue at a time.
function swim(sun, kinHeading, coordination = true) {
  const world = new Ocean(7, false);
  world.settings.aggression = 0;
  world.settings.coordination = coordination;
  world.nutrient.fill(0);
  const body = world.makeBody(0, 5000, 5000, .5);
  Object.assign(body, { mass: 9, energy: 5, heading: 0 });
  world.bodies.push(body);
  if (kinHeading !== undefined) {
    const neighbor = world.makeBody(0, 5060, 5000, .5);
    Object.assign(neighbor, { mass: 9, energy: 5, heading: kinHeading });
    world.bodies.push(neighbor);
  }
  world.buildIndex();
  world.sense(body);
  world.steer(body, [], sun);
  return body;
}
assert.ok(swim(daylight(noon)).vz > swim(daylight(midnight)).vz);
assert.ok(swim(1, Math.PI / 2).turn > swim(1, -Math.PI / 2).turn);
near(swim(1, Math.PI / 2, false).turn, swim(1, -Math.PI / 2, false).turn);

// At zero reserves a sleeper still crosses the seam with the local water.
const rest = new Ocean(7, false);
const sleeper = rest.makeBody(2, SIZE - .01, .01, .4);
Object.assign(sleeper, { mass: 20, energy: 0, rest: STEP });
rest.bodies.push(sleeper);
rest.account.initial = rest.ledger().total;
const flow = [0, 0];
currentAt(sleeper.x, sleeper.y, sleeper.z, STEP, flow);
rest.advance();
near(sleeper.vx, flow[0] * .67);
near(sleeper.vy, flow[1] * .67);
assert.ok(sleeper.x < 1 && sleeper.y > SIZE - 1);
assert.equal(rest.stats.movement, 0);
balanced(rest);

// The current crosses both seams here. Released food must follow the carcass.
const drift = new Ocean(7, false);
const donor = drift.makeBody(0, SIZE - .01, .01, .4);
donor.mass = 9;
donor.health = 0;
drift.bodies.push(donor);
drift.account.initial = drift.ledger().total;
drift.recycle([]);
const [remains] = drift.carcasses;
assert.ok(remains.x >= 0 && remains.x < 1 && remains.y < SIZE && remains.y > SIZE - 1);
assert.ok(remains.z > donor.z && remains.stock < donor.mass);
assert.ok(drift.waste[(FIELD - 1) * FIELD] > 0);
balanced(drift);
for (let i = 0; i < 23 / STEP; i++) drift.advance();
assert.equal(drift.carcasses.length, 0);
balanced(drift);
console.log('Passed 6.3 snapshot import, deterministic replay, solar cycle, local bloom, migration, schooling, passive drift and drifting carrion.');
