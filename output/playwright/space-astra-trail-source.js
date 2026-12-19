/* Recent physical trails, independent of sparse export/overview samples.
 * All times are global encounter seconds. Vertices come from the solver's
 * validated cubic Hermite curves. Bezier controls certify error; they are never
 * drawn as vertices. Bounds are per coordinate, in km, for both branches.
 * Pure API; no DOM, GPU, orbital-period assumptions or external dependencies.
 */
function createEncounterTrails(input,options={}) {
  if(!Array.isArray(input?.bodies)||!input.bodies.length)throw new Error('Trail input requires bodies.');
  const capacity=Math.max(3,Math.min(512,Math.floor(options.capacity||512))),ringCapacity=capacity-1;
  const settings={capacity,relativeTolerance:options.relativeTolerance??2e-4,minimumToleranceKm:options.minimumToleranceKm??.001,
    rootToleranceKm:options.rootToleranceKm??100,maxPiecesPerInterval:options.maxPiecesPerInterval??256};
  if(![settings.relativeTolerance,settings.minimumToleranceKm,settings.rootToleranceKm].every(value=>Number.isFinite(value)&&value>0))throw new Error('Trail tolerances must be finite and positive.');
  const sun=input.bodies.findIndex(body=>body.id==='sun'),n=input.bodies.length;
  const valid=index=>Number.isInteger(index)&&index>=0&&index<n;
  const trails=input.bodies.map((body,index)=>{
    const parent=index===input.visitorIndex&&valid(input.targetIndex)&&input.targetIndex!==index?input.targetIndex:
      valid(body.parentIndex)&&body.parentIndex!==index?body.parentIndex:sun>=0&&sun!==index?sun:-1;
    return {id:body.id,parent,head:0,count:0,times:new Float64Array(ringCapacity),positions:new Float64Array(ringCapacity*6),
      tolerances:new Float64Array(ringCapacity),anchor:new Float64Array(6),anchorTime:null,pending:new Float64Array(6),pendingTime:null,
      lower:new Float64Array(6),upper:new Float64Array(6),epsilon:Infinity,minOffset:Infinity,dropped:0,
      view:{times:new Float64Array(capacity+1),actual:new Float64Array((capacity+1)*3),baseline:new Float64Array((capacity+1)*3),
        tolerancesKm:new Float64Array(capacity+1),count:0,earliestTimeSeconds:null,latestTimeSeconds:null,truncated:false}};
  });
  return {bodyCount:n,settings,trails,throughTimeSeconds:null,startTimeSeconds:null,gaps:0,subdivisions:0,processedIntervals:0,droppedIntervals:0};
}

function encounterTrailPush(store,trail,time,point,tolerance) {
  const capacity=store.settings.capacity-1;
  let slot=(trail.head+trail.count)%capacity;
  if(trail.count===capacity){slot=trail.head;trail.head=(trail.head+1)%capacity;trail.dropped++;}else trail.count++;
  trail.times[slot]=time;trail.positions.set(point,slot*6);trail.tolerances[slot]=tolerance;
}

function encounterTrailResetBody(store,trail,time,point) {
  trail.head=0;trail.count=0;trail.anchorTime=trail.pendingTime=time;
  trail.anchor.set(point);trail.pending.set(point);trail.lower.fill(-Infinity);trail.upper.fill(Infinity);
  trail.epsilon=Infinity;trail.minOffset=Infinity;
  encounterTrailPush(store,trail,time,point,NaN);
}

function encounterTrailCommit(store,trail) {
  if(trail.pendingTime>trail.anchorTime)encounterTrailPush(store,trail,trail.pendingTime,trail.pending,trail.epsilon);
  trail.anchorTime=trail.pendingTime;trail.anchor.set(trail.pending);
  trail.lower.fill(-Infinity);trail.upper.fill(Infinity);trail.epsilon=Infinity;trail.minOffset=Infinity;
}

function encounterTrailSplit(control,fraction=.5) {
  const mix=(a,b)=>a.map((value,i)=>value+(b[i]-value)*fraction);
  const a=mix(control[0],control[1]),b=mix(control[1],control[2]),c=mix(control[2],control[3]);
  const d=mix(a,b),e=mix(b,c),point=mix(d,e);
  return [[control[0],a,d,point],[point,e,c,control[3]]];
}

function encounterTrailCurve(chunk,bodyIndex,n,left,right,start,end) {
  const t0=chunk.frameTimes[left],t1=chunk.frameTimes[right],dt=t1-t0,data=chunk.frameStates;
  const control=Array.from({length:4},()=>new Array(6));
  for(let branch=0;branch<2;branch++) {
    const a=(left*2*n+branch*n+bodyIndex)*6,b=(right*2*n+branch*n+bodyIndex)*6;
    for(let axis=0;axis<3;axis++) {
      const k=branch*3+axis;
      control[0][k]=data[a+axis];control[1][k]=data[a+axis]+data[a+axis+3]*dt/3;
      control[2][k]=data[b+axis]-data[b+axis+3]*dt/3;control[3][k]=data[b+axis];
    }
  }
  let clipped=control;
  if(end<t1)clipped=encounterTrailSplit(clipped,(end-t0)/dt)[0];
  if(start>t0)clipped=encounterTrailSplit(clipped,(start-t0)/(end-t0))[1];
  return clipped;
}

