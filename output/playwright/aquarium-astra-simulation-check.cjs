'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const input=process.argv[2]||path.resolve(__dirname,'../../aquarium-openai-6-astra-ultra.html');
let source=fs.readFileSync(input,'utf8');
const html=source;
let geometryReport=null;
if(input.endsWith('.html')) {
  const geometryBox={};
  const geometrySource=html.slice(html.indexOf('function createAquariumSimulation()'),html.indexOf('function createWebGLRenderer('));
  vm.runInNewContext(geometrySource+'\nthis.makeFish=makeFish;this.makeScene=makeScene;this.Geometry=Geometry;',geometryBox);
  const ellipsoids=[], originalEllipsoid=geometryBox.Geometry.prototype.ellipsoid;
  geometryBox.Geometry.prototype.ellipsoid=function(center,radii,tint,...args){
    const start=this.data.length;
    originalEllipsoid.call(this,center,radii,tint,...args);
    ellipsoids.push({center,radii,args,mesh:this,start,end:this.data.length});
  };
  const scene=geometryBox.makeScene();
  const bounds=(data,fish)=>{
    const result=[[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]];
    for(let i=0;i<data.length;i+=12){
      for(let k=0;k<12;k++)assert(Number.isFinite(data[i+k]),'nonfinite geometry');
      const amplitude=fish?[0,.007,.16*Math.max(0,-data[i]+.05)**2]:[.13*Math.abs(data[i+9]),0,.06*Math.abs(data[i+9])];
      for(let j=0;j<3;j++){result[j][0]=Math.min(result[j][0],data[i+j]-amplitude[j]);result[j][1]=Math.max(result[j][1],data[i+j]+amplitude[j]);}
    }
    return result;
  };
  const fishBounds=[0,1,2].map(species=>{
    const data=geometryBox.makeFish(species).data, extent=bounds(data,true);
    assert(extent[0][0]>=-1&&extent[0][1]<=.62,'animated fish x bound');
    assert(extent[1][0]>=-.45&&extent[1][1]<=.45,'animated fish y bound');
    assert(extent[2][0]>=-.33&&extent[2][1]<=.33,'animated fish z bound');
    return {species,vertices:data.length/12,bounds:extent};
  });
  const plants=bounds(scene.plants.data,false);
  assert(plants[0][0]>=-6&&plants[0][1]<=6,'plant/coral x bound');
  assert(plants[1][0]>=0&&plants[1][1]<=6,'plant/coral y bound');
  assert(plants[2][0]>=-2.6&&plants[2][1]<=2.6,'plant/coral z bound');
  const rockMeshes=ellipsoids.filter(e=>e.mesh===scene.decor&&e.args[0]===17&&e.args[1]===12);
  assert.equal(rockMeshes.length,3);
  const rockEnvelopeMax=rockMeshes.map((e,i)=>{
    const r=scene.rockRecords[i];let max=0;
    for(let j=e.start;j<e.end;j+=12)max=Math.max(max,((scene.decor.data[j]-r.x)/r.rx)**2+((scene.decor.data[j+1]-r.y)/r.ry)**2+((scene.decor.data[j+2]-r.z)/r.rz)**2);
    assert(max<1,'drawn rock escapes collision envelope');return max;
  });
  geometryReport={fishBounds,plantBoundsIncludingSway:plants,rockEnvelopeMax,coralSegments:scene.coralRecords.length};
}

