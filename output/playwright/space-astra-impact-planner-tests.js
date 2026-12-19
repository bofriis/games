const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const source=fs.readFileSync(path.join(__dirname,'space-astra-impact-planner-source.js'),'utf8');
function planner(solver=simulateNBody){const context={simulateNBody:solver,performance};vm.createContext(context);vm.runInContext(source,context);return context.planNBodyImpact;}
function fixture(name){const input=JSON.parse(fs.readFileSync(path.join(__dirname,name),'utf8'));input.targetIndex=input.bodies.findIndex(body=>body.id===input.fixture.targetId);return input;}
const input=fixture('space-astra-mars-strike-30d-input.json'),before=JSON.stringify(input),progress=[];
const plan=planner()(input,item=>progress.push(item));let checks=0;
function check(value,message){assert.ok(value,message);checks++;}
check(plan.success&&plan.targetContact&&plan.status==='target-contact-predicted','actual reduced solver detects selected surface contact');
check(plan.verified===false&&plan.requiresFullModelValidation===true,'guidance never claims full-model impact verification');
check(plan.predictedContactTimeSeconds>0&&plan.predictedContactTimeSeconds<input.referenceOffsetSeconds,'predicted contact lies inside the integrated inbound window');
check(plan.predictedContact.ids.includes('mars')&&plan.predictedContact.ids.includes('visitor'),'predicted contact identifies the selected target and visitor');
check(JSON.stringify(input)===before,'all original initial states and metadata remain unmutated');
check(plan.evaluations===progress.length&&progress.every(item=>Number.isFinite(item.distanceKm)),'every candidate emits finite targeting progress');
check(plan.reducedBodyCount===11&&plan.collapsed.some(item=>item.parentId==='mars'&&item.bodyIds.includes('phobos')),'reduced model keeps major bodies and records collapsed moon masses');
check(plan.grazingRefinement?.converged&&Math.abs(plan.grazingRefinement.finalPeriapsisKm-plan.grazingRefinement.goalPeriapsisKm)<=10,'grazing refinement reaches its physical osculating-periapsis goal');
check(plan.grazingRefinement.finalPeriapsisKm>input.bodies[input.visitorIndex].radiusKm,'grazing guidance avoids the deep white-dwarf transit through the planetary centre');
const repeated=planner()(input);
check(JSON.stringify(plan.plannedPositionKm)===JSON.stringify(repeated.plannedPositionKm),'identical inputs produce a deterministic launch correction');
function failedSolver(contact){return candidate=>({complete:false,status:contact?'contact':'time-limit',reachedTimeSeconds:10,finalState:new Float64Array(candidate.bodies.length*12),contact,collision:contact});}
const partial=planner(failedSolver(null))(input);
check(!partial.success&&partial.status==='planning-propagation-limit'&&partial.evaluations===1,'truncated propagation is not treated as an endpoint residual');
const unrelated=planner(failedSolver({branch:'actual',pair:[0,10],ids:['sun','visitor'],timeSeconds:10}))(input);
check(!unrelated.success&&unrelated.status==='unrelated-contact'&&unrelated.evaluations===1,'an earlier different contact stops targeting explicitly');
assert.throws(()=>planner()({...input,targetIndex:undefined}));checks++;
const fullInput=structuredClone(input);fullInput.bodies[fullInput.visitorIndex].positionKm=Array.from(plan.plannedPositionKm);
const full=simulateNBody(fullInput);
check(full.collision?.branch==='actual'&&full.collision.ids.includes('mars')&&full.collision.ids.includes('visitor'),'formal planner candidate reaches Mars as the first full37 physical contact');
check(full.targetApproach&&Math.abs(full.targetApproach.distanceKm-10389.5)<1e-6,'full37 verification stops at the actual sum of physical radii');
console.log(`${checks} impact planner assertions passed`);
console.log(JSON.stringify({evaluations:plan.evaluations,elapsedMs:plan.elapsedMs,predictedContactTimeSeconds:plan.predictedContactTimeSeconds,reducedBodyCount:plan.reducedBodyCount}));
