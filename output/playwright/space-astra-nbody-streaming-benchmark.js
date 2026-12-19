/* Full-window checkpoint benchmark: one paired 90-day segment held at a time. */
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const inputPath=process.argv[2]||path.join(__dirname,'space-astra-streaming-input.json');
const reportPath=process.argv[3]||path.join(__dirname,'space-astra-nbody-streaming-benchmark-report.json');
const original=JSON.parse(fs.readFileSync(inputPath,'utf8'));
const start=performance.now(),segments=[],maximumDrift=Array.from({length:2},()=>({energy:0,momentum:0,angularMomentum:0,barycentreKm:0}));
const maxInterpolation={positionKm:0,velocityKmS:0,checkedStates:0};
let checkpoint,referenceInvariants,offset=0,steps=0,maxBytes=0,maxFrames=0,closest={distanceKm:Infinity},tZeroBracket=null,finalInvariants,status='running';
const n=original.bodies.length,stride=12*n,sun=original.bodies.findIndex(body=>body.id==='sun'),visitor=original.visitorIndex;
while(offset<original.durationSeconds&&segments.length<10000){
 const result=simulateNBody({...original,durationSeconds:Math.min(90*86400,original.durationSeconds-offset),maxStoredFrames:12000,maxWallMs:12000,maxSteps:450000,
  ...(checkpoint?{initialState:checkpoint,referenceInvariants,elapsedOffsetSeconds:offset}:{})});
 if(checkpoint)assert.deepStrictEqual(result.initialState,checkpoint,'both branches start exactly at previous final state');
 referenceInvariants ||= result.diagnostics.initialInvariants;
 for(let branch=0;branch<2;branch++)for(const field of Object.keys(maximumDrift[branch]))maximumDrift[branch][field]=Math.max(maximumDrift[branch][field],result.diagnostics.maximumDrift[branch][field]);
 const interpolation=result.diagnostics.interpolation;
 maxInterpolation.positionKm=Math.max(maxInterpolation.positionKm,interpolation.maximumPositionErrorKm);
 maxInterpolation.velocityKmS=Math.max(maxInterpolation.velocityKmS,interpolation.maximumVelocityErrorKmS);
 maxInterpolation.checkedStates+=interpolation.checkedStates;
 for(let f=0;f<result.frameCount;f++){
  const time=offset+result.frameTimes[f],a=f*stride+sun*6,b=f*stride+visitor*6,s=result.frameStates;
  const distanceKm=Math.hypot(s[b]-s[a],s[b+1]-s[a+1],s[b+2]-s[a+2]);
  if(distanceKm<closest.distanceKm)closest={distanceKm,elapsedSeconds:time,encounterSeconds:time-original.referenceOffsetSeconds,method:'minimum among retained adaptive frames; not a refined event'};
  if(!tZeroBracket&&time>=original.referenceOffsetSeconds)tZeroBracket={beforeSeconds:f?offset+result.frameTimes[f-1]:offset,afterSeconds:time};
 }
 const item={index:segments.length,startSeconds:offset,reachedSeconds:result.reachedTimeSeconds,status:result.status,steps:result.steps,frames:result.frameCount,storedBytes:result.diagnostics.storedBytes,wallMs:result.diagnostics.wallMs};
 segments.push(item);steps+=result.steps;maxBytes=Math.max(maxBytes,item.storedBytes);maxFrames=Math.max(maxFrames,item.frames);
 checkpoint=result.finalState;offset+=result.reachedTimeSeconds;finalInvariants=result.diagnostics.finalInvariants;
 console.log(JSON.stringify({segment:item.index+1,days:offset/86400,encounterYears:(offset-original.referenceOffsetSeconds)/(365.256*86400),status:item.status,wallMs:Math.round(item.wallMs),frames:item.frames}));
 if(result.status==='contact'||result.status==='step-underflow'||result.reachedTimeSeconds<=0){status=result.status;break;}
 if(!['completed','step-limit','storage-limit','time-limit'].includes(result.status))throw new Error('Unexpected solver status '+result.status);
}
if(offset===original.durationSeconds)status='completed';
const report={fixture:original.fixture,inputPath,engineSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'space-astra-nbody-engine-source.js'))).digest('hex'),status,
 requestedSeconds:original.durationSeconds,reachedSeconds:offset,days:offset/86400,segmentDays:90,segmentCount:segments.length,totalSteps:steps,
 wallMs:performance.now()-start,maxSegmentStoredBytes:maxBytes,maxSegmentFrames:maxFrames,maximumDrift,maxInterpolation,tZeroBracket,closestApproach:closest,
 referenceInvariants,finalInvariants,finalState:Array.from(checkpoint||[]),segments};
fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({reportPath,status,totalDays:report.days,segments:report.segmentCount,steps,wallMs:report.wallMs,maxSegmentStoredBytes:maxBytes,maximumDrift,maxInterpolation,tZeroBracket,closest}));
assert.equal(status,'completed','full requested interval must complete for this non-contact fixture');
assert.ok(tZeroBracket,'the nominal T=0 is included in the computed interval');
assert.ok(maxInterpolation.positionKm<=.1&&maxInterpolation.velocityKmS<=2e-4,'all skipped states obey configured reconstruction tolerances');
assert.ok(maxFrames<=12000,'dense storage remains bounded per segment');
