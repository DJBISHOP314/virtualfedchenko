/* Virtual Fedchenko physical pendulum engine, 0.7.1. SI internally.
   Numerical RK4, pulse-edge aligned; cubic Hermite waveform interpolation.
   Model: rigid composite pendulum, uniform bob/rod temperature, approximate
   quasi-steady geometry-dependent drag, slip and added mass, viscous suspension. */
(function(root){
'use strict';
const PI=Math.PI,TAU=2*PI,D=PI/180,G=9.80665;
const bobMaterials=[['Brass',8500,19e-6],['Lead',11340,29e-6],['Tungsten',19300,4.5e-6],['Steel',7850,11.7e-6],['Aluminum',2700,23e-6],['Invar',8050,1.2e-6],['Fused silica',2200,.55e-6]];
const rodMaterials=[['Steel',11.7e-6],['Invar',1.2e-6],['Fused silica',.55e-6],['Brass',19e-6],['Aluminum',23e-6],['Tungsten',4.5e-6],['Carbon fiber (nominal axial)',0]];
const bobShapes=[['Sphere'],['Cylinder, axis along rod'],['Cylinder, axis normal to swing plane'],['Cylinder, axis along motion']];
const defs={
 amp:[2,0,20,.01,'Initial / adjusted amplitude (°)'],
 length:[.9936,.25,3,.000001,'Length at 20 °C (m)'],
 pressure:[1013.25,0,1200,.01,'Atmospheric pressure (hPa)'],
 temperature:[20,-30,60,.01,'Ambient temperature (°C)'],
 humidity:[50,0,100,.1,'Relative humidity (%)'],
 bobMaterial:[0,0,bobMaterials.length-1,1,'Bob material'],
 bobMass:[.346,.02,20,.001,'Bob mass (kg)'],
 rodMaterial:[0,0,rodMaterials.length-1,1,'Rod material'],
 rodMass:[.266,0,10,.001,'Rod mass (kg; measured)'],
 rodLength:[1.2192,.01,4,.0001,'Total rod length at 20 °C (m)'],
 rodDiameter:[6.35,0,100,.01,'Rod outside diameter at 20 °C (mm)'],
 bobShape:[1,0,bobShapes.length-1,1,'Bob geometry / orientation'],
 bobAspect:[3.5,.1,20,.01,'Cylinder length / diameter'],
 addedMass:[100,0,200,1,'Added air mass scale (%)'],
 bobDrag:[100,0,200,1,'Bob drag scale (%)'],
 rodDrag:[100,0,200,1,'Rod drag scale (%)'],
 thermalTau:[600,0,864000,1,'Thermal time constant (s)'],
 torquePlus:[.12,0,100,.001,'Positive impulse torque (mN·m)'],
 torqueMinus:[.12,0,100,.001,'Negative impulse magnitude (mN·m)'],
 widthPlus:[50,1,250,1,'Positive pulse width (ms)'],
 widthMinus:[50,1,250,1,'Negative pulse width (ms)'],
 offsetPlus:[0,-200,200,.1,'Positive pulse center from BDC (ms)'],
 offsetMinus:[0,-200,200,.1,'Negative pulse center from BDC (ms)'],
 suspensionQ:[100000,10,1e9,1,'Suspension Q (loss only)'],
 compensation:[0,0,100,.1,'Circular-error compensation (%)']
};
function atmosphere(p){const T=p.temperature+273.15,pressure=p.pressure*100;
 const sat=611.21*Math.exp((18.678-p.temperature/234.5)*(p.temperature/(257.14+p.temperature)));
 const vapor=Math.min(pressure,sat*p.humidity/100);
 return {rho:(pressure-vapor)/(287.058*T)+vapor/(461.495*T),mu:1.716e-5*(T/273.15)**1.5*(273.15+111)/(T+111)};
}
// Geometry is defined at 20 C; the measured masses are independent inputs.
// A nominal cylinder is solid with volume mass/density; its diameter follows from aspect ratio.
// Rod mass includes the full rod. Rod air displacement and drag exclude the section inside the bob.
function model(p,T){
 const [_,density,ab]=bobMaterials[p.bobMaterial],ar=rodMaterials[p.rodMaterial][1],sr=1+ar*(T-20),sb=1+ab*(T-20),L=p.length*sr,M=p.bobMass,V0=M/density,shape=p.bobShape??0,aspect=p.bobAspect??3.5;
 const R=(shape===0?Math.cbrt(3*V0/(4*PI)):Math.cbrt(V0/(2*PI*aspect)))*sb,H=shape===0?2*R:2*R*aspect,V=V0*sb**3;
 const endOn=shape===3,axisNormal=shape===2,radial=shape===1?H/2:R,A=shape===0||endOn?PI*R*R:2*R*H;
 const jcm=shape===0?.4*R*R:axisNormal?.5*R*R:(3*R*R+H*H)/12;
 const mr=p.rodMass??0,lr=(p.rodLength??p.length)*sr,d=(p.rodDiameter??0)/1000*sr,area=PI*d*d/4;
 const air=atmosphere(p),rho=air.rho,mu=air.mu;
 const lambda=rho>0?mu/(p.pressure*100)*Math.sqrt(PI*287.058*(p.temperature+273.15)/2):Infinity;
 const airScale=(p.addedMass??0)/100,slipAdd=D=>D>0&&rho>0?1/(1+2*lambda/D):0;
 const cm=shape===0?.5:endOn?8*R/(3*PI*H):1; // ideal sphere / long cylinder / thin disk limit; finite cylinder approximation
 const bobAdded=airScale*cm*rho*V*L*L*slipAdd(2*R);
 const intervals=[],left=Math.min(lr,Math.max(0,L-radial)),right=Math.min(lr,Math.max(0,L+radial));
 if(left>0)intervals.push([0,left]);if(lr>right)intervals.push([right,lr]);
 let moment1=0,moment2=0,rodPoints=[];
 // Four-point Gauss-Legendre quadrature on each exposed rod interval.
 for(const [a,b] of intervals){moment1+=(b*b-a*a)/2;moment2+=(b**3-a**3)/3;
  for(const [x,w] of [[-.8611363115940526,.3478548451374538],[-.3399810435848563,.6521451548625461],[.3399810435848563,.6521451548625461],[.8611363115940526,.3478548451374538]])rodPoints.push([(a+b)/2+x*(b-a)/2,w*(b-a)/2]);}
 const rodAdded=airScale*rho*area*moment2*slipAdd(d),Ib=M*(L*L+jcm),Ir=mr*(lr*lr/3+d*d/16),I=Ib+Ir+bobAdded+rodAdded;
 const K=G*(M*L+mr*lr/2-rho*(V*L+area*moment1)),w=Math.sqrt(K/I);
 const slip=D=>{if(!rho||D<=0)return 0;const kn=2*lambda/D;return 1/(1+kn*(1.257+.4*Math.exp(-1.1/Math.max(kn,1e-30))))};
 return {L,R,H,V,A,I,K,w,b:I*w/p.suspensionQ,rho,mu,ar,ab,sr,sb,Ib,Ir,bobAdded,rodAdded,rodPoints,d,lr,shape,endOn,slipBob:slip(2*R),slipRod:slip(d),bobDragScale:(p.bobDrag??100)/100,rodDragScale:(p.rodDrag??100)/100};
}
function cylinderCd(re,aspect){
 if(re<=0)return 0;
 // Engineering approximation: low-Re Oseen form limited by finite aspect ratio,
 // blended into a subcritical cylinder cross-flow fit. Not an unsteady-flow CFD model.
 const low=8*PI/(re*Math.max(.5,Math.min(2.002-Math.log(Math.min(re,1)),Math.log(Math.max(2,2*aspect))+.5)));
 const mid=1.1+10/Math.pow(re,.7),blend=Math.max(0,Math.min(1,Math.log10(re)+1));
 return low*(1-blend)+mid*blend;
}
function sphereCd(re){return re<1000?24/re*(1+.15*re**.687):.44}
function dragTorque(m,v){
 if(!m.rho||v===0)return {bob:0,rod:0,total:0};
 let u=m.L*v,re=m.rho*2*m.R*Math.abs(u)/m.mu,cd=m.shape===0?sphereCd(re):m.endOn?Math.max(1.17,sphereCd(re)):cylinderCd(re,m.H/(2*m.R));
 const bob=.5*m.rho*cd*m.A*Math.abs(u)*u*m.L*m.slipBob*m.bobDragScale;
 let rod=0;
 if(m.d>0&&m.rodDragScale>0){for(const [r,w] of m.rodPoints){let z=r*v,re=m.rho*m.d*Math.abs(z)/m.mu;rod+=.5*m.rho*cylinderCd(re,m.lr/m.d)*m.d*Math.abs(z)*z*r*w;}rod*=m.slipRod*m.rodDragScale;}
 return {bob,rod,total:bob+rod};
}
function temperature(p,initial,dt){return p.thermalTau===0?p.temperature:p.temperature+(initial-p.temperature)*Math.exp(-dt/p.thermalTau);}
function config(s){const p=s.p,T0=s.initial?.T??p.temperature,nom=model(p,temperature(p,T0,0));return {p,T0,w:nom.w,constant:T0===p.temperature||p.thermalTau===0?nom:null,block:TAU/nom.w,step:TAU/nom.w/512};}
function copy(x){return {...x,windows:x.windows.map(w=>({...w}))};}
function pulse(p,dir,c){if(!p.drive)return null;let plus=dir>0,mag=plus?p.torquePlus:p.torqueMinus,width=(plus?p.widthPlus:p.widthMinus)/1000,offset=(plus?p.offsetPlus:p.offsetMinus)/1000;return mag?{dir,start:c+offset-width/2,end:c+offset+width/2,torque:dir*mag/1000}:null;}
function initial(s,c){const p=c.p,T=temperature(p,c.T0,0),m=model(p,T),prior=s.initial,theta=prior?.theta??0,v=prior?.v??(Math.sqrt(2*potential(p,m,p.amp*D)/m.I)),ph=((Math.atan2(theta,v/m.w)%TAU)+TAU)%TAU,half=PI/m.w*(1+(1-p.compensation/100)*(Math.hypot(theta,v/m.w)**2)/16),rel=ph/PI,dir=rel<1?-1:1,next=(Math.ceil(rel+1e-10)-rel)*half;
 let x={t:0,theta,v,T,phase:prior?.phase??ph,half,windows:[],lastCross:null,lastPos:null,peak:Math.abs(theta),loss:0,energyInt:0,elapsed:0,measurement:null};
 const previousDir=-dir,previous=pulse(p,previousDir,next-half),following=pulse(p,dir,next);
 if(previous&&previous.end>0)x.windows.push(previous);if(following)x.windows.push(following);
 // An initial positive BDC at t=0 is a valid start of the first cycle.
 if(Math.abs(theta)<1e-13&&v>0){x.lastCross=0;x.lastPos=0;}
 return x;}
function driveAt(x,t){let torque=0;for(const w of x.windows)if(t>=w.start&&t<w.end)torque+=w.torque;return torque;}
function potential(p,m,a){const c=p.compensation/100;return m.K*((1-c)*2*Math.sin(a/2)**2+c*a*a/2);}
function derivatives(p,m,T,theta,v,torque){
 const drag=dragTorque(m,v).total,loss=m.b*v*v+drag*v;
 const Tdot=p.thermalTau?(p.temperature-T)/p.thermalTau:0;
 // Include angular momentum change from thermal expansion of all inertia terms.
 // Central difference also includes changes in the submerged/exposed geometry.
 const Idot=Tdot?(model(p,T+.005).I-model(p,T-.005).I)/.01*Tdot:0;
 const c=p.compensation/100,restoring=m.K*((1-c)*Math.sin(theta)+c*theta);return [(torque-restoring-m.b*v-drag-Idot*v)/m.I,loss,.5*m.I*v*v+potential(p,m,theta)];
}
function step(x,h,c,emit){
 const p=c.p,t=x.t,T=temperature(p,c.T0,t+h/2),m=c.constant??model(p,T),u=driveAt(x,t+h/2),a=x.theta,v=x.v;
 const k1=derivatives(p,m,T,a,v,u),v2=v+h*k1[0]/2,k2=derivatives(p,m,T,a+h*v/2,v2,u),v3=v+h*k2[0]/2,k3=derivatives(p,m,T,a+h*v2/2,v3,u),v4=v+h*k3[0],k4=derivatives(p,m,T,a+h*v3,v4,u);
 const b=a+h*(v+2*v2+2*v3+v4)/6,w=v+h*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6;
 const loss=h*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6,energy=h*(k1[2]+2*k2[2]+2*k3[2]+k4[2])/6;
 const phaseDelta=Math.atan2(Math.sin(Math.atan2(b,w/m.w)-Math.atan2(a,v/m.w)),Math.cos(Math.atan2(b,w/m.w)-Math.atan2(a,v/m.w)));
 let peak=Math.max(Math.abs(a),Math.abs(b));
 if(v*w<0){const f=v/(v-w),f2=f*f,f3=f2*f;peak=Math.max(peak,Math.abs((2*f3-3*f2+1)*a+(f3-2*f2+f)*h*v+(-2*f3+3*f2)*b+(f3-f2)*h*w));}
 let crossing=(a<0&&b>=0)||(a>0&&b<=0);
 if(crossing){
  let lo=0,hi=1;for(let i=0;i<24;i++){let f=(lo+hi)/2,f2=f*f,f3=f2*f,y=(2*f3-3*f2+1)*a+(f3-2*f2+f)*h*v+(-2*f3+3*f2)*b+(f3-f2)*h*w;if((y>=0)===(a>=0))lo=f;else hi=f;}
  const f=(lo+hi)/2,tc=t+h*f,dir=b>=0?1:-1;
  if(x.lastCross!==null&&tc>x.lastCross+1e-6)x.half=tc-x.lastCross;
  x.lastCross=tc;
  // Correct a pulse whose predicted start is still in the future.
  let active=x.windows.find(z=>z.dir===dir&&z.end>tc);
  if(active&&active.start>=t+h){let corrected=pulse(p,dir,tc);if(corrected){active.start=Math.max(t+h,corrected.start);active.end=Math.max(active.start,corrected.end);}}
  let next=pulse(p,-dir,tc+x.half);if(next)x.windows.push(next);
  if(dir>0){
   if(x.lastPos!==null&&tc-x.lastPos>1e-6){let period=tc-x.lastPos,L=x.loss+loss*f,E=x.energyInt+energy*f,elapsed=x.elapsed+h*f;
    const record={t:tc,f:1/period,amp:Math.max(x.peak,peak)/D,q:L>0&&elapsed>0?TAU*(E/elapsed)/L:NaN};
    x.measurement=record;if(emit)emit(record);
   }
   x.lastPos=tc;x.peak=Math.abs(b);x.loss=loss*(1-f);x.energyInt=energy*(1-f);x.elapsed=h*(1-f);
  }else{x.peak=Math.max(x.peak,peak);x.loss+=loss;x.energyInt+=energy;x.elapsed+=h;}
 }else{x.peak=Math.max(x.peak,peak);x.loss+=loss;x.energyInt+=energy;x.elapsed+=h;}
 x.t=t+h;x.theta=b;x.v=w;x.T=temperature(p,c.T0,x.t);x.phase+=phaseDelta;x.windows=x.windows.filter(z=>z.end>x.t+1e-12);
 if(!Number.isFinite(b)||!Number.isFinite(w)||Math.abs(b)>PI/2)throw Error('Pendulum exceeded the ±90° model range. Reduce impulse magnitude or start a new run.');
}
function integrate(x,end,c,emit,wave){if(wave)wave.push(copy(x));while(x.t<end-1e-12){
 let h=Math.min(c.step,end-x.t);for(const w of x.windows)for(const edge of [w.start,w.end])if(edge>x.t+1e-12&&edge<x.t+h)h=edge-x.t;
 step(x,h,c,emit);if(wave)wave.push(copy(x));
 }return x;}
const caches=new WeakMap();
function cache(s){let c=caches.get(s);if(!c){const cfg=config(s);c={cfg,points:[initial(s,cfg)],cycles:[],waves:new Map()};caches.set(s,c);}return c;}
function ensure(c,k){while(c.points.length<=k){let j=c.points.length-1,x=copy(c.points[j]);integrate(x,(j+1)*c.cfg.block,c.cfg,z=>c.cycles.push(z));c.points.push(x);}}
function getWave(c,k){let w=c.waves.get(k);if(w){c.waves.delete(k);c.waves.set(k,w);return w;}ensure(c,k);w=[];integrate(copy(c.points[k]),(k+1)*c.cfg.block,c.cfg,null,w);c.waves.set(k,w);if(c.waves.size>8)c.waves.delete(c.waves.keys().next().value);return w;}
function before(a,t,key='t'){let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m][key]<=t+1e-11)l=m+1;else h=m;}return l-1;}
function state(s,t){const c=cache(s),dt=Math.max(0,t-s.t),k=Math.floor(dt/c.cfg.block);ensure(c,k);
 if(Math.abs(dt-k*c.cfg.block)<1e-10)return copy(c.points[k]);
 const wave=getWave(c,k),j=Math.max(0,before(wave,dt)),a=wave[j],b=wave[Math.min(j+1,wave.length-1)],h=b.t-a.t;
 if(!h)return copy(a);let f=Math.max(0,Math.min(1,(dt-a.t)/h)),f2=f*f,f3=f2*f,theta=(2*f3-3*f2+1)*a.theta+(f3-2*f2+f)*h*a.v+(-2*f3+3*f2)*b.theta+(f3-f2)*h*b.v,v=((6*f2-6*f)*a.theta+(-6*f2+6*f)*b.theta)/h+(3*f2-4*f+1)*a.v+(3*f2-2*f)*b.v;
 return {...a,t:dt,theta,v,T:temperature(c.cfg.p,c.cfg.T0,dt),phase:a.phase+f*(b.phase-a.phase),measurement:b.measurement&&b.measurement.t<=dt?b.measurement:a.measurement};}
