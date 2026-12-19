'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.resolve(__dirname, '../../PRIMORIA-REPITILIAN-openai-6.2sol-xhigh.html'), 'utf8');
const read = (id) => html.split('<script id="' + id + '">')[1].split('</script>')[0];
const {
  Ocean, adultMass, reserveLimit, CELL, HABITAT_FOOD_RESERVE, ARMOUR, SIGNAL_HUNT, STRIKE, MIN_MASS, WATER_DEPTH,
  fitView, rayPosition, projectPosition, makeSnapshot, readSnapshot, GRIP, MERGE, MERGED, ABSORPTION_TIME, STEP
} = new Function(read('ecology') + read('camera') + read('viewer').split('(() => {')[0]
  + '\nreturn { Ocean, adultMass, reserveLimit, CELL, HABITAT_FOOD_RESERVE, ARMOUR, SIGNAL_HUNT, STRIKE, MIN_MASS, WATER_DEPTH,'
  + ' fitView, rayPosition, projectPosition, makeSnapshot, readSnapshot, GRIP, MERGE, MERGED, ABSORPTION_TIME, STEP };')();

const clone = (world) => JSON.parse(JSON.stringify(makeSnapshot(world)));
const assertBalance = (world) => assert.ok(Math.abs(world.ledger().error) < .001, JSON.stringify(world.ledger()));

function founder(world, species, x, y, heading = 0, depth = .5) {
  const body = world.makeBody(species, x, y, depth);
  body.mass = adultMass(body.genes);
  body.energy = reserveLimit(body.mass) * .87;
  body.recent = .9;
  body.heading = body.prevHeading = heading;
  body.vx = body.vy = 0;
  world.bodies.push(body);
  return body;
}

function trackStocks(world) {
  world.account.initial = world.ledger().total;
}

function population(world) {
  const counts = [0, 0, 0, 0];
  for (const body of world.bodies) counts[body.species]++;
  return counts;
}

for (const [group, foodLevel, canGraze] of [[1, HABITAT_FOOD_RESERVE, true],
  [0, HABITAT_FOOD_RESERVE, false], [0, 1, true]]) {
  const world = new Ocean(7, false);
  const body = founder(world, group, CELL * .5, CELL * .5);
  world.habitat[0] = 1;
  world.capacity[0] = 1;
  world.nutrient[0] = foodLevel;
  trackStocks(world);
  assert.equal(world.forageValue(body.x, body.y, body) > 0, canGraze);
  world.metabolize(body);
  assert.equal(body.gut > 0, canGraze, 'Outsiders can graze only above the habitat reserve.');
  assert.equal(world.nutrient[0] < foodLevel, canGraze);
  if (group !== world.habitat[0]) assert.ok(world.nutrient[0] >= HABITAT_FOOD_RESERVE);
  assertBalance(world);
}

function frontStrike(brace, defence, aggression) {
  const world = new Ocean(7, false);
  if (defence !== undefined) world.settings.defence = defence;
  if (aggression !== undefined) world.settings.aggression = aggression;
  const target = founder(world, 2, 8, 5000, Math.PI);
  const a = founder(world, 1, 9999, 5000, 0);
  const b = founder(world, 1, 17, 5000, Math.PI);
  target.brace = brace;
  a.target = b.target = target.id;
  trackStocks(world);
  const mass = target.mass;
  world.buildIndex();
  world.strikes();
  if (aggression === 0) {
    assert.equal(world.stats.strikes, 0);
    assert.ok(!a.grip && !b.grip);
    assertBalance(world);
    return { world, loss: mass - target.mass };
  }
  assert.equal(world.stats.packStrikes, 2);
  assert.equal(world.events.filter((event) => event.kind === STRIKE).length, 2);
  assert.ok(a.gut > 0 && b.gut > 0 && a.foreign > 0);
  assert.ok(a.grip?.prey === target.id && b.grip?.prey === target.id);
  assert.equal(world.stats.packs, 1);
  assert.equal(world.events.filter((event) => event.kind === GRIP).length, 2);
  assertBalance(world);
  return { world, loss: mass - target.mass };
}

