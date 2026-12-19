    // Contact is the boundary of the N-body solution. The independent effects
    // clock must never advance or overwrite a physical state or climate history.
    let impactEffectsRenderer = null;
    function resetEncounterImpact(suppressAuto=false) {
      encounter.impact=null;encounter.impactError=null;encounter.impactSuppressAuto=suppressAuto;
      document.documentElement.classList.remove("impact-active");
      if($("impactPanel"))$("impactPanel").hidden=true;
      if($("impactHudControls"))$("impactHudControls").hidden=true;
    }
    function encounterImpactActive() { return Boolean(encounter.visible && encounter.impact && !encounter.impactError); }
    function encounterImpactKind(id) {
      if(id==="sun" || id==="rogue-star")return "star";
      if(["white-dwarf","pulsar","magnetar","stellar-black-hole"].includes(id))return "compact";
      return ["jupiter","saturn","uranus","neptune","rogue-jupiter"].includes(id)?"gas-giant":"rocky";
    }
    function updateEncounterImpact(delta) {
      const collision=encounter.simulation?.collision,ids=collision?.ids||collision?.bodyIds||[];
      const reached=encounter.visible && encounter.stream?.pendingSeek==null && collision?.branch==="actual"
        && ids.includes(encounter.targetId) && ids.includes("visitor")
        && Number.isFinite(collision.timeSeconds) && Math.abs(encounter.currentTimeSeconds-collision.timeSeconds)<=1e-4;
      if(!reached) {
        if(encounter.impact)resetEncounterImpact();
        if(encounter.stream?.playing)encounter.impactSuppressAuto=false;
        return;
      }
      if(encounter.impactError)return;
      if(!encounter.impact) {
        try {
          const target=encounterTarget(),visitor=encounterVisitor(),a=encounter.currentBodies[target.id],b=encounter.currentBodies.visitor;
          if(!a||!b)return;
          const entry=encounter.input.bodies[encounter.input.targetIndex];
          const model=impactEffectsModel({contactConfirmed:true,
            target:{id:target.id,name:target.name,kind:encounterImpactKind(target.id),massKg:entry.muKm3S2*1e9/6.67430e-11,radiusKm:target.radiusKm},
            visitor:{id:visitor.id,name:visitor.name,kind:encounterImpactKind(visitor.id),massKg:visitor.massKg,radiusKm:visitor.radiusKm},
            relativePositionKm:subtract3(b.positionKm,a.positionKm),relativeVelocityKmS:subtract3(b.velocityKmS,a.velocityKmS)});
          const contact={confirmed:true,timeSeconds:collision.timeSeconds,targetPositionKm:a.positionKm.slice(),visitorPositionKm:b.positionKm.slice()};
          const effect=createImpactEffect(model,contact);
          encounter.impact={generation:encounter.generation,model,contact,effect,progress:0,seconds:0,playing:!encounter.impactSuppressAuto,sample:sampleImpactEffect(effect,0),followCamera:false};
          if(encounter.stream)encounter.stream.playing=false;
          document.documentElement.classList.add("impact-active");
          if(!encounter.impactSuppressAuto)frameEncounterImpact();
          updateEncounterImpactUI();updatePlaybackUI();
          announce(`${visitor.name} has struck ${target.name}. ${model.outcome.label}. ${encounter.impact.playing?"Playing an energy-based impact illustration.":"The energy-based impact illustration is paused."}`);
          return;
        }catch(error){encounter.impactError=String(error.message||error);return;}
      }
      const impact=encounter.impact;
      if(impact.playing && !document.hidden){
        impact.progress=Math.min(1,impact.progress+delta/impact.effect.wallDurationSeconds);
        impact.seconds=impactEffectSecondsAtProgress(impact.effect,impact.progress);
        impact.sample=sampleImpactEffect(impact.effect,impact.seconds);
        if(impact.progress===1){impact.playing=false;updatePlaybackUI();}
      }
      if(impact.followCamera)fitEncounterImpactCamera(false);
    }
    function fitEncounterImpactCamera(snap) {
      const impact=encounter.impact;if(!impact)return;
      const R=impact.model.bodies.target.radiusKm;
      const viewport=encounterOutcomeVisibleViewport(),fov=43*DEG;
      const half=Math.max(.07,Math.min(Math.atan(Math.tan(fov/2)*viewport.scale.y),Math.atan(Math.tan(fov/2)*viewport.scale.x*viewport.canvas.width/viewport.canvas.height)));
      // Keep an expanding debris cloud in view without changing physical sizes.
      let extent=impact.effect.mode==="engulfment"?R*1.4:Math.max(R,impact.sample.extentRadiusKm);
      if(impact.effect.mode==="disruption") {
        // Follow the actual illustration's bounds, including CM drift, rather
        // than zooming out around the now-empty contact origin.
        const spheres=[...impact.sample.particles,...impact.sample.fragments];
        if(!impact.sample.hideTarget)spheres.push({positionKm:[0,0,0],radiusKm:R});
        if(!impact.sample.hideVisitor)spheres.push({positionKm:subtract3(impact.contact.visitorPositionKm,impact.contact.targetPositionKm),radiusKm:impact.model.bodies.visitor.radiusKm});
        const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
        for(const sphere of spheres)for(let k=0;k<3;k++){low[k]=Math.min(low[k],sphere.positionKm[k]-sphere.radiusKm);high[k]=Math.max(high[k],sphere.positionKm[k]+sphere.radiusKm);}
        if(spheres.length){const centre=low.map((v,k)=>(v+high[k])/2);extent=0;
          for(const sphere of spheres)extent=Math.max(extent,length3(subtract3(sphere.positionKm,centre))+sphere.radiusKm);
          state.panOffset=scale3(centre,BODY_UNITS_PER_KM);}
      }
      const wideDistance=extent/Math.sin(half)*1.10;
      const surface=impact.effect.mode==="surface-impact";
      let distance=wideDistance;
      if(surface) {
        // A physical site close-up makes kilometre-scale cratering legible.
        // Move the look-at point and distance together: easing only distance
        // while moving the focus inside the sphere could bury the camera.
        const feature=Math.max(4*impact.effect.craterRadiusKm,2*impact.effect.flashRadiusKm,.006*R);
        const closeDistance=Math.min(wideDistance,1.15*feature/Math.sin(half));
        const u=clamp((impact.progress-.50)/.35,0,1),pullback=u*u*(3-2*u);
        state.panOffset=scale3(impact.effect.normal,R*(1-pullback)*BODY_UNITS_PER_KM);
        distance=closeDistance+(wideDistance-closeDistance)*pullback;
      }
      camera.distanceGoal=Math.max(.00005,distance*BODY_UNITS_PER_KM);
      if(snap || surface)camera.distance=camera.distanceGoal;
    }
    function frameEncounterImpact() {
      const impact=encounter.impact;if(!impact)return;
      focusObject(encounter.targetId,false);setDetailsOpen(false);
      encounter.cameraMode="target";state.trueScale=true;state.viewMode="orbit";state.observerTargetId=null;
      state.panOffset=[0,0,0];
      const n=impact.effect.normal,tangent=impact.effect.tangent;
      // Look towards the strike site. A stellar limb view keeps the camera out
      // of a visitor whose radius can dwarf the selected planet.
      const stellar=impact.model.bodies.visitor.radiusKm>impact.model.bodies.target.radiusKm*5;
      const eye=stellar?tangent:normalize3(add3(scale3(n,.94),scale3(tangent,.34)));
      if(stellar)state.panOffset=scale3(n,impact.model.bodies.target.radiusKm*BODY_UNITS_PER_KM);
      camera.yaw=camera.yawGoal=Math.atan2(eye[0],eye[2]);camera.pitch=camera.pitchGoal=Math.asin(clamp(eye[1],-1,1));
      camera.fov=camera.fovGoal=43*DEG;camera.transitionOffset=[0,0,0];
      impact.followCamera=true;updateEncounterImpactUI();fitEncounterImpactCamera(true);snapCameraTarget();refreshScaleUI();
    }
    function toggleEncounterImpact() {
      const impact=encounter.impact;if(!impact)return;
      if(impact.progress>=1){impact.progress=0;impact.seconds=0;impact.sample=sampleImpactEffect(impact.effect,0);}
      impact.playing=!impact.playing;updateEncounterImpactUI();updatePlaybackUI();
    }
    function replayEncounterImpact() {
      const impact=encounter.impact;if(!impact)return;
      impact.progress=0;impact.seconds=0;impact.sample=sampleImpactEffect(impact.effect,0);impact.playing=true;
      frameEncounterImpact();updateEncounterImpactUI();updatePlaybackUI();
    }
    function scrubEncounterImpact() {
      const impact=encounter.impact;if(!impact)return;
      impact.progress=clamp(Number($("impactProgress").value)||0,0,1);impact.playing=false;
      impact.seconds=impactEffectSecondsAtProgress(impact.effect,impact.progress);impact.sample=sampleImpactEffect(impact.effect,impact.seconds);
      if(impact.followCamera)fitEncounterImpactCamera(true);
      updateEncounterImpactUI();updatePlaybackUI();
    }
    function launchTargetedImpact() {
      // This action explicitly changes passage intent. Choosing a target alone
      // must not silently reinterpret a configured scientific flyby.
      ui.encounterPassage.value="impact";
      changeEncounterConfiguration({target:ui.encounterPassage});
      launchEncounter();
    }
    function impactTimeLabel(seconds) {
      return `Contact + ${seconds<10?seconds.toFixed(2)+" s":seconds<120?seconds.toFixed(1)+" s":seconds<7200?(seconds/60).toFixed(1)+" min":(seconds/3600).toFixed(2)+" h"}`;
    }
    function impactScientific(value,unit) { return `${value.toExponential(2)} ${unit}`; }
    function updateEncounterImpactUI() {
      const active=encounterImpactActive(),impact=encounter.impact;
      $("impactPanel").hidden=!active;$("impactHudControls").hidden=!active;
      updateEncounterButton($("encounterImpactRun"),`Simulate impact on ${encounterTarget().name}`,encounter.computing);
      $("encounterImpactIntent").textContent=encounter.passageId==="impact"
        ? "Surface strike selected. The launch is aimed at the moving target; the full simulation verifies which body is struck first."
        : `Current passage: ${encounterPassage().label.toLowerCase()}. This impact action switches to a targeted surface strike.`;
      if(!active){if(encounter.impactError)ui.encounterState.textContent=`Contact reached · illustration unavailable: ${encounter.impactError}`;return;}
      const m=impact.model,time=impactTimeLabel(impact.seconds);
      $("impactVerdict").textContent=m.outcome.label;
      $("impactMass").textContent=impactScientific(m.bodies.visitor.massKg,"kg");
      $("impactSpeed").textContent=`${m.geometry.relativeSpeedKmS.toFixed(2)} km/s`;
      $("impactEnergy").textContent=impactScientific(m.energy.centreOfMassJ,"J");
      $("impactTNT").textContent=impactScientific(m.energy.tntMegatons,"megatons");
      $("impactBinding").textContent=`${m.energy.coupledBindingRatio.toExponential(2)} ×`;
      $("impactAngle").textContent=`${m.geometry.impactAngleDeg.toFixed(1)}°`;
      $("impactConsequence").textContent=m.crater.available?`Rough transient rock cavity: ${m.crater.transientDiameterKm.toFixed(1)} km across; collapse into the final crater is not resolved.`
        :m.animation.mode==="disruption"?`Illustration: ${(100*m.animation.ejectedMassKg/m.energy.totalMassKg).toFixed(1)}% of combined mass assigned to ejecta, with a heated remnant. Mass and energy are budgeted; the fragment outcome is not predicted.`:m.crater.reason;
      $("impactModelLimits").textContent=m.limitations.join(" ");
      const sources=$("impactSources");
      if(sources.dataset.model!==m.model){sources.replaceChildren();for(const source of m.sources){const a=document.createElement("a");a.href=source.url;a.textContent=source.label;a.target="_blank";a.rel="noreferrer";sources.append(a,document.createTextNode(" · "));}sources.dataset.model=m.model;}
      for(const id of ["impactClock","impactHudClock"])$(id).textContent=`${time} · compressed`;
      if(document.activeElement!==$("impactProgress"))$("impactProgress").value=impact.progress;
      $("impactProgress").setAttribute("aria-valuetext",`${time}; energy-based illustration`);
      for(const id of ["impactPlay","impactHudPlay"])updateEncounterButton($(id),impact.playing?"Pause impact":impact.progress>=1?"Replay impact":"Play impact",false,impact.playing);
      updateEncounterButton(ui.encounterRun,impact.playing?"Pause impact":impact.progress>=1?"Replay impact":"Play impact",false,impact.playing);
      ui.encounterState.textContent=impact.playing?"Impact illustration":impact.progress>=1?"Impact sequence complete":"Impact paused";
      ui.encounterClock.textContent=`${time} · orbital time held at contact`;
      ui.encounterHudPhase.textContent=`Impact · ${m.bodies.target.name}`;
      ui.encounterHudMotion.textContent=m.outcome.label;
      ui.encounterHudScale.textContent=`${m.geometry.relativeSpeedKmS.toFixed(1)} km/s · ${impactScientific(m.energy.centreOfMassJ,"J")} · illustrative aftermath`;
    }
    function drawEncounterImpact() {
      if(!encounterImpactActive())return;
      try {
        if(!impactEffectsRenderer)impactEffectsRenderer=createImpactEffectsRenderer(gl);
        const forward=cameraForward(),right=normalize3(cross3([0,1,0],forward)),up=normalize3(cross3(forward,right));
        impactEffectsRenderer.draw(encounter.impact.sample,{viewProj,renderOrigin,unitsPerKm:BODY_UNITS_PER_KM,cameraRight:right,cameraUp:up,cameraEye:camera.eye});
      }catch(error){encounter.impactError=`Impact drawing failed: ${error.message||error}`;resetEncounterImpact();encounter.impactError=String(error.message||error);updateEncounterImpactUI();}
    }
    function encounterImpactDiagnostics() {
      const impact=encounter.impact;
      return impact?{generation:impact.generation,model:impact.model,contact:impact.contact,progress:impact.progress,seconds:impact.seconds,playing:impact.playing,
        phase:impact.sample.phase,hideTarget:impact.sample.hideTarget,hideVisitor:impact.sample.hideVisitor,particleCount:impact.sample.particles.length,fragmentCount:impact.sample.fragments.length,
        extentRadiusKm:impact.sample.extentRadiusKm,camera:{follow:impact.followCamera,distanceKm:camera.distance/BODY_UNITS_PER_KM,focusOffsetKm:scale3(state.panOffset,1/BODY_UNITS_PER_KM)},illustrative:true,physicalClockFrozen:true,error:encounter.impactError}:null;
    }
