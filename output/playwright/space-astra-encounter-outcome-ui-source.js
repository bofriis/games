    // Integration: optional #encounterOutcome, #encounterApproachReadout and
    // #encounterEventView nodes; call updateEncounterOutcomeUI from the normal
    // encounter UI refresh, and bind the button click to viewEncounterOutcome.
    // Call finishEncounterOutcomeView AFTER a requested physical state activates
    // (end of updateEncounterPosition is suitable). Cancel a pending view on a
    // newer manual seek, Clear/configuration, or manual camera manipulation.
    // The stream seek itself may cancel an older request: this handler creates
    // its new camera request only after initiating the seek.

    function encounterOutcomeSpeed(value) {
      return `${value.toLocaleString("en-GB", {maximumFractionDigits:value < 1 ? 4 : 2})} km/s`;
    }

    function encounterOutcomeDetails() {
      const target=encounterTarget(),visitor=encounterVisitor(),sim=encounter.simulation,impact=encounter.impact;
      const postContact=Boolean(impact);
      const a=encounter.currentBodies[target.id],b=encounter.currentBodies.visitor;
      const radiusSum=target.radiusKm+visitor.radiusKm;
      let live=null;
      if(a && b) {
        const r=subtract3(b.positionKm,a.positionKm),v=subtract3(b.velocityKmS,a.velocityKmS),distance=length3(r);
        const liveRadiusSum=(postContact&&Number.isFinite(a.radiusKm)?a.radiusKm:target.radiusKm)+(postContact&&Number.isFinite(b.radiusKm)?b.radiusKm:visitor.radiusKm);
        live={distanceKm:distance,surfaceGapKm:distance-liveRadiusSum,relativeSpeedKmS:length3(v),radialSpeedKmS:distance>0?dot3(r,v)/distance:0};
      }
      const collision=sim?.collision,ids=collision?.ids || collision?.bodyIds || [];
      const targetContact=collision?.branch==="actual" && ids.includes(target.id) && ids.includes("visitor");
      const approach=sim?.targetApproach;
      const validApproach=approach && Number.isFinite(approach.timeSeconds) && Number.isFinite(approach.distanceKm)
        && approach.timeSeconds>=0 && approach.timeSeconds<=sim.reachedTimeSeconds+1e-4 && approach.distanceKm>=0;
      const event=postContact?null:targetContact && Number.isFinite(collision.timeSeconds)
        ? {kind:"contact",timeSeconds:collision.timeSeconds,distanceKm:radiusSum}
        : validApproach ? {kind:"closest",timeSeconds:approach.timeSeconds,distanceKm:approach.distanceKm,relativeSpeedKmS:approach.relativeSpeedKmS} : null;
      let outcome;
      if(postContact) {
        const contactIds=[impact.contact?.targetId,impact.contact?.visitorId].filter(Boolean);
        const names=contactIds.map(id=>id==="visitor"?visitor.name:bodyById.get(id)?.name||id).join(" / ");
        const firstTime=Number.isFinite(impact.contact?.timeSeconds)?impact.contact.timeSeconds:collision?.timeSeconds;
        outcome=`${names||"First physical"} contact reached${Number.isFinite(firstTime)?` at ${formatEncounterTime(encounterTimeSeconds(firstTime))}`:""}. ${impact.snapshot?"Surviving bodies and resolved fragments continue under mutual gravity; later contacts are recorded in the collision list.":"Resolving the contact into surviving bodies and debris."}`;
      } else if(!sim) {
        outcome=encounter.passageId==="impact"
          ? `Surface aim selected at ${target.name}. Contact is intended; the coupled calculation will determine whether it happens.`
          : `The coupled calculation will determine the actual approach to ${target.name}.`;
      } else if(targetContact) {
        const atContact=encounter.currentTimeSeconds>=collision.timeSeconds-1e-4;
        outcome=atContact
          ? `${visitor.name} has reached ${target.name}'s surface. The incoming trajectory ends here; surviving bodies and debris continue from this measured contact.`
          : `${target.name} contact computed at ${formatEncounterTime(encounterTimeSeconds(collision.timeSeconds))}. Playback has not reached contact; debris dynamics start at displayed contact.`;
      } else if(collision) {
        const names=ids.map(id=>id==="visitor"?visitor.name:bodyById.get(id)?.name || id).join(" / ");
        outcome=`${collision.branch==="baseline"?"Reference-run contact":"Contact involving other bodies"}: ${names}. Calculation stops there; no ${target.name}–visitor contact is recorded.`;
      } else if(sim.status==="completed") {
        outcome=`No ${target.name}–visitor contact occurred in the completed window.`;
      } else {
        outcome=`No ${target.name}–visitor contact computed through ${formatEncounterTime(encounterTimeSeconds(sim.reachedTimeSeconds))}. ${sim.status==="streaming"?"The calculation continues.":"The requested window is incomplete."}`;
      }
      if(validApproach && !targetContact && !postContact) {
        const gap=approach.distanceKm-radiusSum;
        outcome+=` Closest computed surface gap: ${gap<-.001?`overlap of ${formatKm(-gap)}`:formatKm(Math.max(0,gap))} at ${formatEncounterTime(encounterTimeSeconds(approach.timeSeconds))}.`;
      }
      let approachText="Physical approach readout becomes available when the initial state is ready.";
      if(live) {
        const gap=live.surfaceGapKm;
        const gapLabel=gap<-.001?`Surface overlap ${formatKm(-gap)}`:`Surface gap ${formatKm(Math.max(0,gap))}`;
        const motion=Math.abs(live.radialSpeedKmS)<1e-6?"Range momentarily stationary"
          : `${live.radialSpeedKmS<0?"Closing":"Receding"} at ${encounterOutcomeSpeed(Math.abs(live.radialSpeedKmS))}`;
        approachText=`${target.name} ↔ ${visitor.name}: ${gapLabel} · ${motion} · relative speed ${encounterOutcomeSpeed(live.relativeSpeedKmS)}.`;
      } else if(postContact) {
        approachText=impact.snapshot
          ? "The original contact pair has merged or fragmented; its two-body surface gap is no longer defined. Use the live bodies and recorded collision events."
          : "Contact reached; waiting for the first post-contact physical state.";
      }
      return {targetId:target.id,targetContact,postContact,event,live,outcome,approachText};
    }

    function updateEncounterOutcomeUI() {
      const result=encounterOutcomeDetails();
      const outcome=$("encounterOutcome"),readout=$("encounterApproachReadout"),button=$("encounterEventView");
      if(outcome && outcome.textContent!==result.outcome)outcome.textContent=result.outcome;
      if(outcome)outcome.dataset.outcome=result.postContact?"post-contact":result.targetContact?"contact":encounter.simulation?.status==="completed"?"no-contact":"pending";
      if(readout && readout.textContent!==result.approachText)readout.textContent=result.approachText;
      if(button)updateEncounterButton(button,result.postContact?"First contact reached":result.event?.kind==="contact"?"View contact":"View closest approach",!encounter.visible || !result.event);
    }

    function cancelEncounterOutcomeView() {
      encounter.pendingOutcomeView=null;
      encounter.eventCamera=null;
    }

    // Minimal enclosing sphere, then a perpendicular viewing direction. Radii
    // and positions are all physical kilometres; no radius exaggeration occurs.
    function encounterOutcomeCameraGeometry(targetPosition,visitorPosition,targetRadius,visitorRadius,relativeVelocity,aspect,preferredEyeDirection,viewportScale={x:1,y:1}) {
      const relative=subtract3(visitorPosition,targetPosition),distance=length3(relative);
      const direction=distance>0?scale3(relative,1/distance):[1,0,0];
      let centre,radius;
      if(targetRadius>=distance+visitorRadius){centre=copy3(targetPosition);radius=targetRadius;}
      else if(visitorRadius>=distance+targetRadius){centre=copy3(visitorPosition);radius=visitorRadius;}
      else {radius=(distance+targetRadius+visitorRadius)/2;centre=add3(targetPosition,scale3(direction,radius-targetRadius));}
      let eyeDirection=cross3(direction,relativeVelocity);
      if(length3(eyeDirection)<1e-8 || Math.abs(normalize3(eyeDirection)[1])>.97) {
        eyeDirection=cross3(direction,[0,1,0]);
        if(length3(eyeDirection)<1e-8)eyeDirection=cross3(direction,[1,0,0]);
      }
      eyeDirection=normalize3(eyeDirection);
      if(preferredEyeDirection && dot3(eyeDirection,preferredEyeDirection)<0)eyeDirection=scale3(eyeDirection,-1);
      const fov=43*DEG,tangent=Math.tan(fov/2);
      const minHalfFov=Math.min(Math.atan(tangent*Math.max(1e-6,viewportScale.y)),
        Math.atan(tangent*Math.max(1e-6,aspect)*Math.max(1e-6,viewportScale.x)));
      const distanceKm=Math.max(radius,1e-6)/Math.sin(minHalfFov)*1.14;
      return {centreKm:centre,radiusKm:radius,distanceKm,eyeDirection,fov,
        fitHalfFov:minHalfFov,viewportScale:{...viewportScale},
        yaw:Math.atan2(eyeDirection[0],eyeDirection[2]),pitch:Math.asin(clamp(eyeDirection[1],-1,1))};
    }

    function encounterOutcomeViewportGeometry(canvasRect,obstacles,padding=12) {
      const width=Math.max(1,canvasRect.width),height=Math.max(1,canvasRect.height);
      const cx=canvasRect.left+width/2,cy=canvasRect.top+height/2;
      let halfWidth=Math.max(0,width/2-padding),halfHeight=Math.max(0,height/2-padding),blocked=false;
      for(const rect of obstacles) {
        if(rect.right<=cx-halfWidth || rect.left>=cx+halfWidth || rect.bottom<=cy-halfHeight || rect.top>=cy+halfHeight)continue;
        // Keep the visual centre fixed. Avoid a rectangle by narrowing either
        // symmetric dimension, choosing the option that retains the most area.
        const horizontal=rect.right<=cx?cx-rect.right-padding:rect.left>=cx?rect.left-cx-padding:-1;
        const vertical=rect.bottom<=cy?cy-rect.bottom-padding:rect.top>=cy?rect.top-cy-padding:-1;
        const nextWidth=horizontal>=0?Math.min(halfWidth,horizontal):-1;
        const nextHeight=vertical>=0?Math.min(halfHeight,vertical):-1;
        if(nextWidth<0 && nextHeight<0){blocked=true;halfWidth=halfHeight=0;break;}
        if(nextWidth>=0 && (nextHeight<0 || nextWidth*halfHeight>=halfWidth*nextHeight))halfWidth=nextWidth;
        else halfHeight=nextHeight;
      }
      return {canvas:{left:canvasRect.left,top:canvasRect.top,width,height},centreX:cx,centreY:cy,
        left:cx-halfWidth,right:cx+halfWidth,top:cy-halfHeight,bottom:cy+halfHeight,
        width:halfWidth*2,height:halfHeight*2,scale:{x:halfWidth*2/width,y:halfHeight*2/height},
        blocked:blocked || halfWidth<1 || halfHeight<1,obstacles:obstacles.map(rect=>({...rect}))};
    }

    function encounterOutcomeVisibleViewport() {
      const obstacles=[];
      for(const selector of [".masthead",".body-rail",".timeline","#detailPanel","#encounterHud"]) {
        const node=document.querySelector(selector);
        if(!node || node.hidden || node.inert || (selector==="#detailPanel" && !detailsOpen))continue;
        const style=getComputedStyle(node);
        if(style.display==="none" || style.visibility==="hidden" || Number(style.opacity)===0)continue;
        const rect=node.getBoundingClientRect();
        if(rect.width>0 && rect.height>0)obstacles.push({selector,left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom});
      }
      return encounterOutcomeViewportGeometry(canvas.getBoundingClientRect(),obstacles);
    }

    function frameEncounterOutcomePair() {
      const target=encounterTarget(),visitor=encounterVisitor();
      const a=encounter.currentBodies[target.id],b=encounter.currentBodies.visitor;
      if(!a || !b)return false;
      const preferredDirection=cameraForward();
      focusObject(target.id,false);
      encounter.cameraMode="target";state.trueScale=true;state.viewMode="orbit";state.observerTargetId=null;
      // focusObject can open the mobile drawer; close it before measuring the
      // usable viewport, and reveal the live HUD that remains above the scene.
      if(innerWidth<=760)setDetailsOpen(false);
      updateReactionLiveUI();
      const viewport=encounterOutcomeVisibleViewport();
      if(viewport.blocked) {
        encounter.eventCamera={applied:false,generation:encounter.generation,timeSeconds:encounter.currentTimeSeconds,viewport};
        announce("The controls cover the viewing centre. Increase the window height to frame both bodies.");
        return false;
      }
      const geometry=encounterOutcomeCameraGeometry(a.positionKm,b.positionKm,target.radiusKm,visitor.radiusKm,
        subtract3(b.velocityKmS,a.velocityKmS),viewport.canvas.width/viewport.canvas.height,preferredDirection,viewport.scale);
      state.panOffset=scale3(subtract3(geometry.centreKm,a.positionKm),BODY_UNITS_PER_KM);
      camera.yaw=camera.yawGoal=geometry.yaw;camera.pitch=camera.pitchGoal=geometry.pitch;
      camera.fov=camera.fovGoal=geometry.fov;
      camera.distance=camera.distanceGoal=Math.max(.00005,geometry.distanceKm*BODY_UNITS_PER_KM);
      camera.transitionOffset=[0,0,0];snapCameraTarget();refreshScaleUI();
      encounter.eventCamera={applied:true,generation:encounter.generation,timeSeconds:encounter.currentTimeSeconds,
        bodyIds:[target.id,"visitor"],visitorId:encounter.visitorId,bodyRadiiKm:[target.radiusKm,visitor.radiusKm],
        bodyPositionsKm:[copy3(a.positionKm),copy3(b.positionKm)],...geometry,viewport,
        renderUnitsPerKm:BODY_UNITS_PER_KM,distanceRender:camera.distance,
        targetRender:scale3(geometry.centreKm,BODY_UNITS_PER_KM),
        eyeRender:add3(scale3(geometry.centreKm,BODY_UNITS_PER_KM),scale3(geometry.eyeDirection,camera.distance))};
      return true;
    }

    function finishEncounterOutcomeView() {
      const request=encounter.pendingOutcomeView;if(!request)return false;
      if(request.generation!==encounter.generation || request.targetId!==encounter.targetId || !encounter.visible || !encounter.simulation || encounter.error) {
        cancelEncounterOutcomeView();return false;
      }
      if(encounter.stream?.pendingSeek!=null)return false;
      if(Math.abs(encounter.currentTimeSeconds-request.timeSeconds)>1e-4)return false;
      // Clear before focusObject's UI updates, avoiding reentrant camera changes.
      cancelEncounterOutcomeView();
      if(encounter.stream)encounter.stream.playing=false;
      const atEnd=encounter.currentTimeSeconds>=encounter.simulation.reachedTimeSeconds-1e-4;
      encounter.phase=atEnd && (!encounter.stream || encounter.stream.finished)
        ? encounter.simulation.status==="completed"?"complete":"limited":"paused";
      if(!frameEncounterOutcomePair())return false;
      announce(`${request.kind==="contact"?"Contact":"Closest computed approach"} at ${formatEncounterTime(encounterTimeSeconds())}. Playback paused; both bodies use physical scale.`);
      return true;
    }

    function viewEncounterOutcome() {
      const details=encounterOutcomeDetails(),event=details.event;
      if(!encounter.visible || !encounter.simulation || !event)return false;
      const generation=encounter.generation;
      cancelEncounterOutcomeView();
      if(encounter.stream)nbodyStreamSeek(event.timeSeconds,false);
      else {
        encounter.progress=event.timeSeconds/encounter.input.durationSeconds;
        encounter.phase="paused";updateEncounterPosition();
      }
      if(generation!==encounter.generation || encounter.error || !encounter.simulation)return false;
      encounter.pendingOutcomeView={generation,targetId:details.targetId,timeSeconds:event.timeSeconds,kind:event.kind};
      if(!finishEncounterOutcomeView() && encounter.pendingOutcomeView)announce(`Loading ${event.kind==="contact"?"contact":"closest approach"} from its saved physical state. Playback is paused.`);
      updateEncounterUI(true);
      return true;
    }