if(input.endsWith('.html')){source=source.slice(source.indexOf('function createAquariumSimulation()'));source=source.slice(0,source.indexOf('// A small local renderer:'));}
const rocks=[[-3.6,.85,-.7,1.2,.85,1],[3.5,1.05,-.9,1.3,1.05,.95],[2.2,.65,-1.5,.9,.65,.7]];
const radius=Math.hypot(.81,.45,.33);
function create(seed){const math=Object.create(Math);let state=seed>>>0;math.random=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296};const box={Math:math};vm.runInNewContext(source+'\nthis.make=createAquariumSimulation;',box);return box.make();}
function clearance(center,r){const d=center.map((v,i)=>v-r[i]),a=r.slice(3).map(v=>v*v);if(d.reduce((s,v,i)=>s+v*v/a[i],0)<=1)return 0;let lo=0,hi=100;for(let j=0;j<40;j++){const m=(lo+hi)/2;if(d.reduce((s,v,i)=>s+a[i]*v*v/(m+a[i])**2,0)>1)lo=m;else hi=m;}return Math.hypot(...d.map((v,i)=>v-v*a[i]/(hi+a[i])));}
let minClearance=Infinity;
function check(sim,geometry=true){assert(sim.fish.length<=40);assert(sim.food.length<=64);assert(sim.particles.length<=240);for(const f of sim.fish){for(const k of ['x','y','z','vx','vy','vz','yaw','pitch','phase'])assert(Number.isFinite(f[k]),k);if(!geometry)continue;const c=Math.cos(f.yaw),n=Math.sin(f.yaw),p=Math.cos(f.pitch),q=Math.sin(f.pitch);for(const x of [-1,.62])for(const y of [-.45,.45])for(const z of [-.33,.33]){const wx=f.x+(c*p*x-c*q*y+n*z)*f.size,wy=f.y+(q*x+p*y)*f.size,wz=f.z+(-n*p*x+n*q*y+c*z)*f.size;assert(wx>=-5.950001&&wx<=5.950001,`x ${wx}`);assert(wy>=.249999&&wy<=5.880001,`y ${wy}`);assert(wz>=-2.550001&&wz<=2.550001,`z ${wz}`);for(const r of rocks)assert(((wx-r[0])/r[3])**2+((wy-r[1])/r[4])**2+((wz-r[2])/r[5])**2>=1-1e-6,'body corner inside rock');}const center=[f.x-.19*f.size*c*p,f.y-.19*f.size*q,f.z+.19*f.size*n*p];for(const r of rocks){if(Math.abs(center[0]-r[0])>r[3]+radius*f.size+.02||Math.abs(center[2]-r[2])>r[5]+radius*f.size+.02||center[1]>r[1]+r[4]+radius*f.size+.02)continue;const gap=clearance(center,r)-radius*f.size;minClearance=Math.min(minClearance,gap);assert(gap>=.0148,`body sphere clearance ${gap}`);}}}
let maxCenter=0,maxCorner=0;
for(let seed=1;seed<=100;seed++){const sim=create(seed);check(sim);assert.equal(sim.fish.length,24);assert.equal(sim.feed(),8);let elapsed=0;while(sim.food.length&&elapsed<20){sim.update(1/60);elapsed+=1/60;if(seed<=3)check(sim);}assert.equal(sim.eaten,8,`center ${seed} ${elapsed}`);maxCenter=Math.max(maxCenter,elapsed);}
for(let seed=1;seed<=25;seed++)for(const [x,z]of[[4.7,1.45],[-4.7,1.45],[4.7,-1.45],[-4.7,-1.45]]){const sim=create(seed);sim.feed(x,z,64);let elapsed=0;while(sim.food.length&&elapsed<30){sim.update(1/60);elapsed+=1/60;if(seed===1)check(sim);}assert.equal(sim.eaten,64,`corner ${seed} ${x} ${z} remaining ${sim.food.length}`);maxCorner=Math.max(maxCorner,elapsed);}
const sim=create(47);for(let i=0;i<50;i++)sim.addFish();assert.equal(sim.fish.length,40);assert.equal(sim.addFish(),null);assert.equal(sim.feed(Infinity,NaN,Infinity),8);sim.feed(-Infinity,Infinity,-1);sim.update(NaN);sim.update(Infinity);sim.update(-1);assert.equal(sim.time,0);
for(let i=0;i<18000;i++){if(i%60===0)sim.feed((i%3-1)*999,(i%5-2)*999,1000);sim.update(1/60);check(sim,i%10===0);}const stressEaten=sim.eaten;assert(stressEaten>1000);
// Unfed roaming exercises the rock boundary much longer than feeding trajectories.
const roam=create(71);for(let i=0;i<50;i++)roam.addFish();for(let i=0;i<36000;i++){roam.update(1/60);check(roam,i%10===0);}
// Intentional starts within each rock must be moved out while retaining glass bounds.
for(const r of rocks){const forced=create(12);forced.fish.length=1;const f=forced.fish[0];Object.assign(f,{x:r[0],y:r[1],z:r[2],yaw:1.4,pitch:-.65,size:1,vx:0,vy:-1,vz:0});forced.update(1/60);check(forced);}
// Pellet contact with the body cannot register as eating until the mouth reaches it.
const mouth=create(16);mouth.fish.length=1;const f=mouth.fish[0];Object.assign(f,{x:0,y:4,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:0});mouth.food.push({id:999,x:0,y:4,z:0,age:0,fall:0});mouth.update(1/60);assert.equal(mouth.eaten,0);mouth.food[0].x=f.x+.6*f.size;mouth.food[0].y=f.y;mouth.food[0].z=f.z;mouth.update(1/60);assert.equal(mouth.eaten,1);
sim.reset();assert.equal(sim.fish.length,24);assert.equal(sim.food.length,0);assert.equal(sim.particles.length,0);assert.equal(sim.time,0);assert.equal(sim.eaten,0);check(sim);
const empty=create(18);empty.fish.length=0;empty.feed();for(let i=0;i<3000;i++)empty.update(1/60);assert.equal(empty.food.length,0);
const bounded=create(19);bounded.update(99);assert(Math.abs(bounded.time-.12)<1e-9);
console.log(JSON.stringify({passed:true,source:input,centerTrials:100,cornerTrials:100,maxCenterSeconds:maxCenter,maxCornerSeconds:maxCorner,saturatedFeedingSeconds:300,stressEaten,roamingSeconds:600,minimumCheckedRockGap:minClearance,bodyBoundsValidated:true,mouthEatingValidated:true,forcedRockRecoveryValidated:true,expirationValidated:true,deltaClampValidated:true,geometry:geometryReport}));
