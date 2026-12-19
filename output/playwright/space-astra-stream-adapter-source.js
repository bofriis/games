    // Live integration uses small wall-time slices; history checkpoints stay 90 days apart.
    // Both physical branches resume at exactly the same adaptive integrator state.
    const NBODY_SLICE_MS=16,NBODY_HISTORY_SECONDS=90*86400;

    document.addEventListener("visibilitychange",()=>{
      if(encounter.stream?.job)encounter.stream.job.visibilityChanged=true;
      if(!document.hidden)nbodyStreamSchedule();
    });

    function nbodyStreamCached(time) {
      return [...encounter.stream.cache.values()].reverse().find(chunk=>time>=chunk.startSeconds && time<=chunk.endSeconds);
    }

    function nbodyStreamBytes() {
      return [...encounter.stream.cache.values()].reduce((sum,item)=>sum+item.frameTimes.byteLength+item.frameStates.byteLength+(item.finalState?.byteLength||0)+(item.climate?.frameTemperatures.byteLength||0)+(item.climate?.initialState.byteLength||0)+(item.climate?.finalState.byteLength||0),0);
    }

    function nbodyStreamPrune() {
      const s=encounter.stream;
      for(const [id,chunk] of s.cache)if(chunk!==s.active && chunk.endSeconds<=encounter.currentTimeSeconds)s.cache.delete(id);
    }

    function nbodyStreamKeep(chunk) {
      const s=encounter.stream;
      nbodyStreamPrune();chunk.cacheId=++s.cacheId;s.cache.set(chunk.cacheId,chunk);
      // Backpressure stops production before this bound. Never evict unread frames.
      if(s.cache.size>12 || nbodyStreamBytes()>16*1024*1024)throw new Error("The live playback buffer exceeded its memory budget.");
    }

    function nbodyStreamLoadedEnd() {
      const s=encounter.stream;
      let end=encounter.currentTimeSeconds;
      for(const chunk of [...s.cache.values()].sort((a,b)=>a.startSeconds-b.startSeconds)) {
        if(chunk.startSeconds<=end && chunk.endSeconds>end)end=chunk.endSeconds;
      }
      return end;
    }

    function nbodyStreamActivate(chunk,time,refresh=true) {
      const s=encounter.stream,sim=encounter.simulation;
      if(!chunk || time<chunk.startSeconds || time>chunk.endSeconds)throw new Error("The requested physical time is not loaded.");
      s.active=chunk;
      sim.frameTimes=chunk.frameTimes;sim.frameStates=chunk.frameStates;sim.frameCount=chunk.frameTimes.length;sim.climate=chunk.climate;
      encounter.progress=time/encounter.input.durationSeconds;encounter.currentTimeSeconds=time;
      encounter.phase=s.playing ? "running" : "paused";
      if(s.finished && time>=s.frontier) {s.playing=false;encounter.phase=sim.status==="completed"?"complete":"limited";}
      // Consume crossed pages before the scheduler can prune them.
      nbodyStreamUpdateTrails(time);
      if(refresh)updateEncounterPosition();
    }

    function nbodyStreamSeek(time,playing=false) {
      const s=encounter.stream;if(!s || !encounter.simulation)return;
      if(typeof resetEncounterImpact==="function")resetEncounterImpact(!playing);
      time=clamp(time,0,s.frontier);s.playing=playing;s.seekResume=null;
      // A seek starts a fresh local trail; never join unrelated historical pages.
      s.trails=createEncounterTrails(encounter.input);
      const chunk=nbodyStreamCached(time);
      // A deliberate jump discards irrelevant dense pages; exact history is retained.
      for(const [id,item] of s.cache)if(item!==s.active && item!==chunk)s.cache.delete(id);
      if(chunk) {s.pendingSeek=null;nbodyStreamActivate(chunk,time);}
      else {s.pendingSeek=time;encounter.phase="seeking";}
      nbodyStreamSchedule();updateEncounterUI(true);
    }

    function nbodyStreamSchedule() {
      try{nbodyStreamScheduleJob();}
      catch(error){encounter.stream?.fail(`Could not continue the encounter: ${error.message||error}`);}
    }

    function nbodyStreamScheduleJob() {
      const s=encounter.stream;
      if(!s || s.job || encounter.error || !encounter.worker || document.hidden)return;
      let kind="forward",start=s.frontier,checkpoint=s.nextState,nextStep=s.nextStepSeconds,climateState=s.nextClimateState,end;
      if(s.pendingSeek!==null) {
        const cached=nbodyStreamCached(s.pendingSeek);
        if(cached) {const time=s.pendingSeek;s.pendingSeek=null;s.seekResume=null;nbodyStreamActivate(cached,time);}
        else {
          const segment=s.segments.find(item=>s.pendingSeek>=item.startSeconds && s.pendingSeek<=item.endSeconds);
          if(!segment)throw new Error("No checkpoint exists for that encounter time.");
          const resume=s.seekResume?.target===s.pendingSeek?s.seekResume:null;
          kind="seek";start=resume?.startSeconds??segment.startSeconds;end=segment.endSeconds;
          checkpoint=resume?.checkpoint??segment.checkpoint;nextStep=resume?.nextStepSeconds??segment.nextStepSeconds;
          climateState=resume?.climateState??segment.climateState;
        }
      }
      if(kind!=="seek") {
        if(!s.playing)return;
        nbodyStreamPrune();
        const loaded=nbodyStreamLoadedEnd(),lead=loaded-encounter.currentTimeSeconds;
        const desiredRate=Math.min(encounter.input.durationSeconds/32,s.productionRate*.15)*state.paceMultiplier;
        // Keep just a fraction of a second of physical states ahead of the picture.
        if(lead>0 && lead>=Math.max(s.playbackRate,desiredRate)*.22)return;
        if(s.cache.size>=10 || nbodyStreamBytes()>12*1024*1024)return;
        if(loaded<s.frontier) {
          const tail=nbodyStreamCached(loaded);
          if(!tail || tail.endSeconds!==loaded)throw new Error("The live history continuation state is unavailable.");
          kind="replay";start=loaded;checkpoint=tail.finalState;nextStep=tail.nextStepSeconds;climateState=tail.climate?.finalState;
        } else if(s.finished)return;
        end=Math.min(encounter.input.durationSeconds,(Math.floor(start/NBODY_HISTORY_SECONDS)+1)*NBODY_HISTORY_SECONDS);
        if(kind==="replay")end=Math.min(end,s.frontier);
      }
      // A fast short window must not become a large playback batch either.
      end=Math.min(end,start+encounter.input.durationSeconds/320);
      const id=++s.jobId;
      s.job={id,kind,startSeconds:start,endSeconds:end,targetSeconds:kind==="seek"?s.pendingSeek:null,
        nextStepSeconds:nextStep,dispatchedAt:performance.now()};encounter.computing=true;
      const input={...encounter.input,durationSeconds:end-start,jobId:id,sampleCount:2,
        maxStoredFrames:512,maxWallMs:NBODY_SLICE_MS,maxSteps:450000};
      if(checkpoint)input.initialState=checkpoint;
      if(climateState)input.climateInitialState=climateState;
      if(nextStep>0)input.initialStepSeconds=nextStep;
      if(s.referenceInvariants){input.referenceInvariants=s.referenceInvariants;input.elapsedOffsetSeconds=start;}
      // Structured clone copies checkpoints; never detach the only history copy.
      encounter.worker.postMessage(input);
    }

    function nbodyStreamPathPoint(chunk,time,index,branch) {
      const times=chunk.frameTimes,data=chunk.frameStates,n=encounter.input.bodies.length;
      let left=0,right=times.length-1;
      while(right-left>1){const middle=(left+right)>>1;if(times[middle]<=time)left=middle;else right=middle;}
      const dt=times[right]-times[left],u=dt?clamp((time-times[left])/dt,0,1):0,u2=u*u,u3=u2*u;
      const a=(left*2*n+branch*n+index)*6,b=(right*2*n+branch*n+index)*6;
      return [0,1,2].map(k=>dt?(2*u3-3*u2+1)*data[a+k]+(u3-2*u2+u)*dt*data[a+k+3]+(-2*u3+3*u2)*data[b+k]+(u3-u2)*dt*data[b+k+3]:data[a+k]);
    }

    function nbodyStreamAppendPaths(chunk,terminal) {
      const s=encounter.stream,total=encounter.input.durationSeconds,step=total/480;
      const append=time=>{for(let i=0;i<encounter.paths.length;i++){
        const path=encounter.paths[i];path.times.push(time);
        path.actual.push(nbodyStreamPathPoint(chunk,time,i,0));path.baseline.push(nbodyStreamPathPoint(chunk,time,i,1));
      }};
      while(s.nextPathIndex<=480 && s.nextPathIndex*step<=chunk.endSeconds){
        const time=s.nextPathIndex*step;if(time>=chunk.startSeconds)append(time);s.nextPathIndex++;
      }
      if(terminal && encounter.paths[0].times.at(-1)!==chunk.endSeconds)append(chunk.endSeconds);
    }

    function nbodyStreamUpdateTrails(time) {
      const s=encounter.stream;
      if(!s || s.pendingSeek!==null)return;
      if(s.trails.throughTimeSeconds===time)return;
      if(s.trails.throughTimeSeconds!==null && time<s.trails.throughTimeSeconds)s.trails=createEncounterTrails(encounter.input);
      // Only consume the physical pages actually reached by the scene. This
      // keeps short-period moon trails from being evicted by computed future data.
      const pages=[...s.cache.values()].filter(chunk=>chunk.startSeconds<=time &&
        (s.trails.throughTimeSeconds===null || chunk.endSeconds>s.trails.throughTimeSeconds))
        .sort((a,b)=>a.startSeconds-b.startSeconds);
      for(const chunk of pages)appendEncounterTrailChunk(s.trails,chunk,{throughTimeSeconds:time});
    }

    function nbodyStreamAccumulate(result) {
      const s=encounter.stream,d=result.diagnostics;
      if(!s.diagnostics) {
        s.diagnostics={...d,initialInvariants:s.referenceInvariants,referenceInvariants:s.referenceInvariants,
          maximumDrift:d.maximumDrift.map(item=>({...item})),interpolation:{...d.interpolation}};
      } else {
        const sum=s.diagnostics;
        for(const key of ["acceptedSteps","rejectedSteps","forceEvaluations","wallMs"])sum[key]+=d[key];
        sum.maxAcceptedScaledError=Math.max(sum.maxAcceptedScaledError,d.maxAcceptedScaledError);
        for(let b=0;b<2;b++)for(const key of Object.keys(sum.maximumDrift[b]))sum.maximumDrift[b][key]=Math.max(sum.maximumDrift[b][key],d.maximumDrift[b][key]);
        for(const key of ["maximumPositionErrorKm","maximumVelocityErrorKmS"])sum.interpolation[key]=Math.max(sum.interpolation[key],d.interpolation[key]);
        for(const key of ["checkedStates","retainedFrames","skippedAcceptedSteps"])sum.interpolation[key]+=d.interpolation[key];
        sum.finalInvariants=d.finalInvariants;
      }
      s.diagnostics.elapsedOffsetSeconds=0;s.diagnostics.storedBytes=[...s.cache.values()].reduce((sum,item)=>sum+item.frameTimes.byteLength+item.frameStates.byteLength,0);
    }

    function nbodyStreamMessage(data) {
      const s=encounter.stream,job=s?.job;
      if(!job || data.jobId!==job.id)return;
      if(data.type==="progress")return; // The render loop refreshes telemetry at 10 Hz.
      if(data.type==="error")throw new Error(data.message);
      if(data.type!=="result")return;
      const result=data.result;s.job=null;encounter.computing=false;s.sliceCount++;
      if(!result.frameTimes?.length || !result.frameStates?.length)throw new Error("The next integration step returned no usable physical states.");
      const reached=result.reachedTimeSeconds,end=job.startSeconds+reached;
      const resumable=["completed","storage-limit","step-limit","time-limit"].includes(result.status);
      s.emptySlices=reached>0?0:s.emptySlices+1;
      if(s.emptySlices>20 && resumable)throw new Error("The calculation cannot advance. Change the encounter conditions and retry.");
      const latency=(performance.now()-job.dispatchedAt)/1000;
      if(reached>0) {
        const activeLatency=latency>0 && !document.hidden && !job.visibilityChanged;
        const rate=reached/Math.max(.001,result.diagnostics.wallMs/1000);
        // Hidden-tab suspension is not slow physics; retain a prior estimate or bootstrap.
        if(activeLatency || !s.productionRate)s.productionRate=s.productionRate
          ? s.productionRate+(rate-s.productionRate)*(rate<s.productionRate ? .45 : .12) : rate;
      }
      for(let i=0;i<result.frameTimes.length;i++)result.frameTimes[i]+=job.startSeconds;
      const chunk={startSeconds:job.startSeconds,endSeconds:end,frameTimes:result.frameTimes,frameStates:result.frameStates,
        finalState:result.finalState,nextStepSeconds:result.nextStepSeconds,climate:result.climate};
      if(job.kind==="seek" && s.pendingSeek===job.targetSeconds)
        appendEncounterTrailChunk(s.trails,chunk,{throughTimeSeconds:job.targetSeconds});
      // Intermediate seek pages are unnecessary once their paired continuation is saved.
      if(job.kind!=="seek" || s.pendingSeek===job.targetSeconds && end>=job.targetSeconds)nbodyStreamKeep(chunk);
      const initial=!encounter.simulation;
      if(job.kind==="forward") {
        s.referenceInvariants ||= result.diagnostics.initialInvariants;
        let segment=s.segments.at(-1);
        if(!segment || job.startSeconds>=segment.startSeconds+NBODY_HISTORY_SECONDS) {
          segment={startSeconds:job.startSeconds,endSeconds:end,checkpoint:result.initialState,nextStepSeconds:job.nextStepSeconds,climateState:result.climate?.initialState};
          s.segments.push(segment);
        } else segment.endSeconds=end;
        s.frontier=end;s.nextState=result.finalState;s.nextClimateState=result.climate?.finalState;s.nextStepSeconds=result.nextStepSeconds;s.steps+=result.steps;
        s.finished=end>=encounter.input.durationSeconds || !resumable;
        const status=result.status==="contact"?"contact":end>=encounter.input.durationSeconds?"completed":s.finished?result.status:"streaming";
        const collision=result.collision?{...result.collision,timeSeconds:result.collision.timeSeconds+job.startSeconds}:null;
        const localApproach=result.targetApproach?{...result.targetApproach,timeSeconds:result.targetApproach.timeSeconds+job.startSeconds}:null;
        const previousApproach=encounter.simulation?.targetApproach;
        const targetApproach=localApproach&&(!previousApproach||localApproach.distanceKm<previousApproach.distanceKm)?localApproach:previousApproach||null;
        nbodyStreamAccumulate(result);nbodyStreamAppendPaths(chunk,s.finished);
        if(initial)encounter.simulation={...result};
        Object.assign(encounter.simulation,{status,complete:status==="completed",reachedTimeSeconds:end,timeSeconds:end,
          requestedDurationSeconds:encounter.input.durationSeconds,steps:s.steps,collision,contact:collision,targetApproach,
          finalState:s.nextState,diagnostics:s.diagnostics});
        encounter.jobProgress=end/encounter.input.durationSeconds;encounter.workerSteps=s.steps;
        if(initial)nbodyStreamActivate(chunk,0);
      } else {
        if(result.status==="contact" && end<s.frontier-1e-4)throw new Error("Checkpoint reconstruction reached an unexpected contact. Please restart this experiment.");
        if(!resumable && result.status!=="contact")throw new Error(`Could not reconstruct history: ${result.status}.`);
        if(s.pendingSeek===job.targetSeconds && s.pendingSeek>end)s.seekResume={target:s.pendingSeek,startSeconds:end,checkpoint:result.finalState,nextStepSeconds:result.nextStepSeconds,climateState:result.climate?.finalState};
      }
      let sought=false;
      if(s.pendingSeek!==null){const cached=nbodyStreamCached(s.pendingSeek);if(cached){const time=s.pendingSeek;s.pendingSeek=null;s.seekResume=null;nbodyStreamActivate(cached,time);sought=true;}}
      nbodyStreamSchedule();
      if(initial || sought || s.finished && job.kind==="forward")updateEncounterUI(true);
    }

    function nbodyStartStream(fail) {
      encounter.stream={segments:[],cache:new Map(),cacheId:0,active:null,frontier:0,nextState:null,nextClimateState:null,nextStepSeconds:null,referenceInvariants:null,
        diagnostics:null,steps:0,productionRate:0,playbackRate:0,sliceCount:0,emptySlices:0,finished:false,playing:true,
        pendingSeek:null,seekResume:null,job:null,jobId:0,nextPathIndex:0,trails:createEncounterTrails(encounter.input),fail};
      encounter.paths=encounter.input.bodies.map(body=>({id:body.id,times:[],actual:[],baseline:[]}));
      nbodyStreamSchedule();
    }

    function nbodyStreamAdvance(delta) {
      const s=encounter.stream;
      if(s.playing && encounter.simulation && s.pendingSeek===null && !document.hidden) {
        const loaded=nbodyStreamLoadedEnd(),lead=Math.max(0,loaded-encounter.currentTimeSeconds);
        const terminal=s.finished && loaded>=s.frontier;
        let desired=Math.min(encounter.input.durationSeconds/32,s.productionRate*.15)*state.paceMultiplier;
        if(!terminal)desired=Math.min(desired,lead/.18);
        else if(s.playbackRate>0)desired=Math.min(desired,s.playbackRate);
        else s.playbackRate=desired;
        const response=desired<s.playbackRate ? .12 : 1.2;
        s.playbackRate+=(desired-s.playbackRate)*(1-Math.exp(-delta/response));
        // Continuous braking avoids hitting an empty buffer after a slow worker slice.
        const advance=terminal?delta*s.playbackRate:Math.min(delta*s.playbackRate,lead*(1-Math.exp(-delta/.12)));
        const next=Math.min(loaded,encounter.currentTimeSeconds+advance),chunk=nbodyStreamCached(next);
        if(chunk)nbodyStreamActivate(chunk,next,false);
      }
      nbodyStreamSchedule();
    }

    function nbodyStreamDiagnostics() {
      const s=encounter.stream;if(!s)return null;
      const loaded=nbodyStreamLoadedEnd(),lead=Math.max(0,loaded-encounter.currentTimeSeconds);
      return {segmentCount:s.segments.length,computedSeconds:s.frontier,complete:s.finished && encounter.simulation?.status==="completed",
        cachedSegments:s.cache.size,cachedIntervals:[...s.cache.values()].map(chunk=>({startSeconds:chunk.startSeconds,endSeconds:chunk.endSeconds})),
        climateCachedBytes:[...s.cache.values()].reduce((sum,chunk)=>sum+(chunk.climate?.frameTemperatures.byteLength||0)+(chunk.climate?.initialState.byteLength||0)+(chunk.climate?.finalState.byteLength||0),0),
        climateCheckpointBytes:s.segments.reduce((sum,segment)=>sum+(segment.climateState?.byteLength||0),0)+(s.nextClimateState?.byteLength||0),
        cachedBytes:nbodyStreamBytes(),checkpointBytes:s.segments.reduce((sum,segment)=>sum+segment.checkpoint.byteLength,0)+(s.nextState?.byteLength||0),
        activeStartSeconds:s.active?.startSeconds??null,activeEndSeconds:s.active?.endSeconds??null,
        pendingSeekSeconds:s.pendingSeek,playing:s.playing,jobKind:s.job?.kind??null,trailSamples:encounter.paths[0]?.times.length||0,
        recentTrails:encounterTrailDiagnostics(s.trails),
        sliceBudgetMs:NBODY_SLICE_MS,sliceCount:s.sliceCount,paceMultiplier:state.paceMultiplier,requestedRate:encounter.input.durationSeconds/32*state.paceMultiplier,playbackRate:s.playbackRate,productionRate:s.productionRate,
        loadedThroughSeconds:loaded,leadSeconds:lead,leadWallSeconds:s.playbackRate>0?lead/s.playbackRate:null};
    }
