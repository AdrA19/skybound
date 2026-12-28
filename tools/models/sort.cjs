// Says what each loose object of a model is: wheel, leg, propeller, flap, aileron, elevator, rudder, canopy, cabin or body
const fs=require('fs'),vm=require('vm'),{parts}=require('./parts.cjs');
const root=require('path').join(__dirname,'../..'),rd=f=>fs.readFileSync(root+'/'+f,'utf8');let FS=null;
exports.game=()=>{if(FS)return FS;const h=rd('index.html'),a=h.lastIndexOf('<script>\nconst THREE'),js=h.slice(a+9,h.indexOf('// ===== core.js ====='));const g={console,performance};g.self=g.window=g;vm.createContext(g);vm.runInContext(js+['core','flight','cockpits','craft','hangar','arms','fleet','civil'].map(f=>rd('src/'+f+'.js')).join('\n')+';globalThis.FS=FS;',g);return FS=g.FS};
const mid=(o,c)=>(o.lo[c]+o.hi[c])/2,size=(o,c)=>o.hi[c]-o.lo[c];
exports.sort=(file,name)=>{
  const g=exports.game(),K=g.flight.SPECS[name][0],D=g.craft.D[name],r=parts(file),{P,I}=r,O=r.parts,n=P.length/3;
  const box=o=>{o.lo=[9e9,9e9,9e9];o.hi=[-9e9,-9e9,-9e9];for(const t of o.tris)for(let q=0;q<3;q++){const v=I[t*3+q]*3;for(let c=0;c<3;c++){o.lo[c]=Math.min(o.lo[c],P[v+c]);o.hi[c]=Math.max(o.hi[c],P[v+c])}}};
  const round=o=>{const h=size(o,1),l=size(o,2),w=size(o,0);return Math.abs(h-l)<0.1*h&&h>.15&&w<h*(D.fit&&D.fit.pair?1.6:.95)&&o.lo[1]<0.12+h*.12&&o.tris.length>60};
  const W=O.filter(round);for(const o of W)o.kind='wheel';
  // --- line it up: wheels on the game's wheels, tail draggers turned level
  const KW=K.WHEELS,main=KW.filter((_,i)=>i),one=KW[0],tail=one.z>main[0].z;
  const avg=(l,c)=>l.reduce((s,o)=>s+mid(o,c),0)/l.length,far=W.filter(o=>Math.abs(mid(o,0))>0.12*K.B*0+0.6||false),mains=W.filter(o=>tail?mid(o,2)<0:mid(o,2)>avg(W,2)-0.01&&Math.abs(mid(o,0))>0.5);
  let zMain=avg(mains,2);if(name==='a380')zMain=-0.6;
  let turn=0;if(tail){turn=Math.atan2(one.y-main[0].y,one.z-main[0].z);const c=Math.cos(turn),s=Math.sin(turn);for(let i=0;i<n;i++){const y=P[i*3+1],z=P[i*3+2]-zMain;P[i*3+1]=y*c+z*s;P[i*3+2]=z*c-y*s;const b=r.N[i*3+1],d=r.N[i*3+2];r.N[i*3+1]=b*c+d*s;r.N[i*3+2]=d*c-b*s}zMain=0}
  const dy=main[0].y,dz=D.zn!=null&&!tail?D.zn-Math.min(...O.map(o=>o.lo[2])):main[0].z-zMain;for(let i=0;i<n;i++){P[i*3+1]+=dy;P[i*3+2]+=dz}for(const o of O)box(o);
  // --- lowest and highest skin of the big shapes at x, z
  const big=O.filter(o=>o.kind!=='wheel'&&(size(o,2)>K.B*0.25||size(o,0)>K.B*0.2)&&o.tris.length>300),cell=0.12*Math.max(1,K.B/14),grid=new Map();
  for(const o of big)for(const t of o.tris){const v=[0,1,2].map(q=>I[t*3+q]*3),x0=Math.min(...v.map(i=>P[i])),x1=Math.max(...v.map(i=>P[i])),z0=Math.min(...v.map(i=>P[i+2])),z1=Math.max(...v.map(i=>P[i+2])),lo=Math.min(...v.map(i=>P[i+1])),hi=Math.max(...v.map(i=>P[i+1]));for(let a=Math.floor(x0/cell);a<=x1/cell;a++)for(let b=Math.floor(z0/cell);b<=z1/cell;b++){const k=a*10000+b,e=grid.get(k);if(!e)grid.set(k,[lo,hi]);else{e[0]=Math.min(e[0],lo);e[1]=Math.max(e[1],hi)}}}
  const skin=(x,z)=>grid.get(Math.floor(x/cell)*10000+Math.floor(z/cell));
  // --- legs: what hangs under the skin around each set of wheels
  const leg=o=>{const x=mid(o,0),z=mid(o,2);if(tail)return Math.abs(z-one.z)<Math.abs(z-main[0].z)?0:x<0?1:2;const noseZ=Math.min(...W.map(w=>mid(w,2)));return z<noseZ+1.2+0.02*K.B?0:x<0?1:2};
  const sets=[0,1,2].map(()=>null);for(const o of W){const i=leg(o);o.leg=i;const s=sets[i]||(sets[i]={lo:[9e9,9e9,9e9],hi:[-9e9,-9e9,-9e9],r:0});for(let c=0;c<3;c++){s.lo[c]=Math.min(s.lo[c],o.lo[c]);s.hi[c]=Math.max(s.hi[c],o.hi[c])}s.r=Math.max(s.r,size(o,1)/2)}
  if(name==='tu95')for(const o of O)if(!o.kind&&o.lo[1]<main[0].y+0.35&&mid(o,2)>-3&&o.tris.length>2000){const i=mid(o,0)<0?1:2;o.kind='leg';o.leg=i;const s=sets[i]||(sets[i]={lo:[9e9,9e9,9e9],hi:[-9e9,-9e9,-9e9],r:0.6});for(let c=0;c<3;c++){s.lo[c]=Math.min(s.lo[c],o.lo[c]);s.hi[c]=Math.max(s.hi[c],o.hi[c])}}
  const fixed=!K.RETRACT;
  for(const o of O)if(!o.kind)for(let i=0;i<3;i++){const s=sets[i];if(!s)continue;const x=mid(o,0),z=mid(o,2),px=s.r*(i?1.7:0.9)+(D.skin==='liner'?0.5:0.1),pz=s.r*(D.skin==='liner'?3.2:3.4);
    if(x<s.lo[0]-px||x>s.hi[0]+px||z<s.lo[2]-pz||z>s.hi[2]+pz)continue; if(size(o,2)>s.hi[2]-s.lo[2]+s.r*5.5||size(o,0)>s.hi[0]-s.lo[0]+s.r*5)continue;
    const k=skin(x,z)||[s.hi[1]+s.r*2,0];if(big.includes(o))continue;const top=k[0];if(o.lo[1]>top-0.12*(top-s.lo[1])||mid(o,1)>top+0.05*s.r)continue;
    o.kind='leg';o.leg=i;break}
  // --- propellers: thin blades in front of an engine
  const props=[];
  if(D.props)for(const [px,py,,ps] of D.props){const R=1.25*ps,near=O.filter(o=>{if(o.kind)return false;const w=Math.max(size(o,0),size(o,1));return Math.hypot(mid(o,0)-px,mid(o,1)-py)<(D.fit&&D.fit.eye&&D.fit.eye.length===3?0.7:D.props.length>2?0.95:1.5)*R&&size(o,2)<0.5&&size(o,2)<0.4*w&&w>0.4*R&&w<2.6*R&&mid(o,2)<0.5&&o.tris.length>60});
    // blades sit in one plane: take the depth where most of them are
    let c=[];for(const a of near){const l=near.filter(o=>Math.abs(mid(o,2)-mid(a,2))<(name==='tu95'?1:0.22)&&o.tris.length===a.tris.length);if(l.length>c.length)c=l}
    if(c.length<2)continue;const z0=Math.min(...c.map(o=>o.lo[2])),z1=Math.max(...c.map(o=>o.hi[2]));const all={lo:[0,1,2].map(q=>Math.min(...c.map(o=>o.lo[q]))),hi:[0,1,2].map(q=>Math.max(...c.map(o=>o.hi[q])))};
    // the spinner tells where the axle is
    const sp=O.filter(o=>!c.includes(o)&&Math.abs(size(o,0)-size(o,1))<0.12*size(o,0)&&size(o,0)>0.18&&size(o,0)<1.1&&o.lo[2]<z1&&o.hi[2]>z0-0.6&&o.hi[2]<z1+0.8&&mid(o,0)>all.lo[0]&&mid(o,0)<all.hi[0]).sort((a,b)=>a.lo[2]-b.lo[2])[0];
    const hub=sp?[mid(sp,0),mid(sp,1),(z0+z1)/2]:[(all.lo[0]+all.hi[0])/2,(all.lo[1]+all.hi[1])/2,(z0+z1)/2];let R2=0;for(const o of c)for(const t of o.tris)for(let q=0;q<3;q++){const v=I[t*3+q]*3;R2=Math.max(R2,Math.hypot(P[v]-hub[0],P[v+1]-hub[1]))}
    for(const o of c)o.kind='prop';if(sp&&size(sp,2)<1.3&&!sp.mats.size!==1)sp.kind='prop';props.push({at:hub,r:R2,n:c.length,sp:!!sp})}
  // --- glass and what is under it
  const M=r.m.j.materials,glass=o=>[...o.mats].every(i=>M[i].alphaMode==='BLEND'),G2=O.filter(o=>!o.kind&&glass(o));for(const o of G2)o.kind='glass';
  const front=D.eye[2],dome=G2.filter(o=>Math.abs(mid(o,0))<0.35&&size(o,2)>0.6&&size(o,0)>0.4).sort((a,b)=>size(b,2)-size(a,2))[0];
  if(dome&&D.skin!=='liner'){for(const o of O)if(!o.kind&&o.lo[0]>dome.lo[0]-0.12&&o.hi[0]<dome.hi[0]+0.12&&o.lo[2]>dome.lo[2]-0.25&&o.hi[2]<dome.hi[2]+0.35&&o.hi[1]<dome.hi[1]+0.12&&mid(o,1)>dome.lo[1]-0.6&&o.hi[1]>dome.lo[1]-0.25)o.kind='cabin'}
  // --- surfaces that move: flat, at the trailing edge of a wing, tail or fin
  const free=O.filter(o=>!o.kind&&o.tris.length>40),flat=free.filter(o=>size(o,0)>0.05*K.B&&size(o,1)<0.42*size(o,0)+0.12&&size(o,2)<K.B*0.5),L=O.reduce((a,o)=>[Math.min(a[0],o.lo[2]),Math.max(a[1],o.hi[2])],[9,-9]),len=L[1]-L[0];
  const wing=x=>{let lo=9e9,hi=-9e9;for(const o of big){if(size(o,0)<K.B*0.2)continue;}return null};
  const tailZ=L[1]-0.27*len,D0=D.skin,area=o=>size(o,0)*size(o,2);
  const wings=O.filter(o=>!o.kind&&size(o,0)>0.25*K.B&&size(o,1)<0.4*size(o,0)).sort((a,b)=>area(b)-area(a));
  const pair=o=>flat.some(q=>q!==o&&Math.abs(mid(q,0)+mid(o,0))<0.12&&Math.abs(mid(q,2)-mid(o,2))<0.15),lastZ=Math.max(-9,...flat.filter(o=>pair(o)&&area(o)>0.004*K.S).map(o=>o.hi[2]));
  for(const o of flat){if(wings.slice(0,2).includes(o)||Math.abs(mid(o,0))<0.03*K.B&&size(o,0)>0.7*K.B)continue;const x=mid(o,0),z=mid(o,2),s=Math.sign(x);
    const twin=flat.find(q=>q!==o&&Math.abs(mid(q,0)+x)<0.12&&Math.abs(mid(q,2)-z)<0.15&&Math.abs(size(q,0)-size(o,0))<0.12);if(!twin||Math.abs(x)<0.02*K.B)continue;
    // is there skin right in front of it, but none behind?
    const y=mid(o,1),ahead=skin(x,o.lo[2]-0.35*Math.max(size(o,2),0.5)),behind=skin(x,o.hi[2]+0.5*Math.max(size(o,2),0.4));
    if(z>tailZ&&D.stab&&o.hi[2]>lastZ-0.12*len*0.3)o.kind='stab';
    else if(D.canard&&z<D.wing.a[2]-0.2&&size(o,0)>0.7)o.kind='canard';
    else if(ahead&&!behind&&size(o,0)>0.9*size(o,2)&&z>-0.05*len)o.kind=D0==='liner'||!D.jets?(Math.abs(x)>0.3*K.B?'a':'f'):D.stab?(Math.abs(x)>0.33*K.B?'a':'b'):'b'}
  for(const o of free)if(!o.kind&&size(o,1)>0.045*len&&size(o,0)<0.75*size(o,1)&&size(o,2)<0.8*size(o,1)+0.5&&o.lo[1]>0&&mid(o,2)>L[1]-0.3*len){const fin=O.filter(q=>q!==o&&(!q.kind||q.kind==='body')&&Math.abs(mid(q,0)-mid(o,0))<0.6&&size(q,1)>0.8*size(o,1)&&mid(q,2)<mid(o,2)).sort((a,b)=>size(b,1)*size(b,2)-size(a,1)*size(a,2))[0];if(fin&&size(o,2)<0.6*size(fin,2)&&o.hi[2]>fin.hi[2]-0.1*size(fin,2)&&o.lo[2]>fin.lo[2]+0.3*size(fin,2)&&size(o,1)>0.3*size(fin,1))o.kind='rud'}
  // swing wings (F-14): the outer panels and all that is painted on them
  if(name==='f14')for(const o of O)if(!o.kind&&Math.abs(mid(o,0))>2.75&&Math.min(Math.abs(o.lo[0]),Math.abs(o.hi[0]))>1.7&&o.lo[1]>-0.5&&o.hi[1]<0.3&&o.hi[2]<6.9)o.kind='sweep';
  for(const o of O)if(!o.kind)o.kind='body';
  return Object.assign(r,{K,D,props,dome,lastZ:L[1],turn,skin,sets,len,M,size,mid})};
if(require.main===module){for(const n of process.argv[3].split(',')){const r=exports.sort(process.argv[2]+'/'+n+'.glb',n),c={};for(const o of r.parts){const k=o.kind+(o.leg!=null?o.leg:'');(c[k]=c[k]||[]).push(o)}
  console.log('== '+n,'turn',(r.turn*57.3).toFixed(1),Object.entries(c).map(([k,l])=>k+':'+l.length+'('+l.reduce((s,o)=>s+o.tris.length,0)+')').join(' '),'props',r.props.map(p=>p.at.map(x=>x.toFixed(2)).join()+' r'+p.r.toFixed(2)+' n'+p.n+(p.sp?'s':'')).join(' | '),'dome',r.dome?r.dome.lo.map((x,i)=>x.toFixed(2)+'..'+r.dome.hi[i].toFixed(2)).join(' '):'-');
  if(process.argv[4])for(const k of ['a','b','f','stab','canard','rud'])for(const o of c[k]||[])console.log('  ',k,o.lo.map((x,i)=>x.toFixed(2)+'..'+o.hi[i].toFixed(2)).join('  '),o.tris.length)}}
