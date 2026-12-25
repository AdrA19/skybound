// Performance of every plane, flown by a simple autopilot in the real flight code: node tools/figures.cjs . f16,prop [arcade]
const fs=require('fs'),vm=require('vm');const root=process.argv[2],rd=f=>fs.readFileSync(root+'/'+f,'utf8');
const h=rd('index.html'),a0=h.lastIndexOf('<script>\nconst THREE'),js=h.slice(a0+9,h.indexOf('// ===== core.js ====='));const g={console,performance,addEventListener(){},document:{createElement:()=>({style:{}}),createElementNS:()=>({style:{}})}};g.self=g.window=g;vm.createContext(g);
vm.runInContext(js+'\n'+rd('src/core.js')+rd('src/flight.js')+rd('src/craft.js')+rd('src/hangar.js')+rd('src/arms.js')+'\nFS.cockpits={};'+rd('src/builder.js')+(process.env.OWN?'\nFS.builder.use('+process.env.OWN+');':'')+'\nFS.terrain={treesIn:()=>null};globalThis.FS=FS;',g);
const FS=g.FS,F=FS.flight,KT=1.943844,ar=process.argv[4]==='arcade';
// a flat, calm world without anything to hit
const W0=FS.C.makeWorld(FS.C.hashStr('heron-maple-123')),home=W0.firstAirport(),big=Object.assign({},home,{y:0});
const W=Object.assign(Object.create(W0),{seed:W0.seed,ground:(x,z,o)=>{o.h=0;o.nx=0;o.ny=1;o.nz=0;o.water=false;return o},airportInCell:()=>null,padW:()=>1,housesInCell:()=>[]});
const inp=()=>({e:0,a:0,r:0,thr:1,brake:0,flap:0,trim:0,nz:null,gear:0,throttle:1});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function air(type,alt,ias){const S=F.create(W,{type,arcade:ar,mode:'air',x:0,z:0,hdg:0});S.wind.x=S.wind.z=0;S.p.y=alt;const k=(ias||S.ias)/S.ias;S.v.x*=k;S.v.y*=k;S.v.z*=k;return S}
// hold a climb angle (deg) with the stick
function pitchTo(S,i,want){const K=S.spec,path=Math.asin(clamp(S.v.y/Math.max(S.tas,1),-1,1))*57.3,err=want-path;if(K.fbw)i.nz=clamp(Math.cos(path/57.3)+err*.12,-1,3);else{S.x=(S.x||0)+err*.0006;i.e=clamp(err*.05+S.x-S.w.x*.8,-1,1);}
 i.a=clamp(-S.bank*.02+S.w.z*.2,-1,1)}
