/* Validate an independently planned visitor launch with the unmodified full solver. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const file=process.argv[2],input=JSON.parse(fs.readFileSync(file,'utf8'));
const original=JSON.parse(fs.readFileSync(file.replace('-planned.json','.json'),'utf8'));
for(let i=0;i<input.bodies.length;i++){
 assert.deepStrictEqual(input.bodies[i].velocityKmS,original.bodies[i].velocityKmS,'all initial velocities preserved');
 if(i!==input.visitorIndex)assert.deepStrictEqual(input.bodies[i],original.bodies[i],'every natural initial state preserved');
}
const begin=performance.now(),segments=[],maximumDrift=Array.from({length:2},()=>({energy:0,momentum:0,angularMomentum:0,barycentreKm:0}));
let offset=0,state,reference,collision=null,closest=null,status='running',steps=0,maxBytes=0,finalState;
while(offset<input.durationSeconds&&segments.length<1000){
 const result=simulateNBody({...input,durationSeconds:Math.min(90*86400,input.durationSeconds-offset),maxStoredFrames:12000,maxWallMs:12000,maxSteps:450000,
  ...(state?{initialState:state,referenceInvariants:reference,elapsedOffsetSeconds:offset}:{})});
 if(state)assert.deepStrictEqual(result.initialState,state,'paired continuation exact');
 reference ||= result.diagnostics.initialInvariants;
 for(let branch=0;branch<2;branch++)for(const key of Object.keys(maximumDrift[branch]))maximumDrift[branch][key]=Math.max(maximumDrift[branch][key],result.diagnostics.maximumDrift[branch][key]);
 if(result.targetApproach&&(!closest||result.targetApproach.distanceKm<closest.distanceKm))closest={...result.targetApproach,timeSeconds:offset+result.targetApproach.timeSeconds};
 if(result.collision)collision={...result.collision,timeSeconds:offset+result.collision.timeSeconds};
 segments.push({startSeconds:offset,reachedSeconds:result.reachedTimeSeconds,status:result.status,steps:result.steps,wallMs:result.diagnostics.wallMs});
 offset+=result.reachedTimeSeconds;state=result.finalState;finalState=state;steps+=result.steps;maxBytes=Math.max(maxBytes,result.diagnostics.storedBytes);
 console.log(JSON.stringify({segments:segments.length,days:offset/86400,encounterDays:(offset-input.referenceOffsetSeconds)/86400,status:result.status,collision:collision?.ids||null}));
 if(result.status==='contact'||result.status==='step-underflow'||result.reachedTimeSeconds<=0){status=result.status;break;}
 if(offset===input.durationSeconds)status='completed';
}
const report={file,status,verifiedTargetContact:collision?.branch==='actual'&&collision.ids.includes(input.bodies[input.targetIndex].id)&&collision.ids.includes('visitor'),
 collision,targetApproach:closest,reachedSeconds:offset,encounterSeconds:offset-input.referenceOffsetSeconds,wallMs:performance.now()-begin,steps,maxSegmentBytes:maxBytes,maximumDrift,segments,finalState:Array.from(finalState)};
const reportFile=file.replace('.json','-validation-report.json');fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,segments:segments.length,finalState:undefined,reportFile}));
