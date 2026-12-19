const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {nbodyHermiteDifference:sample}=require('./space-astra-difference-source.js');
let checks=0;const check=(value,message)=>{assert.ok(value,message);checks++;};
const near=(a,b,tolerance,message)=>check(Math.abs(a-b)<=tolerance,`${message}: ${a} vs ${b}`);
// Paired frame layout with deliberately nonadjacent indices: frame0 actual/ref,
// frame1 actual/ref, each with a six-value state. Independent cubic physical
// differences have an analytically known first derivative.
const dt=1024,baseP=[2**26,-(2**27),2**28],baseV=[32,-16,8];
const coefficients=[[.125,.5,-.25,.0625],[-.25,.125,.5,-.125],[.5,-.25,.125,.25]];
const value=(c,t)=>c[0]+c[1]*t+c[2]*t*t+c[3]*t*t*t;
const velocity=(c,t)=>(c[1]+2*c[2]*t+3*c[3]*t*t)/dt;
const data=new Float64Array(24);
for(let f=0;f<2;f++)for(let k=0;k<3;k++){
 const actual=f*12,baseline=actual+6,t=f;
 data[baseline+k]=baseP[k]+baseV[k]*f*dt;data[baseline+k+3]=baseV[k];
 data[actual+k]=data[baseline+k]+value(coefficients[k],t);data[actual+k+3]=baseV[k]+velocity(coefficients[k],t);
}
const snapshot=Array.from(data);
for(const u of [0,.125,.37,.5,.875,1]){
 const r=sample(data,0,12,6,18,dt,u);
 for(let k=0;k<3;k++){
  near(r.positionKm[k],value(coefficients[k],u),2e-15,`cubic position axis${k} at${u}`);
  near(r.velocityKmS[k],velocity(coefficients[k],u),2e-18,`cubic velocity axis${k} at${u}`);
 }
}
check(data.every((v,i)=>v===snapshot[i]),'diagnostic sampling does not mutate either physical branch');
const identical=new Float64Array(data);identical.set(identical.subarray(6,12),0);identical.set(identical.subarray(18,24),12);
for(const u of [0,.13,.5,.91,1]){
 const r=sample(identical,0,12,6,18,dt,u);
 check([...r.positionKm,...r.velocityKmS].every(v=>v===0),'identical physical branches give exact zero throughout the interval');
}
const single=sample(data,0,12,6,18,0,.37);
check(single.positionKm.every((v,k)=>v===data[k]-data[6+k])&&single.velocityKmS.every((v,k)=>v===data[k+3]-data[9+k]),'zero-span snapshot reads exact initial differences');
const translation=new Float64Array(24),p=6e7,v=40,h=30,u=.13,requestedShift=p*Number.EPSILON;
for(let f=0;f<2;f++)for(let axis=0;axis<3;axis++){
 const b=f*12+6,a=f*12;translation[b+axis]=p+v*f*h;translation[b+axis+3]=v;
 translation[a+axis]=translation[b+axis]+requestedShift;translation[a+axis+3]=v;
}
const representedShift=translation[0]-translation[6],r=sample(translation,0,12,6,18,h,u);
check(r.positionKm.every(x=>x===representedShift),'constant translation remains constant without cancellation');
check(r.velocityKmS.every(x=>x===0),'constant translation has exactly zero diagnostic velocity change');
const old=(a,b)=>(6*u*u-6*u)/h*a+(3*u*u-4*u+1)*v+(-6*u*u+6*u)/h*b+(3*u*u-2*u)*v;
const oldDeltaMS=(old(translation[0],translation[12])-old(translation[6],translation[18]))*1000;
check(Math.abs(oldDeltaMS)>1e-8,'fixture reproduces the old separately interpolated spurious velocity delta');
for(const endpoint of [0,1]){
 const r=sample(data,0,12,6,18,dt,endpoint),a=endpoint*12,b=a+6;
 check(r.positionKm.every((v,k)=>v===data[a+k]-data[b+k])&&r.velocityKmS.every((v,k)=>v===data[a+k+3]-data[b+k+3]),'endpoint diagnostics exactly match stored endpoint differences');
}
const report={checks,sourceSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'space-astra-difference-source.js'))).digest('hex'),translation:{representedShiftM:representedShift*1000,oldSpuriousDeltaVMS:oldDeltaMS,newDeltaVMS:Math.hypot(...r.velocityKmS)*1000},scope:'Readout cancellation only; integration states and numerical tolerances are unchanged.'};
fs.writeFileSync(path.join(__dirname,'space-astra-difference-test-report.json'),JSON.stringify(report,null,2)+'\n');console.log(`${checks} difference interpolation assertions passed`);console.log(JSON.stringify(report));
