/* Experimental targeter only; does not modify the production solver or HTML. */
const fs=require('node:fs'),path=require('node:path');
const {simulateNBody}=require('./space-astra-nbody-engine-source.js');
const file=process.argv[2]||path.join(__dirname,'space-astra-mars-strike-input.json');
const original=JSON.parse(fs.readFileSync(file,'utf8'));
const id=original.fixture.targetId,H=original.referenceOffsetSeconds;
const keep=new Set(['sun','mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','moon',id,'visitor']);
const targetOriginal=original.bodies.find(b=>b.id===id);
if(targetOriginal.parentIndex>=0)keep.add(original.bodies[targetOriginal.parentIndex].id);
const bodies=original.bodies.filter(b=>keep.has(b.id)).map(b=>({...b,positionKm:b.positionKm.slice(),velocityKmS:b.velocityKmS.slice()}));
for(const parent of bodies){
 const omitted=original.bodies.filter(b=>!keep.has(b.id)&&b.parentIndex>=0&&original.bodies[b.parentIndex].id===parent.id&&parent.id!=='sun');
 const total=parent.muKm3S2+omitted.reduce((s,b)=>s+b.muKm3S2,0);
 for(let k=0;k<3;k++){
  parent.positionKm[k]=(parent.positionKm[k]*parent.muKm3S2+omitted.reduce((s,b)=>s+b.positionKm[k]*b.muKm3S2,0))/total;
  parent.velocityKmS[k]=(parent.velocityKmS[k]*parent.muKm3S2+omitted.reduce((s,b)=>s+b.velocityKmS[k]*b.muKm3S2,0))/total;
 }
 parent.muKm3S2=total;
}
for(const b of bodies)b.parentIndex=b.parentIndex<0?-1:bodies.findIndex(p=>p.id===original.bodies[b.parentIndex].id);
const targetIndex=bodies.findIndex(b=>b.id===id),visitorIndex=bodies.findIndex(b=>b.id==='visitor');
const parameters={bodies,visitorIndex,targetIndex,durationSeconds:H,relativeTolerance:1e-8,positionToleranceKm:.1,velocityToleranceKmS:1e-8,
 framePositionToleranceKm:10,frameVelocityToleranceKmS:.1,maxFrameIntervalSeconds:86400,maxStoredFrames:84000,maxWallMs:15000,maxSteps:450000,sampleCount:2};
const initial=bodies[visitorIndex].positionKm.slice();
const norm=v=>Math.hypot(...v);
const add=(a,b,s=1)=>a.map((v,k)=>v+s*b[k]);
let calls=0;
function evaluate(delta){
 bodies[visitorIndex].positionKm=add(initial,delta);
 const r=simulateNBody(parameters);calls++;
 const residual=[0,1,2].map(k=>r.finalState[visitorIndex*6+k]-r.finalState[targetIndex*6+k]);
 const hit=r.contact?.ids.includes(id)&&r.contact.ids.includes('visitor');
 const v={delta:delta.slice(),residual,norm:norm(residual),hit,status:r.status,contact:r.contact,approach:r.targetApproach,timeSeconds:r.reachedTimeSeconds,steps:r.steps,frames:r.frameCount,wallMs:r.diagnostics.wallMs};
 console.log(JSON.stringify({call:calls,...v}));return v;
}
function solve(matrix,b){
 const a=matrix.map((row,i)=>[...row,b[i]]);
 for(let j=0;j<3;j++){
  let p=j;for(let k=j+1;k<3;k++)if(Math.abs(a[k][j])>Math.abs(a[p][j]))p=k;
  if(Math.abs(a[p][j])<1e-12)return null;
  [a[p],a[j]]=[a[j],a[p]];const d=a[j][j];for(let k=j;k<4;k++)a[j][k]/=d;
  for(let k=0;k<3;k++)if(k!==j){const f=a[k][j];for(let q=j;q<4;q++)a[k][q]-=f*a[j][q];}
 }
 return a.map(row=>row[3]);
}
const begin=performance.now();let delta=[0,0,0],base=evaluate(delta),history=[base];
for(let iteration=0;iteration<14&&!base.hit;iteration++){
 if(base.status!=='completed')break;
 const step=Math.max(100,Math.min(1e6,base.norm*.001));
 const columns=[];let hit=null;
 for(let j=0;j<3;j++){
  const d=delta.slice();d[j]+=step;const value=evaluate(d);if(value.hit){hit=value;break;}
  columns.push(value.residual.map((v,k)=>(v-base.residual[k])/step));
 }
 if(hit){base=hit;delta=hit.delta;history.push(hit);break;}
 const change=solve([0,1,2].map(row=>columns.map(col=>col[row])),base.residual.map(v=>-v));
 if(!change)break;
 const cap=Math.max(1e6,base.norm*2),length=norm(change);if(length>cap)for(let k=0;k<3;k++)change[k]*=cap/length;
 let improved=null;
 for(const weight of [1,.5,.25,.125]){
  const candidate=evaluate(add(delta,change,weight));
  if(candidate.hit||candidate.norm<base.norm){improved=candidate;break;}
 }
 if(!improved)break;delta=improved.delta;base=improved;history.push(base);
}
const report={input:file,model:'reduced major-body shooting prototype; full 37-body validation still required',bodies:bodies.map(b=>b.id),calls,wallMs:performance.now()-begin,history,result:base};
const output=file.replace(/\.json$/,'-shooting-report.json');fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,result:base,calls,wallMs:report.wallMs}));
