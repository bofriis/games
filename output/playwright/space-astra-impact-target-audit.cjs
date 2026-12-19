// Read-only targeting audit: real saved natural ephemerides + exact packaged launch helpers.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const html=fs.readFileSync(path.resolve(__dirname,'../../space-openai-6.0-astra-ultra.html'),'utf8');
const source=id=>html.match(new RegExp('<script[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1];
const fn=name=>{const start=html.indexOf('    function '+name+'('),end=html.indexOf('\n    function ',start+1);assert(start>=0&&end>start);return html.slice(start,end);};
const tenYear=process.argv.includes('--ten-year'),planOnly=process.argv.includes('--plan-only'),windowLabel=tenYear?'10y':'30d';
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,tenYear?'space-astra-mars-strike-input.json':'space-astra-mars-strike-30d-input.json'),'utf8'));
const context={performance,Math,Float64Array,Float32Array,Int32Array,Uint32Array,console};vm.createContext(context);vm.runInContext(source('nbodyEngineSource')+'\n'+source('impactPlannerSource'),context);
const ids=process.argv.slice(2).filter(x=>!x.startsWith('--'));if(!ids.length)ids.push('chicxulub','halley','rogue-jupiter','rogue-star');
const report={sourceHash:createHash('sha256').update(html).digest('hex'),fixture:`Saved real T0=2027-03-07T23:27 ±${windowLabel} natural states; exact packaged local launch helpers with Earth target and selected catalogue visitor`,cases:[]};
for(const id of ids){
 const line=html.split('\n').find(line=>line.includes('{ id:"'+id+'", name:'));assert(line,id);
 const visitor=new Function('SOLAR_MASS_KG','JUPITER_MASS_KG','color','style','return ('+line.trim().replace(/,$/,'')+');')(1.98847e30,1.89813e27,x=>x,(...x)=>x);
 const input=structuredClone(fixture),targetIndex=input.bodies.findIndex(b=>b.id==='earth'),target=input.bodies[targetIndex],H=input.referenceOffsetSeconds;
 const helpers={encounter:{horizonDays:H/86400,periapsisRadii:.5,speedKmS:visitor.speedKmS,inclinationDeg:20,headingDeg:45,path:new Float32Array(9)},encounterVisitor:()=>visitor,encounterTarget:()=>target,encounterBodyGM:()=>target.muKm3S2,
  DEG:Math.PI/180,GRAVITATIONAL_CONSTANT:6.67430e-11,BODY_UNITS_PER_KM:1,add3:(a,b)=>a.map((v,i)=>v+b[i]),scale3:(a,s)=>a.map(v=>v*s),normalize3:a=>a.map(v=>v/Math.hypot(...a)),length3:a=>Math.hypot(...a),updateEncounterPosition:()=>{}};
 vm.createContext(helpers);vm.runInContext(['hyperbolicTimeFromAnomaly','solveHyperbolicAnomaly','encounterLocalState','configureEncounterGeometry'].map(fn).join('\n')+'\nconfigureEncounterGeometry();',helpers);
 const relative=helpers.encounterLocalState(-H);
 input.bodies[input.visitorIndex]={id:'visitor',name:visitor.name,muKm3S2:6.67430e-11*visitor.massKg/1e9,radiusKm:visitor.radiusKm,parentIndex:-1,positionKm:target.positionKm.map((v,i)=>v+relative.positionKm[i]),velocityKmS:target.velocityKmS.map((v,i)=>v+relative.velocityKmS[i])};
 input.targetIndex=targetIndex;input.fixture={...fixture.fixture,targetId:'earth',visitorId:id,speedInfinityKmS:visitor.speedKmS,conic:helpers.encounter.conic};
 const before=JSON.stringify(input),started=performance.now();let last=started;
 const plan=context.planNBodyImpact(input,progress=>{if(performance.now()-last>5000){console.log('PROGRESS',id,JSON.stringify(progress));last=performance.now();}});
 assert.equal(JSON.stringify(input),before,'Planner must preserve supplied input');
 const item={visitor:id,plan,plannerWallMs:performance.now()-started};report.cases.push(item);
 console.log('PLAN',id,JSON.stringify({status:plan.status,evaluations:plan.evaluations,elapsedMs:plan.elapsedMs,predictedContact:plan.predictedContact,reason:plan.reason}));
 if(plan.success){
  const planned=structuredClone(input);planned.bodies[input.visitorIndex].positionKm=Array.from(plan.plannedPositionKm);
  for(let i=0;i<input.bodies.length;i++){assert.deepEqual(planned.bodies[i].velocityKmS,input.bodies[i].velocityKmS);if(i!==input.visitorIndex)assert.deepEqual(planned.bodies[i],input.bodies[i]);}
  if(!planOnly){
   const solved=context.simulateNBody(planned);item.full={status:solved.status,collision:solved.collision,targetApproach:solved.targetApproach,wallMs:solved.diagnostics.wallMs};
   item.verifiedTargetContact=solved.collision?.branch==='actual'&&solved.collision.ids.includes('earth')&&solved.collision.ids.includes('visitor');
   console.log('FULL',id,JSON.stringify(item.full));
  }
  fs.writeFileSync(path.join(__dirname,'space-astra-impact-earth-'+id+'-'+windowLabel+'-input.json'),JSON.stringify(input,null,2));
  fs.writeFileSync(path.join(__dirname,'space-astra-impact-earth-'+id+'-'+windowLabel+'-input-planned.json'),JSON.stringify(planned,null,2));
 }
 fs.writeFileSync(path.join(__dirname,'space-astra-impact-target-audit'+(tenYear?'-10y':'')+'-report.json'),JSON.stringify(report,null,2));
}
console.log('SUMMARY',JSON.stringify(report.cases.map(c=>({visitor:c.visitor,planner:c.plan.status,full:c.full?.status,collision:c.full?.collision?.ids,verified:c.verifiedTargetContact}))));