const unbraced = frontStrike(0);
const braced = frontStrike(.9);
assert.ok(braced.loss < unbraced.loss, 'Frontal bracing should reduce tissue loss.');

const lowDefence = frontStrike(.9, 0);
const highDefence = frontStrike(.9, 1);
assert.ok(highDefence.loss < lowDefence.loss, 'Defence slider must reduce tissue lost in the same frontal hit.');
assert.equal(frontStrike(.9, 1, 0).loss, 0);
highDefence.world.settings.aggression = 0;
highDefence.world.strikes();
assert.ok(highDefence.world.bodies.every((body) => body.grip === null), 'Turning aggression off should release active grips.');
assertBalance(highDefence.world);

const isolated = new Ocean(7, false);
const hunter = founder(isolated, 1, 9998, 5000);
const rival = founder(isolated, 1, 12, 5000, Math.PI);
rival.health = .48;
trackStocks(isolated);
isolated.buildIndex();
isolated.sense(hunter);
assert.equal(hunter.target, rival.id, 'At the default aggression, an isolated hunter can choose a conspecific.');
isolated.settings.aggression = 0;
isolated.sense(hunter);
assert.equal(hunter.target, 0);
isolated.settings.aggression = 1;

const outsider = founder(isolated, 2, 70, 5000);
outsider.mass = 42;
trackStocks(isolated);
isolated.buildIndex();
isolated.sense(hunter);
assert.equal(hunter.target, 0, 'Even an ineligible outsider prevents a same-species hunt within sensing range.');
outsider.mass = 5;
trackStocks(isolated);
isolated.sense(hunter);
assert.equal(hunter.target, outsider.id, 'An eligible outsider takes priority over a nearby conspecific.');
outsider.z = .96;
hunter.z = .16;
rival.z = .16;
isolated.buildIndex();
isolated.sense(hunter);
assert.equal(hunter.target, rival.id, 'An outsider outside the local depth range does not prevent the fallback.');
isolated.strikes();
assert.equal(hunter.grip?.prey, rival.id, 'Same-species contact transfers real tissue and can latch.');
assert.ok(hunter.gut > 0);
isolated.buildIndex();
isolated.sense(rival);
assert.equal(rival.threat, hunter.id, 'A victim detects an attacker from its own species.');
assert.ok(!rival.kin.includes(hunter.id));
assertBalance(isolated);

const depth = new Ocean(7, false);
const upper = founder(depth, 1, 4996, 5000, 0, .22);
const lower = founder(depth, 0, 5004, 5000, Math.PI, .78);
upper.target = lower.id;
trackStocks(depth);
depth.buildIndex();
depth.strikes();
assert.equal(depth.stats.strikes, 0, 'Coincident XY coordinates must not produce remote bites.');
assertBalance(depth);

function divide(interrupted) {
  const world = new Ocean(7, false);
  const adult = founder(world, 0, 5000, 5000);
  world.settings.inherit = true;
  adult.expression[0] = .08;
  adult.gut = .5;
  trackStocks(world);
  assert.equal(world.fissions().length, 0);
  assert.ok(adult.neck > 0);
  if (interrupted) adult.injured = adult.mass * .22;
  adult.neck = 1.65;
  const daughters = world.fissions();
  world.recycle(daughters);
  if (interrupted) {
    assert.equal(world.stats.aborts, 1);
    assert.deepEqual(world.bodies, [adult]);
  } else {
    assert.equal(world.bodies.length, 2);
    assert.equal(world.stats.fissions, 1);
    assert.ok(world.bodies.every((body) => body.parent === adult.id && body.lineage === adult.lineage
      && body.mass > MIN_MASS && body.expression[0] === adult.expression[0] * .14));
    assert.ok(world.bodies.every((body) => body.species === adult.species && body.id !== adult.id));
    assert.ok(Math.abs(world.bodies[0].mass + world.bodies[1].mass - adult.mass) < 1e-10);
  }
  assertBalance(world);
}
divide(false);
divide(true);

