'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const c={performance};vm.createContext(c);for(const file of ['space-astra-nbody-engine-source.js','space-astra-impact-effects-model.js','space-astra-debris-engine-source.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),c);
let checks=0;const check=(x,message)=>{assert.ok(x,message);checks++;},norm=x=>Math.hypot(...x),sub=(a,b)=>a.map((x,k)=>x-b[k]),G=6.6743e-20;
const earth={id:'earth',name:'Earth',kind:'rocky',massKg:5.9722e24,radiusKm:6371.0084,positionKm:[1.5e8,0,0],velocityKmS:[0,30,0]};
const sun={id:'sun',name:'Sun',kind:'star',massKg:1.98847e30,radiusKm:695700,positionKm:[0,0,0],velocityKmS:[0,0,0]};
function fixture(severe=false){const visitor={id:'visitor',name:'Visitor',kind:'rocky',massKg:severe?earth.massKg:2.0907e15,radiusKm:severe?earth.radiusKm:5.5,positionKm:[1.5e8+earth.radiusKm+(severe?earth.radiusKm:5.5),0,0],velocityKmS:[severe?-80:-20,30,0]};return {bodies:JSON.parse(JSON.stringify([sun,earth,visitor])),collision:{ids:['earth','visitor']},fragmentLimit:24,maxBodies:64};}
function separated(bodies){for(let i=0;i<bodies.length;i++)for(let j=0;j<i;j++)check(norm(sub(bodies[i].positionKm,bodies[j].positionKm))>bodies[i].radiusKm+bodies[j].radiusKm,'Every released body is outside all other finite surfaces');}
function budget(event){check(event.energy.ejectaKineticJ+event.energy.placementWorkJ<=event.energy.ejectaBudgetJ*(1+1e-12),'Kinetic plus release work fit coupled budget');check(event.energy.ejectaBudgetJ<=.5*event.energy.coupledJ*(1+1e-12),'Release budget at most half assumed coupled energy');check(event.energy.dissipatedJ>=0,'Collision does not create unbudgeted mechanical energy');check(Math.abs(event.bookkeeping.pairMassRelativeError)<2e-15,'Pair mass conserved');const p=event.bookkeeping;check(norm(sub(p.pairFinalMomentumKgKmS,p.pairInitialMomentumKgKmS))/Math.max(1,norm(p.pairInitialMomentumKgKmS))<2e-15,'Pair linear momentum conserved');}
for(const severe of [false,true]){
 const input=fixture(severe),original=JSON.stringify(input),w=c.createDebrisWorld(input),event=w.initialEvent;
 check(JSON.stringify(input)===original,'Caller input is not mutated');
 const first=input.bodies.find(b=>b.id===event.ids[0]),second=input.bodies.find(b=>b.id===event.ids[1]);
 check(Math.abs(norm(sub(event.surfaceContactPositionKm,first.positionKm))-first.radiusKm)<1e-6&&Math.abs(norm(sub(event.surfaceContactPositionKm,second.positionKm))-second.radiusKm)<1e-6,'Event marker is at the actual surface contact, not the pair CM');
 check(JSON.stringify(event.positionKm)===JSON.stringify(event.surfaceContactPositionKm)&&Array.isArray(event.centreOfMassPositionKm),'Surface marker and separate CM metadata are explicit');check(event.kind==='fragmentation'&&w.bodies.filter(b=>b.isFragment).length===24,'Both surface and severe impact release resolved pieces');
 check(w.bodies.length===26&&w.bodies.length<=64,'Bounded topology');check(w.bodies.every(b=>b.massKg>0&&b.radiusKm>0&&Math.abs(b.muKm3S2/(G*b.massKg)-1)<1e-14),'Every fragment is massive, finite and gravitational');
 check(w.bodies.some(b=>b.id==='sun'&&JSON.stringify(b.positionKm)===JSON.stringify(sun.positionKm)),'Noncolliding Sun preserved at resolution');
 check(severe?!w.bodies.some(b=>b.id==='earth')&&w.bodies.some(b=>b.id.startsWith('remnant-')):w.bodies.some(b=>b.id==='earth'&&b.renderAsNatural),'Natural target identity follows non-disruptive / disruptive outcome');
 check(!w.bodies.some(b=>b.id==='visitor'),'Consumed visitor mass moved into remnant and pieces');
 const fragmentMasses=w.bodies.filter(b=>b.isFragment).map(b=>b.massKg);check(Math.max(...fragmentMasses)/Math.min(...fragmentMasses)>5,'Fragment parcels span sizes instead of a ring of identical pieces');budget(event);separated(w.bodies);
 check(Math.abs(w.snapshot.bookkeeping.massRelativeError)<2e-15&&w.snapshot.bookkeeping.momentumRelativeError<2e-15,'Whole-world conservation after release');
 check(w.snapshot.bookkeeping.referenceBranch.includes('duplicate actual'),'No misleading visitor-free reference after topology change');
 check(JSON.parse(JSON.stringify(w)).bodies.length===w.bodies.length,'World serializable without cycles');
 const d=w.bodies.filter(b=>b.isFragment).map(b=>sub(b.positionKm,w.bodies.find(x=>x.isRemnant).positionKm));
 check(Math.max(...d.map(p=>Math.abs(p[1])))>1&&Math.max(...d.map(p=>Math.abs(p[2])))>1,'Head-on fallback has a genuine two-dimensional perpendicular basis');
 const before=w.bodies.map(b=>JSON.parse(JSON.stringify(b))),result=c.advanceDebrisWorld(w,{durationSeconds:10,maxWallMs:100});
 check(result.advancedSeconds>0&&result.advancedSeconds<=10&&result.segments.length===1,'One bounded positive-time solver segment');
 check(result.snapshot.bookkeeping.evaluatedAtSeconds===result.snapshot.timeSeconds&&event.postSnapshot.bookkeeping.evaluatedAtSeconds===event.timeSeconds,'Bookkeeping records its actual evaluation time for interpolated playback');
 const segment=result.segments[0],n=segment.bodies.length;
 check(segment.frameStride===12*n&&segment.bodyIds.length===n,'Topology-specific stride and IDs');
 for(let frame=0;frame<segment.frameTimes.length;frame++)for(let k=0;k<n*6;k++)check(segment.frameStates[frame*n*12+k]===segment.frameStates[frame*n*12+n*6+k],'Post-contact paired branch is exactly duplicate actual');
 check(JSON.stringify(segment.bodies)===JSON.stringify(before),'Segment metadata captures its start topology/state');
 const fragment=w.bodies.find(b=>b.isFragment),initial=before.find(b=>b.id===fragment.id),dt=result.advancedSeconds;
 check(norm(sub(fragment.positionKm,initial.positionKm.map((x,k)=>x+initial.velocityKmS[k]*dt)))>1e-4,'Fragment follows gravitational curvature, not straight visual rays');
 check(w.snapshot.bookkeeping.momentumRelativeError<1e-12,'Mutual forces preserve whole-world momentum');
}
// Independent Galilean/translation/rotation oracle for release construction.
{
 const input=fixture(true),w=c.createDebrisWorld(input),shift=[1e6,-3e6,2e6],boost=[30,-20,15];
 const altered=JSON.parse(JSON.stringify(input));for(const b of altered.bodies){b.positionKm=b.positionKm.map((x,k)=>x+shift[k]);b.velocityKmS=b.velocityKmS.map((x,k)=>x+boost[k]);}
 const other=c.createDebrisWorld(altered);check(w.bodies.length===other.bodies.length,'Boost/translation preserves event decision');
 for(let i=0;i<w.bodies.length;i++){check(w.bodies[i].massKg===other.bodies[i].massKg,'Boost preserves fragment mass');check(norm(sub(w.bodies[i].positionKm,other.bodies[i].positionKm.map((x,k)=>x-shift[k])))<1e-6,'Translation-invariant relative release positions');check(norm(sub(w.bodies[i].velocityKmS,other.bodies[i].velocityKmS.map((x,k)=>x-boost[k])))<1e-10,'Galilean-invariant release velocities');}
 const rotate=v=>[v[2],v[0],v[1]],rotated=JSON.parse(JSON.stringify(input));for(const b of rotated.bodies){b.positionKm=rotate(b.positionKm);b.velocityKmS=rotate(b.velocityKmS);}
 // A deliberately oblique contact removes the arbitrary azimuth of exactly head-on symmetry.
 input.bodies[2].velocityKmS=[-80,50,7];rotated.bodies[2].velocityKmS=rotate(input.bodies[2].velocityKmS);
 const wa=c.createDebrisWorld(input),wr=c.createDebrisWorld(rotated);check(wa.bodies.length===wr.bodies.length,'Rotation preserves release count');
 for(let i=0;i<wa.bodies.length;i++)check(norm(sub(rotate(wa.bodies[i].positionKm),wr.bodies[i].positionKm))<1e-6,'Ejecta basis rotates with impact, not world axes');
}
// Real secondary collision, then continued gravity; no scripted planet selection.
{
 const bodies=[{id:'earth',name:'Earth',kind:'rocky',massKg:398600.435507/G,radiusKm:6371.0084,positionKm:[0,0,0],velocityKmS:[0,0,0]},
 {id:'moon',name:'Moon',kind:'rocky',massKg:4902.800118/G,radiusKm:1737.4,positionKm:[384400,0,0],velocityKmS:[0,1.018,0],parentIndex:0},
 {id:'fragment',name:'Fragment',kind:'rocky',massKg:1e-6/G,radiusKm:1,positionKm:[374400,0,0],velocityKmS:[3,1.018,0],isFragment:true}];
 const w=c.createDebrisWorld({bodies,collision:null,fragmentLimit:0});let result,iterations=0;
 do{result=c.advanceDebrisWorld(w,{durationSeconds:5000-w.timeSeconds,maxWallMs:30});iterations++;}while(!result.events.length&&w.timeSeconds<5000&&iterations<50);
 check(result.events.length===1&&result.events[0].ids.includes('moon')&&result.events[0].ids.includes('fragment'),'Measured secondary impact resolves actual Moon/fragment pair');
 check(Math.abs(w.timeSeconds-2610.788751174)<1e-5,'Independent collision-time oracle');
 check(w.bodies.length===2&&w.bodies.some(b=>b.id==='moon'&&b.massKg>bodies[1].massKg),'Secondary accretion retains all incoming mass');
 check(result.segments[0].bodies.length===3&&result.events[0].postSnapshot.bodies.length===2,'Pre-contact segment and post-contact snapshot have separate topologies');
 const contactTime=w.timeSeconds,continued=c.advanceDebrisWorld(w,{durationSeconds:100,maxWallMs:30});check(continued.advancedSeconds>0&&w.timeSeconds>contactTime,'Gravity continues after secondary impact');
 check(continued.segments[0].frameStride===24,'Next segment adopts changed topology');
 const missed=JSON.parse(JSON.stringify(bodies));missed[2].positionKm[2]=6000;const mw=c.createDebrisWorld({bodies:missed,collision:null,fragmentLimit:0});
 for(let i=0;i<50&&mw.timeSeconds<5000;i++)c.advanceDebrisWorld(mw,{durationSeconds:5000-mw.timeSeconds,maxWallMs:30});check(mw.eventCount===0&&mw.bodies.length===3,'Nearby genuine miss does not manufacture secondary impact');
}
// Bound local pieces are free to fall back and resolve; a finite event loop.
{
 const w=c.createDebrisWorld(fixture(false));let iterations=0;
 while(w.timeSeconds<300&&iterations++<180)c.advanceDebrisWorld(w,{durationSeconds:300-w.timeSeconds,maxWallMs:12});
 check(w.timeSeconds>=300-1e-8,'Short surface-aftermath window advances through repeated contacts');
 check(w.eventCount>1,'At least one bound piece naturally recontacts');
 check(w.bodies.length<=26&&w.bodies.every(b=>b.massKg>0),'Reaccretion conserves active matter without tombstones');
 check(Math.abs(w.snapshot.bookkeeping.massRelativeError)<3e-15&&w.snapshot.bookkeeping.momentumRelativeError<2e-12,'Mass/momentum remain conserved after repeated secondary contacts');
}
// Body-cap fallback is conservative and does not drop pieces.
{
 const input=fixture(true);input.fragmentLimit=0;const w=c.createDebrisWorld(input);check(w.initialEvent.kind==='accretion'&&w.bodies.length===2,'No slots uses conservative coalescence');check(Math.abs(w.snapshot.bookkeeping.massRelativeError)<2e-15,'No-slot coalescence retains mass');
 const bad=fixture();bad.collision.ids=['earth','missing'];assert.throws(()=>c.createDebrisWorld(bad));checks++;
 const stars=fixture();stars.bodies[2]={...stars.bodies[2],kind:'star',radiusKm:695700,massKg:1.98847e30};stars.bodies[2].positionKm[0]=earth.positionKm[0]+earth.radiusKm+695700;const sw=c.createDebrisWorld(stars);check(sw.bodies.every(b=>!b.isFragment),'Stellar contact never emits rocky pieces');
}
// All 36 natural catalog bodies remain active when the visitor becomes debris.
{
 const input=JSON.parse(fs.readFileSync(__dirname+'/space-astra-streaming-input.json','utf8'));
 const bodies=input.bodies.map(b=>({...b,massKg:b.muKm3S2/G,kind:b.id==='sun'?'star':['jupiter','saturn','uranus','neptune'].includes(b.id)?'gas-giant':'rocky'}));
 const target=bodies.find(b=>b.id==='earth'),visitor=bodies[input.visitorIndex];
 Object.assign(visitor,{id:'visitor',kind:'rocky',massKg:2.0907e15,radiusKm:5.5,positionKm:target.positionKm.map((x,k)=>x+(k===0?target.radiusKm+5.5:0)),velocityKmS:target.velocityKmS.map((x,k)=>x+(k===0?-20:0))});
 const w=c.createDebrisWorld({bodies,collision:{ids:['earth','visitor']},fragmentLimit:24,maxBodies:64});
 check(w.bodies.length===60&&w.bodies.filter(b=>b.isFragment).length===24,'Full catalog plus resolved pieces stays within unchanged64-body solver cap');
 for(const body of bodies.filter(b=>!['earth','visitor'].includes(b.id)))check(w.bodies.some(b=>b.id===body.id&&b.massKg===body.massKg),'Every untouched natural body retains mass and identity');
 separated(w.bodies);const step=c.advanceDebrisWorld(w,{durationSeconds:1,maxWallMs:12});
 check(step.advancedSeconds>0&&step.segments[0].bodyIds.length===60,'All60 bodies advance in one live-budget call');
 check(w.bodies.some(b=>b.id==='phobos')&&w.bodies.some(b=>b.id==='moon'),'Fast moons remain in actual live gravity');
}
// Coalescence can leave one body; its inertial continuation is exact.
{
 const input=fixture();input.bodies=input.bodies.filter(b=>b.id!=='sun');input.fragmentLimit=0;
 const w=c.createDebrisWorld(input),b=JSON.parse(JSON.stringify(w.bodies[0]));check(w.bodies.length===1,'Complete isolated coalescence retains one body');
 const step=c.advanceDebrisWorld(w,{durationSeconds:123,maxWallMs:12});check(step.advancedSeconds===123&&norm(sub(w.bodies[0].positionKm,b.positionKm.map((x,k)=>x+b.velocityKmS[k]*123)))<1e-8,'Single remaining body continues inertially');
}
console.log(JSON.stringify({status:'passed',checks}));
