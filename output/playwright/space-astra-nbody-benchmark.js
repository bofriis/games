/* Reproducible 37-body numerical/phase/storage benchmark; Node only. */
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const path=require('node:path');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'space-astra-nbody-benchmark-input.json'),'utf8'));
const settings={...fixture,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,framePositionToleranceKm:.1,frameVelocityToleranceKmS:2e-4,maxSteps:200000,maxStoredFrames:38000,maxWallMs:30000};
const short={...settings,durationSeconds:30*86400};
const candidate=simulateNBody(short);
const reference=simulateNBody({...short,relativeTolerance:1e-11,positionToleranceKm:.0001,velocityToleranceKmS:1e-11});
const fullFrames=simulateNBody({...short,thinFrames:false});
assert.ok(candidate.complete&&reference.complete&&fullFrames.complete);
assert.equal(candidate.steps,fullFrames.steps);
const n=fixture.bodies.length,stride=n*12;
let interval=0,maxPositionErrorKm=0,maxVelocityErrorKmS=0;
for(let frame=0;frame<fullFrames.frameCount;frame++){
 const t=fullFrames.frameTimes[frame];while(interval+1<candidate.frameCount-1&&candidate.frameTimes[interval+1]<t)interval++;
 const h=candidate.frameTimes[interval+1]-candidate.frameTimes[interval],u=(t-candidate.frameTimes[interval])/h,u2=u*u,u3=u2*u;
 for(let branch=0;branch<2;branch++){
  const pe=new Float64Array(n*3),ve=new Float64Array(n*3);
  for(let body=0;body<n;body++)for(let axis=0;axis<3;axis++){
   const i=branch*n*6+body*6+axis,a=interval*stride+i,b=(interval+1)*stride+i,s=candidate.frameStates;
   pe[body*3+axis]=(2*u3-3*u2+1)*s[a]+(u3-2*u2+u)*h*s[a+3]+(-2*u3+3*u2)*s[b]+(u3-u2)*h*s[b+3]-fullFrames.frameStates[frame*stride+i];
   ve[body*3+axis]=(6*u2-6*u)/h*s[a]+(3*u2-4*u+1)*s[a+3]+(-6*u2+6*u)/h*s[b]+(3*u2-2*u)*s[b+3]-fullFrames.frameStates[frame*stride+i+3];
  }
  for(let body=0;body<n;body++){
   const parent=fixture.bodies[body].parentIndex??-1;let p2=0,v2=0;
   for(let a=0;a<3;a++){const p=pe[body*3+a]-(parent>=0?pe[parent*3+a]:0),v=ve[body*3+a]-(parent>=0?ve[parent*3+a]:0);p2+=p*p;v2+=v*v;}
   maxPositionErrorKm=Math.max(maxPositionErrorKm,Math.sqrt(p2));maxVelocityErrorKmS=Math.max(maxVelocityErrorKmS,Math.sqrt(v2));
  }
 }
}
assert.ok(maxPositionErrorKm<=.1+1e-6);assert.ok(maxVelocityErrorKmS<=.0002+1e-8);
const phobos=fixture.bodies.findIndex(b=>b.id==='phobos'),mars=fixture.bodies.findIndex(b=>b.id==='mars');
function localFinal(result,body){return Array.from(result.finalState.slice(n*6+body*6,n*6+body*6+6));}
const p=localFinal(candidate,phobos),m=localFinal(candidate,mars),pr=localFinal(reference,phobos),mr=localFinal(reference,mars);
const phobosPositionDifferenceKm=Math.hypot(...p.slice(0,3).map((v,i)=>(v-m[i])-(pr[i]-mr[i])));
const phobosVelocityDifferenceKmS=Math.hypot(...p.slice(3).map((v,i)=>(v-m[i+3])-(pr[i+3]-mr[i+3])));
assert.ok(phobosPositionDifferenceKm<1);assert.ok(phobosVelocityDifferenceKmS<.0003);
const fullYear=simulateNBody(settings);
assert.ok(fullYear.complete,'selected default must complete the one-year representative case');
let minRadiusKm=Infinity,maxRadiusKm=0,initialEnergy=0,maxRelativeEnergyChange=0;
for(let f=0;f<fullYear.frameCount;f++){
 const o=f*stride+n*6,ip=o+phobos*6,im=o+mars*6,s=fullYear.frameStates;
 const r=Math.hypot(s[ip]-s[im],s[ip+1]-s[im+1],s[ip+2]-s[im+2]);
 const v2=(s[ip+3]-s[im+3])**2+(s[ip+4]-s[im+4])**2+(s[ip+5]-s[im+5])**2;
 const energy=v2/2-(fixture.bodies[mars].muKm3S2+fixture.bodies[phobos].muKm3S2)/r;
 if(!f)initialEnergy=energy;minRadiusKm=Math.min(minRadiusKm,r);maxRadiusKm=Math.max(maxRadiusKm,r);maxRelativeEnergyChange=Math.max(maxRelativeEnergyChange,Math.abs((energy-initialEnergy)/initialEnergy));
}
assert.ok(maxRelativeEnergyChange<1e-5,'small moon orbital energy cannot hide behind global conservation');
const report={sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'space-astra-nbody-engine-source.js'))).digest('hex'),bodyCount:n,shortWindow:{days:30,steps:candidate.steps,referenceSteps:reference.steps,phobosPositionDifferenceKm,phobosVelocityDifferenceKmS,independentlyAuditedFrames:fullFrames.frameCount,maxPositionErrorKm,maxVelocityErrorKmS},oneYear:{status:fullYear.status,days:fullYear.timeSeconds/86400,steps:fullYear.steps,frames:fullYear.frameCount,wallMs:fullYear.diagnostics.wallMs,storedBytes:fullYear.diagnostics.storedBytes,interpolation:fullYear.diagnostics.interpolation,maximumDrift:fullYear.diagnostics.maximumDrift,phobosBaseline:{minRadiusKm,maxRadiusKm,maxRelativeEnergyChange}},limits:'Newtonian spherical point-mass gravity outside finite radii; no tides, relativity, radiation or post-contact dynamics. Numerical conservation is not ephemeris validation.'};
fs.writeFileSync(path.join(__dirname,'space-astra-nbody-benchmark-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