const scavenged = new Ocean(7, false);
const eater = founder(scavenged, 1, 5000, 5000);
const donor = founder(scavenged, 2, 5005, 5000);
trackStocks(scavenged);
donor.health = 0;
scavenged.recycle([]);
scavenged.buildIndex();
eater.carrion = donor.id;
const oldTissue = scavenged.carcasses[0].stock;
for (let i = 0; i < 13; i++) scavenged.metabolize(eater);
assert.ok(scavenged.carcasses[0].stock < oldTissue && scavenged.stats.scavenged > 0);
assert.ok(eater.donor === donor.species && eater.expression[0] > 0 && eater.genes[ARMOUR] < donor.genes[ARMOUR]);
assertBalance(scavenged);

const fusion = new Ocean(7, false);
const winner = founder(fusion, 1, 9992, 5000, 0);
const victim = founder(fusion, 0, 15, 5000, Math.PI);
victim.health = .045;
winner.target = victim.id;
winner.mass *= .85;
trackStocks(fusion);
fusion.buildIndex();
fusion.strikes();
assert.ok(victim.health < .02, 'The fixture must produce a fatal bite.');
fusion.recycle([]);
assert.equal(fusion.absorptions.length, 1);
assert.equal(fusion.carcasses.length, 0);
assert.ok(fusion.events.some((event) => event.kind === MERGE && event.target === victim.id));
const graft = fusion.absorptions[0];
assert.ok(graft.stock > 0 && graft.x === victim.x);
const openingStock = graft.stock;
const openingDistance = fusion.distance(graft, winner);
const originalBody = winner.mass;
for (let i = 0; i < 24; i++) {
  fusion.tick++;
  fusion.buildIndex();
  fusion.advanceAbsorptions();
  assertBalance(fusion);
}
assert.ok(graft.stock < openingStock && fusion.distance(graft, winner) < openingDistance);
assert.ok(winner.mass > originalBody && winner.donor === victim.species);
const failedRecipient = readSnapshot(clone(fusion));
failedRecipient.buildIndex();
const starving = failedRecipient.byId.get(winner.id);
const lostMass = starving.mass - MIN_MASS * .7;
starving.mass -= lostMass;
failedRecipient.account.dissipated += lostMass;
failedRecipient.recycle([]);
failedRecipient.advanceAbsorptions();
assert.equal(failedRecipient.absorptions.length, 0);
assertBalance(failedRecipient);
const restoredFusion = readSnapshot(clone(fusion));
for (let i = 0; i < Math.ceil(ABSORPTION_TIME / STEP); i++) {
  for (const world of [fusion, restoredFusion]) { world.tick++; world.buildIndex(); world.advanceAbsorptions(); }
}
assert.deepEqual(clone(fusion), clone(restoredFusion));
assert.equal(fusion.absorptions.length, 0);
assert.ok(fusion.events.some((event) => event.kind === MERGED));

const live = new Ocean(7);
const copy = readSnapshot(clone(live));
assert.ok(live.bodies.length > 1000 && live.stats.huntSignals > 0 && live.stats.braceSignals > 0);
assert.ok(population(live).every((count) => count / live.bodies.length >= .18 && count / live.bodies.length <= .32),
  'Expected all four species to have comparable opening populations.');
