// Real plane models for the game: node tools/models/convert.cjs <folder with <key>.glb> <key,key> [triangles]
// Sorts the parts (sort.cjs), packs the paint into one picture (pack.py), thins the mesh (thin.cjs) and writes vendor/models/<key>.bin and .webp
const fs=require('fs'),path=require('path'),zlib=require('zlib'),{execFileSync}=require('child_process'),{sort}=require('./sort.cjs'),thin=require('./thin.cjs');
const [,,dir,names,want=22000]=process.argv,out=path.join(__dirname,'../../vendor/models'),q3=v=>v.map(x=>+x.toFixed(4));
for(const name of names.split(',')){
  const file=path.join(dir,name+'.glb'),r=sort(file,name),{P,U,I,mat,parts,K,D,size,mid}=r,liner=D.skin==='liner';
  console.log('  '+name,require('./sheets.cjs')(r));
  const MK=require('./marks.cjs'),mk=MK.MARKS[name],gone=new Map();if(mk){const ground=Math.min(...parts.map(o=>o.lo[1])),front=Math.min(...parts.map(o=>o.lo[2]));for(const o of parts.slice())if(mk.drop.includes(o.no)||mk.dropIf&&mk.dropIf((o.lo[0]+o.hi[0])/2,(o.lo[1]+o.hi[1])/2-ground,(o.lo[2]+o.hi[2])/2-front,o)){gone.set(o.no,o);parts.splice(parts.indexOf(o),1)}}const stamps=mk?MK.stamp(name,Object.assign({},r,{parts}),gone,mk.put):[];
  const tmp=path.join(require('os').tmpdir(),'fs-'+name+'-'+process.pid+'.json');execFileSync('python',[path.join(__dirname,'pack.py'),file,path.join(out,name+'.webp'),tmp,'2048'],{stdio:'inherit'});const pk=JSON.parse(fs.readFileSync(tmp));fs.unlinkSync(tmp);
  const [W,H]=pk.size,white=[(W-8)/W,(H-8)/H];
  // --- groups
  const G=new Map(),grp=(k,make)=>{let g=G.get(k);if(!g)G.set(k,g=Object.assign({key:k,parts:[]},make));return g};
  const tiny=0.05*Math.max(1,K.B/16);
  for(const o of parts){const s=Math.sign(mid(o,0));if(o.kind==='prop')continue;if(Math.max(size(o,0),size(o,1),size(o,2))<tiny)continue;
    if(o.kind==='body'||o.kind==='cabin'||o.kind==='glass')grp(o.kind,{k:o.kind}).parts.push(o);
    else if(o.kind==='leg')grp('leg'+o.leg,{k:'leg',leg:o.leg}).parts.push(o);
    else if(o.kind==='wheel')grp('wheel'+o.leg+'_'+Math.round(mid(o,2)*2),{k:'wheel',leg:o.leg}).parts.push(o);
    else if(o.kind==='stab'||o.kind==='canard'||o.kind==='sweep')grp(o.kind+s,{k:o.kind,s}).parts.push(o);
    else grp(o.kind+'_'+Math.round(mid(o,0)*5)+'_'+Math.round(mid(o,1)*2),{k:o.kind,s:o.kind==='rud'?1:s}).parts.push(o)}
  // --- corners: one id for every point with the same place, paint and picture spot
  const ids=new Map(),pos=[],at=[],uv=[],col=[],pts=new Map(),tri=[],owner=[];const lum=x=>Math.max(0,Math.min(255,Math.round(x*255)));let gi=0;const L=[...G.values()];
  for(const g of L){for(const o of g.parts)for(const t of o.tris){const m=pk.mats[mat[t]];for(let c=0;c<3;c++){const i=I[t*3+c],pk0=Math.round(P[i*3]*2000)+','+Math.round(P[i*3+1]*2000)+','+Math.round(P[i*3+2]*2000)+','+gi;let p=pts.get(pk0);if(p===undefined){p=pos.length/3;pts.set(pk0,p);pos.push(P[i*3],P[i*3+1],P[i*3+2])}
        let u=white,k=[1,1,1];if(m.palette){const [w,,pal]=m.palette,e=pal[Math.max(0,Math.min(pal.length-1,Math.floor(U[i*2]*w/4)))];k=[e[0]/255,e[1]/255,e[2]/255]}else if(m.pic!=null){const [x,y,w,h]=pk.rects[m.pic];const cl=v=>Math.max(0.0005,Math.min(0.9995,v));u=[(x+cl(U[i*2])*w)/W,(y+cl(U[i*2+1])*h)/H]}
        const f=m.factor,g8=v=>v<=0?0:Math.pow(v,1/2.2);k=k.map((v,c2)=>lum(v*g8(f[c2])));const qu=[Math.round(u[0]*65535),Math.round(u[1]*65535)],key=p+'|'+qu[0]+'|'+qu[1]+'|'+k.join();let id=ids.get(key);if(id===undefined){id=at.length;ids.set(key,id);at.push(p);uv.push(qu);col.push(k)}tri.push(id)}owner.push(gi)}gi++}
  const t0=Date.now(),{T,keep}=thin(Float64Array.from(pos),at,tri,+want,1);
  // --- normals: round where faces meet softly, sharp above 38 degrees
  const fn=new Map(),face=keep.map(t=>{const [a,b,c]=[at[T[t*3]],at[T[t*3+1]],at[T[t*3+2]]],u=[0,1,2].map(i=>pos[b*3+i]-pos[a*3+i]),v=[0,1,2].map(i=>pos[c*3+i]-pos[a*3+i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1e-9;return {t,n:n.map(x=>x/l),l,p:[a,b,c]}});for(const f of face)for(const p of f.p){let l=fn.get(p);if(!l)fn.set(p,l=[]);l.push(f)}
  const lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9];for(const f of face)for(const p of f.p)for(let c=0;c<3;c++){lo[c]=Math.min(lo[c],pos[p*3+c]);hi[c]=Math.max(hi[c],pos[p*3+c])}
  const head={lo:q3(lo),hi:q3(hi),props:r.props.map(p=>({at:q3(p.at),r:+p.r.toFixed(3)})),groups:[]},vp=[],vn=[],vu=[],vc=[],ix=[];
  gi=0;for(const g of L){const F=face.filter(f=>owner[f.t]===gi);gi++;if(!F.length)continue;const have=new Map(),e={k:g.k,v0:vp.length/3,i0:ix.length};let n=0,high=0;
    for(const f of F)for(let c=0;c<3;c++){const p=f.p[c],id=T[f.t*3+c],s=[0,0,0];for(const h of fn.get(p))if(h.n[0]*f.n[0]+h.n[1]*f.n[1]+h.n[2]*f.n[2]>0.788)for(let q=0;q<3;q++)s[q]+=h.n[q]*h.l;const l=Math.hypot(...s)||1,b=s.map(x=>Math.round(x/l*127)),key=id+'|'+b.join();let v=have.get(key);if(v===undefined){v=n++;have.set(key,v);for(let q=0;q<3;q++)vp.push(Math.round((pos[p*3+q]-lo[q])/(hi[q]-lo[q])*65535));vn.push(...b);vu.push(...uv[id]);vc.push(...col[id])}ix.push(high-v);if(v===high)high++}
    if(g.k==='body')for(const t of stamps)for(const p of t.p){const v=n++;for(let q=0;q<3;q++)vp.push(Math.max(0,Math.min(65535,Math.round((p[q]-lo[q])/(hi[q]-lo[q])*65535))));vn.push(...t.n.map(x=>x*127));vu.push(Math.round(white[0]*65535),Math.round(white[1]*65535));vc.push(...t.col);ix.push(high-v);if(v===high)high++}
    e.vn=n;e.in=ix.length-e.i0;if(g.s)e.s=g.s;if(g.leg!=null)e.leg=g.leg;
    const B={lo:[9e9,9e9,9e9],hi:[-9e9,-9e9,-9e9]};for(const o of g.parts)for(let c=0;c<3;c++){B.lo[c]=Math.min(B.lo[c],o.lo[c]);B.hi[c]=Math.max(B.hi[c],o.hi[c])}
    if(g.k==='wheel')e.at=q3([0,1,2].map(c=>(B.lo[c]+B.hi[c])/2));
    if(g.k==='leg'){const top=g.parts.filter(o=>o.hi[1]>B.hi[1]-0.25*(B.hi[1]-B.lo[1]));e.at=q3([top.reduce((s,o)=>s+mid(o,0),0)/top.length,B.hi[1],top.reduce((s,o)=>s+mid(o,2),0)/top.length])}
    if(g.k==='sweep'){e.at=[2.72*g.s,-0.08,-0.6];e.axis=[0,1,0]}                       // pivot found so that 20 degrees of sweep give the real span
    if(['a','b','f','stab','canard','rud'].includes(g.k)){        // hinge: the front edge from one end to the other; a whole tail turns about its middle
      const c=g.k==='rud'?1:0,all=[];for(const o of g.parts)for(const t of o.tris)for(let q=0;q<3;q++){const i=I[t*3+q]*3;all.push([P[i],P[i+1],P[i+2]])}const whole=(g.k==='stab'&&D.jets&&!liner)||g.k==='canard',end=(near)=>{const a=near?B.lo[c]:B.hi[c],w=0.12*(B.hi[c]-B.lo[c]),l=all.filter(p=>Math.abs(p[c]-a)<w),z0=Math.min(...l.map(p=>p[2])),z1=Math.max(...l.map(p=>p[2])),f=l.filter(p=>p[2]<z0+0.15*(z1-z0)+0.01),m=f.reduce((s,p)=>s.map((x,i)=>x+p[i]/f.length),[0,0,0]);return whole?[m[0],m[1],z0+0.55*(z1-z0)]:m};
      let a=end(g.k==='rud'||g.s>0),b=end(!(g.k==='rud'||g.s>0));e.at=q3(a);if(whole){e.axis=[1,0,0];e.at[2]=+((a[2]+b[2])/2).toFixed(4)}else{const d=b.map((x,i)=>(x-a[i])*(g.k==='rud'?1:g.s)),l=Math.hypot(...d);e.axis=q3(d.map(x=>x/l))}}
    head.groups.push(e)}
  // --- places the game needs: wing tip, top of the fin, end of the tail, exhausts
  const far=(f)=>{let b=-9e9,w=null;for(let i=0;i<pos.length;i+=3){const v=f(pos[i],pos[i+1],pos[i+2]);if(v>b){b=v;w=[pos[i],pos[i+1],pos[i+2]]}}return q3(w)};
  head.tip=far((x,y,z)=>x+z*0.02);head.top=far((x,y,z)=>y);head.end=far((x,y,z)=>z-Math.abs(x)*0.3);
  const FLATJETS={b1:[-1,1].flatMap(s=>[2.915,4.48].map(x=>[s*x,-1.31,10.53,0.62])),f22:[[-0.55,-0.52,5.35,0.36],[0.55,-0.52,5.35,0.36]]};                 // square exhausts, found by eye
  if(D.fit)head.jets=(D.jets||[]).map(q3);else if(FLATJETS[name])head.jets=FLATJETS[name];else if(D.jets){const o=parts.filter(o=>o.kind==='body'&&Math.abs(size(o,0)-size(o,1))<0.22*size(o,0)&&size(o,0)>0.45&&size(o,0)<1.9&&o.hi[2]>r.lastZ-0.35*r.len&&o.hi[2]>0.2*r.len);head.jets=D.jets.map(([x,y,z,rr])=>{const c=o.filter(q=>x?Math.sign(mid(q,0))===Math.sign(x)&&Math.abs(mid(q,0))>0.15:Math.abs(mid(q,0))<0.15).sort((a,b)=>b.hi[2]-a.hi[2])[0];return c?q3([mid(c,0),mid(c,1),c.hi[2]-0.15,size(c,0)/2*0.92]):null})}
  if(r.dome)head.eye=q3([0,r.dome.hi[1]-0.27,(()=>{let best=0,z=0;for(const t of r.dome.tris)for(let q=0;q<3;q++){const i=I[t*3+q]*3;if(P[i+1]>r.dome.hi[1]-0.02){z+=P[i+2];best++}}return z/best})()]);
  // --- bytes: small differences, low and high halves apart, then squeezed
  const planes=(a,dim)=>{const n=a.length,o=new Uint8Array(n*2);for(let d=0;d<dim;d++){let p=0;for(let i=d;i<n;i+=dim){const z=(a[i]-p)&65535;p=a[i];const k=((i-d)/dim)+d*n/dim;o[k]=z&255;o[k+n]=z>>8}}return o},by=(a,dim)=>{const n=a.length,o=new Uint8Array(n);for(let d=0;d<dim;d++){let p=0;for(let i=d;i<n;i+=dim){o[(i-d)/dim+d*n/dim]=(a[i]-p)&255;p=a[i]}}return o},raw=a=>{const n=a.length,o=new Uint8Array(n*2);for(let i=0;i<n;i++){o[i]=a[i]&255;o[i+n]=a[i]>>8}return o};
  head.vn=vp.length/3;head.in=ix.length;const hj=Buffer.from(JSON.stringify(head)),hl=Buffer.alloc(4);hl.writeUInt32LE(hj.length);const gz=zlib.gzipSync(Buffer.concat([hl,hj,planes(vp,3),by(vn,3),planes(vu,2),by(vc,3),raw(ix)]),{level:9});fs.writeFileSync(path.join(out,name+'.bin'),gz);
  console.log(name.padEnd(9),tri.length/3,'->',face.length,'triangles',head.vn,'points',(gz.length/1024).toFixed(0)+' KB',((Date.now()-t0)/1000).toFixed(1)+' s','groups',head.groups.map(e=>e.k+(e.leg??'')).join(' '))}
