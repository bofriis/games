const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const seconds = Number(process.argv[2] ?? 300);
assert.ok(Number.isInteger(seconds) && seconds >= 300, 'Pass at least 300 simulated seconds.');
const source = fs.readFileSync(path.resolve(__dirname, '../../primoria.html'), 'utf8');
const read = (id) => source.split('<script id="' + id + '">')[1].split('</script>')[0];
const { Ocean, readSnapshot, makeSnapshot, delta, wrap, WATER_DEPTH, fitView, layerOffset, projectPosition } = new Function(
  read('ecology') + read('camera') + read('viewer').split('(() => {')[0]
  + '\nreturn { Ocean, readSnapshot, makeSnapshot, delta, wrap, WATER_DEPTH, fitView, layerOffset, projectPosition };'
)();
for (const aspect of [.4, .58, 1, 1.7, 3.2]) {
  for (const pitch of [0, .42, 1.02]) for (const yaw of [0, .57, 2.3, 5.4]) {
    const view = { pitch, yaw };
    fitView(view, aspect, 2700);
    assert.ok(view.coverX <= 4100 && view.coverY <= 4100);
    for (const depth of [-WATER_DEPTH * .62, 0, WATER_DEPTH * .62]) {
      for (const [x, y] of [[-.5, -.5], [0, 0], [.5, .5], [.22, -.31]]) {
        const world = layerOffset(view, x, y, depth);
        const camera = projectPosition(view, world.x, world.y, depth);
        assert.ok(camera.scale > .04);
        assert.ok(Math.abs(camera.x - x) < 1e-10 && Math.abs(camera.y - y) < 1e-10);
      }
    }
  }
}
console.log('Perspective projection and local view bounds passed for 60 aspect and orientation combinations.');
for (const seed of [7, 42, 991]) {
  const start = performance.now();
  const ocean = new Ocean(seed);
  assert.ok(ocean.bodies.length >= 890, 'Expected a denser founding population.');
  const rows = [];
  let copy;
  for (let t = 0; t <= seconds; t++) {
    if (t % 300 === 0 || t === seconds) rows.push([t, ocean.bodies.length, ocean.stats.births, ocean.stats.deaths,
      ocean.stats.catches, ocean.stats.rests, ocean.stats.wakes, Math.max(0, ...ocean.bodies.map((b) => b.generation))]);
    if (t === 12) copy = readSnapshot(JSON.parse(JSON.stringify(makeSnapshot(ocean))));
    if (t === 16) {
      const expected = makeSnapshot(ocean), actual = makeSnapshot(copy);
      delete expected.savedAt;
      delete actual.savedAt;
      assert.deepEqual(actual, expected);
    }
    if (t === seconds) break;
    for (let i = 0; i < 20; i++) {
      ocean.advance();
      if (copy && t < 16) copy.advance();
    }
  }
  console.log({
    seed, columns: 'time population births deaths predation deaths dormancies awakenings latest generation',
    rows, wallSeconds: (performance.now() - start) / 1000
  });
  assert.ok(ocean.stats.births > 100 && ocean.stats.deaths > 100 && ocean.stats.catches > 0);
  assert.ok(ocean.bodies.length > 10);
  assert.ok(ocean.stats.rests > 0 && ocean.stats.wakes > 0);
  assert.ok(ocean.bodies.some((body) => body.generation >= 3));
  readSnapshot(JSON.parse(JSON.stringify(makeSnapshot(ocean))));

}
const edge = new Ocean(7, false);
const a = edge.makeBody(9999, 5000);
const b = edge.makeBody(1, 5000);
a.z = b.z = .5;
edge.bodies.push(a, b);
edge.advance();
assert.equal(delta(b.x - a.x) < 10, true);
assert.equal(wrap(-1), 9999);
assert.ok(a.bend > 0 && b.bend > 0);

const layered = new Ocean(7, false);
const shallow = layered.makeBody(5000, 5000);
const deep = layered.makeBody(5000, 5000);
shallow.z = .12;
deep.z = .88;
layered.bodies.push(shallow, deep);
layered.advance();
assert.equal(shallow.bend + deep.bend, 0, 'Separated depths must prevent contact.');
shallow.z = .50;
deep.z = .52;
const withoutNeighbor = readSnapshot(JSON.parse(JSON.stringify(makeSnapshot(layered))));
withoutNeighbor.bodies.pop();
layered.advance();
withoutNeighbor.advance();
assert.ok(shallow.bend > 0 && deep.bend > 0);
assert.ok(shallow.z < withoutNeighbor.bodies[0].z, 'Contact should push the shallow body away in depth.');

const invalid = JSON.parse(JSON.stringify(makeSnapshot(edge)));
invalid.bodies[0].x = -2;
assert.throws(() => readSnapshot(invalid), /Invalid organism/);
console.log('Toroidal contact, vertical separation and invalid snapshot checks passed');
