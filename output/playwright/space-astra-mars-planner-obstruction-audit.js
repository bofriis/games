'use strict';
// Synthetic, actual-gravity proof that one rejected Jacobian probe is not
// evidence that no valid moving-target intercept exists. No production edits.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const input={bodies:[
 {id:'mars',name:'Mars',muKm3S2:42828.37362,radiusKm:3389.5,positionKm:[0,0,0],velocityKmS:[0,1,0],parentIndex:-1},
 {id:'moon',name:'Synthetic10km secondary',muKm3S2:1e-6,radiusKm:10,positionKm:[-50000,5100,0],velocityKmS:[0,0,0],parentIndex:0},
 {id:'visitor',name:'Synthetic1km visitor',muKm3S2:1e-8,radiusKm:1,positionKm:[-100000,5000,0],velocityKmS:[100,0,0],parentIndex:-1}
],targetIndex:0,visitorIndex:2,durationSeconds:2000,referenceOffsetSeconds:1000,maxWallMs:1000,maxSteps:100000,maxStoredFrames:5000};
const evaluations=[];
function solve(candidate){const result=simulateNBody(candidate);evaluations.push({position:candidate.bodies[candidate.visitorIndex].positionKm.slice(),status:result.status,pair:result.collision?.ids||null,time:result.reachedTimeSeconds});return result;}
const c={simulateNBody:solve,performance};vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/space-astra-impact-planner-source.js','utf8'),c);
const before=JSON.stringify(input),plan=c.planNBodyImpact(input);
assert.equal(JSON.stringify(input),before);
assert.equal(plan.success,false);assert.equal(plan.status,'unrelated-contact');
assert.equal(plan.evaluations,3);assert.deepEqual(evaluations[2].pair,['moon','visitor']);
assert.equal(evaluations[0].status,'completed');assert.equal(evaluations[1].status,'completed');
const valid=structuredClone(input);valid.bodies[2].positionKm[1]=1000;const direct=simulateNBody(valid);
assert.equal(direct.status,'contact');assert.deepEqual(direct.collision.ids,['mars','visitor']);
assert.equal(direct.collision.branch,'actual');assert.ok(direct.reachedTimeSeconds>900&&direct.reachedTimeSeconds<1000);
const off=0,visitorOff=2*6,r=Math.hypot(...[0,1,2].map(k=>direct.finalState[visitorOff+k]-direct.finalState[off+k]));
assert.ok(Math.abs(r-3390.5)<1e-6);assert.ok(direct.finalState[1]>900,'Mars is moving, not a frozen destination');
const negativeProbe=structuredClone(input);negativeProbe.bodies[2].positionKm[1]-=100;negativeProbe.durationSeconds=1000;const safeProbe=simulateNBody(negativeProbe);
assert.equal(safeProbe.status,'completed','Opposite Jacobian probe is viable');
console.log(JSON.stringify({status:'passed',assertions:14,plan:{status:plan.status,evaluations:plan.evaluations},evaluations,viableOppositeProbe:safeProbe.status,validTargetContact:{ids:direct.collision.ids,timeSeconds:direct.reachedTimeSeconds,distanceKm:r,targetYKm:direct.finalState[1]},productionChanged:false},null,2));