function encounterTrailTolerance(store,trail,curve,parentCurve) {
  const settings=store.settings;
  if(!parentCurve)return settings.rootToleranceKm;
  let distance=Infinity;
  for(let branch=0;branch<2;branch++) {
    let square=0;
    for(let axis=0;axis<3;axis++) {
      const k=branch*3+axis,values=curve.map((point,i)=>point[k]-parentCurve[i][k]);
      const low=Math.min(...values),high=Math.max(...values),nearest=low>0?low:high<0?-high:0;
      square+=nearest*nearest;
    }
    // The relative curve lies in its Bezier bounding box. Distance to that box
    // is a conservative lower bound on parent separation throughout the step.
    distance=Math.min(distance,Math.sqrt(square));
  }
  return Math.max(settings.minimumToleranceKm,distance*settings.relativeTolerance);
}

function encounterTrailExtend(trail,start,end,control,tolerance) {
  const epsilon=Math.min(trail.epsilon,tolerance),lower=Array.from(trail.lower),upper=Array.from(trail.upper);
  let minOffset=trail.minOffset;
  if(epsilon<trail.epsilon && Number.isFinite(trail.epsilon) && Number.isFinite(minOffset)) {
    // Tighten every previous inequality conservatively without retaining its
    // controls. All previous offsets are >= minOffset, so this cannot admit an
    // old point outside the new, smaller tolerance.
    const tighten=(trail.epsilon-epsilon)/minOffset;
    for(let k=0;k<6;k++){lower[k]+=tighten;upper[k]-=tighten;}
  }
  for(let j=0;j<4;j++) {
    const offset=start+(end-start)*j/3-trail.anchorTime;
    if(offset<=0){for(let k=0;k<6;k++)if(Math.abs(control[j][k]-trail.anchor[k])>epsilon)return false;continue;}
    minOffset=Math.min(minOffset,offset);
    for(let k=0;k<6;k++) {
      lower[k]=Math.max(lower[k],(control[j][k]-trail.anchor[k]-epsilon)/offset);
      upper[k]=Math.min(upper[k],(control[j][k]-trail.anchor[k]+epsilon)/offset);
    }
  }
  const duration=end-trail.anchorTime;if(!(duration>0))return false;
  for(let k=0;k<6;k++){const slope=(control[3][k]-trail.anchor[k])/duration;if(slope<lower[k]||slope>upper[k])return false;}
  trail.lower.set(lower);trail.upper.set(upper);trail.epsilon=epsilon;trail.minOffset=minOffset;
  trail.pendingTime=end;trail.pending.set(control[3]);return true;
}

function encounterTrailAccept(store,trail,start,end,control,tolerance,budget,depth=0) {
  if(encounterTrailExtend(trail,start,end,control,tolerance))return true;
  if(trail.pendingTime>trail.anchorTime) {
    encounterTrailCommit(store,trail);
    if(encounterTrailExtend(trail,start,end,control,tolerance))return true;
  }
  const middle=start+(end-start)/2;
  if(depth>=20 || !(middle>start&&middle<end) || ++budget.pieces>store.settings.maxPiecesPerInterval)return false;
  const [left,right]=encounterTrailSplit(control);store.subdivisions++;
  return encounterTrailAccept(store,trail,start,middle,left,tolerance,budget,depth+1)
    && encounterTrailAccept(store,trail,middle,end,right,tolerance,budget,depth+1);
}

