/* Independent bounded audit of sparse-drawing aliasing and tiny paired deltas. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const DAY=86400,YEAR=365.256*DAY,AU=149597870.7,G=6.67430e-20,halleyMassKg=2.2e14;
let checks=0;function check(value,message){assert.ok(value,message);checks++;}
const total=20*YEAR,spacing=total/480,period=87.9691*DAY,radius=.38709927*AU;
const omega=2*Math.PI/period,angle=omega*spacing,sagitta=radius*(1-Math.cos(angle/2));
const exact=t=>[radius*Math.cos(omega*t),radius*Math.sin(omega*t)];
const sampledPath=Array.from({length:98},(_,i)=>exact(i*spacing));
let minChordRadius=Infinity;
for(let i=1;i<sampledPath.length;i++)minChordRadius=Math.min(minChordRadius,Math.hypot((sampledPath[i-1][0]+sampledPath[i][0])/2,(sampledPath[i-1][1]+sampledPath[i][1])/2));
check(Math.abs(minChordRadius-(radius-sagitta))<1e-6,'perfect circular dynamics reproduce inward polygon chords');
check(sagitta/radius>.14&&period/spacing<6,'20-year480-point trail severely undersamples Mercury');
const denseSagitta=radius*(1-Math.cos(Math.PI/128));
check(denseSagitta/sagitta<.003,'128 samples per orbit reduce circular chord error by over300 times');
const precision={mercuryPositionKm:radius,mercuryVelocityKmS:47.4,
 positionLocalScaleKm:.001+1e-10*radius,velocityLocalScaleMS:1000*(1e-10+1e-10*47.4),
 playbackPositionThresholdM:100,playbackVelocityThresholdMS:.2,
 coordinateEpsilonM:radius*Number.EPSILON*1000};
check(precision.velocityLocalScaleMS>1e-8*100,'screenshot-scale velocity deltas are far smaller than local velocity error scale');
// A constant translation has exactly zero velocity difference. Separately
// differentiating AU-sized Hermite positions exposes avoidable cancellation.
const translation={positionKm:6e7,velocityKmS:40,dt:30,u:.13};
translation.requestedShiftKm=translation.positionKm*Number.EPSILON;
const p=translation.positionKm,v=translation.velocityKmS,h=translation.dt,u=translation.u;
const derivative=(a,b)=>(6*u*u-6*u)/h*a+(3*u*u-4*u+1)*v+(-6*u*u+6*u)/h*b+(3*u*u-2*u)*v;
const d0=(p+translation.requestedShiftKm)-p,d1=(p+v*h+translation.requestedShiftKm)-(p+v*h);
translation.representedShiftKm=d0;
translation.separatelyInterpolatedDeltaVMS=(derivative(p+translation.requestedShiftKm,p+v*h+translation.requestedShiftKm)-derivative(p,p+v*h))*1000;
translation.differenceInterpolatedDeltaVMS=((6*u*u-6*u)/h*d0+(-6*u*u+6*u)/h*d1)*1000;
check(d0===d1&&Math.abs(translation.separatelyInterpolatedDeltaVMS)>1e-8,'current interpolation can invent screenshot-sized velocity change for a constant translation');
check(translation.differenceInterpolatedDeltaVMS===0,'interpolating endpoint differences removes that avoidable cancellation');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'space-astra-nbody-benchmark-input.json'),'utf8'));
Object.assign(fixture,{durationSeconds:10*DAY,relativeTolerance:1e-10,positionToleranceKm:.001,velocityToleranceKmS:1e-10,framePositionToleranceKm:.1,frameVelocityToleranceKmS:2e-4,maxSteps:450000,maxStoredFrames:84000,maxWallMs:10000});
Object.assign(fixture.bodies[fixture.visitorIndex],{name:'Distant Halley-mass test body',muKm3S2:G*halleyMassKg,radiusKm:5.5,positionKm:[1e10,0,0],velocityKmS:[-54.6,0,0]});
const run=(massFactor,tight=false)=>simulateNBody({...fixture,bodies:fixture.bodies.map((b,i)=>i===fixture.visitorIndex?{...b,muKm3S2:b.muKm3S2*massFactor}:b),...(tight?{relativeTolerance:1e-11,positionToleranceKm:.0001,velocityToleranceKmS:1e-11}:{})});
const started=performance.now(),zero=run(0),halley=run(1),tight=run(1,true);
for(const result of [zero,halley,tight])check(result.complete,'bounded full37 numerical audit completes10 days');
function deltas(result){return result.bodyIds.slice(0,-1).map((id,i)=>{
 const o=i*6,b=result.bodyCount*6+o,p=[0,1,2].map(k=>result.finalState[o+k]-result.finalState[b+k]),v=[3,4,5].map(k=>result.finalState[o+k]-result.finalState[b+k]);
 return {id,shiftM:Math.hypot(...p)*1000,deltaVMS:Math.hypot(...v)*1000};
});}
const zeroDeltas=deltas(zero),halleyDeltas=deltas(halley),tightDeltas=deltas(tight);
check(zeroDeltas.every(p=>p.shiftM===0&&p.deltaVMS===0),'massless visitor actual/reference natural states remain bitwise identical');
const massRatio=halleyMassKg/1.9885e30,mu=G*halleyMassKg;
const earth=fixture.bodies.find(b=>b.id==='earth'),mercury=fixture.bodies.find(b=>b.id==='mercury');
const approximateDistance=1e10-54.6*10*DAY-Math.hypot(...earth.positionKm);
const directAccelerationBoundMS2=1000*mu/approximateDistance**2;
const physicalScale={massKg:halleyMassKg,muKm3S2:mu,massRatioToSun:massRatio,
 farDistanceAU:1e10/AU,directEarthAccelerationEstimateMS2:directAccelerationBoundMS2,
 tenDayDirectVelocityScaleMS:directAccelerationBoundMS2*10*DAY,
 tenDayDirectDisplacementScaleM:.5*directAccelerationBoundMS2*(10*DAY)**2};
const numericalDifference=[];
for(const id of ['mercury','earth']){
 const i=halley.bodyIds.indexOf(id),o=i*6,b=halley.bodyCount*6+o;
 numericalDifference.push({id,referenceEndpointPositionDifferenceM:Math.hypot(...[0,1,2].map(k=>halley.finalState[b+k]-tight.finalState[b+k]))*1000,
 referenceEndpointVelocityDifferenceMS:Math.hypot(...[3,4,5].map(k=>halley.finalState[b+k]-tight.finalState[b+k]))*1000,
 actualMinusControlDefault:halleyDeltas[i],actualMinusControlTighter:tightDeltas[i]});
}
check(physicalScale.tenDayDirectVelocityScaleMS<1e-11,'far-Halley direct perturbation is physically minuscule');
// Current formatKm rounds sub-half-metre position to0m while velocity is unrestricted.
const formatted={position:`${Math.round(.0000001*1000)} m`,velocity:`${(1e-8).toExponential(2)} m/s`};
check(formatted.position==='0 m'&&formatted.velocity==='1.00e-8 m/s','existing formatting alone explains contradictory precision');
const report={checks,trail:{windowYears:20,sampleIntervals:480,spacingDays:spacing/DAY,samplesPerMercuryOrbit:period/spacing,angularStepDegrees:angle*180/Math.PI,circularChordSagittaKm:sagitta,circularChordSagittaFraction:sagitta/radius,dense128SagittaKm:denseSagitta},precision,translation,physicalScale,
 numerical:{bodyCount:37,durationDays:10,wallMs:performance.now()-started,runs:[zero,halley,tight].map(r=>({steps:r.steps,wallMs:r.diagnostics.wallMs,energyDrift:r.diagnostics.maximumDrift.map(b=>b.energy)})),zeroMassMaximumShiftM:Math.max(...zeroDeltas.map(x=>x.shiftM)),farHalleyMaximumShiftM:Math.max(...halleyDeltas.map(x=>x.shiftM)),farHalleyMaximumDeltaVMS:Math.max(...halleyDeltas.map(x=>x.deltaVMS)),innerPlanets:numericalDifference},formatted,
 limitations:'Far-Halley fixture is a controlled short numerical test, not the exact screenshot initial state. Local solver scales and playback thresholds are not global error bounds; correlated branch errors can cancel. Direct acceleration estimates omit indirect many-body sensitivity.'};
fs.writeFileSync(path.join(__dirname,'space-astra-trail-precision-audit-report.json'),JSON.stringify(report,null,2)+'\n');console.log(`${checks} trail/precision assertions passed`);console.log(JSON.stringify(report));
