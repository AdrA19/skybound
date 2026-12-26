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
const only=process.argv[3]&&process.argv[3].split(',');
for(const t of only||Object.keys(F.SPECS))for(const ar of [false,true])for(const test of ['turn','small','fast','keys','dive','jitter','behind'])console.log(t.padEnd(8),ar?'arcade':'normal',test.padEnd(5),run(t,ar,test));