function appendEncounterTrailChunk(store,chunk,options={}) {
  const times=chunk?.frameTimes,data=chunk?.frameStates,n=store.bodyCount;
  if(!times?.length || data?.length!==times.length*n*12)throw new Error('Invalid dense trail frames.');
  const cutoff=Math.min(options.throughTimeSeconds??Infinity,times[times.length-1]);
  if(!Number.isFinite(cutoff)||cutoff<times[0] || store.throughTimeSeconds!==null&&cutoff<=store.throughTimeSeconds)return store;
  for(let frame=0;frame<times.length;frame++)if(!Number.isFinite(times[frame])||frame&&times[frame]<=times[frame-1])throw new Error('Trail frame times must increase.');
  const pointAtFrame=(frame,index)=>{const point=new Array(6);for(let branch=0;branch<2;branch++)for(let k=0;k<3;k++)point[branch*3+k]=data[(frame*2*n+branch*n+index)*6+k];return point;};
  if(store.throughTimeSeconds===null || times[0]>store.throughTimeSeconds) {
    if(store.throughTimeSeconds!==null)store.gaps++;
    store.startTimeSeconds=store.throughTimeSeconds=times[0];
    for(let body=0;body<n;body++)encounterTrailResetBody(store,store.trails[body],times[0],pointAtFrame(0,body));
  }
  for(let right=1;right<times.length;right++) {
    if(times[right]<=store.throughTimeSeconds)continue;
    const start=Math.max(times[right-1],store.throughTimeSeconds),end=Math.min(times[right],cutoff);
    if(!(end>start))break;
    const curves=Array.from({length:n},(_,body)=>encounterTrailCurve(chunk,body,n,right-1,right,start,end));
    for(let body=0;body<n;body++) {
      const trail=store.trails[body],curve=curves[body];
      const tolerance=encounterTrailTolerance(store,trail,curve,trail.parent>=0?curves[trail.parent]:null);
      // A discontinuous replacement checkpoint must never create a connecting
      // line across states that were not integrated together.
      if(curve[0].some((value,k)=>!Number.isFinite(value)||Math.abs(value-trail.pending[k])>store.settings.minimumToleranceKm)) {
        encounterTrailResetBody(store,trail,start,curve[0]);store.gaps++;
      }
      if(!curve.every(point=>point.every(Number.isFinite)))throw new Error('Trail positions and velocities must be finite.');
      if(!encounterTrailAccept(store,trail,start,end,curve,tolerance,{pieces:0})) {
        // Bound pathological input work without fabricating an unresolved arc.
        encounterTrailResetBody(store,trail,end,curve[3]);store.droppedIntervals++;
      }
    }
    store.throughTimeSeconds=end;store.processedIntervals++;
    if(end>=cutoff)break;
  }
  return store;
}

function encounterTrailVerticesAt(store,bodyIndex,timeSeconds,currentActual,currentBaseline) {
  const trail=store.trails[bodyIndex];if(!trail)throw new Error('Unknown trail body.');
  const view=trail.view;view.count=0;view.earliestTimeSeconds=view.latestTimeSeconds=null;
  view.truncated=trail.dropped>0;
  const write=(time,point,tolerance,offset=0)=>{const i=view.count++;view.times[i]=time;for(let k=0;k<3;k++){view.actual[i*3+k]=point[offset+k];view.baseline[i*3+k]=point[offset+3+k];}view.tolerancesKm[i]=tolerance;};
  for(let i=0;i<trail.count;i++) {
    const slot=(trail.head+i)%(store.settings.capacity-1),time=trail.times[slot];if(time>timeSeconds)break;
    write(time,trail.positions,trail.tolerances[slot],slot*6);
  }
  if(trail.pendingTime!==null&&trail.pendingTime<=timeSeconds&&(!view.count||trail.pendingTime>view.times[view.count-1]))write(trail.pendingTime,trail.pending,trail.epsilon);
  // Do not join an empty/missing interval or a time beyond processed data. At a
  // cold seek the coordinator rebuilds this store before drawing its history.
  if(view.count && timeSeconds===store.throughTimeSeconds && timeSeconds>view.times[view.count-1]
      && currentActual?.length===3 && currentBaseline?.length===3
      && [...currentActual,...currentBaseline].every(Number.isFinite)) {
    write(timeSeconds,[...currentActual,...currentBaseline],trail.epsilon);
  }
  if(view.count){view.earliestTimeSeconds=view.times[0];view.latestTimeSeconds=view.times[view.count-1];}
  return view;
}

function encounterTrailDiagnostics(store) {
  if(!store)return null;
  return {throughTimeSeconds:store.throughTimeSeconds,startTimeSeconds:store.startTimeSeconds,
    capacityPerBody:store.settings.capacity,tolerancePerAxis:true,relativeTolerance:store.settings.relativeTolerance,
    minimumToleranceKm:store.settings.minimumToleranceKm,rootToleranceKm:store.settings.rootToleranceKm,
    processedIntervals:store.processedIntervals,subdivisions:store.subdivisions,gaps:store.gaps,droppedIntervals:store.droppedIntervals,
    storedPoints:store.trails.map(trail=>({id:trail.id,count:trail.count+(trail.pendingTime>trail.anchorTime?1:0),discarded:trail.dropped})),
    bytes:store.trails.reduce((sum,t)=>sum+t.times.byteLength+t.positions.byteLength+t.tolerances.byteLength+t.anchor.byteLength+t.pending.byteLength+t.lower.byteLength+t.upper.byteLength+t.view.times.byteLength+t.view.actual.byteLength+t.view.baseline.byteLength+t.view.tolerancesKm.byteLength,0)};
}

if(typeof module!=='undefined'&&module.exports)module.exports={createEncounterTrails,appendEncounterTrailChunk,encounterTrailVerticesAt,encounterTrailDiagnostics};
