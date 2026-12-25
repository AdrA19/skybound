// Fewer triangles by joining neighbouring points, cheapest change of shape first. Edges between two paints stay edges.
// pos: Float64 xyz per point; tri: corner ids; at: point of each corner id. Returns the triangles that are left (corner ids)
module.exports=(pos,at,tri,target,maxErr)=>{const nt=tri.length/3,np=pos.length/3,Q=new Float64Array(np*10),alive=new Uint8Array(nt).fill(1),T=Int32Array.from(tri);let left=nt;
  const nrm=(a,b,c)=>{const ux=pos[b*3]-pos[a*3],uy=pos[b*3+1]-pos[a*3+1],uz=pos[b*3+2]-pos[a*3+2],vx=pos[c*3]-pos[a*3],vy=pos[c*3+1]-pos[a*3+1],vz=pos[c*3+2]-pos[a*3+2];return [uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]};
  const add=(p,a,b,c,d,w)=>{const o=p*10;Q[o]+=w*a*a;Q[o+1]+=w*a*b;Q[o+2]+=w*a*c;Q[o+3]+=w*a*d;Q[o+4]+=w*b*b;Q[o+5]+=w*b*c;Q[o+6]+=w*b*d;Q[o+7]+=w*c*c;Q[o+8]+=w*c*d;Q[o+9]+=w*d*d};
  const near=Array.from({length:np},()=>[]),edges=new Map();
  for(let t=0;t<nt;t++){const p=[at[T[t*3]],at[T[t*3+1]],at[T[t*3+2]]];if(p[0]===p[1]||p[1]===p[2]||p[0]===p[2]){alive[t]=0;left--;continue}const n=nrm(...p),l=Math.hypot(...n);for(const q of p)near[q].push(t);if(l<1e-14)continue;const a=n[0]/l,b=n[1]/l,c=n[2]/l,d=-(a*pos[p[0]*3]+b*pos[p[0]*3+1]+c*pos[p[0]*3+2]);for(const q of p)add(q,a,b,c,d,l/6);
    for(let k=0;k<3;k++){const u=T[t*3+k],v=T[t*3+(k+1)%3],x=at[u],y=at[v],id=x<y?x*np+y:y*np+x,e=edges.get(id);if(!e)edges.set(id,{n:1,x,y,u:x<y?u:v,v:x<y?v:u,nn:[a,b,c],l});else{e.n++;if(e.u!==(x<y?u:v)||e.v!==(x<y?v:u))e.seam=1}}}
  for(const e of edges.values())if(e.n===1||e.seam){const dx=pos[e.y*3]-pos[e.x*3],dy=pos[e.y*3+1]-pos[e.x*3+1],dz=pos[e.y*3+2]-pos[e.x*3+2],L=Math.hypot(dx,dy,dz)||1,m=e.nn;let a=dy*m[2]-dz*m[1],b=dz*m[0]-dx*m[2],c=dx*m[1]-dy*m[0];const l=Math.hypot(a,b,c)||1;a/=l;b/=l;c/=l;const d=-(a*pos[e.x*3]+b*pos[e.x*3+1]+c*pos[e.x*3+2]),w=L*L*(e.n===1?0.6:0.25);add(e.x,a,b,c,d,w);add(e.y,a,b,c,d,w)}
  const cost=(u,v)=>{const x=pos[v*3],y=pos[v*3+1],z=pos[v*3+2],a=u*10,b=v*10,q=i=>Q[a+i]+Q[b+i];const e=q(0)*x*x+2*q(1)*x*y+2*q(2)*x*z+2*q(3)*x+q(4)*y*y+2*q(5)*y*z+2*q(6)*y+q(7)*z*z+2*q(8)*z+q(9),dx=x-pos[u*3],dy=y-pos[u*3+1],dz=z-pos[u*3+2];return Math.max(0,e)+1e-7*(dx*dx+dy*dy+dz*dz)};
  // heap of [cost, from, to, stamp]
  const H=[],stamp=new Int32Array(np);const push=(c,u,v)=>{let i=H.length;H.push([c,u,v,stamp[u],stamp[v]]);while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;const t=H[p];H[p]=H[i];H[i]=t;i=p}},pop=()=>{const r=H[0],e=H.pop();if(H.length){H[0]=e;let i=0;for(;;){let a=2*i+1;if(a>=H.length)break;if(a+1<H.length&&H[a+1][0]<H[a][0])a++;if(H[i][0]<=H[a][0])break;const t=H[a];H[a]=H[i];H[i]=t;i=a}}return r};
  for(const e of edges.values()){push(cost(e.x,e.y),e.x,e.y);push(cost(e.y,e.x),e.y,e.x)}
  while(left>target&&H.length){const [c,u,v,su,sv]=pop();if(su!==stamp[u]||sv!==stamp[v])continue;if(c>maxErr)break;const tu=near[u].filter(t=>alive[t]);near[u]=tu;if(!tu.length)continue;
    const map=new Map();for(const t of tu)for(let k=0;k<3;k++)if(at[T[t*3+k]]===u)for(let m=0;m<3;m++)if(at[T[t*3+m]]===v)map.set(T[t*3+k],T[t*3+m]);
    let ok=map.size>0,shared=0;for(const t of tu){const w=[T[t*3],T[t*3+1],T[t*3+2]],p=w.map(x=>at[x]);if(p.includes(v)){shared++;continue}const i=p.indexOf(u);if(!map.has(w[i])){ok=false;break}const n0=nrm(...p),p2=p.slice();p2[i]=v;const n1=nrm(...p2),a=Math.hypot(...n0),b=Math.hypot(...n1);if(a>1e-14&&(b<1e-14||(n0[0]*n1[0]+n0[1]*n1[1]+n0[2]*n1[2])<0.35*a*b)){ok=false;break}}
    if(!ok||shared>2)continue;
    for(const t of tu){const p=[0,1,2].map(k=>at[T[t*3+k]]);if(p.includes(v)){alive[t]=0;left--;continue}for(let k=0;k<3;k++)if(at[T[t*3+k]]===u)T[t*3+k]=map.get(T[t*3+k]);near[v].push(t)}
    for(let i=0;i<10;i++)Q[v*10+i]+=Q[u*10+i];near[u]=[];stamp[u]++;stamp[v]++;const around=new Set();near[v]=near[v].filter(t=>alive[t]);for(const t of near[v])for(let k=0;k<3;k++){const q=at[T[t*3+k]];if(q!==v)around.add(q)}for(const q of around){push(cost(v,q),v,q);push(cost(q,v),q,v)}}
  const out=[];for(let t=0;t<nt;t++)if(alive[t])out.push(t);return {T,keep:out}};
