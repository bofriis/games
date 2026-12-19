'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let assertions=0;
const check=(value,label)=>{assert.ok(value,label);assertions++;};
function harness(options={}){
 const nodes=new Map(),classes=new Set(),announcements=[];
 function node(id){if(!nodes.has(id))nodes.set(id,{id,hidden:true,textContent:'',value:'',dataset:{},attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v;},append(...children){this.children.push(...children);},replaceChildren(){this.children=[];}});return nodes.get(id);}
 const target={id:'earth',name:'Earth',radiusKm:6371.0084},visitor={id:'chicxulub',name:'Chicxulub analogue',kind:'rocky',massKg:2.0907e15,radiusKm:5.5};
 const physical={positionKm:[1.5e8,500,200],velocityKmS:[0,30,0]};
 const encounter={visible:true,targetId:'earth',visitorId:'chicxulub',generation:7,computing:false,passageId:'impact',currentTimeSeconds:100,
   simulation:{collision:{branch:'actual',ids:['earth','visitor'],timeSeconds:100},climate:{finalState:[288.15,288.14]}},
   stream:{pendingSeek:null,playing:true},input:{targetIndex:0,bodies:[{id:'earth',muKm3S2:398600.435436}]},
   currentBodies:{earth:physical,visitor:{positionKm:[physical.positionKm[0]+target.radiusKm+visitor.radiusKm,500,200],velocityKmS:[-20,30,0]}}};
 const c={console,Math,Number,Array,Error,Float64Array,Map,Set,encounter,document:{hidden:false,activeElement:null,documentElement:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}},createElement:()=>node('created'+nodes.size),createTextNode:x=>({textContent:x})},
   $:node,ui:new Proxy({},{get:(o,k)=>o[k]||(o[k]=node(k))}),encounterTarget:()=>target,encounterVisitor:()=>visitor,encounterPassage:()=>({label:'Surface strike'}),
   subtract3:(a,b)=>a.map((x,i)=>x-b[i]),add3:(a,b)=>a.map((x,i)=>x+b[i]),scale3:(a,s)=>a.map(x=>x*s),length3:a=>Math.hypot(...a),clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),updateEncounterButton:(el,text,disabled,pressed)=>{el.textContent=text;el.disabled=disabled;el.pressed=pressed;},
   updatePlaybackUI:()=>{},announce:x=>announcements.push(x),changeEncounterConfiguration:event=>{encounter.passageId=event.target.value;},launchEncounter:()=>{encounter.launched=true;},
   cameraForward:()=>[0,0,1],normalize3:a=>{const d=Math.hypot(...a);return a.map(x=>x/d);},cross3:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
   camera:{eye:[0,0,0],distance:2,distanceGoal:2,yaw:0,pitch:0},viewProj:[],renderOrigin:[],BODY_UNITS_PER_KM:.0001,gl:{},DEG:Math.PI/180,state:{simDay:10000,panOffset:[0,0,0]},
   encounterOutcomeVisibleViewport:()=>options.viewport||{scale:{x:1,y:1},canvas:{width:1280,height:720}},
   focusObject:id=>{},setDetailsOpen:()=>{},snapCameraTarget:()=>{},refreshScaleUI:()=>{}};
 vm.createContext(c);
 for(const file of ['space-astra-impact-effects-model.js','space-astra-impact-effects-renderer.js','space-astra-impact-bridge-source.js','space-astra-climate-model-source.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),c);
 let frames=0;const realFrame=c.frameEncounterImpact;
 if(options.camera)c.frameEncounterImpact=()=>{frames++;realFrame();};else {c.frameEncounterImpact=()=>frames++;c.fitEncounterImpactCamera=()=>{};}
 return {c,encounter,node,classes,announcements,get frames(){return frames;},target,visitor};
}
{
 const h=harness(),e=h.encounter;
 for(const [key,value] of [['visible',false],['currentTimeSeconds',99]]){const old=e[key];e[key]=value;h.c.updateEncounterImpact(.5);check(!e.impact,'No illustration when '+key+' is not contact');e[key]=old;}
 e.simulation.collision.branch='baseline';h.c.updateEncounterImpact(.5);check(!e.impact,'Reference collision cannot trigger effects');e.simulation.collision.branch='actual';
 e.simulation.collision.ids=['mars','visitor'];h.c.updateEncounterImpact(.5);check(!e.impact,'Other-body contact cannot imply selected target struck');e.simulation.collision.ids=['earth','visitor'];
 e.stream.pendingSeek=100;h.c.updateEncounterImpact(.5);check(!e.impact,'Pending history state cannot trigger contact');e.stream.pendingSeek=null;
 const physicalBefore=JSON.stringify({b:e.currentBodies,c:e.simulation.climate,t:e.currentTimeSeconds,epoch:h.c.state.simDay});
 h.c.updateEncounterImpact(.5);check(!!e.impact&&e.impact.playing,'Displayed first contact starts illustration');
 check(!e.stream.playing,'Physical playback stops');check(h.frames===1&&h.classes.has('impact-active'),'Contact framing once and class activated');
 const mass=e.impact.model.bodies.target.massKg;check(Math.abs(mass-(398600.435436*1e9/6.67430e-11))<1e10,'GM SI conversion correct');
 check(e.impact.model.bodies.visitor.massKg===h.visitor.massKg,'Visitor uses true catalog mass');
 check(e.impact.model.outcome.regime==='global-devastation'&&!e.impact.model.animation.removeTarget,'Live Chicxulub retains Earth');
 check(h.node('impactEnergy').textContent.includes('4.18e+23'),'UI displays measured CM energy');
 check(h.node('impactConsequence').textContent.includes('transient')&&h.node('impactConsequence').textContent.includes('not resolved'),'Crater readout avoids exact final diameter');
 h.c.updateEncounterImpact(1);check(e.impact.progress>.049&&e.impact.progress<.051,'Aftermath uses separate wall clock');
 const visibleProgress=e.impact.progress;h.c.document.hidden=true;h.c.updateEncounterImpact(.5);check(e.impact.progress===visibleProgress,'Hidden page does not advance aftermath');h.c.document.hidden=false;
 check(JSON.stringify({b:e.currentBodies,c:e.simulation.climate,t:e.currentTimeSeconds,epoch:h.c.state.simDay})===physicalBefore,'Effects never mutate orbit, climate, epoch or physical time');
 h.c.toggleEncounterImpact();const paused=e.impact.progress;h.c.updateEncounterImpact(3);check(e.impact.progress===paused&&!e.impact.playing,'Pause stops aftermath');
 h.c.replayEncounterImpact();check(e.impact.progress===0&&e.impact.seconds===0&&e.impact.playing,'Replay resets only effects');
 h.node('impactProgress').value='.5';h.c.scrubEncounterImpact();check(e.impact.progress===.5&&!e.impact.playing,'Scrub pauses exact illustration progress');
 h.c.toggleEncounterImpact();h.c.updateEncounterImpact(100);check(e.impact.progress===1&&!e.impact.playing,'Terminal effects clamp and stop');
 h.c.toggleEncounterImpact();check(e.impact.progress===0&&e.impact.playing,'Play at end replays');
 const d=h.c.encounterImpactDiagnostics();check(d.physicalClockFrozen&&d.illustrative&&d.contact.timeSeconds===100,'Diagnostics identify separate frozen-clock effect');
 e.currentTimeSeconds=90;h.c.updateEncounterImpact(.1);check(!e.impact&&!h.classes.has('impact-active')&&h.node('impactPanel').hidden,'Rewinding physical clock clears aftermath');
 check(JSON.stringify(e.currentBodies)===JSON.stringify(JSON.parse(physicalBefore).b),'Physical rewind clears without mutating positions');
}
{
 const h=harness(),e=h.encounter;h.c.resetEncounterImpact(true);h.c.updateEncounterImpact(.1);
 check(e.impact&&!e.impact.playing&&h.frames===0,'Paused seek to contact does not auto-play or reframe');
 const at=e.impact.seconds;h.c.updateEncounterImpact(1);check(e.impact.seconds===at,'Suppressed contact remains paused');
 h.c.resetEncounterImpact();check(!e.impact&&!e.impactError&&!e.impactSuppressAuto,'Reset permits a later fresh contact');
 h.c.updateEncounterImpact(.1);check(e.impact.playing,'Fresh contact can autoplay');
 h.c.createImpactEffectsRenderer=()=>{throw Error('deliberate test drawing error');};h.c.drawEncounterImpact();
 check(!e.impact&&e.impactError.includes('deliberate'),'Render error removes effect without a retry loop');
 h.c.updateEncounterImpact(.1);check(!e.impact,'Failed contact does not retry indefinitely');
 check(h.node('encounterState').textContent.includes('illustration unavailable'),'Error disclosed');
}
{
 const h=harness();h.encounter.currentBodies.visitor.positionKm[0]+=100;
 h.c.updateEncounterImpact(.1);check(!h.encounter.impact&&h.encounter.impactError.includes('surfaces'),'Inconsistent contact state rejected instead of fabricated effect');
 h.c.launchTargetedImpact();check(h.encounter.passageId==='impact'&&h.encounter.launched,'Explicit impact action sets intent then launches');
 for(const id of ['rogue-earth','chicxulub']){const radiation=h.c.climateVisitorRadiation(id);check(radiation.known&&radiation.luminositySolar===0,'Dark-body climate assumption for '+id);}
 check(h.c.encounterImpactKind('rogue-earth')==='rocky'&&h.c.encounterImpactKind('rogue-star')==='star'&&h.c.encounterImpactKind('white-dwarf')==='compact'&&h.c.encounterImpactKind('rogue-jupiter')==='gas-giant','Body kind routing correct');
}
// Exercise the actual camera functions across physical site framing and pullback.
const cameraCases=[{scale:{x:1,y:1},canvas:{width:1280,height:720}},{scale:{x:.55,y:.85},canvas:{width:1280,height:720}},{scale:{x:.9,y:.5},canvas:{width:390,height:844}}];
let minimumAltitudeKm=Infinity;
for(const viewport of cameraCases)for(const normal of [[1,0,0],[0,1,0],[.3,-.4,Math.sqrt(.75)]]){
 const h=harness({camera:true,viewport}),e=h.encounter,R=h.target.radiusKm,u=h.c.BODY_UNITS_PER_KM;
 e.currentBodies.visitor.positionKm=e.currentBodies.earth.positionKm.map((x,k)=>x+normal[k]*(R+h.visitor.radiusKm));
 e.currentBodies.visitor.velocityKmS=e.currentBodies.earth.velocityKmS.map((x,k)=>x-normal[k]*20);
 const originalRadii=[h.target.radiusKm,h.visitor.radiusKm];h.c.updateEncounterImpact(0);
 check(!!e.impact&&!e.impactError,'Real site framing initializes without error');
 const scaleBefore=JSON.stringify({bodies:e.impact.model.bodies,crater:e.impact.model.crater,fxR:e.impact.effect.radiusKm});
 const close=h.c.camera.distance;let previousDistance=close;
 for(let index=0;index<=200;index++){
  const p=index/200;e.impact.progress=p;e.impact.seconds=h.c.impactEffectSecondsAtProgress(e.impact.effect,p);e.impact.sample=h.c.sampleImpactEffect(e.impact.effect,e.impact.seconds);h.c.fitEncounterImpactCamera(true);
  const cam=h.c.camera,cp=Math.cos(cam.pitch),direction=[Math.sin(cam.yaw)*cp,Math.sin(cam.pitch),Math.cos(cam.yaw)*cp];
  const eye=h.c.state.panOffset.map((x,k)=>(x+direction[k]*cam.distance)/u),altitude=Math.hypot(...eye)-R;
  check(altitude>0,'Camera stays outside physical target during closeup/pullback');minimumAltitudeKm=Math.min(minimumAltitudeKm,altitude);
  check(cam.distance===cam.distanceGoal,'Site focus and camera distance update together');
  if(p<=.5)check(Math.abs(cam.distance-close)<1e-12,'Site closeup held through half of sequence');
  check(cam.distance>=previousDistance-1e-12,'Physical pullback never zooms inward');previousDistance=cam.distance;
  const pan=Math.hypot(...h.c.state.panOffset)/u;
  if(p<=.5)check(Math.abs(pan-R)<1e-6,'Initial focus stays on physical surface');
  if(p>=.85)check(pan<1e-8,'Late sequence focuses whole target centre');
 }
 check(h.c.camera.distance>close,'Camera moves from site to whole planet');
 check(JSON.stringify({bodies:e.impact.model.bodies,crater:e.impact.model.crater,fxR:e.impact.effect.radiusKm})===scaleBefore&&h.target.radiusKm===originalRadii[0]&&h.visitor.radiusKm===originalRadii[1],'Camera never alters physical body or crater sizes');
 const d=h.c.encounterImpactDiagnostics();check(Number.isFinite(d.camera.distanceKm)&&d.camera.focusOffsetKm.every(Number.isFinite),'Camera diagnostics expose finite kilometre units');
}
let minimumRemnantClearanceKm=Infinity;
for(const viewport of cameraCases){
 const h=harness({camera:true,viewport}),e=h.encounter,u=h.c.BODY_UNITS_PER_KM;
 Object.assign(h.visitor,{id:'rogue-earth',name:'Earth-mass rocky planet',massKg:5.9722e24,radiusKm:h.target.radiusKm});e.visitorId=h.visitor.id;
 e.currentBodies.visitor.positionKm=e.currentBodies.earth.positionKm.map((x,k)=>x+(k===0?h.target.radiusKm+h.visitor.radiusKm:0));
 e.currentBodies.visitor.velocityKmS=e.currentBodies.earth.velocityKmS.map((x,k)=>x+(k===0?-80:0));
 h.c.updateEncounterImpact(0);check(e.impact&&e.impact.effect.mode==='disruption','Severe fixture uses actual disruption camera branch');
 const original=JSON.stringify({b:e.impact.model.bodies,physical:e.currentBodies});let farthestFocus=0;
 for(let i=0;i<=100;i++){
  const p=i/100;e.impact.progress=p;e.impact.seconds=h.c.impactEffectSecondsAtProgress(e.impact.effect,p);e.impact.sample=h.c.sampleImpactEffect(e.impact.effect,e.impact.seconds);h.c.fitEncounterImpactCamera(true);
  const sample=e.impact.sample,spheres=[...sample.particles,...sample.fragments];
  if(!sample.hideTarget)spheres.push({positionKm:[0,0,0],radiusKm:h.target.radiusKm});
  if(!sample.hideVisitor)spheres.push({positionKm:[h.target.radiusKm+h.visitor.radiusKm,0,0],radiusKm:h.visitor.radiusKm});
  const focus=h.c.state.panOffset.map(x=>x/u),low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(const sphere of spheres)for(let k=0;k<3;k++){low[k]=Math.min(low[k],sphere.positionKm[k]-sphere.radiusKm);high[k]=Math.max(high[k],sphere.positionKm[k]+sphere.radiusKm);}
  check(focus.every((x,k)=>Math.abs(x-(low[k]+high[k])/2)<1e-7),'Focus follows current visible bounds, including CM drift');
  farthestFocus=Math.max(farthestFocus,Math.hypot(...focus));
  const camera=h.c.camera,cp=Math.cos(camera.pitch),direction=[Math.sin(camera.yaw)*cp,Math.sin(camera.pitch),Math.cos(camera.yaw)*cp];
  const eye=focus.map((x,k)=>x+direction[k]*camera.distance/u);
  const fov=43*Math.PI/180,half=Math.max(.07,Math.min(Math.atan(Math.tan(fov/2)*viewport.scale.y),Math.atan(Math.tan(fov/2)*viewport.scale.x*viewport.canvas.width/viewport.canvas.height)));
  for(const sphere of spheres){
    const bound=Math.hypot(...sphere.positionKm.map((x,k)=>x-focus[k]))+sphere.radiusKm;
    check(bound<=camera.distance/u*Math.sin(half)/1.1+1e-7,'Conservative camera sphere contains every visible sphere');
    const clearance=Math.hypot(...sphere.positionKm.map((x,k)=>x-eye[k]))-sphere.radiusKm;
    check(clearance>0,'Camera remains outside every effect/body bounding sphere');
    if(sphere.remnant)minimumRemnantClearanceKm=Math.min(minimumRemnantClearanceKm,clearance);
  }
  if(p===1){const remnant=sample.fragments.find(x=>x.remnant);check(sample.hideTarget&&sample.hideVisitor,'Original spheres hidden at final disruption');check(focus.every((x,k)=>Math.abs(x-remnant.positionKm[k])<1e-7),'Late focus follows remnant CM rather than empty origin');}
 }
 check(farthestFocus>h.target.radiusKm*5,'Moving pair CM is actually tracked far from contact origin');
 check(JSON.stringify({b:e.impact.model.bodies,physical:e.currentBodies})===original,'Disruption camera leaves physical sizes and frozen bodies unchanged');
}
console.log(JSON.stringify({status:'passed',assertions,minimumAltitudeKm,minimumRemnantClearanceKm}));
