/* WOPR strategic display. Incident links and service footprints are schematic,
   never weapon trajectories, facility locations, or geographic damage radii.
   Natural Earth outlines are public domain; Earth imagery remains embedded. */
(() => {
'use strict';
const TAU=Math.PI*2, RAD=Math.PI/180, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const GEO=(lon,lat,r=1)=>{const a=lon*RAD,b=lat*RAD;return[r*Math.cos(b)*Math.sin(a),r*Math.sin(b),r*Math.cos(b)*Math.cos(a)];};
const norm=p=>{const d=Math.hypot(...p)||1;return p.map(x=>x/d);};
const rgba=(hex,a=1)=>[parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255,a];
const ACTORS={nato:'#62d7ff',russia:'#ff796d',china:'#ffb55b',iran:'#cba3ff',dprk:'#ff77b4',taliban:'#d2bd83',neutral:'#80a6aa'};
const DOMAIN={
 cyber:{color:'#62e0e8',label:'CYBER',symbol:'◇',height:.16,dash:4},
 kinetic:{color:'#ff716d',label:'KINETIC',symbol:'▲',height:.13,dash:0},
 air:{color:'#ffc373',label:'AIR',symbol:'⌃',height:.25,dash:0},
 maritime:{color:'#60a9ff',label:'MARITIME',symbol:'≈',height:.027,dash:0},
 ground:{color:'#d4ac7b',label:'GROUND',symbol:'■',height:.015,dash:0},
 electronic:{color:'#c3a0ff',label:'EW',symbol:'≋',height:.105,dash:3},
 information:{color:'#d5d778',label:'INFO',symbol:'○',height:.19,dash:2},
 space:{color:'#93aafa',label:'SPACE',symbol:'✧',height:.4,dash:5},
 cbrn:{color:'#c5e783',label:'CBRN',symbol:'✳',height:.095,dash:3},
 terror:{color:'#f49cbb',label:'COVERT',symbol:'!',height:.02,dash:4},
 sabotage:{color:'#e7a287',label:'SABOTAGE',symbol:'×',height:.04,dash:3}
};
const serviceColor=a=>a<.35?'#fb7977':a<.7?'#edbc71':a<.9?'#bbcf89':'#68c7ba';
// Country AI values are dimensionless model indices. Higher capacity is a
// positive blue/violet signal, never a red service deficit or a physical inventory.
const aiColor=a=>'#'+[98+Math.round(a*86),168-Math.round(a*29),247+Math.round(a*8)].map(v=>v.toString(16).padStart(2,'0')).join('');
const parseAsset=id=>{try{return JSON.parse(document.getElementById(id)?.textContent||'[]');}catch{return[];}};
const makeCircle=(lon,lat,angle,r=1.008,count=48)=>{
 const n=GEO(lon,lat),u=norm([n[2],0,-n[0]]),v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
 return Array.from({length:count+1},(_,i)=>{const a=i/count*TAU;return n.map((x,j)=>(x*Math.cos(angle)+(u[j]*Math.cos(a)+v[j]*Math.sin(a))*Math.sin(angle))*r);});
};
function arcBetween(a,b,height,count=72){
 const x=GEO(a.lon,a.lat),y=GEO(b.lon,b.lat),dot=clamp(x.reduce((s,n,i)=>s+n*y[i],0),-.999999,.999999),angle=Math.acos(dot),sin=Math.sin(angle);
 return Array.from({length:count+1},(_,i)=>{const f=i/count,r=1.015+Math.sin(f*Math.PI)*height;return norm(x.map((n,j)=>(n*Math.sin((1-f)*angle)+y[j]*Math.sin(f*angle))/sin)).map(v=>v*r);});
}

// Circular, Earth-fixed orbit planes use the model's assumed parameters. These
// are geometrical orbital displays, not propagated real spacecraft ephemerides.
function orbitalGeometry(asset,time,includeRing=true){
 const altitude=Number(asset.altitudeKm),period=Number(asset.periodHours),launch=Number(asset.launchedAt)||0;
 if(!Number.isFinite(altitude)||altitude<0||!Number.isFinite(period)||period<=0||launch>time||['retired','deorbited'].includes(asset.status))return null;
 const radius=1+altitude/6371,node=(Number(asset.longitudeAscendingNodeDeg)||0)*RAD,inc=(Number(asset.inclinationDeg)||0)*RAD,n=[Math.sin(node),0,Math.cos(node)],t=[Math.cos(node)*Math.cos(inc),Math.sin(inc),-Math.sin(node)*Math.cos(inc)];
 const phase=(((time-launch)/period)%1)*TAU+(Number(asset.phaseDeg)||0)*RAD;
 const at=a=>n.map((v,i)=>radius*(v*Math.cos(a)+t[i]*Math.sin(a)));
 return{position:at(phase),next:at(phase+.012),...(includeRing?{ring:Array.from({length:129},(_,i)=>at(i/128*TAU))}:{}),radius,phase};
}
const pathPoint=(points,f)=>{const x=clamp(f,0,1)*(points.length-1),i=Math.min(points.length-2,Math.floor(x)),mix=x-i;return points[i].map((p,k)=>p+(points[i+1][k]-p)*mix);};
class Scene {
 constructor({surface,overlay,onSelect=()=>{},onCamera=()=>{},onSelectAsset=()=>{}}){
  if(!surface||!overlay)throw Error('WoprGlobe.Scene requires surface and overlay canvases');
  this.surface=surface;this.overlay=overlay;this.ctx=overlay.getContext('2d');if(!this.ctx)throw Error('Canvas 2D is unavailable');
  this.onSelect=onSelect;this.onCamera=onCamera;this.onSelectAsset=onSelectAsset;this.selectedAssetId=null;this.yaw=-.35;this.pitch=.54;this.zoom=1;this.view='earth';this.rotating=false;this.frames=0;this.lastTime=null;this.destroyed=false;this.lastFrame={snapshot:{time:0,regions:[],incidents:[]},layer:'all',domains:Object.keys(DOMAIN),labels:true,connections:true};
  this.width=1;this.height=1;this.dpr=1;this.scale=1;this.cx=.5;this.cy=.5;this.hitTargets=[];this.pointers=new Map();this.listeners=[];
  // A lightweight transparent layer animates markers without rebuilding Earth or orbit trails.
  this.satelliteCanvas=document.createElement('canvas');this.satelliteCanvas.className='satellite-motion';this.satelliteCanvas.setAttribute('aria-hidden','true');this.satelliteCanvas.style.pointerEvents='none';overlay.after(this.satelliteCanvas);this.satelliteContext=this.satelliteCanvas.getContext('2d');this.satelliteMarkerScale=.5;this.satelliteGlyphs=new Map();this.satelliteFrames=0;this.animationTime=0;this.labelBoxes=[];
  this.land=parseAsset('land-data').map(r=>r.map(p=>GEO(...p)));this.borders=parseAsset('country-data').map(r=>r.map(p=>GEO(...p)));
  this.grid=[];for(let lat=-60;lat<=60;lat+=15){const p=[];for(let lon=-180;lon<=180;lon+=3)p.push(GEO(lon,lat));this.grid.push(p);}for(let lon=0;lon<360;lon+=15){const p=[];for(let lat=-90;lat<=90;lat+=3)p.push(GEO(lon,lat));this.grid.push(p);}
  let seed=14372;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);this.stars=Array.from({length:220},()=>[random(),random(),random()]);
  this.polarCircles=[-66.56,66.56].map(lat=>Array.from({length:121},(_,i)=>GEO(i*3-180,lat,1.006)));
  this.gpu=this.createGPU();
  this.listen(surface,'webglcontextlost',e=>{e.preventDefault();if(this.gpu){this.gpu.lost=true;this.gpu.ready=false;this.gpu.error='WebGL context lost; software display active';}this.repaint();this.onCamera();});
  this.listen(surface,'webglcontextrestored',()=>{this.gpu=this.createGPU();this.repaint();this.onCamera();});
  this.installPointerControls();this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(overlay);this.resize();
 }
 listen(target,event,fn,options){target.addEventListener(event,fn,options);this.listeners.push([target,event,fn,options]);}
 rotate(p){const c=Math.cos(this.yaw),s=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch),x=c*p[0]+s*p[2],z=-s*p[0]+c*p[2];return[x,cp*p[1]-sp*z,sp*p[1]+cp*z];}
 project(p){const q=this.rotate(p),f=4.5/(4.5-q[2]);return{x:this.cx+q[0]*this.scale*f,y:this.cy-q[1]*this.scale*f,z:q[2],q};}
 visible(p){const[x,y,z]=p.q,a=x*x+y*y+(z-4.5)**2,b=9*(z-4.5),d=b*b-4*a*19.25;if(d<0)return true;return(-b-Math.sqrt(d))/(2*a)>.998;}
 matrix(){const c=Math.cos(this.yaw),s=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);return new Float32Array([c,sp*s,-cp*s,0,cp,sp,s,-sp*c,cp*c]);}
 resize(){if(this.destroyed)return;const r=this.overlay.getBoundingClientRect();this.width=Math.max(1,r.width);this.height=Math.max(1,r.height);this.dpr=Math.min(window.devicePixelRatio||1,2);for(const c of [this.overlay,this.surface,this.satelliteCanvas]){const w=Math.round(this.width*this.dpr),h=Math.round(this.height*this.dpr);if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;}this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);this.satelliteContext.setTransform(this.dpr,0,0,this.dpr,0,0);this.cx=this.width*.5;this.cy=this.height*.51;this.scale=Math.min(this.width*.415,this.height*.395)*this.zoom;this.repaint();}
 render(frame){if(this.destroyed)return;if(frame){this.lastFrame={...this.lastFrame,...frame};this.animationTime=Number.isFinite(frame.animationTime)?frame.animationTime:Number(frame.snapshot?.time)||0;}const time=Number(this.lastFrame.snapshot?.time)||0;if(this.rotating&&this.lastTime!==null&&time!==this.lastTime)this.yaw+=Math.min(.022,Math.abs(time-this.lastTime)*.018);this.lastTime=time;this.repaint();}
 repaint(){if(this.destroyed||!this.width)return;this.ctx.clearRect(0,0,this.width,this.height);this.surface.style.display=this.gpu?.ready?'block':'none';const data=this.buildGeometry();this.geometry=data;if(this.gpu?.ready){try{this.gpu.render(data);}catch(e){this.gpu.error=String(e);this.gpu.ready=false;this.surface.style.display='none';this.drawSoftware(data);}}else this.drawSoftware(data);this.drawOverlay(data);this.animate(this.animationTime,true);this.frames++;}
 snapshot(){return{renderer:this.gpu?.ready?'webgl':'software',error:this.gpu?.error||'',textureReady:!!this.gpu?.textureReady,atmosphereReady:!!this.gpu?.atmosphereReady,frames:this.frames,satelliteFrames:this.satelliteFrames,satelliteTime:this.animationTime,satelliteMarkerScale:this.satelliteMarkerScale,yaw:this.yaw,pitch:this.pitch,zoom:this.zoom,view:this.view,rotating:this.rotating,countryRings:this.borders.length,satellites:this.geometry?.satellites.length||0,fronts:this.geometry?.fronts.length||0,covertRegions:this.geometry?.covertThreats?.length||0,defenseFlashes:this.geometry?.defenses.length||0,selectedAssetId:this.selectedAssetId};}
 spatialSnapshot(){const g=this.geometry||this.buildGeometry();return{covertThreats:(g.covertThreats||[]).map(t=>({region:t.region.id,networkIds:t.networks.map(n=>n.id),statuses:t.networks.map(n=>n.status),active:t.active,blocked:t.blocked,position:[...t.position],screen:this.project(t.position),visible:this.visible(this.project(t.position))})),satellites:g.satellites.filter(s=>!s.hidden).map(s=>({id:s.asset.id,name:s.asset.name,actor:s.asset.actor,status:s.asset.status,health:s.health,fictionalUpgrade:s.fictionalUpgrade,upgradeLevel:s.upgradeLevel,phase:s.phase,displayTime:this.animationTime,markerWidth:18*this.satelliteMarkerScale,position:[...s.position],screen:this.project(s.position),visible:this.visible(this.project(s.position)),selected:s.selected})),fronts:g.fronts.map(f=>({id:f.front.id,actor:f.front.actor||f.front.attacker,progress:f.progress,status:f.front.status,fromRegion:f.from.id,toRegion:f.to.id,position:[...f.position]})),defenses:g.defenses.map(d=>({id:d.event.id,time:d.event.time,region:d.region.id,result:d.event.result}))};}
 focus(region){if(typeof region==='string')region=this.lastFrame.snapshot?.regions?.find(r=>r.id===region);if(!region||!Number.isFinite(region.lon)||!Number.isFinite(region.lat))return;this.selectedAssetId=null;this.yaw=-region.lon*RAD;this.pitch=clamp(region.lat*RAD,-Math.PI/2,Math.PI/2);this.rotating=false;this.repaint();this.onCamera();}
 home(){this.yaw=-.35;this.pitch=.54;this.zoom=1;this.resize();this.onCamera();}
 setView(view){this.view=view==='tactical'?'tactical':'earth';this.repaint();this.onCamera();}
 setRotate(value){this.rotating=!!value;this.onCamera();}
 destroy(){this.destroyed=true;this.resizeObserver?.disconnect();for(const[t,e,fn,options]of this.listeners)t.removeEventListener(e,fn,options);this.gpu?.dispose?.();this.satelliteCanvas?.remove();this.satelliteGlyphs.clear();}
 installPointerControls(){
  const el=this.overlay;el.style.touchAction='none';el.style.cursor='grab';
  const xy=e=>{const r=el.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
  this.listen(el,'pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;const p=xy(e);this.pointers.set(e.pointerId,p);this.press={...p};this.dragged=false;this.pinch=0;el.setPointerCapture(e.pointerId);el.style.cursor='grabbing';});
  this.listen(el,'pointermove',e=>{const p=xy(e),old=this.pointers.get(e.pointerId);if(!old)return;this.pointers.set(e.pointerId,p);if(this.pointers.size>1){const[a,b]=[...this.pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(this.pinch){this.zoom=clamp(this.zoom*d/this.pinch,.58,2.4);this.resize();}this.pinch=d;this.dragged=true;}else{if(Math.hypot(p.x-this.press.x,p.y-this.press.y)>4)this.dragged=true;this.yaw+=(p.x-old.x)*.006;this.pitch=clamp(this.pitch+(p.y-old.y)*.005,-Math.PI/2,Math.PI/2);this.rotating=false;this.repaint();}this.onCamera();});
  const end=e=>{if(!this.pointers.has(e.pointerId))return;const p=xy(e);if(e.type==='pointerup'&&!this.dragged&&this.pointers.size===1){const hit=this.hitTargets.filter(v=>Math.hypot(p.x-v.x,p.y-v.y)<v.radius).sort((a,b)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y))[0];if(hit){if(hit.kind==='satellite'){this.selectedAssetId=hit.id;this.repaint();this.onSelectAsset(hit.id);this.onCamera();}else{this.selectedAssetId=null;this.onSelect(hit.id);}}}this.pointers.delete(e.pointerId);this.pinch=0;if(this.pointers.size===1)this.press={...[...this.pointers.values()][0]};if(!this.pointers.size)el.style.cursor='grab';};
  this.listen(el,'pointerup',end);this.listen(el,'pointercancel',end);this.listen(el,'lostpointercapture',end);
  this.listen(el,'wheel',e=>{e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.001),.58,2.4);this.resize();this.onCamera();},{passive:false});
 }
 buildGeometry(){
  const f=this.lastFrame,s=f.snapshot||{},regions=s.regions||[],byID=new Map(regions.map(r=>[r.id,r])),layer=f.layer||'all',selected=typeof f.selectedRegion==='object'?f.selectedRegion?.id:f.selectedRegion,enabled=new Set(f.domains||Object.keys(DOMAIN)),time=Number(s.time)||0;
  const actorList=[...(s.actors||globalThis.WoprStrategic?.actors||[]),...(s.factions||[])],actorColors={...ACTORS,...Object.fromEntries(actorList.filter(a=>a.color).map(a=>[a.id,a.color]))},actorNames=new Map(actorList.map(a=>[a.id,a.short||a.name||a.id])),factionMetadata=new Map((s.factions||[]).map(a=>[a.id,a])),domainMetadata=new Map((globalThis.WoprStrategic?.domains||[]).map(d=>[d.id,d]));
  const aiLayer=layer==='ai';
  const nodes=regions.filter(r=>Number.isFinite(r.lon)&&Number.isFinite(r.lat)).map(r=>{
   const isPolar=r.kind==='polar',ai=isPolar?undefined:factionMetadata.get(r.actor)?.ai?.compute,metricKnown=!aiLayer||(typeof ai==='number'&&Number.isFinite(ai)),raw=aiLayer?ai:Number(layer==='all'?((r.availability??100)/100):(r.services?.[layer]??1)),av=metricKnown?clamp(Number.isFinite(raw)?raw:1,0,1):null;
   const deficit=aiLayer?0:1-av,magnitude=aiLayer?(av??0):deficit,p=GEO(r.lon,r.lat,1.013),color=aiLayer?(metricKnown?aiColor(av):'#718795'):serviceColor(av),size=.019+Math.min(2,Math.sqrt(r.demandWeight||1))*.009+magnitude*.015;
   const metricValue=metricKnown?Math.round(av*100):null,metricLabel=aiLayer?(metricKnown?'AI INDEX '+metricValue:'AI N/A'):metricValue+'%';
   return{region:r,availability:av,deficit,magnitude,metricKnown,metricValue,metricLabel,metricKind:aiLayer?'ai-index':'service-availability',color,position:p,top:GEO(r.lon,r.lat,1.018+magnitude*(aiLayer?.20:.14)),ring:makeCircle(r.lon,r.lat,size),selected:r.id===selected,actorColor:actorColors[r.actor]||ACTORS.neutral,controller:r.controller||r.actor,controllerColor:actorColors[r.controller||r.actor]||ACTORS.neutral,controlPressure:clamp(Number(r.controlPressure)||0,0,1),control:clamp(Number(r.control??1),0,1),controllerName:isPolar?'POLAR / NO NATIONAL FACTION':actorNames.get(r.controller||r.actor)||(r.controller||r.actor||'NEUTRAL').toUpperCase(),controlRing:!isPolar&&((r.controller&&r.controller!==r.actor)||(Number(r.controlPressure)||0)>.03)?makeCircle(r.lon,r.lat,size+.018,1.019):null};
  });
  const paths=[];
  if(f.connections!==false)for(const e of (s.incidents||[]).slice(-80)){
   if(!enabled.has(e.domain)||e.startedAt===null||['scheduled','cancelled'].includes(e.status))continue;
   const start=Number(e.startedAt??e.start??e.time??0),end=e.endedAt??e.endTime??e.end,age=time-start,active=['active','undetected','detected','contained','unresolved'].includes(e.status),contained=e.status==='contained'||(active&&e.contained===true);
   // Active or horizon-unresolved pressure remains visible. Only genuinely started,
   // resolved incidents receive a short, bounded three-hour fading trace.
   if(age<0||(!active&&(e.status!=='resolved'||end==null||time<end||time-end>3)))continue;
   const target=byID.get(e.region)||byID.get(e.regionId)||byID.get(e.targetRegion),origin=e.nonState?null:byID.get(e.originRegion)||byID.get(e.originRegionId)||regions.find(r=>r.actor===e.actor&&r.id!==target?.id);if(!target)continue;
   const style=DOMAIN[e.domain]||DOMAIN.kinetic,metadata=domainMetadata.get(e.domain),domain={...style,color:metadata?.color||style.color,symbol:metadata?.icon||style.symbol},points=origin&&origin.id!==target.id?arcBetween(origin,target,domain.height):makeCircle(target.lon,target.lat,.075,1.025,72),progress=((age*.38+String(e.id).length*.13)%1+1)%1;
   paths.push({incident:e,domain,points,active,contained,alpha:active?(contained?.28:.6):.2*(1-clamp((time-end)/3,0,1)),head:points[Math.floor(progress*(points.length-1))],mid:points[Math.floor(points.length*.53)]});
  }
  const satellites=[];
  if(enabled.has('space')&&f.satellites!==false)for(const asset of(s.satellites||[])){
   const orbit=orbitalGeometry(asset,time);if(!orbit)continue;const upgradeLevel=Number(factionMetadata.get(asset.actor)?.tech?.exotic_materials)||0,fictionalUpgrade=!!s.campaign?.scifi&&upgradeLevel>0;const health=clamp(Number(asset.health??1),0,1),offline=asset.status==='offline'||health<=0,color=offline?'#75818e':(asset.status==='damaged'||health<.65)?'#ef9d77':actorColors[asset.actor]||'#a5c3e8';
   satellites.push({...orbit,asset,health,offline,color,selected:asset.id===this.selectedAssetId,fictionalUpgrade,upgradeLevel:fictionalUpgrade?upgradeLevel:0});
  }
  const fronts=[];
  if(enabled.has('ground')&&f.fronts!==false)for(const front of(s.fronts||[])){
   const from=byID.get(front.fromRegion||front.from),to=byID.get(front.toRegion||front.to),started=Number(front.startedAt)||0;
   if(!from||!to||from.id===to.id||started>time||front.status==='withdrawn')continue;
   const progress=clamp(Number(front.progress)||0,0,1),points=arcBetween(from,to,.016),position=pathPoint(points,progress),tipIndex=Math.floor(progress*(points.length-1)),advanced=points.slice(0,tipIndex+1);advanced.push(position);
   fronts.push({front,from,to,progress,points,advanced,position,ahead:pathPoint(points,Math.min(1,progress+.015)),color:actorColors[front.actor||front.attacker]||DOMAIN.ground.color,contested:front.status==='contested'});
  }
  const defenses=[];
  if(f.defenses!==false)for(const event of(s.events||[]).slice(-100)){
   const age=time-Number(event.time),region=byID.get(event.region);
   if(event.kind!=='defense'||event.result!=='mitigated'||!region||age<0||age>1.25||(event.domain&&!enabled.has(event.domain)))continue;
   defenses.push({event,region,age,alpha:.85*(1-age/1.25),ring:makeCircle(region.lon,region.lat,.035+age*.035,1.025),position:GEO(region.lon,region.lat,1.035)});
  }
  // Network markers are coarse scenario theatres, never cell/facility coordinates or sponsor-to-target routes.
  const covertByRegion=new Map();
  if(enabled.has('terror')&&s.covert?.enabled)for(const network of s.covert.networks||[]){
   const region=byID.get(network.region);if(!region||region.noncombat||region.peaceful)continue;
   if(!covertByRegion.has(region.id))covertByRegion.set(region.id,{region,position:GEO(region.lon,region.lat,1.029),networks:[]});
   covertByRegion.get(region.id).networks.push(network);
  }
  const covertThreats=[...covertByRegion.values()].map(group=>{const blocked=group.networks.every(n=>n.status==='disrupted'),fundingFrozen=group.networks.some(n=>n.status==='funding frozen'),detected=group.networks.some(n=>n.status==='detected'),active=(s.incidents||[]).some(i=>i.nonState&&i.region===group.region.id&&['active','undetected','detected','contained'].includes(i.status));return{...group,blocked,active,detected,color:active?'#ff879b':blocked?'#91ddcf':fundingFrozen||detected?'#f3bb6c':'#c6a5de',symbol:active?'!':blocked?'✓':'?'};});
  return{nodes,paths,regions,layer,time,selected,satellites,fronts,defenses,covertThreats,campaign:!!s.campaign};
 }
 path(points,color,width=1,dashed=false){const c=this.ctx;c.beginPath();let pen=false;for(let i=0;i<points.length;i++){const p=this.project(points[i]);if(this.visible(p)){if(pen)c.lineTo(p.x,p.y);else{c.moveTo(p.x,p.y);pen=true;}}else pen=false;}c.strokeStyle=color;c.lineWidth=width;if(dashed)c.setLineDash([3,4]);c.stroke();c.setLineDash([]);}
 drawSoftware(data){
  const c=this.ctx,limb=this.scale*4.5/Math.sqrt(19.25);c.fillStyle='#050b13';c.fillRect(0,0,this.width,this.height);const g=c.createRadialGradient(this.cx,this.cy,limb*.75,this.cx,this.cy,limb*1.17);g.addColorStop(0,'#41638700');g.addColorStop(.7,'#23496a33');g.addColorStop(1,'#41638700');c.fillStyle=g;c.fillRect(0,0,this.width,this.height);for(const[x,y,a]of this.stars){c.fillStyle=`rgba(148,186,216,${a*.35})`;c.fillRect(x*this.width,y*this.height,1,1);}
  const earth=c.createRadialGradient(this.cx-limb*.35,this.cy-limb*.35,0,this.cx,this.cy,limb);earth.addColorStop(0,'#123545');earth.addColorStop(.6,'#0b1d2e');earth.addColorStop(1,'#070e19');c.fillStyle=earth;c.beginPath();c.arc(this.cx,this.cy,limb,0,TAU);c.fill();
  for(const line of this.grid)this.path(line,'#527a8830',.65);for(const line of this.polarCircles)this.path(line,'#8bd3da44',.8,true);for(const line of this.land)this.path(line,'#77bca78c',1);for(const line of this.borders)this.path(line.map(p=>p.map(v=>v*1.005)),'#91b4c755',.7);
  for(const n of data.nodes){this.path(n.ring,n.color+'99',1.4);if(n.magnitude>.03)this.path([n.position,n.top],n.color+'cc',data.layer==='ai'?3.2:2.5);}
  for(const n of data.nodes)if(n.controlRing)this.path(n.controlRing,n.controllerColor+'b0',1.4,n.controlPressure>.05);
  for(const sat of data.satellites)this.path(sat.ring,sat.color+(sat.selected?'99':sat.offline?'18':'28'),sat.selected?1.1:.5,sat.offline);
  for(const front of data.fronts){this.path(front.points,front.color+'30',1,true);this.path(front.advanced,front.color+'c0',front.contested?2.4:1.8);}
  for(const d of data.defenses)this.path(d.ring,'#8de9c9'+Math.round(d.alpha*255).toString(16).padStart(2,'0'),1.8);
  for(const p of data.paths)this.path(p.points,p.domain.color+Math.round(p.alpha*255).toString(16).padStart(2,'0'),p.incident.domain==='ground'?2.2:1.2,!!p.domain.dash);
  c.strokeStyle='#8fc3e650';c.lineWidth=1;c.beginPath();c.arc(this.cx,this.cy,limb,0,TAU);c.stroke();
 }
 drawOverlay(data){
  const c=this.ctx;this.hitTargets=[];const boxes=[],selected=this.lastFrame.selectedRegion,labels=this.lastFrame.labels!==false,limb=this.scale*4.5/Math.sqrt(19.25);
  c.save();c.textBaseline='middle';c.font='10px ui-monospace, SFMono-Regular, Consolas, monospace';
  for(const p of data.paths){const q=this.project(p.head);if(this.visible(q)&&p.active){c.globalAlpha=p.contained?.5:1;c.shadowColor=p.domain.color;c.shadowBlur=p.contained?3:10;c.fillStyle=p.domain.color;c.font='bold 13px ui-monospace, monospace';c.fillText(p.domain.symbol,q.x-4,q.y);c.shadowBlur=0;if(p.contained&&this.width>500){c.font='8px ui-monospace, monospace';c.fillText('CONTAINED',q.x+9,q.y);}c.globalAlpha=1;}}
  for(const front of data.fronts){const p=this.project(front.position),q=this.project(front.ahead);if(!this.visible(p))continue;const a=Math.atan2(q.y-p.y,q.x-p.x);c.save();c.translate(p.x,p.y);c.rotate(a);c.fillStyle=front.color;c.shadowColor=front.color;c.shadowBlur=7;c.beginPath();c.moveTo(7,0);c.lineTo(-4,-4);c.lineTo(-1,0);c.lineTo(-4,4);c.closePath();c.fill();c.restore();if(front.contested){c.strokeStyle='#f8c174';c.beginPath();c.arc(p.x,p.y,10,0,TAU);c.stroke();}}
  for(const d of data.defenses){const p=this.project(d.position);if(!this.visible(p))continue;c.globalAlpha=d.alpha;c.strokeStyle='#aafce0';c.lineWidth=1.5;c.beginPath();for(let i=0;i<=6;i++){const a=i/6*TAU-Math.PI/2,x=p.x+Math.cos(a)*10,y=p.y+Math.sin(a)*10;i?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();if(this.width>500){c.fillStyle='#aafce0';c.font='8px ui-monospace,monospace';c.fillText('MITIGATED',p.x+13,p.y);}c.globalAlpha=1;}
  for(const threat of data.covertThreats||[]){
   const p=this.project(threat.position);if(!this.visible(p)||p.x<0||p.x>this.width||p.y<0||p.y>this.height)continue;
   c.save();c.strokeStyle=threat.color;c.lineWidth=1.1;c.setLineDash(threat.blocked?[2,4]:[4,3]);c.beginPath();c.arc(p.x,p.y,17,0,TAU);c.stroke();c.setLineDash([]);
   c.fillStyle='#101521ed';c.beginPath();c.arc(p.x-13,p.y-14,7,0,TAU);c.fill();c.fillStyle=threat.color;c.textAlign='center';c.font='bold 10px ui-monospace,monospace';c.fillText(threat.symbol,p.x-13,p.y-14);c.restore();
   this.hitTargets.push({id:threat.region.id,x:p.x-13,y:p.y-14,radius:10});
  }
  const ordered=[...data.nodes].sort((a,b)=>(+b.selected-+a.selected)||(b.magnitude-a.magnitude));let labelCount=0;
  for(const n of ordered){const p=this.project(n.position);if(!this.visible(p))continue;const radius=n.selected?6:3.2+n.magnitude*1.3;this.hitTargets.push({id:n.region.id,x:p.x,y:p.y,radius:Math.max(14,radius+8)});c.fillStyle=n.color;c.shadowColor=n.color;c.shadowBlur=n.selected?15:7;c.beginPath();c.arc(p.x,p.y,radius,0,TAU);c.fill();c.shadowBlur=0;c.fillStyle='#071019';c.beginPath();c.arc(p.x,p.y,Math.max(1,radius-1.4),0,TAU);c.fill();
   if(n.selected){c.strokeStyle='#e6f6fa';c.lineWidth=1;c.setLineDash([3,3]);c.beginPath();c.arc(p.x,p.y,11,0,TAU);c.stroke();c.setLineDash([]);}
   if(n.magnitude>.04){const top=this.project(n.top);if(this.visible(top)){c.fillStyle=n.color;c.fillRect(top.x-2,top.y-2,4,4);}}
   if(!labels&&!n.selected)continue;if(!n.selected&&(labelCount>=(this.width<500?5:10)||p.z<.31))continue;
   const number=n.metricLabel,font='10px ui-monospace, SFMono-Regular, Consolas, monospace';c.font=font;
   let txt=(n.region.name||n.region.id).toUpperCase();const nw=c.measureText(number).width,maxWidth=Math.max(90,this.width-20);while(txt.length>2&&c.measureText(txt).width+nw+26>maxWidth)txt=txt.slice(0,-2)+'…';
   const tw=c.measureText(txt).width,controlText=n.controlRing?`${String(n.controllerName).toUpperCase()} / ${n.controlPressure>.05?'CONTESTED '+Math.round(n.controlPressure*100)+'%':'REGIONAL CONTROL'}`:'',metricDetail=n.selected&&data.layer==='ai'?(n.metricKnown?'MODELED COUNTRY AI · 0–100':'COUNTRY AI NOT MODELED'):'',geographyDetail=n.selected?(n.region.kind==='polar'?'POLAR / NO NATIONAL FACTION':n.region.kind==='territory'?(n.region.actor?'TERRITORY / PARENT ECONOMY':'SPECIAL STATUS / NO NATIONAL LEDGER'):''):'',details=[geographyDetail,metricDetail,controlText].filter(Boolean),w=Math.min(maxWidth,Math.max(tw+nw+26,...details.map(t=>t.length*4.8+16))),h=23+details.length*13;
   const candidates=[[p.x+15,p.y-29],[p.x+15,p.y+8],[p.x-w-15,p.y-29],[p.x-w-15,p.y+8]];let box=candidates.map(([x,y])=>({x:clamp(x,7,this.width-w-7),y:clamp(y,44,this.height-h-44),w,h})).find(a=>!boxes.some(b=>a.x<b.x+b.w+5&&a.x+a.w+5>b.x&&a.y<b.y+b.h+5&&a.y+a.h+5>b.y));if(!box&&!n.selected)continue;box=box||{x:clamp(p.x+15,7,this.width-w-7),y:clamp(p.y-29,44,this.height-h-44),w,h};boxes.push(box);labelCount++;
   c.strokeStyle=n.selected?'#d3ecf0aa':n.color+'55';c.lineWidth=.7;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(box.x+(box.x<p.x?box.w:0),box.y+box.h/2);c.stroke();c.fillStyle=n.selected?'#102330ed':'#08131ddb';c.fillRect(box.x,box.y,box.w,box.h);c.fillStyle=n.actorColor;c.fillRect(box.x,box.y,2,box.h);c.fillStyle=n.selected?'#ecf5f4':'#c0d4dc';c.fillText(txt,box.x+8,box.y+12);c.fillStyle=n.color;c.fillText(number,box.x+tw+16,box.y+12);details.forEach((detail,i)=>{c.font='8px ui-monospace,monospace';c.fillStyle=detail===metricDetail?'#a4b7d6':n.controllerColor;c.fillText(detail,box.x+8,box.y+27+i*13,box.w-16);});
   this.hitTargets.push({id:n.region.id,x:box.x+box.w/2,y:box.y+box.h/2,radius:12});
  }
  if(limb<this.width*.49&&limb<this.height*.48){c.strokeStyle='#6e9db928';c.lineWidth=.6;for(let i=0;i<72;i++){const a=i/72*TAU,r=limb+12,len=i%6===0?5:2;c.beginPath();c.moveTo(this.cx+Math.cos(a)*r,this.cy+Math.sin(a)*r);c.lineTo(this.cx+Math.cos(a)*(r+len),this.cy+Math.sin(a)*(r+len));c.stroke();}}
  this.labelBoxes=boxes;
  c.restore();
 }
 // Only positions, labels and hit areas are updated here: no model clone, globe mesh or 129-point orbit regeneration.
 animate(time,force=false){
  if(this.destroyed||!this.geometry||!Number.isFinite(time))return false;
  if(!force&&Math.abs(time-this.animationTime)<1e-10)return false;
  this.animationTime=time;
  for(const sat of this.geometry.satellites){const orbit=orbitalGeometry(sat.asset,time,false);sat.hidden=!orbit;if(orbit)Object.assign(sat,orbit);}
  this.drawSatelliteOverlay(this.geometry);this.satelliteFrames++;return true;
 }
 // Cache the tiny marker including its glow: live canvas blur is expensive for dense constellations.
 satelliteGlyph(sat){
  const key=[sat.color,sat.offline,sat.fictionalUpgrade,sat.selected,this.dpr].join('|');
  if(this.satelliteGlyphs.has(key))return this.satelliteGlyphs.get(key);
  const glyph=document.createElement('canvas');glyph.width=glyph.height=Math.ceil(32*this.dpr);
  const c=glyph.getContext('2d');c.setTransform(this.dpr,0,0,this.dpr,16*this.dpr,16*this.dpr);c.scale(this.satelliteMarkerScale,this.satelliteMarkerScale);
  c.strokeStyle=sat.color;c.fillStyle=sat.color;c.globalAlpha=sat.offline?.6:1;c.shadowColor=sat.color;c.shadowBlur=sat.offline?0:2;if(sat.fictionalUpgrade){c.save();c.strokeStyle='#dba7ff';c.shadowColor='#bd8df8';c.shadowBlur=4;c.lineWidth=1;c.beginPath();c.arc(0,0,11,0,TAU);c.stroke();c.restore();c.beginPath();c.ellipse(0,0,8,3,0,0,TAU);c.stroke();c.beginPath();c.arc(0,-1,4,Math.PI,TAU);c.stroke();}else{c.fillRect(-2,-2,4,4);c.lineWidth=.8;c.strokeRect(-9,-3,5,6);c.strokeRect(4,-3,5,6);c.beginPath();c.moveTo(-4,0);c.lineTo(4,0);c.stroke();}c.shadowBlur=0;if(sat.offline){c.strokeStyle='#da8d87';c.beginPath();c.moveTo(-5,-5);c.lineTo(5,5);c.moveTo(-5,5);c.lineTo(5,-5);c.stroke();}if(sat.selected){c.strokeStyle='#e9faff';c.beginPath();c.arc(0,0,14,0,TAU);c.stroke();}
  this.satelliteGlyphs.set(key,glyph);if(this.satelliteGlyphs.size>256)this.satelliteGlyphs.delete(this.satelliteGlyphs.keys().next().value);return glyph;
 }
 drawSatelliteOverlay(data){
  const c=this.satelliteContext,boxes=[...(this.labelBoxes||[])],labels=this.lastFrame.labels!==false;
  c.clearRect(0,0,this.width,this.height);this.hitTargets=this.hitTargets.filter(h=>h.kind!=='satellite');
  c.save();c.textBaseline='middle';
  for(const sat of data.satellites){if(sat.hidden)continue;const p=this.project(sat.position),next=this.project(sat.next);if(!this.visible(p)||p.x<-10||p.x>this.width+10||p.y<-10||p.y>this.height+10)continue;this.hitTargets.push({id:sat.asset.id,kind:'satellite',x:p.x,y:p.y,radius:11});c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(next.y-p.y,next.x-p.x));c.drawImage(this.satelliteGlyph(sat),-16,-16,32,32);c.restore();}
  let satelliteLabels=0;
  for(const sat of [...data.satellites].sort((a,b)=>+b.selected-+a.selected)){
   if(sat.hidden)continue;if(!sat.selected&&(!labels||satelliteLabels>=(this.width<500?1:4)))continue;const p=this.project(sat.position);if(!this.visible(p)||p.x<0||p.x>this.width||p.y<65||p.y>this.height-60)continue;
   const text=String(sat.asset.name||sat.asset.id).toUpperCase()+' / '+(sat.offline?'OFFLINE':Math.round(sat.health*100)+'%'),detail=sat.fictionalUpgrade?'FICTIONAL UPGRADE · L'+sat.upgradeLevel:sat.selected?String(sat.asset.role||'ORBITAL SERVICE').toUpperCase()+' · '+Math.round(sat.asset.altitudeKm)+' KM':'';c.font='9px ui-monospace,monospace';const w=Math.min(this.width-20,Math.max(c.measureText(text).width,detail.length*4.6)+16),h=detail?34:21,box={x:clamp(p.x+14,8,this.width-w-8),y:clamp(p.y-27,80,this.height-h-48),w,h};
   if(!sat.selected&&boxes.some(b=>box.x<b.x+b.w+4&&box.x+box.w+4>b.x&&box.y<b.y+b.h+4&&box.y+box.h+4>b.y))continue;boxes.push(box);satelliteLabels++;c.fillStyle='#091623ed';c.fillRect(box.x,box.y,box.w,box.h);c.fillStyle=sat.color;c.fillRect(box.x,box.y,2,box.h);c.fillText(text,box.x+7,box.y+11);if(detail){c.fillStyle='#8ea8bb';c.font='8px ui-monospace,monospace';c.fillText(detail,box.x+7,box.y+25);}
  }
  c.restore();
 }
 createGPU(){
  const scene=this,surface=this.surface,gl=new URLSearchParams(location.search).get('renderer')==='software'?null:surface.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'}),engine={ready:false,lost:false,error:'',textureReady:false,atmosphereReady:false};if(!gl)return engine;
  try{
   const vertex=`precision highp float;attribute vec3 aPosition;attribute vec2 aUV;uniform mat3 uRotation;uniform vec2 uViewport;uniform float uScale,uCenterY,uRadius;varying vec3 vGeo,vCamera;varying vec2 vUV;void main(){vec3 p=uRotation*aPosition*uRadius;float w=4.5-p.z;gl_Position=vec4(p.x*9.0*uScale/uViewport.x,p.y*9.0*uScale/uViewport.y+(1.0-2.0*uCenterY/uViewport.y)*w,1.01005*w-.201005,w);vGeo=aPosition;vCamera=p;vUV=aUV;}`;
   const fragment=`precision highp float;uniform sampler2D uEarth,uAtmosphere;uniform float uTime,uKind,uTactical;uniform vec3 uSun;uniform vec4 uOutage[8];varying vec3 vGeo,vCamera;varying vec2 vUV;
float clouds(vec2 uv){return texture2D(uAtmosphere,vec2(fract(uv.x+uTime*.00008),uv.y)).r;}
void main(){vec3 n=normalize(vCamera),view=normalize(vec3(0.,0.,4.5)-vCamera),sun=normalize(uSun);float day=dot(n,sun),lit=max(day,0.),rim=pow(1.-max(dot(n,view),0.),3.);if(uKind>1.5){float a=pow(1.-max(dot(n,view),0.),3.5)*.52;gl_FragColor=vec4(vec3(.18,.42,.79)*(.4+.6*max(day,0.)),a);return;}float c=clouds(vUV);if(uKind>.5){gl_FragColor=vec4(vec3(.87,.91,.95)*(.08+.92*lit),c*.48);return;}vec3 map=texture2D(uEarth,vUV).rgb;float ocean=smoothstep(.02,.14,map.b-max(map.r,map.g)),land=1.-ocean;vec3 col=map*(.055+.9*lit)*(1.-c*.10);float spec=pow(max(dot(reflect(-sun,n),view),0.),45.);col+=vec3(.52,.68,.84)*spec*ocean*.37;float outage=0.;for(int i=0;i<8;i++){float d=distance(normalize(vGeo),uOutage[i].xyz);outage=max(outage,uOutage[i].w*(1.-smoothstep(.015,.10,d)));}float lights=texture2D(uAtmosphere,vUV).g*land*(1.-smoothstep(-.14,.12,day))*(1.-outage);col+=vec3(1.,.65,.3)*lights*2.2;col+=vec3(.07,.18,.32)*rim*(.2+lit);col=pow(max(col,0.),vec3(.85));if(uTactical>.5){float gray=dot(map,vec3(.299,.587,.114));col=vec3(.025,.066,.095)+vec3(.15,.34,.37)*(gray*land)*(.55+.45*lit);col+=vec3(.035,.13,.2)*rim;col+=vec3(.16,.30,.32)*lights*.5;}gl_FragColor=vec4(col,1.);}`;
   const lineVertex=`precision highp float;attribute vec3 aPosition;attribute vec4 aColor;uniform mat3 uRotation;uniform vec2 uViewport;uniform float uScale,uCenterY,uPointSize;varying mediump vec4 vColor;void main(){vec3 p=uRotation*aPosition;float w=4.5-p.z;gl_Position=vec4(p.x*9.0*uScale/uViewport.x,p.y*9.0*uScale/uViewport.y+(1.0-2.0*uCenterY/uViewport.y)*w,1.01005*w-.201005,w);gl_PointSize=uPointSize*4.5/w;vColor=aColor;}`;
   const lineFragment=`precision mediump float;varying mediump vec4 vColor;uniform float uRound;void main(){float a=vColor.a;if(uRound>.5){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;a*=pow(1.-r,1.8);}gl_FragColor=vec4(vColor.rgb,a);}`;
   const resources={programs:[],buffers:[],textures:[]};
   function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const err=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(err);}return s;}
   function program(v,f){const p=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,v),fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));resources.programs.push(p);return p;}
   function locations(p,names){return Object.fromEntries(names.map(n=>[n,n[0]==='a'?gl.getAttribLocation(p,n):gl.getUniformLocation(p,n)]));}
   const earth=program(vertex,fragment),line=program(lineVertex,lineFragment),e=locations(earth,['aPosition','aUV','uRotation','uViewport','uScale','uCenterY','uRadius','uEarth','uAtmosphere','uTime','uKind','uTactical','uSun','uOutage[0]']),l=locations(line,['aPosition','aColor','uRotation','uViewport','uScale','uCenterY','uPointSize','uRound']);
   const vs=[],indices=[],rows=64,cols=112;for(let i=0;i<=rows;i++){const lat=-Math.PI/2+i/rows*Math.PI;for(let j=0;j<=cols;j++){const lon=-Math.PI+j/cols*TAU;vs.push(Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon),j/cols,i/rows);}}for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;indices.push(a,b,a+1,a+1,b,b+1);}
   const buffer=()=>{const b=gl.createBuffer();resources.buffers.push(b);return b;},mesh=buffer(),index=buffer(),dynamic=buffer();gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vs),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
   function texture(id,unit,readyKey,fallback){const tex=gl.createTexture();resources.textures.push(tex);gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(fallback));for(const pname of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,pname,gl.LINEAR);for(const pname of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,pname,gl.CLAMP_TO_EDGE);const image=new Image();image.onload=()=>{if(engine.lost||scene.destroyed)return;try{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);engine[readyKey]=true;scene.repaint();}catch(error){engine.error=String(error);engine.ready=false;scene.repaint();}};image.onerror=()=>{engine.error='Embedded '+id+' image unavailable';};const source=document.getElementById(id)?.textContent.trim();if(source)image.src=source;return tex;}
   const earthTexture=texture('earth-data',0,'textureReady',[15,42,72,255]),atmoTexture=texture('atmosphere-data',1,'atmosphereReady',[0,0,0,255]);
   function camera(loc,rotation){gl.uniformMatrix3fv(loc.uRotation,false,rotation);gl.uniform2f(loc.uViewport,scene.width,scene.height);gl.uniform1f(loc.uScale,scene.scale);gl.uniform1f(loc.uCenterY,scene.cy);}
   function sphere(kind,radius,rotation,data){gl.useProgram(earth);camera(e,rotation);gl.uniform1f(e.uRadius,radius);gl.uniform1f(e.uKind,kind);gl.uniform1f(e.uTime,data.time);gl.uniform3fv(e.uSun,scene.rotate([-.8,.45,.75]));gl.uniform1f(e.uTactical,scene.view==='tactical'?1:0);gl.uniform1i(e.uEarth,0);gl.uniform1i(e.uAtmosphere,1);const outage=new Float32Array(32),worst=[...data.nodes].sort((a,b)=>(1-(b.region.services?.power??1))-(1-(a.region.services?.power??1))).slice(0,8);worst.forEach((n,i)=>{outage.set([...GEO(n.region.lon,n.region.lat),1-clamp(n.region.services?.power??1,0,1)],i*4);});gl.uniform4fv(e['uOutage[0]'],outage);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,earthTexture);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,atmoTexture);gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.enableVertexAttribArray(e.aPosition);gl.vertexAttribPointer(e.aPosition,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(e.aUV);gl.vertexAttribPointer(e.aUV,2,gl.FLOAT,false,20,12);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);gl.disableVertexAttribArray(e.aPosition);gl.disableVertexAttribArray(e.aUV);}
   function draw(data,kind,rotation,size=2,round=false){if(!data.length)return;gl.useProgram(line);camera(l,rotation);gl.uniform1f(l.uPointSize,size*scene.dpr);gl.uniform1f(l.uRound,round?1:0);gl.bindBuffer(gl.ARRAY_BUFFER,dynamic);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(l.aPosition);gl.vertexAttribPointer(l.aPosition,3,gl.FLOAT,false,28,0);gl.enableVertexAttribArray(l.aColor);gl.vertexAttribPointer(l.aColor,4,gl.FLOAT,false,28,12);gl.drawArrays(kind,0,data.length/7);gl.disableVertexAttribArray(l.aPosition);gl.disableVertexAttribArray(l.aColor);}
   const push=(a,p,col)=>a.push(...p,...col),segments=(a,ring,col,dash=0)=>{for(let i=1;i<ring.length;i++){if(dash&&Math.floor(i/dash)%2)continue;push(a,ring[i-1],col);push(a,ring[i],col);}};
   const grid=[],coast=[],borders=[];for(const r of scene.polarCircles)segments(grid,r,[.48,.8,.85,.25],3);for(const r of scene.grid)segments(grid,r.map(p=>p.map(x=>x*1.004)),[.25,.51,.61,.13]);for(const r of scene.land)segments(coast,r.map(p=>p.map(x=>x*1.006)),[.48,.77,.71,.45]);for(const r of scene.borders)segments(borders,r.map(p=>p.map(x=>x*1.009)),[.68,.79,.85,.38]);const identity=new Float32Array([1,0,0,0,1,0,0,0,1]),stars=[];for(const[x,y,a]of scene.stars)push(stars,[(x-.5)*12,(y-.5)*9,-2-a*9],[.48,.61,.78,.15+a*.46]);
   engine.render=data=>{
    if(engine.lost)return;gl.viewport(0,0,surface.width,surface.height);gl.clearColor(.018,.031,.05,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);draw(stars,gl.POINTS,identity,1.2,true);gl.disable(gl.BLEND);const rotation=scene.matrix();gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.frontFace(gl.CW);sphere(0,1,rotation,data);gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);sphere(1,1.012,rotation,data);sphere(2,1.028,rotation,data);gl.disable(gl.CULL_FACE);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);draw(grid,gl.LINES,rotation);if(scene.view==='tactical')draw(coast,gl.LINES,rotation);draw(borders,gl.LINES,rotation);
    const links=[],heads=[],rings=[],columns=[],patches=[],orbits=[],frontLines=[];
    for(const n of data.nodes){const color=rgba(n.color,.62);segments(rings,n.ring,color);if(n.selected)segments(rings,makeCircle(n.region.lon,n.region.lat,.041,1.016),rgba('#e1f7ff',.92));if(n.magnitude>.02){push(columns,n.position,rgba(n.color,.9));push(columns,n.top,rgba(n.color,.5));push(heads,n.top,rgba(n.color,.8));const center=GEO(n.region.lon,n.region.lat,1.011),outer=makeCircle(n.region.lon,n.region.lat,.028+n.magnitude*.04,1.011,32);for(let i=1;i<outer.length;i++){push(patches,center,rgba(n.color,n.magnitude*.20));push(patches,outer[i-1],rgba(n.color,0));push(patches,outer[i],rgba(n.color,0));}}}
    for(const n of data.nodes)if(n.controlRing)segments(rings,n.controlRing,rgba(n.controllerColor,.65),n.controlPressure>.05?3:0);
    for(const sat of data.satellites){segments(orbits,sat.ring,rgba(sat.color,sat.selected?.6:sat.offline?.07:.14),sat.offline?3:0);}
    for(const f of data.fronts){segments(frontLines,f.points,rgba(f.color,.16),3);segments(frontLines,f.advanced,rgba(f.color,.8));push(heads,f.position,rgba(f.color,.8));}
    for(const d of data.defenses)segments(rings,d.ring,rgba('#8de9c9',d.alpha));
    for(const p of data.paths){segments(links,p.points,rgba(p.domain.color,p.alpha),p.domain.dash);if(p.active)push(heads,p.head,rgba(p.domain.color,p.contained?.34:.85));}
    draw(patches,gl.TRIANGLES,rotation);draw(orbits,gl.LINES,rotation);draw(frontLines,gl.LINES,rotation);draw(rings,gl.LINES,rotation);draw(columns,gl.LINES,rotation);draw(links,gl.LINES,rotation);draw(heads,gl.POINTS,rotation,14,true);draw(heads,gl.POINTS,rotation,3.5,true);gl.depthMask(true);
   };
   engine.dispose=()=>{for(const p of resources.programs)gl.deleteProgram(p);for(const b of resources.buffers)gl.deleteBuffer(b);for(const t of resources.textures)gl.deleteTexture(t);};engine.ready=true;
  }catch(error){engine.error=String(error);engine.ready=false;}
  return engine;
 }
}
globalThis.WoprGlobe=Object.freeze({Scene,domains:DOMAIN,actorColors:ACTORS,orbitalGeometry});
})();
