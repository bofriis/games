/* Dense history for variable-topology, actual-only post-contact dynamics.
 * A topology transition is instantaneous at its measured event time; never
 * interpolate old bodies into new fragments. Only displayed history is evicted.
 */
function createDebrisPlayback(snapshot,options={}) {
  return {initial:snapshot,latest:snapshot,timeSeconds:snapshot.timeSeconds,frontier:snapshot.timeSeconds,
    segments:[],transitions:[{timeSeconds:snapshot.timeSeconds,snapshot}],events:[],
    maxBytes:options.maxBytes||16*1024*1024,maxSegments:options.maxSegments||64,bytes:0};
}
function debrisPlaybackBytes(segment) { return segment.frameTimes.byteLength+segment.frameStates.byteLength; }
function appendDebrisPlayback(history,result) {
  for(const segment of result.segments||[]) {
    if(segment.endTimeSeconds<segment.startTimeSeconds || segment.startTimeSeconds<history.frontier-1e-5)throw Error('Non-monotone debris history.');
    history.segments.push(segment);history.bytes+=debrisPlaybackBytes(segment);history.frontier=segment.endTimeSeconds;
  }
  for(const event of result.events||[]) {
    if(!history.events.some(item=>item.id===event.id)){
      history.events.push(event);
      if(event.postSnapshot)history.transitions.push({timeSeconds:event.timeSeconds,snapshot:event.postSnapshot});
    }
  }
  if(result.snapshot){history.latest=result.snapshot;history.frontier=Math.max(history.frontier,result.snapshot.timeSeconds);}
  pruneDebrisPlayback(history);
}
function pruneDebrisPlayback(history) {
  while(history.segments.length>1 && (history.segments.length>history.maxSegments || history.bytes>history.maxBytes)) {
    const first=history.segments[0];if(first.endTimeSeconds>history.timeSeconds)break;
    history.bytes-=debrisPlaybackBytes(first);history.segments.shift();
  }
  const earliest=debrisPlaybackEarliest(history);
  while(history.transitions.length>1 && history.transitions[1].timeSeconds<=earliest)history.transitions.shift();
  if(history.events.length>128)history.events.splice(0,history.events.length-128);
}
function reserveDebrisPlayback(history,incomingBytes,incomingSegments=1) {
  if(!Number.isFinite(incomingBytes)||incomingBytes<0||!Number.isInteger(incomingSegments)||incomingSegments<0)throw Error('Invalid debris history reservation.');
  if(incomingBytes>history.maxBytes||incomingSegments>history.maxSegments)return false;
  while(history.bytes+incomingBytes>history.maxBytes || history.segments.length+incomingSegments>history.maxSegments){
    const first=history.segments[0];
    if(!first||first.endTimeSeconds>history.timeSeconds)break;
    // The frontier snapshot substitutes for the final consumed dense page.
    // Never discard the only page when the displayed state still needs it.
    if(history.segments.length===1 && (history.latest.timeSeconds!==history.frontier || history.latest.timeSeconds>history.timeSeconds))break;
    history.bytes-=debrisPlaybackBytes(first);history.segments.shift();
  }
  pruneDebrisPlayback(history);
  return history.bytes+incomingBytes<=history.maxBytes && history.segments.length+incomingSegments<=history.maxSegments;
}
function debrisPlaybackEarliest(history) { return history.segments[0]?.startTimeSeconds ?? history.latest.timeSeconds; }
function sampleDebrisPlayback(history,time) {
  const t=Math.max(debrisPlaybackEarliest(history),Math.min(history.frontier,time));
  // Event times are already canonical world times. Tolerances here can expose
  // fragments before their measured birth or revive consumed bodies on rewind.
  const transition=[...history.transitions].reverse().find(item=>item.timeSeconds<=t);
  let segment=[...history.segments].reverse().find(item=>t>=item.startTimeSeconds && t<=item.endTimeSeconds);
  // A post-contact snapshot wins over the endpoint of the old topology.
  if(transition && t===transition.timeSeconds && (!segment || segment.startTimeSeconds<transition.timeSeconds))return {...transition.snapshot,timeSeconds:t};
  if(!segment){if(t===history.latest.timeSeconds)return history.latest;return transition?.snapshot||history.initial;}
  const times=segment.frameTimes,states=segment.frameStates,n=segment.bodies.length,stride=segment.frameStride||n*12;
  const local=t-segment.startTimeSeconds;let left=0,right=times.length-1;
  while(right-left>1){const mid=(left+right)>>1;if(times[mid]<=local)left=mid;else right=mid;}
  const h=times[right]-times[left],u=h>0?Math.max(0,Math.min(1,(local-times[left])/h)):0;
  const bodies=segment.bodies.map((body,i)=>{
    const a=left*stride+i*6,b=right*stride+i*6,positionKm=[],velocityKmS=[];
    for(let k=0;k<3;k++){
      // Interpolate displacements, not weighted absolute heliocentric positions.
      // Differentiating the latter subtracts huge nearly equal values and made
      // a round-trip through the time slider visibly change reported velocity.
      const p0=states[a+k],p1=states[b+k],v0=states[a+k+3],v1=states[b+k+3];
      if(h<=0||u===0){positionKm[k]=p0;velocityKmS[k]=v0;}
      else if(u===1){positionKm[k]=p1;velocityKmS[k]=v1;}
      else {const d=p1-p0,hv0=h*v0,hv1=h*v1,c2=3*d-2*hv0-hv1,c3=-2*d+hv0+hv1;
        positionKm[k]=p0+u*(hv0+u*(c2+u*c3));velocityKmS[k]=v0+u*(2*c2+3*u*c3)/h;}

    }
    return {...body,positionKm,velocityKmS};
  });
  return {timeSeconds:t,bodies,bookkeeping:transition?.snapshot.bookkeeping||history.initial.bookkeeping};
}
