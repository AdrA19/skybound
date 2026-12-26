// Runs the page's real flight + steering code (no graphics) and reports how much each plane swings.
const fs=require('fs'),vm=require('vm');const root=process.argv[2];const rd=f=>fs.readFileSync(root+'/'+f,'utf8');
const h=rd('index.html');const a=h.lastIndexOf("<script>\nconst THREE"),js=h.slice(a+9,h.indexOf('// ===== core.js ====='));
const g={console,performance};g.self=g.window=g;g.addEventListener=()=>{};g.document={createElement:()=>({style:{}}),createElementNS:()=>({style:{}})};vm.createContext(g);
const m=rd('src/main.js');const s0=m.indexOf('  const aimDir = (a, out)'),s1=m.indexOf('  // ---------- cameras');
const ri0=m.indexOf('  const ramp = '),ri1=s0;
vm.runInContext(js+'\n'+rd('src/core.js')+rd('src/flight.js')+rd('src/craft.js')+rd('src/hangar.js')+`
FS.terrain={treesIn:()=>null};
'use strict';const DEG=180/Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));const cfg={invert:false,control:'mouse'};const keys=new Set();
const nearTo=(a,b)=>b+((a-b+3*Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI,shotCam={},watching=()=>false,steered=()=>false;let cur,goT=0,thrWas=null,trimE=0,holdBrake=false,fireGun=false,fireMissile=false;const mouse=()=>cfg.control==='mouse',stickMode=()=>cfg.control==='stick',hands=()=>cfg.control!=='keys',vs={x:0,y:0};const navigator={};let mode='fly',view=0,world=null;const note=()=>{};
const aim={h:0,p:0},camAim={h:0,p:0},aimV=new THREE.Vector3(),aimL=new THREE.Vector3(),aimQ=new THREE.Quaternion();
const input={e:0,a:0,r:0,thr:.7,brake:0,flap:0,trim:0,nz:null,gear:0};
function aimAtNose(){aim.h=camAim.h=cur.hdg/DEG;aim.p=camAim.p=clamp(cur.pitch,-80,80)/DEG}
`+m.slice(ri0,ri1)+m.slice(s0,s1)+`
FS.sound={crunch(){}};function setWorld(w){world=w}
globalThis.api={easeDown,down,setWorld,FS,THREE,aim,input,keys,cfg,readInput,aimAtNose,set:c=>{cur=c;trimE=0},get:()=>cur};`,g);
const A=g.api,F=A.FS.flight,W=A.FS.C.makeWorld(A.FS.C.hashStr('heron-maple-123')),home=W.firstAirport();

