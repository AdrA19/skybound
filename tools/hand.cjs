// Runs the page's real flight + steering code (no graphics) and reports how much each plane swings.
const fs=require('fs'),vm=require('vm');const root=process.argv[2];const rd=f=>fs.readFileSync(root+'/'+f,'utf8');
const h=rd('index.html');const a=h.lastIndexOf("<script>\nconst THREE"),js=h.slice(a+9,h.indexOf('// ===== core.js ====='));
const g={console,performance};g.self=g.window=g;g.addEventListener=()=>{};g.document={createElement:()=>({style:{}}),createElementNS:()=>({style:{}})};vm.createContext(g);
const m=rd('src/main.js');const s0=m.indexOf('  const aimDir = (a, out)'),s1=m.indexOf('  // ---------- cameras');
const ri0=m.indexOf('  const ramp = '),ri1=s0;
vm.runInContext(js+'\n'+rd('src/core.js')+rd('src/flight.js')+rd('src/craft.js')+rd('src/hangar.js')+`
FS.terrain={treesIn:()=>null};
'use strict';const DEG=180/Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));const cfg={invert:false,control:'mouse'};const keys=new Set();
const nearTo=(a,b)=>b+((a-b+3*Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI,shotCam={},watching=()=>false,steered=()=>false;let cur,goT=0,thrWas=null,trimE=0,holdBrake=false,fireGun=false,fireMissile=false;const mouse=()=>cfg.control==='mouse',stickMode=()=>cfg.control==='stick',hands=()=>cfg.control!=='keys',vs={x:0,y:0};const navigator={};let mode='fly',view=0;
const aim={h:0,p:0},camAim={h:0,p:0},aimV=new THREE.Vector3(),aimL=new THREE.Vector3(),aimQ=new THREE.Quaternion();
const input={e:0,a:0,r:0,thr:.7,brake:0,flap:0,trim:0,nz:null,gear:0};
function aimAtNose(){aim.h=camAim.h=cur.hdg/DEG;aim.p=camAim.p=clamp(cur.pitch,-80,80)/DEG}
`+m.slice(ri0,ri1)+m.slice(s0,s1)+`
globalThis.api={FS,THREE,aim,input,keys,cfg,readInput,aimAtNose,set:c=>{cur=c;goT=0,thrWas=null,trimE=0},get:()=>cur};`,g);
const A=g.api,F=A.FS.flight,W=A.FS.C.makeWorld(A.FS.C.hashStr('heron-maple-123')),home=W.firstAirport();
function run(type,arcade,test){
 const S=F.create(W,{airport:home,mode:'air',type,arcade});S.p.y+=1500;A.set(S);A.keys.clear();A.cfg.control=test==='keys'?'keys':'mouse';
 Object.assign(A.input,{e:0,a:0,r:0,thr:Math.max(S.thr,test==='fast'?1:S.thr),trim:S.trim,flap:0,nz:null});A.aimAtNose();const h0=A.aim.h;
 const T=[];const fps=60;
 const total=test==='fast'?30:test==='behind'?40:14;
 for(let i=0;i<total*fps;i++){const t=i/fps;
  if(test==='turn'&&t>=1)A.aim.h=h0+.35;if(test==='turn'&&t>=1)A.aim.p=.1;
  if(test==='small'&&t>=1)A.aim.h=h0+.03;
  if(test==='fast'&&t>=20)A.aim.h=h0+.1;
  if(test==='dive'&&t>=1)A.aim.p=-.2;if(test==='jitter'){A.aim.h=h0+.02*Math.sin(t*3.1)+.004*Math.sin(t*41);A.aim.p=.01*Math.sin(t*2.3)}if(test==='behind'&&t>=1)A.aim.h=h0+2.6;
  if(test==='keys'){if(t>1&&t<1.7)A.keys.add('KeyD');else A.keys.delete('KeyD');if(t>3&&t<3.6)A.keys.add('KeyS');else A.keys.delete('KeyS')}
  A.readInput(1/fps);for(let k=0;k<2;k++)F.step(S,A.input,W);
  if(S.crashed)return 'CRASH '+S.crashed+' t='+t.toFixed(1);
  T.push({t,w:[S.w.x,S.w.y,S.w.z],bank:S.bank,al:S.alpha,be:S.beta,g:S.g,v:S.tas,pi:S.pitch,fe:(()=>{const q=new A.THREE.Quaternion(S.q.x,S.q.y,S.q.z,S.q.w),n=new A.THREE.Vector3(0,0,-1).applyQuaternion(q),a=A.aim;return Math.acos(Math.min(1,n.dot(new A.THREE.Vector3(Math.sin(a.h)*Math.cos(a.p),Math.sin(a.p),-Math.cos(a.h)*Math.cos(a.p)))))})()})}
 const from=test==='fast'?25:test==='behind'?34:test==='turn'?8:test==='keys'?6:6,L=T.filter(x=>x.t>from);
 const pp=f=>{const v=L.map(f);return Math.max(...v)-Math.min(...v)},rev=k=>{let n=0,p=0;for(const x of L){const s=Math.abs(x.w[k])>.01?Math.sign(x.w[k]):0;if(s&&p&&s!==p)n++;if(s)p=s}return n};
 let ti=-1;for(const x of T)if(x.t>1){const f=x.fe;if(f>.02)ti=x.t}
 return 'on aim after '+(ti-1).toFixed(1)+'s late swing: pitchrate '+(pp(x=>x.w[0])*57.3).toFixed(1)+' yaw '+(pp(x=>x.w[1])*57.3).toFixed(1)+' roll '+(pp(x=>x.w[2])*57.3).toFixed(1)+' deg/s, bank '+pp(x=>x.bank).toFixed(1)+', g '+pp(x=>x.g).toFixed(2)+', reversals p/y/r '+[0,1,2].map(rev)+', v '+L[L.length-1].v.toFixed(0);
}
// A hand on the mouse: flies toward slowly changing points with quick little moves, overshoots and corrections
const SENS=+(process.argv[4]||.0022);
function hand(type,ar,cam){const S=F.create(W,{airport:home,mode:'air',type,arcade:ar});S.p.y+=1500;A.set(S);A.keys.clear();A.cfg.control='mouse';Object.assign(A.input,{e:0,a:0,r:0,thr:S.thr,trim:S.trim,flap:0,nz:null});A.aimAtNose();
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647-.5;let tx=0,ty=0,px=0,py=0,vx=0,vy=0,n=0,rr=0,bb=0,rev=0,last=0,acc=0,pr=0,gg=0;const h0=A.aim.h,p0=A.aim.p;
 for(let i=0;i<60*30;i++){if(i%150===0){tx=rnd()*220;ty=rnd()*90}        // a new place to look at every 2.5 s, up to 110 px away
  if(i%9===0){vx=(tx-px)*.22+rnd()*26;vy=(ty-py)*.22+rnd()*16}            // hand corrects 7 times a second and trembles a little
  const dx=vx/9*2,dy=vy/9*2;px+=dx;py+=dy;A.aim.h+=dx*SENS;A.aim.p-=dy*SENS;
  const w0=S.w.z;A.readInput(1/60);for(let k=0;k<2;k++)F.step(S,A.input,W);if(S.crashed)return 'CRASH';
  if(i>120){n++;rr+=S.w.z*S.w.z;pr+=S.w.x*S.w.x;bb+=S.bank*S.bank;gg+=(S.g-1)*(S.g-1);acc+=((S.w.z-w0)*60)**2;const s=Math.abs(S.w.z)>.08?Math.sign(S.w.z):0;if(s&&last&&s!==last)rev++;if(s)last=s}}
 const R=x=>Math.sqrt(x/n);return 'bank rms '+R(bb).toFixed(0)+' deg, roll rate rms '+(R(rr)*57.3).toFixed(0)+' deg/s, roll jerk '+(R(acc)*57.3).toFixed(0)+', roll reversals/min '+(rev/(n/3600)).toFixed(0)+', g rms '+R(gg).toFixed(2)}
for(const t of process.argv[3].split(','))for(const ar of [false,true])console.log(t.padEnd(8),ar?'arcade':'normal',hand(t,ar));
