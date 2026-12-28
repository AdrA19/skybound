// Markings, windows and letters are thin sheets lying on the skin. Some are wound inside out: the game shows their dark back. And after thinning the skin
// may come through them. Here every sheet is turned the right way out and lifted a little. Changes P and I of the model in place
module.exports=r=>{
  const {P,I,parts,weld}=r,lo=[0,1,2].map(c=>Math.min(...parts.map(o=>o.lo[c]))),hi=[0,1,2].map(c=>Math.max(...parts.map(o=>o.hi[c]))),len=hi[2]-lo[2],reach=0.022+0.0007*len,lift=Math.min(0.035,0.006+0.0006*len);
  const nrm=t=>{const [a,b,c]=[0,1,2].map(q=>I[t*3+q]*3),u=[0,1,2].map(q=>P[b+q]-P[a+q]),v=[0,1,2].map(q=>P[c+q]-P[a+q]);return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sheets=new Set();for(const o of parts){const s=[0,1,2].map(c=>o.hi[c]-o.lo[c]);if(Math.max(...s)>0.2*len||o.kind==='wheel'||o.kind==='leg'||o.kind==='prop')continue;
    const e=new Map();for(const t of o.tris)for(let q=0;q<3;q++){const a=weld[I[t*3+q]],b=weld[I[t*3+(q+1)%3]];if(a===b)continue;const k=a<b?a+'_'+b:b+'_'+a;e.set(k,(e.get(k)||0)+1)}let open=0;for(const n of e.values())if(n===1)open++;if(open>2)sheets.add(o)}
  const solid=parts.filter(o=>!sheets.has(o)&&o.kind!=='glass');let turned=0,lifted=0;
  for(const o of sheets){let ref=null,best=0;const N=new Map();for(const t of o.tris){const n=nrm(t),l=Math.hypot(...n);N.set(t,n);if(l>best){best=l;ref=n.map(x=>x/l)}}if(!ref)continue;
    let sum=[0,0,0],area=0;for(const n of N.values()){const s=dot(n,ref)<0?-1:1;area+=Math.hypot(...n);for(let q=0;q<3;q++)sum[q]+=s*n[q]}const L=Math.hypot(...sum);if(L<0.55*area)continue;ref=sum.map(x=>x/L);          // bent too much to have one outside
    const near=solid.filter(s=>[0,1,2].every(c=>s.hi[c]>o.lo[c]-reach&&s.lo[c]<o.hi[c]+reach));let vote=0,hits=0;const pick=o.tris.length>9?[...Array(9).keys()].map(i=>o.tris[Math.floor(i*o.tris.length/9)]):o.tris;
    for(const t of pick){const p=[0,1,2].map(c=>(P[I[t*3]*3+c]+P[I[t*3+1]*3+c]+P[I[t*3+2]*3+c])/3);let d=null;for(const s of near)for(const k of s.tris){const a=I[k*3]*3,b=I[k*3+1]*3,c=I[k*3+2]*3;let far=false;for(let q=0;q<3;q++){const m=Math.min(P[a+q],P[b+q],P[c+q]),M=Math.max(P[a+q],P[b+q],P[c+q]);if(m>p[q]+reach||M<p[q]-reach){far=true;break}}if(far)continue;
        const n=nrm(k),q=dot(n,ref);if(Math.abs(q)<0.3*Math.hypot(...n))continue;const w=(n[0]*(P[a]-p[0])+n[1]*(P[a+1]-p[1])+n[2]*(P[a+2]-p[2]))/q;if(Math.abs(w)>reach||d!==null&&Math.abs(w)>=Math.abs(d))continue;const x=[0,1,2].map(i=>p[i]+ref[i]*w);          // inside the triangle?
        const side=(i,j)=>{const e=[0,1,2].map(q=>P[j+q]-P[i+q]),f=[0,1,2].map(q=>x[q]-P[i+q]);return dot([e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],n)>=-1e-12};if(side(a,b)&&side(b,c)&&side(c,a))d=w}
      if(d!==null){vote+=Math.sign(d);hits++}}
    // Only what lies flat on the skin; intakes, cones and canopies are open, too
    if(hits<0.6*pick.length||Math.abs(vote)<0.75*hits)continue;const out=vote>0?ref.map(x=>-x):ref,V=new Map();let was=false;
    for(const t of o.tris){let n=N.get(t);if(dot(n,out)<0){const s=I[t*3+1];I[t*3+1]=I[t*3+2];I[t*3+2]=s;n=n.map(x=>-x);was=true}for(let q=0;q<3;q++){const w=weld[I[t*3+q]],v=V.get(w)||[0,0,0];for(let c=0;c<3;c++)v[c]+=n[c];V.set(w,v)}}if(was)turned++;
    if(o.kind==='glass')continue;const done=new Set();for(const t of o.tris)for(let q=0;q<3;q++){const i=I[t*3+q];if(done.has(i))continue;done.add(i);const v=V.get(weld[i]),l=Math.hypot(...v)||1;for(let c=0;c<3;c++)P[i*3+c]+=v[c]/l*lift}lifted++}
  return `${sheets.size} sheets, ${turned} turned, ${lifted} lifted`};
