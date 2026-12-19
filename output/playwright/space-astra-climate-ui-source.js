    // Isolated climate presentation. Coordinator injects markup/styles into the atlas.
    // Call updateEncounterClimateUI(snapshot) from the existing 10 Hz UI refresh.
    // Bind #encounterClimateOpen click to openEncounterClimate once after ui setup.
    // Snapshot times describe the displayed physical state, never the computed frontier.
    // Pure assessment uses illustrative communication thresholds, not survival limits.
    function climateEarthAssessment(snapshot) {
      const ozone="Not estimated: UV spectrum, ozone chemistry and shielding absent.";
      const result=(code,severity,headline,detail,hudLabel,flags=[])=>({code,severity,headline,detail,hudLabel,flags,ozone});
      if(snapshot?.postContact) {
        if(snapshot.earth?.removed)return result("post-contact-removed","danger","Earth is no longer a separate body","The original Earth has merged or fragmented. Its surface temperature, atmosphere, liquid water and ozone state are not represented by the surviving bodies.","Earth no longer separate",["post-contact","removed"]);
        return result("post-contact","uncertain","Post-impact heating and atmosphere unavailable",snapshot.ready
          ? "The table uses surviving planets' current positions with their original fixed-property calibrations. Earth's time-dependent temperature, altered atmosphere and no-visitor comparison are not continued after contact; no surface-water or life assessment is available."
          : "Contact has been reached. Resolving the surviving bodies; Earth's thermal history and atmosphere are not continued through the impact.","Post-impact climate unavailable",["post-contact"]);
      }
      if(!snapshot?.ready || !snapshot.earth)return result("awaiting","neutral","Awaiting the encounter","Run the encounter to compare Earth with the same system without the visitor.","Awaiting temperature");
      const earth=snapshot.earth;
      if(earth.contact)return result("contact","danger","Earth contact: climate estimate ends","The thermal model does not represent an impact, atmospheric loss or the aftermath.","Earth contact",["contact"]);
      const temperature=earth.temperatureK,delta=Number.isFinite(earth.deltaK)?earth.deltaK:
        Number.isFinite(temperature)&&Number.isFinite(earth.referenceK)?temperature-earth.referenceK:NaN;
      const ratio=earth.fluxRelativeEarth,flags=[];
      const upper=Number.isFinite(snapshot.model?.strongFluxUpper)?snapshot.model.strongFluxUpper:2;
      const lower=Number.isFinite(snapshot.model?.strongFluxLower)?snapshot.model.strongFluxLower:.25;
      if(Number.isFinite(ratio) && (ratio>=upper || ratio<=lower))flags.push("strong-forcing");
      if(Number.isFinite(temperature) && temperature>=323.15)flags.push("extreme-heat");
      if(Number.isFinite(temperature) && temperature<=273.15)flags.push("freezing-mean");
      if(Number.isFinite(delta) && Math.abs(delta)>=5)flags.push("large-departure");
      else if(Number.isFinite(delta) && Math.abs(delta)>=2)flags.push("moderate-departure");
      const radiationKnown=snapshot.visitorRadiation?.known===true && !snapshot.planets?.some(planet=>planet.id==="earth" && planet.radiationKnown===false);
      if(!radiationKnown)return result("radiation-unknown","uncertain","Radiation unknown; life impacts unresolved","The visitor's radiative output is unspecified. Heat estimates omit that source; a mild displayed temperature cannot establish tolerable conditions.","Radiation unknown",["radiation-unknown",...flags]);
      if(!Number.isFinite(temperature) || temperature<=0)return result("unavailable","uncertain","Thermal estimate unavailable","The supplied physical state does not support a finite temperature estimate.","Estimate unavailable",flags);
      if(!Number.isFinite(ratio) || ratio<0 || !Number.isFinite(delta))return result("unavailable","uncertain","Heating comparison unavailable","A finite incoming-energy estimate and no-visitor temperature comparison are required to assess thermal departure.","Comparison unavailable",flags);
      if(flags.includes("strong-forcing"))return result("strong-forcing","danger","Strong forcing; climate model limited","Incoming energy is far from present Earth's. Fixed albedo and greenhouse assumptions become unreliable even while ocean heat capacity keeps the estimated mean mild.","Strong forcing",flags);
      if(flags.includes("extreme-heat"))return result("extreme-heat","danger","Extreme global heat in this model","The estimated mean exceeds the illustrative 50 °C heat marker. This is a thermal stress signal, not an extinction boundary or a prediction of survival.","Extreme model heat",flags);
      if(flags.includes("freezing-mean"))return result("freezing-mean","danger","Mean below the freezing marker","The estimated mean is at or below 0 °C. Regional ice, ocean freezing and remaining liquid water require a spatial climate model.","Freezing mean",flags);
      if(flags.includes("large-departure"))return result("large-departure","warning",`${delta>0?"Large warming":"Large cooling"} versus the reference`,"A departure of at least 5 K crosses this lab's illustrative high-stress band. Ecosystems and liquid water depend on regional conditions and exposure duration.",delta>0?"Large warming":"Large cooling",flags);
      if(flags.includes("moderate-departure"))return result("moderate-departure","warning",`${delta>0?"Warming":"Cooling"} stress in this model`,"A departure of at least 2 K crosses this lab's illustrative stress band. The model does not resolve weather, regional extremes or ecological adaptation.",delta>0?"Warming stress":"Cooling stress",flags);
      return result("small-departure","neutral","Surface water thermally plausible","Assuming today's atmosphere and pressure, this near-reference mean is compatible with liquid water. Regional conditions, UV exposure, ecosystem stress and continued water availability remain unresolved.","Water thermally plausible",flags);
    }

    function climateUIText(element,value) {
      if(element && element.textContent!==value)element.textContent=value;
    }

    function climateTemperatureText(kelvin) {
      return Number.isFinite(kelvin)&&kelvin>0 ? `${(kelvin-273.15).toLocaleString("en-GB",{minimumFractionDigits:1,maximumFractionDigits:1})} °C` : "—";
    }

    function climateDeltaText(delta) {
      if(!Number.isFinite(delta))return "—";
      const rounded=Math.round(delta*10)/10;
      return `${rounded>0?"+":rounded<0?"−":""}${Math.abs(rounded).toLocaleString("en-GB",{minimumFractionDigits:1,maximumFractionDigits:1})} K`;
    }

    function climateFluxText(value) {
      if(!Number.isFinite(value)||value<0)return "—";
      return `${value.toLocaleString("en-GB",{maximumFractionDigits:0})} W/m²`;
    }

    function climateDistanceText(value) {
      return Number.isFinite(value)&&value>=0 ? `${value.toLocaleString("en-GB",{minimumFractionDigits:3,maximumFractionDigits:3})} AU` : "—";
    }

    function updateEncounterClimateUI(snapshot) {
      const section=$("encounterClimateSection");if(!section)return;
      const ready=Boolean(snapshot?.ready),postContact=Boolean(snapshot?.postContact),assessment=climateEarthAssessment(snapshot);
      const known=snapshot?.visitorRadiation?.known===true;
      const byId=new Map((snapshot?.planets||[]).map(planet=>[planet.id,planet]));
      for(const row of section.querySelectorAll("[data-climate-body]")) {
        const planet=byId.get(row.dataset.climateBody),unavailable=ready&&planet?.available===false,incomplete=ready&&!unavailable&&planet?.radiationKnown===false;
        climateUIText(row.querySelector("[data-climate-temperature]"),unavailable?"Unavailable":ready?`${climateTemperatureText(planet?.meanProxyK)}${incomplete?" *":""}`:"—");
        climateUIText(row.querySelector("[data-climate-delta]"),postContact?"—":ready?`${climateDeltaText(planet?.deltaK)}${incomplete?" *":""}`:"—");
        row.dataset.radiation=incomplete?"unknown":"known";
        row.dataset.availability=unavailable?"unavailable":ready?"available":"pending";
        const title=unavailable?planet.unavailableReason||"Physical estimate unavailable.":ready&&planet?`${planet.name}: ${planet.kind==="1bar"?"1-bar atmosphere":"surface"} proxy if present heating persisted; ${postContact?"original fixed properties; post-impact heating, atmosphere and reference unavailable":`no-visitor proxy ${climateTemperatureText(planet.baselineMeanProxyK)}`}. Sun distance ${climateDistanceText(planet.sunDistanceAU)}; radiative equilibrium ${climateTemperatureText(planet.equilibriumK)}. Sun ${climateFluxText(planet.solarFluxWm2)}; visitor ${planet.radiationKnown===false?"unknown":climateFluxText(planet.visitorFluxWm2)}.`:"Awaiting encounter";
        if(row.title!==title)row.title=title;
      }
      const time=Number.isFinite(snapshot?.signedTimeSeconds)?formatEncounterTime(snapshot.signedTimeSeconds):"";
      climateUIText($("encounterClimateEpoch"),ready?`${postContact?"Post-contact displayed time · ":snapshot.seeking?"Loading selected time · showing ":"Displayed time · "}${time}`:postContact?"Contact reached · resolving current bodies.":"Run an encounter to estimate heating at each physical time.");
      climateUIText($("encounterClimateRadiation"),postContact?`${known?"":"* Radiation may be incomplete. "}${snapshot.visitorRadiation?.description||"Post-impact radiation is unavailable."}`:ready&&!known?"* Visitor radiation is unknown and omitted. All temperatures are incomplete heat estimates.":ready?(snapshot.visitorRadiation.description||"Sun and specified visitor radiation included."):"The same heating assumptions are used for the encounter and its no-visitor reference.");
      climateUIText($("encounterClimateProxyNote"),postContact?"Instantaneous heating proxies for surviving planets, using their original fixed properties. These are not current temperatures. Post-impact heating, altered atmospheres and the no-visitor reference are unavailable; removed planets have no proxy.":"Calibrated mean-temperature proxies under the current heating. These are neither temperatures reached now nor forecasts. Giant planets use their 1-bar atmosphere, not a solid surface. Δ compares the same time without the visitor.");
      climateUIText(section.querySelector?.(".climate-earth h4"),postContact?"Earth · climate unavailable":"Earth · estimated now");
      climateUIText(section.querySelector?.(".climate-earth .climate-estimate-label"),postContact?"Post-contact":"50 m ocean model");
      const earth=snapshot?.earth,invalid=assessment.code==="contact"||postContact;
      climateUIText($("encounterEarthTemperature"),ready&&!invalid?`${climateTemperatureText(earth?.temperatureK)}${known?"":" *"}`:"—");
      climateUIText($("encounterEarthDelta"),ready&&!invalid?`${climateDeltaText(earth?.deltaK)}${known?"":" *"}`:"—");
      climateUIText($("encounterEarthReference"),postContact?"Post-contact thermal history and no-visitor comparison are unavailable.":ready&&!invalid?`No-visitor reference now: ${climateTemperatureText(earth?.referenceK)}`:"Both thermal runs begin at 15 °C at T−H.");
      climateUIText($("encounterEarthFlux"),ready&&Number.isFinite(earth?.fluxRelativeEarth)?`${earth.fluxRelativeEarth.toLocaleString("en-GB",{maximumFractionDigits:2})} × present Earth${known?"":" *"}`:"—");
      climateUIText($("encounterEarthDistance"),postContact&&earth?.removed?"Earth is no longer a separate body; Earth–Sun distance is unavailable.":ready?`Earth–Sun ${climateDistanceText(earth?.sunDistanceAU)} · Sun ${climateFluxText(earth?.solarFluxWm2)} + visitor ${known?climateFluxText(earth?.visitorFluxWm2):"unknown"}`:"Earth–Sun distance and separate light sources will follow the encounter.");
      climateUIText($("encounterEarthThermal"),assessment.headline);
      climateUIText($("encounterEarthThermalDetail"),assessment.detail);
      climateUIText($("encounterEarthOzone"),assessment.ozone);
      const risk=$("encounterEarthAssessment");if(risk)risk.dataset.severity=assessment.severity;
      const hud=$("encounterHudClimate");
      climateUIText(hud,postContact?assessment.hudLabel:ready?`Earth ${invalid?"contact":climateTemperatureText(earth?.temperatureK)}${known||invalid?"":" *"} · ${assessment.hudLabel}`:"Earth thermal estimate preparing…");
      if(hud)hud.dataset.severity=assessment.severity;
    }

    function openEncounterClimate() {
      const section=$("encounterClimateSection");if(!section)return;
      setDetailsOpen(true);
      requestAnimationFrame(()=>{
        section.scrollIntoView({block:"start",behavior:"auto"});
        $("encounterClimateHeading")?.focus({preventScroll:true});
      });
    }