assert.ok(live.events.some((event) => event.kind === SIGNAL_HUNT));
assert.ok(live.stats.packs > 4 && live.stats.merges > 1, 'Expected visible coordinated encounters near startup.');
for (let i = 0; i < 220; i++) { live.advance(); copy.advance(); }
assert.deepEqual(clone(copy), clone(live));
const autoSave = JSON.parse(JSON.stringify(makeSnapshot(live, 900)));
const autoSaveWorld = readSnapshot(autoSave);
assert.ok(autoSaveWorld.wakes.length <= 900);
assert.deepEqual(autoSaveWorld.bodies.map((body) => [body.id, body.mass, body.energy]),
  live.bodies.map((body) => [body.id, body.mass, body.energy]));
assert.deepEqual(autoSaveWorld.settings, live.settings);
assertBalance(live);

const resetSettings = { ...live.settings, aggression: 0, defence: .91 };
const resetWorld = new Ocean(live.seed, true, resetSettings);
assert.equal(resetWorld.tick, 80);
assert.deepEqual(resetWorld.settings, resetSettings);
assert.equal(resetWorld.stats.strikes, 0, 'Reset settings must also apply during the warm-up.');
assert.deepEqual(clone(resetWorld), clone(new Ocean(live.seed, true, resetSettings)));
assertBalance(resetWorld);

const invalid = clone(live);
invalid.bodies[0].energy += 1;
assert.throws(() => readSnapshot(invalid), /food stocks/);

const pitches = [-Math.PI, -Math.PI / 2, -.8, 0, .49, Math.PI / 2, 2.64, Math.PI * 2 + .49];
for (const aspect of [.4, .58, 1.6, 2.4, 3.2]) for (const pitch of pitches) for (const yaw of [0, .6, 2.84, 5.26]) {
  const view = { pitch, yaw, depth: -47 };
  fitView(view, aspect, 2700);
  assert.ok(view.coverX <= 4100 && view.coverY <= 4100);
  for (const scale of [.13, 1, 1.74]) for (const [x, y] of [[-.5, -.5], [0, 0], [.45, .36]]) {
    const world = rayPosition(view, x, y, scale);
    const screen = projectPosition(view, world.x, world.y, world.z);
    assert.ok(Math.abs(screen.x - x) < 1e-10 && Math.abs(screen.y - y) < 1e-10
      && Math.abs(screen.scale - scale) < 1e-10);
  }
}
console.log('Passed balanced founders, protected grazing, replay, bounded autosaves, attack and defence controls, same-species fallback, pack attachment, depth, armour, scavenging, fusion and interrupted absorption, and 160 camera poses.');

if (process.argv[2]) {
  const seconds = Number(process.argv[2]);
  assert.ok(Number.isInteger(seconds) && seconds >= 1);
  const referenceSeeds = [7, 991, 20260401, 20261027];
  const seeds = process.argv.length > 3 ? process.argv.slice(3).map(Number) : referenceSeeds;
  for (const seed of seeds) {
    const world = new Ocean(seed);
    const starting = world.bodies.length;
    const startingFissions = world.stats.fissions, startingDeaths = world.stats.deaths;
    for (let i = 0; i < seconds / STEP; i++) world.advance();
    assertBalance(world);
    const counts = population(world);
    assert.equal(starting + world.stats.fissions - startingFissions - world.stats.deaths + startingDeaths,
      world.bodies.length);
    if (seconds === 1800 && referenceSeeds.includes(seed)) {
      assert.ok(counts.every((count) => count / world.bodies.length >= .08 && count / world.bodies.length <= .40),
        `Seed ${seed} should sustain four competing species after 30 minutes: ${counts}`);
      assert.ok(world.stats.strikes > 10000, `Seed ${seed} should sustain frequent combat.`);
    }
    console.log(JSON.stringify({ seed, seconds, starting, counts, fissions: world.stats.fissions,
      strikes: world.stats.strikes, packStrikes: world.stats.packStrikes, packs: world.stats.packs,
      packKills: world.stats.packKills, merges: world.stats.merges, predationDeaths: world.stats.catches,
      capSeconds: world.stats.capTicks * STEP, residual: world.ledger().error }));
  }
}
