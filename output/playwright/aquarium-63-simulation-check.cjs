'use strict';
// Run with node. The same source that draws the aquarium supplies the model.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.resolve(__dirname, '../../aquarium-openai-6.3-astra-ultra.html'), 'utf8');
const read = id => html.split('<script id="' + id + '">')[1].split('</script>')[0];
const model = new Function(['simulation','camera','garden'].map(read).join('\n') + `
  const canvas = { width: 1440, height: 900 };
  return {fish, pellets, crumbs, advance, dropFood, distance, mouth, camera, canvas, setCamera, feedPoint, project,
    get stats(){return {time, eaten, expired}}, pause(b){paused=b}, setSeed(n){seed=n}};`);
const dt = 1/60;
let consumed = 0, slowest = 0, trials=0, views=0;
function step(m) {
  const before = m.pellets.slice();
  const prior = m.stats.eaten;
  m.advance(dt);
  const removed = before.filter(p => !m.pellets.includes(p));
  assert.equal(removed.length, m.stats.eaten - prior);
  for (const pellet of removed) {
    const eater = pellet.hunter;
    assert.ok(eater && eater.bite > .99, 'food was consumed by a biting fish');
    assert.ok(m.distance(m.mouth(eater),pellet.p) <= pellet.radius + .105, 'food is within reach of the mouth');
    consumed++;
  }
  assert.ok(m.pellets.length<=40 && m.crumbs.length<=144);
  assert.equal(m.fish.reduce((n,f)=>n+f.fed,0),m.stats.eaten);
  for(const f of m.fish) {
    const [x,y,z] = f.p;
    assert.ok(Math.abs(x)<9 && Math.abs(y)<5 && Math.abs(z)<3);
    assert.ok([f.yaw,f.pitch,f.roll,f.speed,f.phase,f.bite].every(Number.isFinite));
    if(f.target) assert.ok(m.pellets.includes(f.target) && f.target.hunter===f);
  }
}
for(const [x,y,z,drops] of [[0,3.2,1.3,1],[7.5,-1,2.1,1],[-7.5,-1,.6,1],[7.5,3.5,1.9,5],[-7.5,3.5,1.9,5],[0,.1,1.3,5]]) {
  for(let trial=0; trial<16; trial++) {
    const m=model();
    m.setSeed(123 + trial * 9211);
    const start = m.fish.map(f=>f.p.slice());
    for (let k=0;k<120+trial*67;k++) m.advance(dt);
    assert.ok(m.fish.every((f,i)=>m.distance(f.p,start[i])>.01),'all swimmers move');
    m.pause(true);
    const clock=m.stats.time;
    m.advance(dt);
    assert.equal(clock,m.stats.time);
    assert.equal(m.dropFood(x,y,z),0);
    m.pause(false);
    assert.equal(m.dropFood(NaN,y,z),0);
    for(let i=0;i<drops;i++) assert.equal(m.dropFood(x,y,z),8);
    if(drops===5) assert.equal(m.dropFood(x,y,z),0);
    for(let k=0;k<24*60 && m.pellets.length;k++) step(m);
    slowest=Math.max(slowest,m.stats.time-clock);
    assert.equal(m.stats.expired,0);
    assert.equal(m.stats.eaten,drops*8);
    trials++;
  }
}
// The default feed button must place food inside the view even at full zoom or pan.
for(const [width,height] of [[1440,900],[390,844],[320,568],[844,390],[2560,1080]]) {
  for(const yaw of [-.6,0,.6]) for(const x of [-6.9,0,6.9]) for(const pitch of [-.21,.114,.273]) for(const zoom of [.83,1,1.8,2.4]) {
    const m=model();
    Object.assign(m.canvas,{width,height});
    Object.assign(m.camera,{yaw,pitch,zoom,x});
    m.setCamera();
    for(const [u,v] of [[.5,.5],[.22,.27],[.78,.74]]) {
      const hit = m.feedPoint(u,v);
      const screen = m.project(hit);
      assert.ok(Math.hypot(screen[0]-width*u,screen[1]-height*v)<.001, 'feeding ray round trip');
    }
    assert.equal(m.dropFood(...m.feedPoint(.5,.18)),8);
    for (const pellet of m.pellets) {
      const [u,v]=m.project(pellet.p);
      assert.ok(u>0 && u<width && v>0 && v<height,'offscreen pellet');
    }
    views++;
  }
}
const world = model();
let offered=0;
for (let frame=0;frame<60*90;frame++){
  if(frame<60*60 && !(frame%15)) offered+=world.dropFood(Math.sin(frame)*7,2.75,1.5);
  step(world);
}
assert.equal(world.stats.eaten,offered);
assert.equal(world.pellets.length,0);
assert.equal(world.crumbs.length,0);
console.log({trials, slowestSeconds:slowest.toFixed(2), views, stressPellets:offered, consumed});