// Landing on every plane by a clumsy pilot: node tools/land.cjs . [planes]   Points at the runway, never flares, leaves the throttle alone
A.setWorld(W);let SHIP=null;if(process.env.SHIP)for(let r=1;r<9&&!SHIP;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){const q=W.airportInCell(i,j);if(q&&q.ship&&!SHIP)SHIP=q}
// SHIP=1: on the nearest carrier, after a start with the catapult
if(SHIP)console.log(SHIP.name,(SHIP.x/1000).toFixed(0),(SHIP.z/1000).toFixed(0),'heading',SHIP.hdg,'deck',W.ground(SHIP.x,SHIP.z,{}).h);const fields=[];W.airportsNear(home.x,home.z,45000,fields);
function run(type,ease,off,fast){
 const K=F.SPECS[type][0],need=K.liner||K.bomber?2400:K.VFINAL>60?1700:900,a=SHIP||fields.find(q=>q.paved&&q.L>=need)||fields.reduce((x,y)=>y.L>x.L?y:x);A.cfg.control='mouse';A.cfg.ease=ease;
 if(SHIP&&ease){const T=F.create(W,{airport:a,mode:'runway',type,arcade:false});A.set(T);A.keys.clear();Object.assign(A.input,{e:0,a:0,r:0,thr:1,trim:T.trim,flap:1,nz:null,brake:0,gear:0});A.aimAtNose();A.aim.p=.17;let low=99;for(let i=0;i<60*14;i++){A.input.thr=1;A.input.brake=0;A.readInput(1/60);A.input.ease=true;for(let k=0;k<2;k++)F.step(T,A.input,W);if(T.crashed)return{ok:false,why:'start: '+T.crashed};if(!T.onGround)low=Math.min(low,T.p.y)}if(T.onGround||T.p.y<40)return{ok:false,why:'start: only '+T.p.y.toFixed(0)+' m high after 14 s, '+T.tas.toFixed(0)+' m/s'}}
 const S=F.create(W,{airport:a,mode:'final',type,arcade:false}),e=Math.cos((S.hdg-a.hdg)/57.29578)>0?1:-1,fx=a.fx*e,fz=a.fz*e,rx=a.rx*e,rz=a.rz*e,hdg=a.hdg+(e<0?180:0),aim=W.aimPoint(a)-a.L/2,g=5200,u=aim-g;S.p.x=a.x+fx*u+rx*off;S.p.z=a.z+fz*u+rz*off;S.p.y=a.y+g*.0524+20;const sp=K.VFINAL*fast,l=Math.hypot(S.v.x,S.v.y,S.v.z);for(const k of 'xyz')S.v[k]*=sp/l;
 A.set(S);A.keys.clear();Object.assign(A.input,{e:0,a:0,r:0,thr:S.thr,trim:S.trim,flap:0,nz:null,brake:0,gear:0});A.aimAtNose();A.down.rolled=false;A.down.hand=0;let touch=null,t=0,seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647-.5};let ex=0,ey=0;
 for(let i=0;i<60*170;i++){t=i/60;if(i%40===0){ex=rnd()*.03;ey=rnd()*.02}
  if(!S.onGround||!touch){const gx=a.x+fx*aim-S.p.x,gz=a.z+fz*aim-S.p.z,d=Math.hypot(gx,gz);if(((gx*fx+gz*fz)>200)){A.aim.h=near(Math.atan2(gx,-gz)+ex,A.aim.h);A.aim.p=Math.atan2(a.y-S.p.y,d)+ey}else{A.aim.h=near(hdg/57.29578,A.aim.h);A.aim.p=-.045+ey}}
  if(process.env.TRACE&&ease&&i%(S.onGround?20:120)===0)console.log(t.toFixed(0)+'s gap '+((A.down.way||{}).gap||0).toFixed(0)+' over '+(S.p.y-a.y).toFixed(0)+' ias '+S.ias.toFixed(0)+' vs '+S.vs.toFixed(1)+' p '+S.pitch.toFixed(0)+' b '+S.bank.toFixed(0)+' thr '+S.thr.toFixed(2)+' fl '+S.flapPos.toFixed(1)+' g '+S.gearPos.toFixed(1)+' hdg '+S.hdg.toFixed(0)+' brake '+A.input.brake+' r '+A.input.r.toFixed(2)+' a '+A.input.a.toFixed(2)+' lift '+(A.down.lift*57).toFixed(0));A.input.brake=0;A.readInput(1/60);A.easeDown(1/60);if(!ease&&touch){A.input.thr=0;A.input.brake=1}for(let k=0;k<2;k++)F.step(S,A.input,W);
  if(S.onGround&&!touch&&i>60)touch={sink:0,t};if(S.landing&&touch&&!touch.l){touch.l=S.landing}
  if(S.crashed)return{ok:false,why:S.crashed+' at '+t.toFixed(0)+' s'};if(touch&&S.tas<8&&S.onGround){const L=W.toLocal(a,S.p.x,S.p.z,{});return{ok:Math.abs(L.u)<a.L/2+190,sink:touch.l?touch.l.sink:0,v:Math.abs(L.v),why:Math.abs(L.u)<a.L/2?'':'rolled past the end'}}}
 return{ok:false,why:touch?'never stopped':'never touched down'}}
const near=(a,b)=>b+((a-b+3*Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
const names=process.argv[3]?process.argv[3].split(','):Object.keys(F.SPECS),bad=[];
for(const ease of process.env.OLD?[false]:[false,true]){let ok=0,n=0,sink=0,m=0;for(const t of names)for(const [off,fast] of [[0,1.15],[150,1.45],[-90,1.0]]){const r=run(t,ease,off,fast);n++;if(r.ok){ok++;sink+=r.sink;m=Math.max(m,r.sink)}else if(ease)bad.push(t+' '+off+' '+fast+': '+r.why)}console.log(ease?'with help:':'without:  ',ok+' of '+n+' landings, touch '+(sink/Math.max(1,ok)).toFixed(1)+' m/s on average, hardest '+m.toFixed(1))}
console.log(bad.slice(0,30).join('\n'));
