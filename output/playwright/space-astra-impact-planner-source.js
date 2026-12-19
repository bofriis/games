/* Bounded reduced-model shooting guidance. Requires simulateNBody in this scope.
 * Only the proposed visitor position changes. The full coupled run must verify
 * first contact; this guidance never authorizes ignored collisions or a snap. */
function planNBodyImpact(input,onProgress) {
  const clock=typeof performance!=='undefined'?()=>performance.now():()=>Date.now(),start=clock();
  const original=input.bodies,target=input.targetIndex,visitor=input.visitorIndex;
  if(!Array.isArray(original)||!Number.isInteger(target)||!Number.isInteger(visitor)||target<0||visitor<0||target>=original.length||visitor>=original.length||target===visitor)throw new Error('Impact planning requires valid targetIndex and visitorIndex.');
  const horizon=input.referenceOffsetSeconds??input.durationSeconds/2;
  if(!Number.isFinite(horizon)||horizon<=0)throw new Error('Impact planning requires a positive time to T zero.');
  const keep=new Set(['sun','mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','moon',original[target].id,original[visitor].id]);
  if(original[target].parentIndex>=0)keep.add(original[original[target].parentIndex].id);
  const bodies=original.filter(body=>keep.has(body.id)).map(body=>({...body,positionKm:body.positionKm.slice(),velocityKmS:body.velocityKmS.slice()}));
  const collapsed=[];
  for(const parent of bodies){
    const omitted=original.filter(body=>!keep.has(body.id)&&body.parentIndex>=0&&original[body.parentIndex].id===parent.id&&parent.id!=='sun');
    if(!omitted.length)continue;
    const total=parent.muKm3S2+omitted.reduce((sum,body)=>sum+body.muKm3S2,0);
    for(let axis=0;axis<3;axis++){
      parent.positionKm[axis]=(parent.positionKm[axis]*parent.muKm3S2+omitted.reduce((sum,body)=>sum+body.positionKm[axis]*body.muKm3S2,0))/total;
      parent.velocityKmS[axis]=(parent.velocityKmS[axis]*parent.muKm3S2+omitted.reduce((sum,body)=>sum+body.velocityKmS[axis]*body.muKm3S2,0))/total;
    }
    parent.muKm3S2=total;collapsed.push({parentId:parent.id,bodyIds:omitted.map(body=>body.id)});
  }
  for(const body of bodies)body.parentIndex=body.parentIndex<0?-1:bodies.findIndex(parent=>parent.id===original[body.parentIndex].id);
  const targetIndex=bodies.findIndex(body=>body.id===original[target].id),visitorIndex=bodies.findIndex(body=>body.id===original[visitor].id);
  const initialPosition=original[visitor].positionKm.slice(),norm=vector=>Math.hypot(...vector),add=(a,b,scale=1)=>a.map((value,axis)=>value+scale*b[axis]);
  const maxMs=30000,maxEvaluations=100,maxIterations=14;
  let evaluations=0,iteration=0,best=null,failure=null,phase='intercept',grazingRefinement=null;
  const method='Reduced coupled major-body shooting; finite-difference Newton correction of visitor initial position, fixed initial velocity';
  function evaluate(correction){
    if(evaluations>=maxEvaluations||clock()-start>=maxMs){failure={status:'planning-budget'};return null;}
    bodies[visitorIndex].positionKm=add(initialPosition,correction);
    const result=simulateNBody({bodies,visitorIndex,targetIndex,durationSeconds:horizon,
      relativeTolerance:1e-8,positionToleranceKm:.1,velocityToleranceKmS:1e-8,
      framePositionToleranceKm:10,frameVelocityToleranceKmS:.1,maxFrameIntervalSeconds:86400,
      maxStoredFrames:84000,maxWallMs:Math.min(5000,Math.max(10,maxMs-(clock()-start))),maxSteps:100000,sampleCount:2});
    evaluations++;
    const contact=result.collision||result.contact;
    const targetContact=Boolean(contact?.branch==='actual'&&contact.pair.includes(targetIndex)&&contact.pair.includes(visitorIndex));
    const residual=[0,1,2].map(axis=>result.finalState[visitorIndex*6+axis]-result.finalState[targetIndex*6+axis]);
    const velocity=[0,1,2].map(axis=>result.finalState[visitorIndex*6+axis+3]-result.finalState[targetIndex*6+axis+3]);
    const h=[residual[1]*velocity[2]-residual[2]*velocity[1],residual[2]*velocity[0]-residual[0]*velocity[2],residual[0]*velocity[1]-residual[1]*velocity[0]];
    const mu=bodies[targetIndex].muKm3S2+bodies[visitorIndex].muKm3S2,h2=h.reduce((sum,value)=>sum+value*value,0),distanceKm=norm(residual);
    const energy=velocity.reduce((sum,value)=>sum+value*value,0)/2-mu/distanceKm;
    const periapsisKm=mu>0&&distanceKm>0?h2/(mu*(1+Math.sqrt(Math.max(0,1+2*energy*h2/(mu*mu))))):null;
    const value={correction:correction.slice(),residual,distanceKm,periapsisKm,targetContact,contact,timeSeconds:result.reachedTimeSeconds,solverStatus:result.status,approach:result.targetApproach||null};
    if(typeof onProgress==='function')onProgress({evaluations,iteration,phase,elapsedMs:clock()-start,distanceKm:value.distanceKm,bestDistanceKm:Math.min(best?.distanceKm??Infinity,value.distanceKm),targetContact,solverStatus:result.status});
    if(contact&&!targetContact){failure={status:'unrelated-contact',contact};return null;}
    if(!targetContact&&(!result.complete||result.reachedTimeSeconds<horizon)){failure={status:'planning-propagation-limit',solverStatus:result.status};return null;}
    return value;
  }
  function solve3(matrix,right){
    const a=matrix.map((row,index)=>[...row,right[index]]);
    for(let column=0;column<3;column++){
      let pivot=column;for(let row=column+1;row<3;row++)if(Math.abs(a[row][column])>Math.abs(a[pivot][column]))pivot=row;
      if(!Number.isFinite(a[pivot][column])||Math.abs(a[pivot][column])<1e-12)return null;
      [a[pivot],a[column]]=[a[column],a[pivot]];
      const divisor=a[column][column];for(let k=column;k<4;k++)a[column][k]/=divisor;
      for(let row=0;row<3;row++)if(row!==column){const multiple=a[row][column];for(let k=column;k<4;k++)a[row][k]-=multiple*a[column][k];}
    }
    const solution=a.map(row=>row[3]);return solution.every(Number.isFinite)?solution:null;
  }
  best=evaluate([0,0,0]);
  for(iteration=0;iteration<maxIterations&&best&&!best.targetContact&&!failure;iteration++){
    const step=Math.max(100,Math.min(1e6,best.distanceKm*.001)),columns=[];
    for(let axis=0;axis<3;axis++){
      const correction=best.correction.slice();correction[axis]+=step;
      const trial=evaluate(correction);if(!trial)break;
      if(trial.targetContact){best=trial;break;}
      columns.push(trial.residual.map((value,k)=>(value-best.residual[k])/step));
    }
    if(failure||best.targetContact)break;
    const change=solve3([0,1,2].map(row=>columns.map(column=>column[row])),best.residual.map(value=>-value));
    if(!change){failure={status:'singular-targeting'};break;}
    const length=norm(change),cap=Math.max(1e6,best.distanceKm*2);
    if(length>cap)for(let axis=0;axis<3;axis++)change[axis]*=cap/length;
    let improved=null;
    for(const weight of [1,.5,.25,.125]){
      const candidate=evaluate(add(best.correction,change,weight));
      if(!candidate)break;
      if(candidate.targetContact||candidate.distanceKm<best.distanceKm){improved=candidate;break;}
    }
    if(failure)break;
    if(!improved){failure={status:'no-convergence'};break;}
    best=improved;
  }
  // A compact massive visitor on a deep planet strike can accrete a moon first.
  // Aim for a grazing planetary surface trajectory instead. Osculating q is only
  // a guidance variable derived from valid pre-contact r,v; no body is crossed.
  const hasMoons=original[target].id!=='sun'&&original.some(body=>body.parentIndex===target);
  if(best?.targetContact&&hasMoons&&original[visitor].radiusKm>=original[target].radiusKm*.1&&original[visitor].muKm3S2>original[target].muKm3S2&&Number.isFinite(best.periapsisKm)){
    phase='grazing-refinement';
    const goal=.9*(original[target].radiusKm+original[visitor].radiusKm),before=evaluations;
    let current=best,retained=best,count=0;
    for(;count<6&&Math.abs(current.periapsisKm-goal)>10&&!failure;count++){
      const gradient=[];
      for(let axis=0;axis<3;axis++){
        const correction=current.correction.slice();correction[axis]+=1000;
        const trial=evaluate(correction);if(!trial)break;
        gradient.push((trial.periapsisKm-current.periapsisKm)/1000);
      }
      if(failure)break;
      const g2=gradient.reduce((sum,value)=>sum+value*value,0);
      if(!Number.isFinite(g2)||g2<1e-12)break;
      const change=gradient.map(value=>(goal-current.periapsisKm)*value/g2),length=norm(change);
      if(length>5e5)for(let axis=0;axis<3;axis++)change[axis]*=5e5/length;
      const candidate=evaluate(add(current.correction,change));if(!candidate)break;
      current=candidate;
      if(candidate.targetContact&&Math.abs(candidate.periapsisKm-goal)<Math.abs(retained.periapsisKm-goal))retained=candidate;
    }
    grazingRefinement={goalPeriapsisKm:goal,initialPeriapsisKm:best.periapsisKm,finalPeriapsisKm:retained.periapsisKm,evaluations:evaluations-before,iterations:count,converged:Math.abs(retained.periapsisKm-goal)<=10};
    best=retained;
  }
  const targetContact=Boolean(best?.targetContact),correction=best?.correction||[0,0,0];
  return {status:targetContact?'target-contact-predicted':failure?.status||'iteration-limit',success:targetContact,targetContact,
    plannedPositionKm:add(initialPosition,correction),positionCorrectionKm:correction.slice(),predictedContactTimeSeconds:targetContact?best.timeSeconds:null,
    evaluations,iterations:iteration,elapsedMs:clock()-start,reducedBodyCount:bodies.length,reducedBodyIds:bodies.map(body=>body.id),collapsed,
    method,grazingRefinement,verified:false,requiresFullModelValidation:true,targetId:original[target].id,visitorId:original[visitor].id,
    endpointDistanceKm:best?.distanceKm??null,predictedContact:targetContact?best.contact:null,targetApproach:best?.approach||null,
    reason:targetContact?'Reduced model reached the selected target surface; full model verification is still required.':failure?.status||'The bounded targeting iterations did not find target contact.',failure};
}
if(typeof module!=='undefined'&&module.exports)module.exports={planNBodyImpact};
