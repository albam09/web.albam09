/* Device location and compass. Sensor access starts only from a user's button.
   No location is uploaded, persisted, or used as a venue address. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ALBAM09_MAP_LOCATION=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const wrap=v=>(v%360+360)%360;
 function heading(event,screenAngle=0){
  if(Number.isFinite(event.webkitCompassHeading)){
   if(Number.isFinite(event.webkitCompassAccuracy)&&event.webkitCompassAccuracy<0)return null;
   return wrap(event.webkitCompassHeading+screenAngle);
  }
  if((event.absolute!==true&&event.type!=='deviceorientationabsolute')||!Number.isFinite(event.alpha))return null;
  const {alpha,beta,gamma}=event;
  if(!Number.isFinite(beta)||!Number.isFinite(gamma))return wrap(360-alpha+screenAngle);
  // Project the screen's top edge onto the ground. As it points skyward,
  // blend toward the rear camera axis. Sideways roll alone is not a turn.
  const rad=Math.PI/180,a=alpha*rad,b=beta*rad,g=gamma*rad,t=screenAngle*rad;
  const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b),sg=Math.sin(g),cg=Math.cos(g);
  const sx=Math.sin(t),sy=Math.cos(t);
  const east=sx*(ca*cg-sa*sb*sg)-sy*sa*cb;
  const north=sx*(sa*cg+ca*sb*sg)+sy*ca*cb;
  const up=-sx*cb*sg+sy*sb;
  const blend=Math.max(0,Math.min(1,(up-.6)/.35));
  const x=east*(1-blend)-blend*(ca*sg+sa*sb*cg);
  const y=north*(1-blend)+blend*(-sa*sg+ca*sb*cg);
  return Math.hypot(x,y)<.05?null:wrap(Math.atan2(x,y)/rad);
 }
 // Generic Sensor fallback: quaternion maps device axes to Earth east/north/up.
 function quaternionHeading(q,screenAngle=0){
  if(!q||q.length!==4||!Array.from(q).every(Number.isFinite))return null;
  const norm=Math.hypot(...q);if(norm<.01)return null;
  const [x,y,z,w]=Array.from(q,v=>v/norm),t=screenAngle*Math.PI/180,sx=Math.sin(t),sy=Math.cos(t);
  const east=sx*(1-2*(y*y+z*z))+sy*2*(x*y-z*w);
  const north=sx*2*(x*y+z*w)+sy*(1-2*(x*x+z*z));
  const up=sx*2*(x*z-y*w)+sy*2*(y*z+x*w);
  const blend=Math.max(0,Math.min(1,(up-.6)/.35));
  const e=east*(1-blend)-2*(x*z+y*w)*blend,n=north*(1-blend)-2*(y*z-x*w)*blend;
  return Math.hypot(e,n)<.05?null:wrap(Math.atan2(e,n)*180/Math.PI);
 }
 const smooth=(previous,next,factor=.28)=>previous===null?next:wrap(previous+(wrap(next-previous+180)-180)*factor);
 const cardinal=value=>['북','북동','동','남동','남','남서','서','북서'][Math.round(wrap(value)/45)%8];
 function bearing(from,to){
  const rad=Math.PI/180,a=from.lat*rad,b=to.lat*rad,d=(to.lng-from.lng)*rad;
  return wrap(Math.atan2(Math.sin(d)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d))/rad);
 }
 function turnText(facing,target){
  const delta=wrap(target-facing+180)-180,amount=Math.round(Math.abs(delta));
  if(amount<=12)return '정면';
  if(amount>=168)return '뒤쪽';
  return (delta>0?'오른쪽':'왼쪽')+' 약 '+amount+'°';
 }
 // Straight-line bearing only. Do not present it as turn-by-turn navigation.
 function guidance(position,target,facing,dist){
  if(!position||!target||!Number.isFinite(dist)||dist<0||!Number.isFinite(position.accuracy)||position.accuracy<0)return null;
  if(![position.lat,position.lng,target.lat,target.lng].every(Number.isFinite))return null;
  if(dist<=Math.max(5,position.accuracy))return {bearing:null,relative:null,label:'위치 오차 범위 안'};
  const targetBearing=bearing(position,target);
  const relative=Number.isFinite(facing)?wrap(targetBearing-facing+180)-180:null;
  return {bearing:targetBearing,relative,label:relative===null?cardinal(targetBearing)+'쪽 '+(Math.round(targetBearing)%360)+'° (북쪽 기준)':turnText(facing,targetBearing)};
 }
 function createController({platform,onPosition=()=>{},onHeading=()=>{},onState=()=>{}}){
  const w=platform;let watch=null,watchGeneration=0,wantLocation=false,wantHeading=false,headingGranted=false,permissionPending=null,listening=false,lastHeading=null,headingTimer=null,disposed=false,lastSensor=null,generic=null,genericTimer=null,relativeSeen=false,genericError=null;
  const state=(kind,status,extra={})=>onState({kind,status,...extra});
  const angle=()=>Number.isFinite(w.screen?.orientation?.angle)?w.screen.orientation.angle:(Number.isFinite(w.orientation)?w.orientation:0);
  function clearWatch(){watchGeneration++;if(watch!==null){w.navigator.geolocation.clearWatch(watch);watch=null;}}
  function startWatch(){
   if(disposed||!wantLocation||watch!==null)return;
   if(!w.isSecureContext){state('location','insecure');return;}
   if(!w.navigator.geolocation){state('location','unsupported');return;}
   const generation=++watchGeneration;state('location','locating');
   const id=w.navigator.geolocation.watchPosition(pos=>{
    if(generation!==watchGeneration||disposed)return;
    const c=pos.coords;
    if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||Math.abs(c.latitude)>90||Math.abs(c.longitude)>180||!Number.isFinite(c.accuracy)||c.accuracy<0){state('location','unavailable');return;}
    onPosition({lat:c.latitude,lng:c.longitude,accuracy:c.accuracy,timestamp:pos.timestamp});state('location','ready',{accuracy:c.accuracy});
   },err=>{
    if(generation!==watchGeneration||disposed)return;
    if(err.code===1){wantLocation=false;clearWatch();}
    state('location',err.code===1?'denied':err.code===3?'timeout':'unavailable');
   },{enableHighAccuracy:true,timeout:15000,maximumAge:5000});
   if(generation===watchGeneration)watch=id;else w.navigator.geolocation.clearWatch(id);
  }
  function locate(){wantLocation=true;startWatch();}
  function clearGeneric(){
   w.clearTimeout(genericTimer);genericTimer=null;
   if(generic){const instance=generic;generic=null;try{instance.stop();}catch{}}
  }
  function unavailableStatus(){return genericError==='NotAllowedError'||genericError==='SecurityError'?'sensor-blocked':relativeSeen?'relative-only':'unsupported';}
  function accept(value,sample){
   if(value===null||!wantHeading||disposed||w.document.hidden)return;
   lastSensor=sample;
   const next=wrap(Math.round(value));
   if(next!==lastHeading){lastHeading=next;onHeading(next);state('heading','ready',{heading:next});}
   w.clearTimeout(headingTimer);headingTimer=w.setTimeout(()=>{
    lastHeading=null;lastSensor=null;onHeading(null);state('heading','unavailable');
    if(!generic)startGeneric();
   },15000);
  }
  function startGeneric(){
   if(generic||!wantHeading||disposed||w.document.hidden||typeof w.AbsoluteOrientationSensor!=='function')return;
   let instance;
   try{
    instance=new w.AbsoluteOrientationSensor({frequency:12,referenceFrame:'device'});generic=instance;
    instance.addEventListener('reading',()=>{
     if(generic!==instance||!instance.quaternion)return;
     const q=Array.from(instance.quaternion);accept(quaternionHeading(q,angle()),{quaternion:q});
    });
    instance.addEventListener('error',e=>{
     if(generic!==instance)return;
     genericError=e.error?.name||'NotReadableError';clearGeneric();
     if(lastSensor?.quaternion){w.clearTimeout(headingTimer);lastHeading=null;lastSensor=null;onHeading(null);state('heading',unavailableStatus());}
    });
    instance.start();
   }catch(e){genericError=e?.name||'NotReadableError';clearGeneric();}
  }
  function sensor(event){
   if(!wantHeading||disposed||w.document.hidden)return;
   const value=heading(event,angle());
   if(value===null){
    if(Number.isFinite(event.alpha)&&event.absolute!==true&&event.type!=='deviceorientationabsolute')relativeSeen=true;
    if(lastHeading!==null&&!lastSensor?.quaternion&&Number.isFinite(event.webkitCompassAccuracy)&&event.webkitCompassAccuracy<0){
     w.clearTimeout(headingTimer);lastHeading=null;lastSensor=null;onHeading(null);state('heading','unavailable');startGeneric();
    }
    return;
   }
   clearGeneric();
   accept(value,{type:event.type,absolute:event.absolute,alpha:event.alpha,beta:event.beta,gamma:event.gamma,webkitCompassHeading:event.webkitCompassHeading,webkitCompassAccuracy:event.webkitCompassAccuracy});
  }
  function screenTurn(){
   if(!wantHeading||disposed||w.document.hidden||!lastSensor||lastHeading===null)return;
   const value=lastSensor.quaternion?quaternionHeading(lastSensor.quaternion,angle()):heading(lastSensor,angle());
   if(value===null)return;
   const next=wrap(Math.round(value));
   if(next!==lastHeading){lastHeading=next;onHeading(next);state('heading','ready',{heading:next});}
  }
  function detach(){
   if(listening){
    w.removeEventListener('deviceorientationabsolute',sensor);w.removeEventListener('deviceorientation',sensor);
    w.screen?.orientation?.removeEventListener?.('change',screenTurn);
    w.removeEventListener('orientationchange',screenTurn);listening=false;
   }
   clearGeneric();w.clearTimeout(headingTimer);lastHeading=null;lastSensor=null;relativeSeen=false;genericError=null;onHeading(null);
  }
  function attach(){
   if(listening||!wantHeading||disposed||w.document.hidden)return;listening=true;
   w.addEventListener('deviceorientationabsolute',sensor);w.addEventListener('deviceorientation',sensor);
   w.screen?.orientation?.addEventListener?.('change',screenTurn);
   w.addEventListener('orientationchange',screenTurn);
   waitForReading();
  }
  function waitForReading(){
   clearGeneric();w.clearTimeout(headingTimer);relativeSeen=false;genericError=null;state('heading','waiting');
   if(typeof w.AbsoluteOrientationSensor==='function')genericTimer=w.setTimeout(()=>{genericTimer=null;startGeneric();},1200);
   headingTimer=w.setTimeout(()=>{if(lastHeading===null){clearGeneric();state('heading',unavailableStatus());}},6500);
  }
  async function enableHeading(){
   if(disposed)return;
   if(!w.isSecureContext){state('heading','insecure');return;}
   const Device=w.DeviceOrientationEvent;
   if(!Device&&typeof w.AbsoluteOrientationSensor!=='function'){state('heading','unsupported');return;}
   wantHeading=true;
   try{
    // Called before any await so iOS sees the actual user activation.
    if(typeof Device?.requestPermission==='function'&&!headingGranted){
     if(!permissionPending)permissionPending=Promise.resolve(Device.requestPermission(true)).finally(()=>{permissionPending=null;});
     const permission=await permissionPending;
     if(permission!=='granted'){wantHeading=false;state('heading','denied');return;}
    }
    headingGranted=true;if(wantHeading&&!disposed){if(listening&&lastHeading===null)waitForReading();else attach();}
   }catch{wantHeading=false;state('heading','denied');}
  }
  function stop(){wantLocation=false;wantHeading=false;clearWatch();detach();state('location','off');state('heading','off');}
  function visibility(){if(w.document.hidden){clearWatch();detach();state('heading','off');state('location',wantLocation?'paused':'off');}else{if(wantLocation)startWatch();if(wantHeading&&headingGranted)attach();}}
  function pagehide(){clearWatch();detach();state('heading','off');state('location',wantLocation?'paused':'off');}
  function pageshow(){if(wantLocation)startWatch();if(wantHeading&&headingGranted)attach();}
  w.document.addEventListener('visibilitychange',visibility);w.addEventListener('pagehide',pagehide);w.addEventListener('pageshow',pageshow);
  function destroy(){stop();disposed=true;w.document.removeEventListener('visibilitychange',visibility);w.removeEventListener('pagehide',pagehide);w.removeEventListener('pageshow',pageshow);}
  return {locate,enableHeading,stop,destroy};
 }
 return {wrap,heading,quaternionHeading,smooth,cardinal,bearing,turnText,guidance,createController};
});
