    // This readout samples the displayed physical page, never the computed frontier.
    function encounterClimateSnapshot() {
      const visitorRadiation=climateVisitorRadiation(encounter.visitorId);
      const snapshot={ready:false,timeSeconds:encounter.currentTimeSeconds,
        signedTimeSeconds:encounterTimeSeconds(),seeking:encounter.stream?.pendingSeek!=null,
        visitorRadiation,planets:[],earth:null,model:{
          name:"Fixed-atmosphere temperature proxies and a 50 m Earth mixed-layer energy balance",
          solarConstantWm2:CLIMATE_SOLAR_W_M2,stefanBoltzmannWm2K4:CLIMATE_SIGMA,
          earthInitialK:CLIMATE_EARTH.initialK,earthHeatCapacityJm2K:CLIMATE_EARTH.heatCapacityJm2K,
          earthEffectiveEmissivity:CLIMATE_EARTH.effectiveEmissivity,
          initialization:"Both Earth branches start at 15 °C at T−H; earlier heating is not included.",
          planetTemperatureMeaning:"Calibrated mean proxy if current heating persisted; gas giants refer to the 1 bar atmosphere.",
          ozone:"Not simulated; stellar UV spectrum, atmospheric chemistry and shielding are absent.",
          limits:"Fixed albedo, greenhouse and internal heat; no ice, cloud, water-vapour or atmospheric-loss feedback, weather, tides, impact aftermath or survival probability.",
          strongFluxUpper:2,strongFluxLower:.25}};
      const impact=encounter.impact;
      if(encounter.visible && impact) {
        snapshot.postContact=true;snapshot.referenceAvailable=false;snapshot.seeking=false;
        snapshot.model.name="Post-contact instantaneous fixed-property heating proxies";
        snapshot.model.initialization="Earth thermal integration and the no-visitor reference end at first contact.";
        snapshot.model.thermalHistoryAvailable=false;snapshot.model.atmosphereAvailable=false;
        snapshot.model.limits="Post-impact heating, altered atmospheres and thermal history are unavailable. Surviving-planet proxies use original fixed properties and current actual positions only.";
        const live=impact.snapshot,states=new Map((live?.bodies||[]).map(body=>[body.id,body]));
        const finitePosition=body=>body?.positionKm?.length===3 && Array.from(body.positionKm).every(Number.isFinite);
        const sun=states.get("sun"),visitor=states.get("visitor");
        const sunAvailable=finitePosition(sun) && sun.kind==="star";
        const visitorAvailable=finitePosition(visitor);
        const changedSun=Boolean(sun?.isRemnant || (sun?.sourceIds?.length||0)>1);
        const lostLuminousVisitor=visitorRadiation.luminositySolar>0 && !visitorAvailable;
        const radiationKnown=visitorRadiation.known && sunAvailable && !changedSun && !lostLuminousVisitor;
        snapshot.visitorRadiation={...visitorRadiation,known:radiationKnown,
          description:!sunAvailable?"Sun is no longer a separate represented light source; its post-contact luminosity is unavailable.":
            changedSun?"The Sun has merged; the original one-solar-luminosity assumption is only an incomplete proxy. Merger radiation is unavailable.":
            lostLuminousVisitor?"The luminous visitor is no longer a separate body; its post-contact radiation is unavailable and omitted.":
            `${visitorRadiation.description} Impact radiation and changed atmospheres are unavailable.`};
        if(live && Number.isFinite(live.timeSeconds)) {
          snapshot.aftermathTimeSeconds=live.timeSeconds;
          if(Number.isFinite(impact.contact?.timeSeconds))snapshot.timeSeconds=impact.contact.timeSeconds+live.timeSeconds;
          snapshot.signedTimeSeconds=encounterTimeSeconds(snapshot.timeSeconds);
        }
        for(const profile of CLIMATE_PLANETS) {
          const body=states.get(profile.id),removed=Boolean(live)&&!body;
          let actual={meanProxyK:NaN,equilibriumK:NaN,sunDistanceAU:NaN,solarFluxWm2:NaN,visitorFluxWm2:NaN,
            totalFluxWm2:NaN,fluxRelativeEarth:NaN,fluxRelativeNormal:NaN,absorbedWm2:NaN};
          let available=false,unavailableReason=!live?"Resolving contact; post-contact body state is not ready.":
            removed?`${profile.name} is no longer a separate body.`:!sunAvailable?"Sun luminosity/position is unavailable after contact.":"Physical heating estimate unavailable.";
          if(finitePosition(body) && sunAvailable) {
            try {
              actual=climatePlanetEstimate(profile,body.positionKm,sun.positionKm,visitorAvailable?visitor.positionKm:null,encounter.visitorId,visitorAvailable);
              available=true;unavailableReason="";
            } catch(error) { /* A zero/nonfinite stellar separation has no finite proxy. */ }
          }
          snapshot.planets.push({id:profile.id,name:profile.name,kind:profile.kind,albedo:profile.albedo,
            referenceK:profile.referenceK,internalWm2:profile.internalWm2,...actual,available,removed,unavailableReason,
            impactAffected:Boolean(body?.isRemnant),radiationKnown,baselineMeanProxyK:NaN,deltaK:NaN});
        }
        const earth=snapshot.planets.find(body=>body.id==="earth"),earthBody=states.get("earth");
        snapshot.earth={...earth,temperatureK:NaN,referenceK:NaN,deltaK:NaN,heatingRateKPerYear:NaN,
          thermalHistoryAvailable:false,atmosphereAvailable:false,
          contact:Boolean(earthBody?.isRemnant || impact.contact?.targetId==="earth" || impact.contact?.visitorId==="earth")};
        snapshot.ready=Boolean(live);
        return snapshot;
      }
      const sim=encounter.simulation,thermal=sim?.climate,states=encounter.currentBodies;
      if(!encounter.visible || !thermal?.frameTemperatures?.length || !states.sun || !states.earth)return snapshot;
      const visitor=states.visitor?.positionKm;
      for(const profile of CLIMATE_PLANETS) {
        const body=states[profile.id];if(!body)return snapshot;
        const actual=climatePlanetEstimate(profile,body.positionKm,states.sun.positionKm,visitor,encounter.visitorId,true);
        const baseline=climatePlanetEstimate(profile,body.baselinePositionKm,states.sun.baselinePositionKm,null,encounter.visitorId,false);
        snapshot.planets.push({id:profile.id,name:profile.name,kind:profile.kind,albedo:profile.albedo,
          referenceK:profile.referenceK,internalWm2:profile.internalWm2,...actual,
          baselineMeanProxyK:baseline.meanProxyK,deltaK:actual.meanProxyK-baseline.meanProxyK});
      }
      const times=sim.frameTimes,time=encounter.currentTimeSeconds;
      let left=0,right=times.length-1;
      while(right-left>1){const mid=(left+right)>>1;if(times[mid]<=time)left=mid;else right=mid;}
      const duration=times[right]-times[left],fraction=duration?clamp((time-times[left])/duration,0,1):0;
      const samples=thermal.frameTemperatures;
      const temperatureK=samples[left*2]+(samples[right*2]-samples[left*2])*fraction;
      const referenceK=samples[left*2+1]+(samples[right*2+1]-samples[left*2+1])*fraction;
      const collision=sim.collision,ids=collision?.ids||collision?.bodyIds||[];
      snapshot.earth={...snapshot.planets.find(body=>body.id==="earth"),temperatureK,referenceK,
        deltaK:temperatureK-referenceK,
        contact:collision?.branch==="actual" && ids.includes("earth") && time>=collision.timeSeconds-1e-4};
      snapshot.earth.heatingRateKPerYear=(snapshot.earth.absorbedWm2-CLIMATE_EARTH.effectiveEmissivity*CLIMATE_SIGMA*temperatureK**4)/CLIMATE_EARTH.heatCapacityJm2K*(365.256*86400);
      snapshot.ready=true;
      return snapshot;
    }
