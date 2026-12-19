/* Independent physical fixtures; no UI-injected collisions. */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const names=['space-astra-nbody-engine-source.js','space-astra-impact-effects-model.js','space-astra-debris-engine-source.js'];
const sources=names.map(n=>fs.readFileSync(path.join(__dirname,n),'utf8'));
const api=new Function(sources.join('\n')+';return {createDebrisWorld,advanceDebrisWorld,debrisSnapshot,debrisInvariants};')();
const G=6.67430e-20,cases=[];let assertions=0;
function check(v,message){assertions++;assert.ok(v,message);}
function eq(a,b,message){assertions++;assert.deepStrictEqual(a,b,message);}
function near(a,b,abs=1e-8,rel=1e-12){check(Math.abs(a-b)<=Math.max(abs,rel*Math.max(Math.abs(a),Math.abs(b))),`${a} != ${b}`);}
function test(name,fn){try{fn();cases.push({name,passed:true});console.log('PASS',name);}catch(error){cases.push({name,passed:false,error:error.stack});console.error('FAIL',name,error.message);}}
function body(id,mu,r,p,v,parentId=null){return {id,name:id,kind:'rocky',massKg:mu/G,muKm3S2:mu,radiusKm:r,positionKm:p,velocityKmS:v,parentId,renderAsNatural:id!=='fragment',isFragment:id==='fragment'};}
function moonFixture(z=0){return [body('earth',398600.435507,6371.0084,[0,0,0],[0,0,0]),body('moon',4902.800118,1737.4,[384400,0,0],[0,1.018,0],'earth'),body('fragment',1e-6,1,[374400,0,z],[3,1.018,0],'earth')];}
function finish(world,through,budget=12){let calls=0,events=[],segments=[];while(world.timeSeconds<through-1e-9){const r=api.advanceDebrisWorld(world,{durationSeconds:through-world.timeSeconds,maxWallMs:budget});check(r.advancedSeconds>0||r.events.length>0,'solver cannot stall');events.push(...r.events);segments.push(...r.segments);if(++calls>500)throw Error('bounded fixture exceeded500 slices');}return {events,segments};}
function invariantsAtBirth(world){const b=world.snapshot.bookkeeping;near(b.massRelativeError,0,2e-15);near(b.momentumRelativeError,0,2e-14);const angularError=Math.hypot(...b.angularMomentumKgKm2S.map((v,k)=>v-b.initialAngularMomentumKgKm2S[k]));check(angularError/Math.max(1,Math.hypot(...b.initialAngularMomentumKgKm2S))<2e-12,'total angular momentum including spin ledger');}
let hit=null,miss=null;
test('real Moon-fragment trajectory contacts, compacts, and remaining planets continue',()=>{
  const world=api.createDebrisWorld({bodies:moonFixture(),fragmentLimit:0});
  const r=api.advanceDebrisWorld(world,{durationSeconds:5000,maxWallMs:1000});
  eq(r.events.length,1);eq(r.events[0].ids,['moon','fragment']);near(r.events[0].timeSeconds,2610.7887511742188,1e-5);
  eq(r.segments[0].bodyIds,['earth','moon','fragment']);eq(r.segments[0].frameStride,36);
  eq(r.snapshot.bodies.map(b=>b.id),['earth','moon']);eq(r.snapshot.bodies.find(b=>b.id==='moon').sourceIds,['moon','fragment']);
  const before=structuredClone(r.snapshot);const next=finish(world,5000);
  eq(next.events.length,0);eq(world.bodies.length,2);eq(next.segments[0].bodyIds,['earth','moon']);eq(next.segments[0].frameStride,24);
  check(Math.hypot(...world.bodies[0].positionKm.map((x,k)=>x-before.bodies[0].positionKm[k]))>0,'Earth must continue');
  check(Math.hypot(...world.bodies[1].positionKm.map((x,k)=>x-before.bodies[1].positionKm[k]))>1000,'Moon remnant must continue');
  near(world.snapshot.bookkeeping.massRelativeError,0,2e-15);hit={event:r.events[0],final:world.snapshot};
});
test('physical near miss creates no event or fragments',()=>{
  const world=api.createDebrisWorld({bodies:moonFixture(6000)}),r=finish(world,5000);
  eq(r.events.length,0);eq(world.eventCount,0);eq(world.bodies.map(b=>b.id),['earth','moon','fragment']);miss={timeSeconds:world.timeSeconds,bodyCount:world.bodies.length};
});
test('actual contact and continuation are stable across12/16ms slice budgets',()=>{
  const a=api.createDebrisWorld({bodies:moonFixture(),fragmentLimit:0}),b=api.createDebrisWorld({bodies:moonFixture(),fragmentLimit:0});
  const ar=finish(a,5000,12),br=finish(b,5000,16);eq(ar.events.map(e=>e.ids),br.events.map(e=>e.ids));near(ar.events[0].timeSeconds,br.events[0].timeSeconds,1e-5);
  for(let i=0;i<a.bodies.length;i++)for(let k=0;k<3;k++){near(a.bodies[i].positionKm[k],b.bodies[i].positionKm[k],.001);near(a.bodies[i].velocityKmS[k],b.bodies[i].velocityKmS[k],1e-8);}
});
function disruptionSeed(shift=[0,0,0],boost=[0,0,0]){
  const bodies=[body('earth',398600.435507,6371.0084,[0,0,0],[0,0,0]),body('visitor',398600.435507,6371.0084,[12742.0168,0,0],[-80,3,0]),body('moon',4902.800118,1737.4,[384400,0,0],[0,1.018,0],'earth')];
  bodies.forEach(b=>{b.positionKm=b.positionKm.map((x,k)=>x+shift[k]);b.velocityKmS=b.velocityKmS.map((x,k)=>x+boost[k]);});
  return {bodies,collision:{ids:['earth','visitor']},fragmentLimit:24,maxBodies:64};
}
test('genuine touching disruption releases massive, nonoverlapping gravitational pieces',()=>{
  const world=api.createDebrisWorld(disruptionSeed()),e=world.initialEvent;
  eq(e.kind,'fragmentation');check(e.fragmentIds.length>0);check(e.fragmentIds.length<=24);check(world.bodies.length<=64);invariantsAtBirth(world);
  check(e.energy.ejectaKineticJ+e.energy.placementWorkJ<=e.energy.ejectaBudgetJ*(1+1e-12));check(e.energy.dissipatedJ>=0);
  check(world.bodies.every(b=>b.massKg>0&&b.muKm3S2>0&&b.radiusKm>0));
  for(let i=0;i<world.bodies.length;i++)for(let j=0;j<i;j++){const a=world.bodies[i],b=world.bodies[j];check(Math.hypot(...a.positionKm.map((x,k)=>x-b.positionKm[k]))>a.radiusKm+b.radiusKm,'release must not invent overlaps');}
  eq(world.bodies.some(b=>b.id==='earth'||b.id==='visitor'),false);
  const initial=structuredClone(world.snapshot);finish(world,10);
  const piece=world.bodies.find(b=>b.isFragment),old=initial.bodies.find(b=>b.id===piece.id);
  check(Math.hypot(...piece.velocityKmS.map((x,k)=>x-old.velocityKmS[k]))>1e-7,'fragment acceleration must be integrated');
});
test('fragment birth is Galilean invariant; preserves mass, CM, P, and angular ledger',()=>{
  const shift=[1e6,-3e6,2e6],boost=[30,-20,15],a=api.createDebrisWorld(disruptionSeed()),b=api.createDebrisWorld(disruptionSeed(shift,boost));
  eq(a.bodies.map(x=>x.id),b.bodies.map(x=>x.id));eq(a.initialEvent.kind,b.initialEvent.kind);invariantsAtBirth(a);invariantsAtBirth(b);
  for(let i=0;i<a.bodies.length;i++){
    near(a.bodies[i].massKg,b.bodies[i].massKg,1,1e-12);near(a.bodies[i].radiusKm,b.bodies[i].radiusKm,1e-8);
    for(let k=0;k<3;k++){near(a.bodies[i].positionKm[k],b.bodies[i].positionKm[k]-shift[k],1e-7);near(a.bodies[i].velocityKmS[k],b.bodies[i].velocityKmS[k]-boost[k],1e-10);}
  }
  for(const key of ['centreOfMassJ','ejectaBudgetJ','ejectaKineticJ','placementWorkJ','signedPotentialChangeJ','dissipatedJ'])near(a.initialEvent.energy[key],b.initialEvent.energy[key],1,1e-10);
});
test('fictitious non-touching initial collision is rejected',()=>{
  const seed=disruptionSeed();seed.bodies[1].positionKm[0]+=1000;assertions++;assert.throws(()=>api.createDebrisWorld(seed),/not reached contact/);
});
const report={sources:Object.fromEntries(names.map((n,i)=>[n,crypto.createHash('sha256').update(sources[i]).digest('hex')])),assertions,passed:cases.filter(c=>c.passed).length,total:cases.length,cases,hit,miss};
fs.writeFileSync(path.join(__dirname,'space-astra-debris-independent-report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({assertions,passed:report.passed,total:report.total}));if(cases.some(c=>!c.passed))process.exitCode=1;
