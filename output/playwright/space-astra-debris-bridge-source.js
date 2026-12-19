    // Continue actual dynamics across contact. The no-visitor comparison ends
    // at this topology boundary; the user's camera is never changed implicitly.
    let impactEffectsRenderer=null,encounterDebrisRenderer=null,impactSurfaceRenderer=null;
    function resetEncounterImpact(suppressAuto=false) {
      const old=encounter.impact;
      if(encounter.preparedDebrisWorker)encounter.preparedDebrisWorker.terminate();encounter.preparedDebrisWorker=null;
      if(old?.worker)old.worker.terminate();
      if(old?.originalRadii)for(const [id,radius]of old.originalRadii){const body=id==="visitor"?encounterVisitor():bodyById.get(id);if(body)body.renderRadius=radius;}
      if(old){encounter.currentBodies={};encounter.renderPositions={};}
      encounter.impact=null;encounter.impactError=null;encounter.impactSuppressAuto=suppressAuto;
      encounterDebrisRenderer?.resetTrails();document.documentElement.classList.remove("impact-active");
      if($("impactSurface"))$("impactSurface").hidden=true;
      if($("impactPanel"))$("impactPanel").hidden=true;
      if($("impactHudControls"))$("impactHudControls").hidden=true;
    }
    function encounterImpactActive(){return Boolean(encounter.visible&&encounter.impact);}
    function encounterImpactKind(id){
      if(id==="visitor")id=encounter.visitorId;
      if(id==="sun"||id==="rogue-star")return "star";
      if(["white-dwarf","pulsar","magnetar","stellar-black-hole"].includes(id))return "compact";
      return ["jupiter","saturn","uranus","neptune","rogue-jupiter"].includes(id)?"gas-giant":"rocky";
    }
    function createEncounterDebrisSeed(){
      const input=encounter.input,collision=encounter.simulation.collision;
      return {timeSeconds:0,fragmentLimit:24,maxBodies:64,collision:{ids:(collision.ids||collision.bodyIds).slice()},bodies:input.bodies.map((body,i)=>{
        const current=encounter.currentBodies[body.id];
        return {id:body.id,name:body.name,kind:encounterImpactKind(body.id),massKg:body.muKm3S2*1e9/GRAVITATIONAL_CONSTANT,
          muKm3S2:body.muKm3S2,radiusKm:body.radiusKm,positionKm:current.positionKm.slice(),velocityKmS:current.velocityKmS.slice(),
          parentId:input.bodies[body.parentIndex]?.id||null,renderAsNatural:true,isFragment:false,isRemnant:false};
      })};
    }
    function createEncounterDebrisWorker(){
      const source=$("nbodyEngineSource").textContent+"\n"+$("impactEffectsModelSource").textContent+"\n"+$("debrisEngineSource").textContent+`
let debrisWorld=null;
self.onmessage=event=>{const message=event.data;try{
 if(message.task==='init'){const start=performance.now();debrisWorld=createDebrisWorld(message.seed);self.postMessage({jobId:message.jobId,type:'init',computeWallMs:performance.now()-start,snapshot:debrisSnapshot(debrisWorld),events:debrisWorld.events,limitations:debrisWorld.limitations});return;}
 const computeStarted=performance.now();
 const until=debrisWorld.timeSeconds+message.durationSeconds;
 const result={segments:[],events:[],status:'completed'};
 for(let pass=0;pass<4;pass++){
   const part=advanceDebrisWorld(debrisWorld,{durationSeconds:Math.max(0,until-debrisWorld.timeSeconds),maxWallMs:Math.max(1,10-(performance.now()-computeStarted)),maxStoredFrames:128});
   result.segments.push(...part.segments);result.events.push(...part.events);result.status=part.status;result.snapshot=part.snapshot;
   if(debrisWorld.timeSeconds>=until||performance.now()-computeStarted>=10||part.status==='step-underflow'||part.advancedSeconds===0&&!part.events.length)break;
 }
 result.reachedTimeSeconds=debrisWorld.timeSeconds;
 const computeWallMs=performance.now()-computeStarted;
 const transfer=[];for(const segment of result.segments||[]){transfer.push(segment.frameTimes.buffer,segment.frameStates.buffer);}
 self.postMessage({jobId:message.jobId,type:'advance',result,computeWallMs},transfer);
}catch(error){self.postMessage({jobId:message.jobId,type:'error',message:String(error.message||error)});}};`;
      const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
      try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
    }
    function prepareEncounterImpactResources(){
      if(!encounter.visible||!encounter.input||encounter.impact)return;
      encounter.preparedDebrisWorker ||= createEncounterDebrisWorker();
      encounterDebrisRenderer ||= createDebrisRenderer(gl,{managedState:true});
      impactEffectsRenderer ||= createImpactEffectsRenderer(gl,{managedState:true});
      impactSurfaceRenderer ||= createImpactSurfaceRenderer(gl,{managedState:true});
      if(!encounter.impactGraphicsWarmed){
        const view={viewProj:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],renderOrigin:[0,0,0],unitsPerKm:1,cameraRight:[1,0,0],cameraUp:[0,1,0],cameraEye:[0,0,4],viewportWidth:8,viewportHeight:8,pixelRatio:1};
        const viewport=[0,0,canvas.width,canvas.height];
        try{
          gl.viewport(0,0,8,8);
          const rock={id:"warmup",kind:"rocky",isRemnant:true,massKg:1,radiusKm:.2,positionKm:[0,0,0]};
          const hot={available:true,emitting:true,positionKm:[0,0,.2],normal:[0,0,1],radiusKm:.2,color:[1,.6,.2],radianceRGB:[1,.6,.2],temperatureK:3000};
          encounterDebrisRenderer.draw({timeSeconds:0,bodies:[rock],thermal:hot,events:[{id:0,timeSeconds:0,positionKm:[0,0,0]}]},view);
          rock.positionKm=[.01,0,0];encounterDebrisRenderer.draw({timeSeconds:.1,bodies:[rock],thermal:hot},view);
          impactEffectsRenderer.draw({originKm:[0,0,0],fragments:[],particles:[],surface:{visible:true,radiusKm:.2,normal:[0,0,1],scarAngle:.1,scarGrowth:1,heat:1,globalHeat:0,shockAngle:.2,shockWidth:.01,shockAlpha:.1,thermalRadius:.3,thermalHeat:.1}},view);
          impactSurfaceRenderer.draw({frame:{targetRadiusKm:1,craterRadiusKm:.03,plumeRadiusKm:.1,timeSeconds:1,flash:1,plumeOpacity:1,meltBrightness:1,heatReachKm:.4,thermalRadiatedJ:1e20,airblastRadiusKm:.1,formationSeconds:10,disrupted:false},basis:[1,0,0,0,1,0,0,0,1],span:.3,pieces:[[0,0,.03,1]],rocky:true,texture:surfaceFallbackTexture,hasMap:false,color:[.1,.2,.3],mapTransform:[1,0]},{x:0,y:0,width:8,height:8});
          gl.flush();encounter.impactGraphicsWarmed=true;
        }finally{gl.viewport(...viewport);encounterDebrisRenderer.resetTrails();}
      }
    }
    function startEncounterDebris(seed,contactTime,playing){
      const originalRadii=bodies.map(body=>[body.id,body.renderRadius]);originalRadii.push(["visitor",encounterVisitor().renderRadius]);
      const pair=seed.collision.ids.map(id=>seed.bodies.find(body=>body.id===id));
      const target=pair.find(body=>body.id===encounter.targetId)||pair.reduce((a,b)=>a.massKg>=b.massKg?a:b),visitor=pair.find(body=>body!==target);
      const model=impactEffectsModel({contactConfirmed:true,target,visitor,relativePositionKm:subtract3(visitor.positionKm,target.positionKm),relativeVelocityKmS:subtract3(visitor.velocityKmS,target.velocityKmS)});
      const contact={confirmed:true,timeSeconds:contactTime,targetId:target.id,visitorId:visitor.id,targetPositionKm:target.positionKm.slice(),visitorPositionKm:visitor.positionKm.slice()};
      // Retain bounded, already-integrated actual paths for scene continuity.
      // These end at contact and never extrapolate into the debris world.
      const approachPaths=[...bodies,{id:"visitor",type:"Visitor"}].map(body=>({id:body.id,type:body.type,parent:body.parent,points:writeReactionPath({body},true).slice()}));
      const impact=encounter.impact={approachPaths,generation:encounter.generation,seed,contact,model,effect:createImpactEffect(model,contact),originalRadii,
        playing,seconds:0,progress:0,endSeconds:Math.max(1,encounter.input.durationSeconds-contactTime),frontier:0,rate:1,productionRate:Infinity,
        rateMode:"auto",requestedRate:1,effectiveRate:0,showSurface:target.kind==="rocky"&&visitor.kind==="rocky",surfaceSupported:target.kind==="rocky"&&visitor.kind==="rocky",job:null,serial:0,worker:null,history:null,snapshot:null,byId:null,events:[],lastDrawTime:null,wallVisible:0,startedAt:performance.now(),firstAdvanceMs:null,initWallMs:null,initComputeMs:null,error:null};
      const natural=bodyById.get(target.id),basis=natural?.model;
      if(basis){const n=impact.effect.normal;impact.scarLocalNormal=[0,4,8].map(start=>dot3(n,normalize3([basis[start],basis[start+1],basis[start+2]])));}
      encounter.stream.playing=false;
      document.documentElement.classList.add("impact-active");
      impact.worker=encounter.preparedDebrisWorker||createEncounterDebrisWorker();encounter.preparedDebrisWorker=null;
      const failed=message=>{if(encounter.impact!==impact)return;impact.error=message;impact.playing=false;impact.job=null;encounter.impactError=message;updateEncounterUI(true);};
      impact.worker.onerror=event=>{event.preventDefault();failed(`Debris calculation failed: ${event.message}`);};
      impact.worker.onmessageerror=()=>failed("The debris calculation result could not be read.");
      impact.worker.onmessage=event=>{
        if(encounter.impact!==impact||impact.generation!==encounter.generation)return;
        const message=event.data;if(message.jobId!==impact.job?.id)return;
        const wall=Math.max(.001,(performance.now()-impact.job.started)/1000),previous=impact.frontier;impact.job=null;
        try{
          if(message.type==="error"){failed(message.message);return;}
          if(message.type==="init"){
            impact.initWallMs=performance.now()-impact.startedAt;impact.initComputeMs=message.computeWallMs;
            impact.limitations=message.limitations||[];impact.history=createDebrisPlayback(message.snapshot);impact.events=(message.events||[]).slice(-128);
            impact.primaryEnergy=impact.events[0]?.energy||null;impact.thermalModel=createImpactThermalModel(impact.model,impact.primaryEnergy?.dissipatedJ);const thermalBody=message.snapshot.bodies.find(b=>b.id===impact.contact.targetId);impact.thermalAnchor=thermalBody?{massKg:thermalBody.massKg,radiusKm:thermalBody.radiusKm}:null;impact.history.events=impact.events.slice();applyEncounterDebrisSnapshot(message.snapshot);
            announce(`${target.name} / ${visitor.name} contact. The system continues with gravitational debris; your view is unchanged.`);
          }else{
            appendDebrisPlayback(impact.history,message.result);impact.frontier=impact.history.frontier;
            impact.events=impact.history.events;
            const gained=impact.frontier-previous;
            if(gained>0){if(impact.firstAdvanceMs===null)impact.firstAdvanceMs=performance.now()-impact.startedAt;const production=gained/Math.max(.0001,Number(message.computeWallMs)/1000||wall);impact.productionRate=Number.isFinite(impact.productionRate)?impact.productionRate*.7+production*.3:production;}
            else if(!(message.result.events||[]).length)throw Error(`No forward progress (${message.result.status||"unknown solver status"}).`);
            // Step/frame caps bound one slice, not the physical window. Resume from its exact endpoint.
            if(message.result.status==="step-underflow")throw Error(`Debris solver stopped: ${message.result.status}.`);
          }
          scheduleEncounterDebris();
        }catch(error){failed(String(error.message||error));}
      };
      const id=++impact.serial;impact.job={id,started:performance.now()};impact.worker.postMessage({task:"init",seed,jobId:id});
    }
    function scheduleEncounterDebris(){
      const impact=encounter.impact;if(!impact?.history||impact.job||impact.error||!impact.playing||document.hidden)return;
      if(impact.frontier>=impact.endSeconds)return;
      const lead=impact.frontier-impact.seconds;
      if(lead>Math.max(.1,impact.rate*.4)||!reserveDebrisPlayback(impact.history,512*(12*64+1)*8,4))return;
      const duration=Math.min(impact.endSeconds-impact.frontier,Math.max(.1,Math.min(3600,Math.max(impact.rate,impact.requestedRate)*.28)));
      const id=++impact.serial;impact.job={id,started:performance.now()};impact.worker.postMessage({task:"advance",jobId:id,durationSeconds:duration});
    }
    function applyEncounterDebrisSnapshot(snapshot){
      const impact=encounter.impact;impact.snapshot=snapshot;impact.byId=new Map(snapshot.bodies.map(body=>[body.id,body]));
      impact.seconds=snapshot.timeSeconds;impact.progress=impact.seconds/Math.max(1,impact.endSeconds);
      encounter.currentTimeSeconds=impact.contact.timeSeconds+impact.seconds;
      encounter.progress=impact.contact.timeSeconds/encounter.input.durationSeconds;
      encounter.currentBodies={};
      for(const entry of snapshot.bodies){
        const position=scale3(entry.positionKm,BODY_UNITS_PER_KM);
        encounter.renderPositions[entry.id]=position;
        encounter.currentBodies[entry.id]={...entry,displayedRenderPosition:position,baselinePositionKm:null,baselineVelocityKmS:null,deltaVKmS:null,shiftKm:null};
        const body=entry.id==="visitor"?encounterVisitor():bodyById.get(entry.id);
        if(!body||!entry.renderAsNatural)continue;
        body.renderRadius=entry.radiusKm*BODY_UNITS_PER_KM;
        if(entry.id==="visitor"){
          encounter.physicalPositionKm=entry.positionKm;encounter.position=position;
          composeModel(encounter.model,position,body.renderRadius,body.seed*TAU,encounter.currentTimeSeconds/86400);
        }else{
          const base=body.nbodyInitialModel,scale=entry.radiusKm/body.radiusKm;
          const angle=TAU*encounter.currentTimeSeconds/(Math.max(.001,Math.abs(body.rotationDays||1))*86400),c=Math.cos(angle),sn=Math.sin(angle);
          for(let k=0;k<3;k++){body.model[k]=(base[k]*c-base[8+k]*sn)*scale;body.model[4+k]=base[4+k]*scale;body.model[8+k]=(base[k]*sn+base[8+k]*c)*scale;body.model[12+k]=position[k];}
        }
      }
    }
    function updateEncounterImpact(delta){
      let impact=encounter.impact;
      if(!impact){
        const collision=encounter.simulation?.collision;
        if(!encounter.visible||encounter.stream?.pendingSeek!=null||collision?.branch!=="actual"||Math.abs(encounter.currentTimeSeconds-collision.timeSeconds)>1e-4||encounter.impactError)return;
        try{startEncounterDebris(createEncounterDebrisSeed(),collision.timeSeconds,!encounter.impactSuppressAuto);}catch(error){encounter.impactError=String(error.message||error);}
        return;
      }
      if(!impact.history||impact.error)return;
      if(impact.playing&&!document.hidden){
        impact.wallVisible+=delta;
        // Ease time acceleration, not the camera. Keep the first contact legible,
        // then adapt to the actual short-slice production rate without queues.
        const pace=state.paceMultiplier||1;
        const desired=impactPlaybackRate(impact.seconds,impact.rateMode,pace,impact.productionRate);
        impact.requestedRate=impactPlaybackRate(impact.seconds,impact.rateMode,pace,Infinity);
        impact.rate=desired;
        const lead=Math.max(0,impact.frontier-impact.seconds),terminal=impact.frontier>=impact.endSeconds;
        const step=terminal?delta*desired:Math.min(delta*desired,lead*(1-Math.exp(-delta/.08)));
        const next=Math.min(impact.frontier,impact.endSeconds,impact.seconds+step);
        impact.effectiveRate=(next-impact.seconds)/Math.max(.000001,delta);
        if(next>impact.seconds){applyEncounterDebrisSnapshot(sampleDebrisPlayback(impact.history,next));impact.history.timeSeconds=impact.seconds;pruneDebrisPlayback(impact.history);}
        if(impact.seconds>=impact.endSeconds-1e-8&&impact.frontier>=impact.endSeconds){impact.playing=false;updatePlaybackUI();}
      }
      scheduleEncounterDebris();
    }
    function toggleEncounterImpact(){const i=encounter.impact;if(!i||i.error)return;i.playing=!i.playing;updateEncounterImpactUI();updatePlaybackUI();scheduleEncounterDebris();}
    function replayEncounterImpact(){
      const i=encounter.impact;if(!i)return;const seed=i.seed,time=i.contact.timeSeconds;
      resetEncounterImpact();encounter.currentTimeSeconds=time;updateEncounterPosition();
      startEncounterDebris(seed,time,true);updatePlaybackUI();
    }
    function scrubEncounterImpact(){
      const i=encounter.impact;if(!i?.history)return;i.playing=false;
      const t=clamp(Number($("impactProgress").value)||0,debrisPlaybackEarliest(i.history),i.frontier);
      applyEncounterDebrisSnapshot(sampleDebrisPlayback(i.history,t));i.history.timeSeconds=t;encounterDebrisRenderer?.resetTrails();
      updateEncounterImpactUI();updatePlaybackUI();
    }
    function extendEncounterDebris(){const i=encounter.impact;if(!i)return;i.endSeconds=Math.max(i.endSeconds,i.seconds)+30*86400;i.playing=true;scheduleEncounterDebris();}
    function encounterDebrisFocusPosition(){
      const i=encounter.impact;if(!i?.snapshot)return camera.target.slice();
      const main=i.snapshot.bodies.find(b=>b.isRemnant)||i.byId.get(i.contact.targetId)||i.snapshot.bodies[0];
      return scale3(main.positionKm,BODY_UNITS_PER_KM);
    }
    function frameEncounterImpact(){
      if(!encounter.impact?.snapshot)return;
      // Explicit user action only. No contact/replay/scrub code calls this.
      state.focusId="debris";state.viewMode="orbit";state.panOffset=[0,0,0];camera.transitionOffset=[0,0,0];snapCameraTarget();
      announce("Following the surviving body or remnant. Zoom and viewing angle are unchanged.");
    }
    function launchTargetedImpact(){if(encounter.passageId!=="impact"){ui.encounterPassage.value="impact";changeEncounterConfiguration({target:ui.encounterPassage});}launchEncounter();}
    function impactTimeLabel(seconds){return `Contact + ${seconds<120?seconds.toFixed(1)+" s":seconds<7200?(seconds/60).toFixed(1)+" min":seconds<172800?(seconds/3600).toFixed(2)+" h":(seconds/86400).toFixed(2)+" d"}`;}
    function impactScientific(value,unit){return `${value.toExponential(2)} ${unit}`;}
    function updateEncounterImpactUI(){
      const i=encounter.impact,active=encounterImpactActive();$("impactPanel").hidden=!active;$("impactHudControls").hidden=!active;
      updateEncounterButton($("encounterImpactRun"),`Simulate impact on ${encounterTarget().name}`,encounter.computing&&!active);
      $("encounterImpactIntent").textContent=encounter.passageId==="impact"?"Aimed at the moving target. Contact continues into live gravity and collision handling; your camera stays where you put it.":`Current passage: ${encounterPassage().label.toLowerCase()}. This action selects a targeted surface strike.`;
      if(!active){if(encounter.impactError)ui.encounterState.textContent=`Contact reached · ${encounter.impactError}`;return;}
      const m=i.model,time=impactTimeLabel(i.seconds),visibleEvents=i.events.filter(e=>e.timeSeconds<=i.seconds),pieces=i.snapshot?.bodies.filter(b=>b.isFragment)||[];
      $("impactHeadingDetail").textContent=m.outcome.regime==="compact-contact"?"Live gravity · compact response unresolved":"Live gravity · approximate breakup";
      $("impactVerdict").textContent=m.outcome.label.replace(" · intact Earth illustration","").replace(" · retained-target illustration","");
      $("impactMass").textContent=impactScientific(m.bodies.visitor.massKg,"kg");$("impactSpeed").textContent=`${m.geometry.relativeSpeedKmS.toFixed(2)} km/s`;
      $("impactEnergy").textContent=impactScientific(m.energy.centreOfMassJ,"J");$("impactTNT").textContent=impactScientific(m.energy.tntMegatons,"megatons");
      const compact=m.outcome.regime==="compact-contact",released=i.primaryEnergy?.dissipatedJ,hasRelease=Number.isFinite(released)&&released>=0;
      const releaseText=hasRelease?impactScientific(released,"J"):i.error?"Unavailable":"Resolving…";
      const tntText=hasRelease&&!compact?impactScientific(released/4.184e15,"Mt TNT equivalent"):"";
      $("impactReleasedLabel").textContent=compact?"Mechanical change · formal":"Energy released · estimate";
      $("impactReleasedTNTLabel").textContent=compact?"Radiation / blast yield":"Release TNT equivalent";
      $("impactReleased").textContent=releaseText;$("impactReleasedTNT").textContent=compact?"Unknown":i.error?"Unavailable":tntText;
      $("impactHudEnergy").textContent=hasRelease?`${compact?"Formal mechanical change":"Released"} ≈ ${releaseText}`:releaseText;
      $("impactHudEnergyDetail").textContent=compact?"Radiation and blast yield unknown":tntText;
      const thermal=encounterImpactThermal(i),tm=i.thermalModel;
      $("impactRadiation").textContent=tm?.available?impactScientific(tm.radiatedBudgetJ,"J"):"Not modeled";
      $("impactFireballRadius").textContent=tm?.available?`${tm.radiusKm.toFixed(1)} km`:"Not modeled";
      $("impactThermalState").textContent=thermal.available?`${thermal.phase} · radiation ${impactScientific(thermal.powerW,"W")} · ${thermal.temperatureK?Math.round(thermal.temperatureK).toLocaleString("en-GB")+" K effective temperature":"light escape begins at +"+thermal.peakSeconds.toFixed(1)+" s"}. Thermal emission ${impactScientific(thermal.radiatedSoFarJ,"J")} so far. Characteristic cooling time ${tm.coolingSeconds.toFixed(0)} s. Assumed radiated fraction 0.3% of impact energy; literature range 0.01–1%, capped by available dissipation.`:thermal.reason;
      const visual=encounterDebrisRenderer?.diagnostics(),radiusPx=visual?.thermalRadiusPx||0;
      $("impactHudThermal").textContent=thermal.available?`${thermal.phase} · ${tm.radiusKm.toFixed(0)} km characteristic radius${thermal.emitting&&radiusPx<1?(visual?.thermalOccluded?" · light hidden by a body":" · unresolved light point"):""}`:compact?"Compact accretion · tides and radiation unresolved":"Heat / deformation estimate · radiation not modeled";
      $("impactBinding").textContent=`${m.energy.coupledBindingRatio.toExponential(2)} ×`;$("impactAngle").textContent=`${m.geometry.impactAngleDeg.toFixed(1)}°`;
      $("impactConsequence").textContent=i.snapshot?`${i.snapshot.bodies.length} gravitating bodies · ${pieces.length} resolved fragments · ${visibleEvents.length} retained collision events. ${compact?"The compact remnant retains incoming mass and momentum; tidal breakup and visible ejecta are unresolved.":"Small unresolved material is included in the surviving masses."}`:i.error?"Contact resolution stopped; no aftermath is available.":"Resolving the measured contact…";
      $("impactModelLimits").textContent="Fragment sizes and launch distribution are an energy-budgeted approximation. Every resolved piece then follows mutual Newtonian gravity. Secondary contacts coalesce or fragment within the same finite body budget. Only 24 resolved fragments and two breakup generations are allowed; later unresolved debris coalesces. Spin is a momentum ledger, with no spin dynamics. Fluid flow, material strength, atmospheric entry and radiation damage are not simulated."+(compact?" Compact remnants use a fixed-radius accretion sink. Their uniform-sphere energy ledger is formal; tidal breakup, compact structure, relativity and emitted radiation are unavailable.":"");
      const sources=$("impactSources");if(!sources.children.length){for(const source of [...m.sources,{label:"LPI · Regional heat and blast",url:"https://www.lpi.usra.edu/science/kring/Chicxulub/regional-effects/"}]){const a=document.createElement("a");a.href=source.url;a.textContent=source.label;a.target="_blank";a.rel="noreferrer";sources.append(a,document.createTextNode(" · "));}}
      const status=(i.error||i.renderError)?`Attention · ${i.error||i.renderError}`:!i.snapshot?"Resolving contact":i.playing?"Live debris · adaptive speed":i.seconds>=i.endSeconds?"Window complete":"Debris paused";
      for(const id of ["impactClock","impactHudClock"])$(id).textContent=`${time} · ${playbackPaceName()} · ${i.rate.toLocaleString("en-GB",{maximumFractionDigits:i.rate<1?2:1})} s/s`;
      $("impactSurfaceToggle").setAttribute("aria-pressed",String(i.showSurface));$("impactSurfaceToggle").disabled=!i.surfaceSupported;$("impactSurfaceToggle").title=i.surfaceSupported?"Magnified impact-site illustration":"Surface response is unavailable for fluid or compact-body contacts";
      const slider=$("impactProgress");slider.min=i.history?debrisPlaybackEarliest(i.history):0;slider.max=Math.max(.001,i.frontier);slider.disabled=!i.history||i.frontier===0;
      if(document.activeElement!==slider)slider.value=i.seconds;slider.setAttribute("aria-valuetext",`${time}; retained physical history`);
      for(const id of ["impactPlay","impactHudPlay"])updateEncounterButton($(id),i.playing?"Pause debris":"Play debris",Boolean(i.error),i.playing);
      updateEncounterButton(ui.encounterRun,i.playing?"Pause debris":"Play debris",Boolean(i.error),i.playing);
      ui.encounterState.textContent=status;ui.encounterClock.textContent=`${formatEncounterTime(encounterTimeSeconds())} · ${time}`;
      ui.encounterHudPhase.textContent=status;ui.encounterHudMotion.textContent=`${pieces.length} fragments · ${visibleEvents.length} collision events`;
      ui.encounterHudScale.textContent=`System time ${formatEncounterTime(encounterTimeSeconds())} · ${compact?"compact radiation unavailable":"physical thermal scale"} · crosshairs mark contact locations`;
      ui.reactionPhase.textContent="Post-impact dynamics";ui.reactionMoment.textContent=`${i.snapshot?.bodies.length||37} bodies share one physical clock`;
      ui.reactionScaleNote.textContent="Actual trajectories · no post-impact reference";
      $("impactCollisionList").textContent=visibleEvents.slice(-6).reverse().map(e=>`${impactTimeLabel(e.timeSeconds)} · ${(e.ids||e.bodyIds||[]).join(" / ")} · ${e.outcome?.label||e.kind||"contact"}${Number.isFinite(e.energy?.dissipatedJ)?` · ${e.outcome?.regime==="compact-contact"?"formal mechanical change":"released"} ≈ ${impactScientific(e.energy.dissipatedJ,"J")}`:""}`).join("\n");
      $("impactHistoryNote").textContent=`Recent physical history: ${impactTimeLabel(i.history?debrisPlaybackEarliest(i.history):0)} to ${impactTimeLabel(i.frontier)}. Restart debris re-runs from first contact. Your view is preserved.`;
      $("impactRate").options[0].textContent=compact?"Auto · compact contact, aftermath":"Auto · flash, excavation, aftermath";
      $("impactRate").value=i.rateMode;
      ui.gravitySummary.textContent="The original no-visitor comparison ends at first contact. The actual bodies and fragments continue; post-impact Δ values are unavailable.";
    }
    function encounterImpactSurfaceNormal(i){
      const matrix=bodyById.get(i.contact.targetId)?.model;
      return matrix&&i.scarLocalNormal?normalize3([0,1,2].map(axis=>[0,4,8].reduce((sum,start,k)=>sum+matrix[start+axis]*i.scarLocalNormal[k],0))):i.model.geometry.outwardNormal.slice();
    }
    function encounterImpactThermal(i){
      if(i.model.outcome.regime==="compact-contact")return {available:false,reason:'Compact-object heating, radiation and tidal response are not modeled.'};
      const survivor=i.byId?.get(i.contact.targetId);
      // Small fallback contacts do not extinguish the original thermal budget.
      // Stop extrapolating after a substantive topology/size change (a numerical
      // applicability guard, not a calibrated material-destruction threshold).
      const anchor=i.thermalAnchor;
      if(!survivor||survivor.kind!=="rocky"||(anchor&&(Math.abs(survivor.massKg/anchor.massKg-1)>.01||Math.abs(survivor.radiusKm/anchor.radiusKm-1)>.01)))return {available:false,reason:'The original surface no longer matches this thermal estimate after a major body change.'};
      const sample=sampleImpactThermal(i.thermalModel,i.seconds),normal=encounterImpactSurfaceNormal(i);
      return {...sample,normal,positionKm:survivor.positionKm.map((x,k)=>x+normal[k]*survivor.radiusKm)};
    }
    function drawEncounterSurface(i){
      const panel=$("impactSurface"),surfaceLost=i.snapshot&&!i.byId.has(i.contact.targetId)&&i.model.animation.mode!=="disruption";panel.hidden=!i.showSurface||!i.surfaceSupported||surfaceLost;
      if(panel.hidden)return;
      impactSurfaceRenderer ||= createImpactSurfaceRenderer(gl,{managedState:true});
      const f=sampleImpactSurface(i.model,i.seconds,i.thermalModel);i.surfaceFrame=f;
      $("impactSurfaceTitle").textContent=`${i.model.bodies.target.name} · ${f.phase}`;
      $("impactSurfaceClock").textContent=impactTimeLabel(i.seconds);
      $("impactSurfaceStats").textContent=f.finalCraterRadiusKm>0?`Cavity ≈ ${(2*f.craterRadiusKm).toFixed(0)} km · ${f.thermalAvailable?`direct heat reach ≈ ${f.heatReachKm.toFixed(0)} km`:"thermal reach not estimated"}`:`${i.model.outcome.label.split(" · ")[0]} · ${i.snapshot?.bodies.filter(b=>b.isFragment).length||0} debris parcels`;
      const original=bodyById.get(i.contact.targetId),basis=original?.model;
      const n=i.scarLocalNormal||i.model.geometry.outwardNormal,helper=Math.abs(n[1])<.9?[0,1,0]:[1,0,0],right=normalize3(cross3(helper,n)),up=normalize3(cross3(n,right));
      const mapBasis=[...right,...up,...n];
      const worldAxis=axis=>basis?normalize3([0,1,2].map(k=>basis[k]*axis[0]+basis[4+k]*axis[1]+basis[8+k]*axis[2])):axis;
      const wr=worldAxis(right),wu=worldAxis(up),wn=worldAxis(n),target=i.byId?.get(i.contact.targetId);
      const centre=target?.positionKm||i.snapshot?.bodies.find(b=>b.isRemnant)?.positionKm||i.contact.targetPositionKm,R=f.targetRadiusKm;
      const pieces=(i.snapshot?.bodies||[]).filter(b=>b.isFragment||f.disrupted&&b.isRemnant).slice(0,24).map(b=>{
        const q=subtract3(b.positionKm,centre),front=dot3(q,wn);
        return [dot3(q,wr)/R,dot3(q,wu)/R,b.radiusKm/R,front>=0||f.disrupted?Math.min(1,i.seconds/Math.max(.2,f.flashSeconds)):0];
      });
      const span=f.disrupted?2.5:Math.max(.022,Math.min(1.15,(f.finalCraterRadiusKm||R*.1)*3/R));
      // Fit between the actual HUD and transport bounds. Text wrapping and
      // responsive timeline height can change without a window resize.
      const visual=$("impactSurfaceVisual");
      if(!panel.getClientRects().length)return;
      const hudBottom=$("encounterHud").getBoundingClientRect().bottom,timeTop=document.querySelector(".timeline").getBoundingClientRect().top;
      const furniture=panel.firstElementChild.offsetHeight+panel.lastElementChild.offsetHeight+2;
      const room=timeTop-hudBottom-24,narrow=innerWidth<=760;
      const desiredHeight=narrow?Math.min(210,innerHeight*.25):innerHeight<=800?130:180;
      const height=Math.max(1,Math.min(desiredHeight,room-furniture));
      const top=narrow?hudBottom+12:Math.max(hudBottom+12,timeTop-12-furniture-height);
      if(visual.style.height!==`${height}px`)visual.style.height=`${height}px`;
      if(panel.style.top!==`${top}px`)panel.style.top=`${top}px`;
      panel.style.bottom="auto";
      const bounds=visual.getBoundingClientRect(),record=surfaceTextureRecords.get(i.contact.targetId);
      impactSurfaceRenderer.draw({frame:f,basis:mapBasis,span,pieces,rocky:i.model.bodies.target.kind==="rocky",texture:record?.texture||surfaceFallbackTexture,hasMap:record?.state==="ready",color:original?.style.colors[0]||[.25,.18,.1],mapTransform:[original?.surfaceMap?.longitudeScale??-1,original?.surfaceMap?.longitudeOffset??.5]},
        {x:Math.round(bounds.left*deviceScale),y:Math.round((canvas.clientHeight-bounds.bottom)*deviceScale),width:Math.round(bounds.width*deviceScale),height:Math.round(bounds.height*deviceScale)});
    }
    function drawEncounterImpact(){
      const i=encounter.impact;if(!i||i.renderError)return;
      if(!i.snapshot)return;
      try{
        if(state.orbits&&i.approachPaths?.length){
          gl.useProgram(lineProgram);gl.uniformMatrix4fv(lineU.uViewProj,false,viewProj);
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          for(const path of i.approachPaths){
            if(path.points.length<6||(path.type==="Moon"&&state.focusId!==path.id&&state.focusId!==path.parent))continue;
            drawLine(path.points,[0,0,0],path.id==="visitor"?[1,.65,.38,.35]:[.35,.78,.91,.3],gl.LINE_STRIP);
          }
          gl.depthMask(true);gl.disable(gl.BLEND);
        }
        if(!encounterDebrisRenderer)encounterDebrisRenderer=createDebrisRenderer(gl,{managedState:true});
        const forward=cameraForward(),right=normalize3(cross3([0,1,0],forward)),up=normalize3(cross3(forward,right));
        const view={viewProj,renderOrigin,unitsPerKm:BODY_UNITS_PER_KM,cameraRight:right,cameraUp:up,cameraEye:camera.eye,viewportWidth:canvas.width,viewportHeight:canvas.height,pixelRatio:deviceScale};
        const events=i.events.filter(e=>e.timeSeconds<=i.seconds);
        const thermal=encounterImpactThermal(i);
        // Track the primary site with the moving/rotating survivor; other markers
        // identify historical event positions. Marker persistence is fixed.
        const primary=i.events[0];
        const marks=events.map(e=>e===primary&&thermal.positionKm?{...e,positionKm:thermal.positionKm}:e);
        encounterDebrisRenderer.draw({timeSeconds:i.seconds,bodies:i.snapshot.bodies,events:marks,thermal,showNaturalTrails:state.orbits,
          eventMarkerDurationSeconds:21600},view);
        // Local cavity/melt, regional thermal exposure and an atmospheric-front
        // location guide, all on the shared physical clock. No global heat shell.
        const survivor=i.byId.get(i.contact.targetId);
        if(survivor&&["surface-impact","giant-impact"].includes(i.effect.mode)){
          if(!impactEffectsRenderer)impactEffectsRenderer=createImpactEffectsRenderer(gl,{managedState:true});
          const sample=sampleImpactEffect(i.effect,i.seconds);sample.originKm=survivor.positionKm;sample.fragments=[];
          sample.particles=[];sample.surface.visible=true;sample.surface.radiusKm=survivor.radiusKm;
          const f=sampleImpactSurface(i.model,i.seconds,i.thermalModel);
          sample.surface.scarAngle=f.craterRadiusKm/survivor.radiusKm;sample.surface.scarGrowth=1;
          sample.surface.heat=f.meltBrightness;sample.surface.globalHeat=0;
          sample.surface.shockAngle=f.airblastRadiusKm/survivor.radiusKm;sample.surface.shockAlpha=.16*Math.exp(-i.seconds/9000);
          sample.surface.thermalRadius=f.heatReachKm/survivor.radiusKm;
          sample.surface.thermalHeat=Math.min(1,Math.log10(1+f.thermalRadiatedJ/1e18)/5)*Math.exp(-i.seconds/14400);
          sample.surface.normal=encounterImpactSurfaceNormal(i);
          impactEffectsRenderer.draw(sample,view);
        }
      }catch(error){i.renderError=String(error.message||error);encounter.impactError=`Debris drawing failed: ${i.renderError}`;}
    }
    function encounterImpactDiagnostics(){
      const i=encounter.impact;if(!i)return null;
      return {generation:i.generation,model:i.model,primaryReleasedEnergyJ:i.primaryEnergy?.dissipatedJ??null,energyVisualization:"Physical Earth thermal hemisphere; source-based characteristic scales, assumed cooling pulse; unresolved light uses inverse-square dimming and fixed illustrative exposure",thermalModel:i.thermalModel||null,thermal:encounterImpactThermal(i),contact:i.contact,seconds:i.seconds,playing:i.playing,progress:i.progress,endSeconds:i.endSeconds,
        frontier:i.frontier,rate:i.rate,requestedRate:i.requestedRate,effectiveRate:i.effectiveRate,paceMultiplier:state.paceMultiplier,firstAdvanceMs:i.firstAdvanceMs,startedAt:i.startedAt,initWallMs:i.initWallMs,initComputeMs:i.initComputeMs,surface:i.surfaceFrame||null,jobInFlight:Boolean(i.job),snapshot:i.snapshot,events:i.events.filter(e=>e.timeSeconds<=i.seconds),
        bodyCount:i.snapshot?.bodies.length||0,fragmentCount:i.snapshot?.bodies.filter(b=>b.isFragment).length||0,
        limitations:i.limitations||[],baselineAvailable:false,physicalClockFrozen:false,method:"Mutual Newtonian gravity; energy-budgeted collision resolution",
        renderer:encounterDebrisRenderer?.diagnostics()||null,contactHistoryBytes:i.approachPaths?.reduce((sum,path)=>sum+path.points.byteLength,0)||0,
        history:{bytes:i.history?.bytes||0,segments:i.history?.segments.length||0,earliestSeconds:i.history?debrisPlaybackEarliest(i.history):0},
        camera:{focusId:state.focusId,viewMode:state.viewMode,distance:camera.distance,distanceGoal:camera.distanceGoal,yaw:camera.yaw,yawGoal:camera.yawGoal,
          pitch:camera.pitch,pitchGoal:camera.pitchGoal,fov:camera.fov,fovGoal:camera.fovGoal,panOffset:state.panOffset.slice(),target:camera.target.slice(),eye:camera.eye.slice()},
        error:i.error||i.renderError||null};
    }