function sample(s,t){const x=state(s,t),m=x.measurement,torque=driveAt(x,x.t)*1000,dir=x.v>=0;return{t,angle:x.theta/D,velocity:x.v/D,torque,amp:m?.amp??NaN,f:m?.f??NaN,q:m?.q??NaN,rate:m?86400*(m.f/.5-1):NaN,phase:x.phase,delay:dir?s.p.offsetPlus:s.p.offsetMinus,temperature:x.T,sense:x.v/D*10};}
function cycles(s,end){const c=cache(s),dt=Math.max(0,end-s.t);ensure(c,Math.ceil(dt/c.cfg.block));return c.cycles.slice(0,before(c.cycles,dt)+1).map(z=>({...z,t:z.t+s.t}));}
function initialFrom(s,t,p,adjust){const x=state(s,t);if(adjust){const m=model(p,x.T),phase=Math.atan2(x.theta,x.v/m.w),a=p.amp*D;x.theta=a*Math.sin(phase);x.v=Math.sign(Math.cos(phase))*Math.sqrt(Math.max(0,2*(potential(p,m,a)-potential(p,m,x.theta))/m.I));}return{theta:x.theta,v:x.v,T:x.T,phase:x.phase};}
root.VFPhysical={defs,bobMaterials,rodMaterials,bobShapes,atmosphere,model,dragTorque,sample,cycles,initialFrom,state,block:s=>cache(s).cfg.block};
})(typeof window!=='undefined'?window:globalThis);