const run=(S,i,sec,each)=>{for(let k=0;k<sec*120;k++){if(each&&each(k/120)===false)return k/120;F.step(S,i,W);if(S.crashed)return 'CRASH '+S.crashed}return sec};
function all(type){const K=F.SPECS[type][ar?1:0],o={};
 {const S=F.create(W,{type,arcade:ar,mode:'x',x:0,z:0});S.p.y=K.GEAR_H;S.v.x=S.v.y=S.v.z=0;S.q.y=S.q.z=0;S.q.x=Math.sin((K.PITCH0||0)/2);S.q.w=Math.cos((K.PITCH0||0)/2);S.w.x=0;S.wind.x=S.wind.z=0;S.onGround=true;S.load=K.M*9.81;S.gearPos=1;S.eng=S.thr=0;S.airT=0;S.flapPos=K.FLAP_START||0;const i=inp();i.flap=S.flapPos;let t0=0;
  const r=run(S,i,90,t=>{i.e=S.ias>K.VR?.6:0;i.r=clamp(-(((S.hdg+180)%360)-180)*.08+S.w.y*1.5,-1,1);i.a=clamp(-S.bank*.03,-1,1);if(S.p.y>K.GEAR_H+3)return false});o.takeoff=typeof r==='string'?r:Math.round(Math.hypot(S.p.x,S.p.z))+' m, '+Math.round(S.ias*KT)+' kt, '+r.toFixed(0)+' s'}
 {const S=air(type,1000),i=inp();run(S,i,150,()=>pitchTo(S,i,0));o.top1000=Math.round(S.tas*KT)+' kt'+(K.jet?' M'+S.mach.toFixed(2):'')}
 if(K.jet){const S=air(type,11000,K.fighter?200:140),i=inp();run(S,i,330,()=>pitchTo(S,i,clamp((11000-S.p.y)*.01,-3,3)));o.top11km='M'+S.mach.toFixed(2)+(S.crashed?' '+S.crashed:'')}
 {let best=0;for(const v of K.fighter&&K.jet?[180,230,280]:K.liner?[120,150]:[K.Vs1*1.3,K.Vs1*1.6]){const S=air(type,500,v),i=inp();S.eng=1;let a=5,h0=0;run(S,i,K.fighter&&K.jet?16:40,t=>{a=clamp(a+(S.ias-v)*.004,-5,75);pitchTo(S,i,a);if(Math.abs(t-6)<.005)h0=S.p.y});best=Math.max(best,(S.p.y-h0)/(K.fighter&&K.jet?10:34))}o.climb=Math.round(best*196.85)+' ft/min'}
 {const S=air(type,1500,K.Vs1*1.5),i=inp();i.thr=0;let min=1e9;run(S,i,90,t=>{pitchTo(S,i,S.p.y<1499?0.5:0);if(S.vs<-3&&t>5)return false;min=Math.min(min,S.ias)});o.stall=Math.round(min*KT)+' kt'}
 {const S=air(type,2000,K.Vs1*1.6),i=inp();i.thr=0;run(S,i,30,()=>pitchTo(S,i,-4));const x0=S.p.z,y0=S.p.y+S.tas*S.tas/19.62;let a=-4;run(S,i,40,()=>{a=clamp(a+(K.Vs1*1.45-S.ias)*-.0004,-15,0);pitchTo(S,i,a)});o.glide=(Math.abs(S.p.z-x0)/Math.max(1,y0-S.p.y-S.tas*S.tas/19.62)).toFixed(1)+':1'}
 if(K.fbw){const vs=K.fighter?[180,220,260]:[K.Vs1*2];let s='';for(const v of vs){const S=air(type,1500,v),i=inp();S.eng=1;let b=0,h1=0,h2=0,v1=0;const gg=K.fighter?1:.35;let n=K.fighter?9:2;run(S,i,24,t=>{const want=Math.acos(clamp(1/n,-1,1))*57.3;n=clamp(n+(S.ias-v)*.0025,1.1,K.GMAX);i.nz=n+clamp((1500-S.p.y)*.004-S.vs*.03,-1,1);i.a=clamp((want-S.bank)*.03+S.w.z*.1,-1,1);if(Math.abs(t-12)<.005){h1=S.hdg;b=0}if(t>12){b+=Math.abs(((S.hdg-(S.ph??S.hdg)+540)%360)-180)}S.ph=S.hdg});s+=Math.round(v*KT)+'kt '+(b/12).toFixed(1)+'°/s '+n.toFixed(1)+'g; '}o.sustained=s}
 {const S=F.create(W,{type,arcade:ar,mode:'x',x:0,z:0});const v=K.VFINAL*(K.TAILW?.6:.95);S.p.y=K.GEAR_H;S.q.y=S.q.z=0;S.q.x=Math.sin((K.PITCH0||0)/2);S.q.w=Math.cos((K.PITCH0||0)/2);S.v.x=S.v.y=0;S.v.z=-v;S.w.x=S.w.y=S.w.z=0;S.wind.x=S.wind.z=0;S.gearPos=1;S.flapPos=2;S.eng=S.thr=0;S.load=K.M*5;S.airT=0;S.onGround=true;const i=inp();i.thr=0;i.brake=1;i.flap=2;const r=run(S,i,90,()=>{i.r=clamp(-(((S.hdg+180)%360)-180)*.08+S.w.y*1.5,-1,1);i.e=K.TAILW?1:0;return S.tas>1});o.stop=typeof r==='string'?r:Math.round(Math.hypot(S.p.x,S.p.z))+' m from '+Math.round(v*KT)+' kt, '+r.toFixed(0)+' s'}
 return o}
for(const t of process.argv[3].split(',')){const o=all(t);console.log('== '+t);for(const k in o)console.log('  ',k.padEnd(10),o[k])}
