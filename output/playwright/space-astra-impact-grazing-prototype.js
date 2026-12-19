/* Experimental refinement from physical reduced-model states up to contact. */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const file=process.argv[2]||path.join(__dirname,'space-astra-mars-strike-30d-input.json');
const original=JSON.parse(fs.readFileSync(file,'utf8'));original.targetIndex=original.bodies.findIndex(b=>b.id===original.fixture.targetId);
let captured;
const context={performance,simulateNBody:input=>{captured=structuredClone(input);return simulateNBody(input);}};
vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'space-astra-impact-planner-source.js'),'utf8'),context);
const plan=context.planNBodyImpact(original);
if(!plan.success)throw Error('Base planning failed: '+plan.status);
const target=captured.targetIndex,visitor=captured.visitorIndex,mu=captured.bodies[target].muKm3S2+captured.bodies[visitor].muKm3S2,R=captured.bodies[target].radiusKm+captured.bodies[visitor].radiusKm;
function evaluate(position){
 captured.bodies[visitor].positionKm=position.slice();const result=simulateNBody(captured);
 const r=[0,1,2].map(k=>result.finalState[visitor*6+k]-result.finalState[target*6+k]),v=[0,1,2].map(k=>result.finalState[visitor*6+k+3]-result.finalState[target*6+k+3]);
 const h=[r[1]*v[2]-r[2]*v[1],r[2]*v[0]-r[0]*v[2],r[0]*v[1]-r[1]*v[0]],h2=h.reduce((s,x)=>s+x*x,0),energy=v.reduce((s,x)=>s+x*x,0)/2-mu/Math.hypot(...r);
 const q=h2/(mu*(1+Math.sqrt(Math.max(0,1+2*energy*h2/(mu*mu)))));
 return {position:position.slice(),q,status:result.status,contact:result.contact,timeSeconds:result.reachedTimeSeconds};
}
const ratio=Number(process.argv[3]||.9),goal=ratio*R;let current=evaluate(plan.plannedPositionKm),calls=1,history=[current];
for(let i=0;i<6&&Math.abs(current.q-goal)>10;i++){
 const gradient=[];
 for(let k=0;k<3;k++){const p=current.position.slice();p[k]+=1000;const t=evaluate(p);calls++;gradient.push((t.q-current.q)/1000);}
 const g2=gradient.reduce((s,x)=>s+x*x,0);if(g2<1e-12)break;
 const delta=gradient.map(x=>(goal-current.q)*x/g2),length=Math.hypot(...delta);if(length>5e5)for(let k=0;k<3;k++)delta[k]*=5e5/length;
 current=evaluate(current.position.map((x,k)=>x+delta[k]));calls++;history.push(current);
}
const planned=structuredClone(original);planned.bodies[planned.visitorIndex].positionKm=current.position;
const output=file.replace('-input.json',`-grazing-${ratio}-input-planned.json`),report=output.replace('.json','-refinement-report.json');
fs.writeFileSync(output,JSON.stringify(planned,null,2)+'\n');
// The validation harness expects a matching unchanged source fixture.
fs.writeFileSync(output.replace('-planned.json','.json'),JSON.stringify(original,null,2)+'\n');
fs.writeFileSync(report,JSON.stringify({plan,ratio,goal,calls,history,result:current},null,2)+'\n');
console.log(JSON.stringify({output,report,goal,calls,result:current}));
