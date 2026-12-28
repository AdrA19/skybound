// National markings: some models came in the colours of a foreign air force. drop = loose shapes to leave out (their number in the list of parts.cjs),
// put = new markings: [kind, number of the shape whose place it takes | [x, share of the length from the nose, metres above the ground, 'x' side or 'y' wing], radius]
// Paint that is part of the picture is changed in pack.py
exports.MARKS={
  tejas:{drop:[119,120],put:[['in',119,.3],['in',120,.3]]},
  su25:{drop:[25,26,101,343,342,100,102],put:[['ru',25,.4],['ru',26,.4]]},
  su17:{drop:[39,40,65,66,59,60,110,111,112,113,51,50,52,114,115,116,117],put:[['ru',59,.42],['ru',60,.42]]},
  mig29:{drop:[13,14,15,16,38,39,40,41,42,43,44,45,10,12,17,21,30,32,33,34,35,36,62,77,80,87,88,100,106,113,121,133,136,143,194,195,206,213,214,215,218,227,228,229,235,236,239,240,241,242,243,244,263,264,265,266,275,276,278,281,289,295,297,300,301,302,315,316,317,318],put:[['ru',13,.42],['ru',14,.42],['ru',15,.42],['ru',16,.42],['ru',38,.38],['ru',40,.38]]},
  mig21:{drop:[5,6,34,35],put:[['ru',5,.42],['ru',6,.42]]},
  su27:{drop:[],put:[['ru',[2.4,.80,4.1,'x'],.5],['ru',[-2.4,.80,4.1,'x'],.5],['ru',[5.43,.724,2.2,'y'],.5],['ru',[-5.43,.724,2.2,'y'],.5]]},
  bf109:{drop:[35,36],put:[]},
  beaver:{drop:[],put:[],dropIf:(x,y,z,o)=>z>5.2&&y>1.2&&Math.min(o.hi[0]-o.lo[0],o.hi[2]-o.lo[2])<.045&&Math.max(o.hi[1]-o.lo[1],o.hi[2]-o.lo[2])<.6},          // British army

  t50:{drop:[14,15,20,21,30,31],put:[['kr',20,.3],['kr',21,.3]]},
  // nose art: letters that nobody can read when thinned, and a pin-up
  tornado:{drop:[],put:[],dropIf:(x,y,z,o)=>x<-.4&&o.hi[2]-o.lo[2]<.5&&o.tris.length<520&&(z>3.05&&z<4.75&&y>2.08&&y<2.6||z>4.75&&z<5.45&&y>1.45&&y<2.5)},
  b24:{drop:[23,24,25,26,27,28,82,83,84,85],put:[['usa',23,.55],['usa',24,.55],['usa',25,.6],['usa',28,.6]]},
  f35:{drop:[11,12],put:[['usl',11,.19],['usl',12,.19]]},
  f4:{drop:[3,4,5,6,178,179],put:[['us',3,.27],['us',4,.27],['us',6,.33]]},
  gripen:{drop:[81,82,83,84,85,86,104,105,106,107,108,109],put:[['se',104,.24],['se',105,.24],['se',106,.27],['se',107,.27],['se',108,.27],['se',109,.27]]},
  c130:{drop:[15,16,127,128],put:[['us',15,.36],['us',16,.36]]},
  jf17:{drop:[],put:[['cn',[.1,.887,3.65,'x'],.3],['cn',[-.1,.887,3.65,'x'],.3],['cn',[2.17,.697,1.7,'y'],.32],['cn',[-2.17,.697,1.7,'y'],.32]]},
};
const disc=(r,n=28)=>Array.from({length:n},(_,i)=>[Math.sin(i/n*6.28319)*r,Math.cos(i/n*6.28319)*r]),star=(r,x=0,y=0)=>Array.from({length:10},(_,i)=>{const q=i&1?r*.382:r;return [x+Math.sin(i*Math.PI/5)*q,y+Math.cos(i*Math.PI/5)*q]}),box=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
const crown=(x,y,s)=>[[-.5,-.4],[-.55,.3],[-.25,0],[0,.45],[.25,0],[.55,.3],[.5,-.4]].map(([a,b])=>[x+a*s,y+b*s]);
const usa=(blue,white,red)=>[[box(-2.08,-.33,2.08,.33),blue],[disc(1.08),blue],[box(-1.98,-.23,-.98,.23),white],[box(.98,-.23,1.98,.23),white],...(red?[[box(-1.98,-.08,-.98,.08),red],[box(.98,-.08,1.98,.08),red]]:[]),[star(.98),white]];
const half=(up,n=16)=>{const a=[];for(let i=0;i<=n;i++){const t=Math.PI*i/n;a.push([Math.cos(t)*.5*(up?1:-1),Math.sin(t)*.5*(up?1:-1)])}return a},bars=(x,y,t,l)=>l.flatMap((full,i)=>{const d=(i-1)*.12,c=Math.cos(t),s=Math.sin(t),at=(u,v)=>[x+c*(v+d)-s*u,y+s*(v+d)+c*u],b=(u0,u1)=>[at(u0,-.04),at(u1,-.04),at(u1,.04),at(u0,.04)];return full?[[b(-.17,.17),'#14161a']]:[[b(-.17,-.025),'#14161a'],[b(.025,.17),'#14161a']]});
exports.KINDS={
  kr:[[box(-1.35,-.9,1.35,.9),'#f4f4f0'],[half(true),'#c8102e'],[half(false),'#0b3a8c'],[disc(.25,16).map(([a,b])=>[a-.25,b]),'#c8102e'],[disc(.25,16).map(([a,b])=>[a+.25,b]),'#0b3a8c'],...bars(-.88,.55,-.55,[1,1,1]),...bars(.88,.55,.55,[0,1,0]),...bars(-.88,-.55,.55,[1,0,1]),...bars(.88,-.55,-.55,[0,0,0])],
  ru:[[star(1.12),'#f2f2ee'],[star(.88),'#c4161c']], cn:[[box(-1.75,-.34,1.75,.34),'#f0c51e'],[box(-1.68,-.25,1.68,.25),'#d0151c'],[star(1.1),'#f0c51e'],[star(.86),'#d0151c']],
  us:usa('#1c2a55','#f2f2ee','#b3202a'), usa:usa('#1c2a55','#f2f2ee'), usl:usa('#7d868c','#4b5256'),
  se:[[disc(1),'#f0c51e'],[disc(.88),'#1f6fb0'],[crown(-.36,.2,.5),'#f0c51e'],[crown(.36,.2,.5),'#f0c51e'],[crown(0,-.38,.5),'#f0c51e']],
  in:[[box(-.9,.2,.9,.6),'#ff9933'],[box(-.9,-.2,.9,.2),'#f2f2ee'],[box(-.9,-.6,.9,-.2),'#138808'],[disc(.15,14),'#1a237e']],
};
// Triangles of the new markings, laid on the skin: [{p:[3 points], n, col}]. parts: what is left of the model
exports.stamp=(name,r,gone,put)=>{
  const {P,I,parts}=r,out=[],lo=[0,1,2].map(c=>Math.min(...parts.map(o=>o.lo[c]))),hi=[0,1,2].map(c=>Math.max(...parts.map(o=>o.hi[c])));
  for(const [kind,from,R] of put){let A,at,sg;
    if(Array.isArray(from)){A=from[3]==='x'?0:1;at=[from[0],lo[1]+from[2],lo[2]+from[1]*(hi[2]-lo[2])];sg=A?1:Math.sign(from[0])}
    else{const o=gone.get(from);at=[0,1,2].map(c=>(o.lo[c]+o.hi[c])/2);const s=[0,1,2].map(c=>o.hi[c]-o.lo[c]);A=s[0]<s[1]?0:1;let n=0;for(const t of o.tris){const [a,b,c]=[0,1,2].map(q=>I[t*3+q]*3),u=[0,1,2].map(q=>P[b+q]-P[a+q]),v=[0,1,2].map(q=>P[c+q]-P[a+q]);n+=A?u[2]*v[0]-u[0]*v[2]:u[1]*v[2]-u[2]*v[1]}const pair=[...gone.values()].find(q=>q!==o&&Math.abs((q.lo[0]+q.hi[0])/2-at[0])<.4&&Math.abs((q.lo[2]+q.hi[2])/2-at[2])<.4&&Math.abs((q.lo[1]+q.hi[1])/2-at[1])>.02);sg=A?pair?Math.sign(at[1]-(pair.lo[1]+pair.hi[1])/2):1:Math.sign(at[0])}          // left or right side; of two on a wing the higher one is on top
    const U=2,V=A?0:1,win=Array.isArray(from)?1.1:.35,reach=R*2.4,near=[];               // the picture's right runs along z, its up is up (sides) or forward (wings)
    for(const o of parts){if(['wheel','leg','prop','glass'].includes(o.kind)||o.lo[2]>at[2]+reach||o.hi[2]<at[2]-reach)continue;for(const t of o.tris){const v=[0,1,2].map(q=>I[t*3+q]*3);if(v.every(i=>P[i+2]<at[2]-reach)||v.every(i=>P[i+2]>at[2]+reach)||v.every(i=>P[i+V]<at[V]-reach)||v.every(i=>P[i+V]>at[V]+reach)||v.every(i=>Math.abs(P[i+A]-at[A])>win))continue;near.push(v)}}
    const skin=(u,v)=>{let best=null;for(const [a,b,c] of near){const d=(P[b+V]-P[c+V])*(P[a+U]-P[c+U])+(P[c+U]-P[b+U])*(P[a+V]-P[c+V]);if(Math.abs(d)<1e-10)continue;const s=((P[b+V]-P[c+V])*(u-P[c+U])+(P[c+U]-P[b+U])*(v-P[c+V]))/d,t=((P[c+V]-P[a+V])*(u-P[c+U])+(P[a+U]-P[c+U])*(v-P[c+V]))/d;if(s<-1e-6||t<-1e-6||s+t>1.000001)continue;const w=s*P[a+A]+t*P[b+A]+(1-s-t)*P[c+A];if(Math.abs(w-at[A])<win&&(best===null||w*sg>best*sg))best=w}return best};
    let miss=0,all=0;exports.KINDS[kind].forEach(([poly,col],k)=>{const c=poly.reduce((s,p)=>[s[0]+p[0]/poly.length,s[1]+p[1]/poly.length],[0,0]),q=([x,y])=>{const u=at[2]+(A?0:1)*x*R+(A?-y*R:0),v=A?at[0]+x*R:at[1]+y*R,w=skin(u,v);all++;if(w===null)miss++;const p=[0,0,0];p[U]=u;p[V]=v;p[A]=w===null?NaN:w+sg*(.008+.003*k);return p};
      const mid=q(c),ring=poly.map(q),half=poly.map(p=>q([(p[0]+c[0])/2,(p[1]+c[1])/2]));const add=(a,b,d)=>{if([a,b,d].some(p=>p.some(Number.isNaN)))return;const n=(b[(A+1)%3]-a[(A+1)%3])*(d[(A+2)%3]-a[(A+2)%3])-(b[(A+2)%3]-a[(A+2)%3])*(d[(A+1)%3]-a[(A+1)%3]);const N=[0,0,0];N[A]=sg;out.push({p:n*sg>0?[a,b,d]:[a,d,b],n:N,col:[1,3,5].map(i=>parseInt(col.slice(i,i+2),16))})};
      for(let i=0;i<poly.length;i++){const j=(i+1)%poly.length;add(mid,half[i],half[j]);add(half[i],ring[i],ring[j]);add(half[i],ring[j],half[j])}});
    console.log('  '+name,kind,at.map(x=>x.toFixed(2)).join(),A?'wing':'side',sg,miss?miss+' of '+all+' points off the skin':'ok')}
  return out};
