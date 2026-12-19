const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const c={console,module:{exports:{}}};vm.createContext(c);
for(const f of ['space-astra-impact-effects-model.js','space-astra-debris-renderer-source.js','space-astra-impact-surface-source.js'])vm.runInContext(fs.readFileSync('output/playwright/'+f,'utf8'),c);
let checks=0;function ok(v,m){assert.ok(v,m);checks++;}
for(const mode of ['auto','1','60','3600'])for(const t of [0,1,20,2000])for(const production of [Infinity,1,1000]){
 const slow=c.impactPlaybackRate(t,mode,.25,production),normal=c.impactPlaybackRate(t,mode,1,production),fast=c.impactPlaybackRate(t,mode,4,production);
 ok(normal===slow*4&&fast===normal*4,'all three paces remain distinct through ramp and capacity caps');
 if(Number.isFinite(production))ok(fast<=production*.48+1e-10,'fast mode leaves compute headroom');
}
const model=c.impactEffectsModel({contactConfirmed:true,target:{id:'earth',name:'Earth',kind:'rocky',massKg:5.9722e24,radiusKm:6371},visitor:{id:'visitor',name:'Asteroid',kind:'rocky',massKg:2.0907e15,radiusKm:5.5},relativePositionKm:[6376.5,0,0],relativeVelocityKmS:[-20,0,0]});
const thermal=c.createImpactThermalModel(model,model.energy.centreOfMassJ*.9),contact=c.sampleImpactSurface(model,0,thermal),early=c.sampleImpactSurface(model,10,thermal),later=c.sampleImpactSurface(model,300,thermal),after=c.sampleImpactSurface(model,10000,thermal);
ok(contact.flash===1&&contact.craterRadiusKm===0,'impact flash starts at measured contact, without waiting on precomputation');
ok(early.flash<contact.flash&&later.flash<early.flash,'flash decays on physical time');
ok(early.craterRadiusKm<later.craterRadiusKm&&later.craterRadiusKm<=later.finalCraterRadiusKm,'cavity excavates over a formation time');
ok(early.heatReachKm>0&&later.thermalRadiatedJ>early.thermalRadiatedJ,'thermal exposure spreads to the visible source horizon and accumulates');
ok(later.heatReachKm<Math.PI*6371/2,'direct radiation does not ignite the hidden hemisphere');
ok(later.airblastRadiusKm===99&&after.airblastRadiusKm===3300,'air front uses declared330m/s estimate');
ok(after.meltBrightness<later.meltBrightness,'surface cools over time');
assert.deepEqual(c.sampleImpactSurface(model,300,thermal),later);checks++;
// A paused approach seek must not leave a stale "pause at contact" intent
// after the user explicitly resumes playback.
const html=fs.readFileSync('space-openai-6.0-astra-ultra.html','utf8');
const playback=html.slice(html.indexOf('    function toggleEncounterPlayback()'),html.indexOf('    function clearEncounter()',html.indexOf('    function toggleEncounterPlayback()')));
let preparations=0;Object.assign(c,{encounter:{stream:{playing:false,pendingSeek:null,finished:false},impactSuppressAuto:true},encounterImpactActive:()=>false,cancelEncounterOutcomeView:()=>{},prepareEncounterImpactResources:()=>preparations++,nbodyStreamSchedule:()=>{},updateEncounterUI:()=>{}});
vm.runInContext(playback,c);c.toggleEncounterPlayback();ok(c.encounter.stream.playing&&!c.encounter.impactSuppressAuto&&preparations===1,'resuming a scrubbed approach also resumes automatic contact continuation');
c.toggleEncounterPlayback();ok(!c.encounter.stream.playing&&c.encounter.impactSuppressAuto,'an explicit pause is retained through contact');
console.log(JSON.stringify({status:'passed',checks,formationSeconds:later.formationSeconds,craterDiameterKm:later.finalCraterRadiusKm*2,heatReachKm:later.heatReachKm}));
