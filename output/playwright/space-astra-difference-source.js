/* Interpolate actual-minus-reference endpoint differences directly. This avoids
 * subtracting separately interpolated AU-scale positions/velocities. It reduces
 * cancellation in diagnostics; it does not improve the physical solver's accuracy
 * or establish an error bound. data uses [x,y,z,vx,vy,vz] states at each offset. */
function nbodyHermiteDifference(data,a,b,baselineA,baselineB,dt,u) {
  const positionKm=[],velocityKmS=[];
  for(let axis=0;axis<3;axis++) {
    const p0=data[a+axis]-data[baselineA+axis],v0=data[a+axis+3]-data[baselineA+axis+3];
    if(!dt || u===0){positionKm[axis]=p0;velocityKmS[axis]=v0;continue;}
    const p1=data[b+axis]-data[baselineB+axis],v1=data[b+axis+3]-data[baselineB+axis+3];
    if(u===1){positionKm[axis]=p1;velocityKmS[axis]=v1;continue;}
    const delta=p1-p0,c2=3*delta-dt*(2*v0+v1),c3=-2*delta+dt*(v0+v1);
    positionKm[axis]=p0+u*(dt*v0+u*(c2+u*c3));
    velocityKmS[axis]=v0+u*(2*c2+3*u*c3)/dt;
  }
  return {positionKm,velocityKmS};
}
if(typeof module!=='undefined'&&module.exports)module.exports={nbodyHermiteDifference};
