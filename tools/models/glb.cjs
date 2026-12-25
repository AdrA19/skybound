// Reads a GLB with meshopt compression into plain arrays
const fs=require('fs');
const dez=v=>(v&1)?~(v>>>1):v>>>1;
function attrs(src,count,stride){
  const v=src[0]&0xf; if((src[0]&0xf0)!==0xa0) throw Error('vertex codec '+src[0].toString(16)); if(v>1)throw Error('vertex codec version '+v);
  const out=new Uint8Array(count*stride),maxB=Math.min(Math.floor(0x2000/stride)&~15,256),tail=v?stride+(stride>>2):stride,tmp=src.slice(src.length-tail,src.length-tail+stride),chan=v?src.slice(src.length-(stride>>2)):null,d=new Uint8Array(256); let s=1;
  for(let base=0;base<count;base+=maxB){const n=Math.min(count-base,maxB),groups=(n+15)>>4,hb=(groups+3)>>2;
    let ctl=null; if(v){ctl=src.subarray(s,s+(stride>>2));s+=stride>>2}
    const lanes=[];
    for(let b=0;b<stride;b++){
      const mode0=v?(ctl[b>>2]>>((b&3)*2))&3:0; const lane=new Uint8Array(groups*16);
      // v1 control: 0 = bits 0/1/2/4, 1 = bits 1/2/4/8, 2 = all zero, 3 = raw
      if(v&&mode0===2){lanes.push(lane);continue}
      if(v&&mode0===3){lane.set(src.subarray(s,s+n));s+=n;lanes.push(lane);continue}
      const h=s;s+=hb;const bitsOf=v?(mode0===0?[0,1,2,4]:[1,2,4,8]):[0,2,4,8];
      for(let g=0;g<groups;g++){const bits=bitsOf[(src[h+(g>>2)]>>((g&3)<<1))&3],o=g*16;
        if(bits===0)continue; if(bits===8){lane.set(src.subarray(s,s+16),o);s+=16;continue}
        const start=s,bytes=bits*2,per=8/bits,sent=(1<<bits)-1;s+=bytes;
        for(let m=0;m<16;m++){let val;if(bits===1){val=(src[start+(m>>3)]>>(m&7))&1}else{const sh=8-bits-(m%per)*bits;val=(src[start+Math.floor(m/per)]>>sh)&sent}
          if(val===sent)val=src[s++];lane[o+m]=val}}
      lanes.push(lane)}
    if(!v){for(let b=0;b<stride;b++){let p=tmp[b];const l=lanes[b];for(let i=0;i<n;i++){p=(p+dez(l[i]))&255;out[(base+i)*stride+b]=p}tmp[b]=p}}
    else for(let k=0;k<stride;k+=4){const c=chan[k>>2],kind=c&3;
      if(kind===0)for(let b=k;b<k+4;b++){let p=tmp[b];const l=lanes[b];for(let i=0;i<n;i++){p=(p+dez(l[i]))&255;out[(base+i)*stride+b]=p}tmp[b]=p}
      else if(kind===1)for(let b=k;b<k+4;b+=2){let p=tmp[b]|tmp[b+1]<<8;for(let i=0;i<n;i++){const z=lanes[b][i]|lanes[b+1][i]<<8;p=(p+dez(z))&65535;out[(base+i)*stride+b]=p&255;out[(base+i)*stride+b+1]=p>>8}tmp[b]=p&255;tmp[b+1]=p>>8}
      else{const rot=c>>4;let p=(tmp[k]|tmp[k+1]<<8|tmp[k+2]<<16|tmp[k+3]<<24)>>>0;for(let i=0;i<n;i++){let z=(lanes[k][i]|lanes[k+1][i]<<8|lanes[k+2][i]<<16|lanes[k+3][i]<<24)>>>0;z=rot?((z>>>rot)|(z<<(32-rot)))>>>0:z;p=(p^z)>>>0;const o=(base+i)*stride+k;out[o]=p&255;out[o+1]=p>>>8&255;out[o+2]=p>>>16&255;out[o+3]=p>>>24}tmp[k]=p&255;tmp[k+1]=p>>>8&255;tmp[k+2]=p>>>16&255;tmp[k+3]=p>>>24}}
  }return out}
function tris(src,count){ if((src[0]&0xf0)!==0xe0)throw Error('index codec');const ver=src[0]&15,out=new Uint32Array(count);let code=1,data=1+count/3,aux=src.length-16,next=0,last=0;const E=[],V=[];for(let i=0;i<16;i++){E.push([0,0]);V.push(0)}
  const pe=(a,b)=>{E.unshift([a,b]);E.pop()},pv=a=>{V.unshift(a);V.pop()},leb=()=>{let r=0,sh=0;for(;;){const b=src[data++];r|=(b&127)<<sh;sh+=7;if(b<128)return r>>>0}},dec=()=>(last=(last+dez(leb()))>>>0),fmax=ver>=1?13:15;
  for(let i=0;i<count;i+=3){const c0=src[code++],fe=c0>>4,fec=c0&15;let a,b,c;
    if(fe<15){[a,b]=E[fe];if(fec<fmax){if(fec===0){c=next++;pv(c)}else c=V[fec]}else{c=fec!==15?(last=last+(fec-(fec^3))):dec();pv(c)}pe(c,b);pe(a,c)}
    else{if(fec<14){const e=src[aux+fec],z=e>>4,w=e&15;a=next++;b=z===0?next++:V[z-1];c=w===0?next++:V[w-1];pv(a);if(z===0)pv(b);if(w===0)pv(c)}
      else{const e=src[data++];if(e===0)next=0;const z=e>>4,w=e&15;a=fec===14?next++:0;b=z===0?next++:V[z-1];c=w===0?next++:V[w-1];if(fec===15)a=dec();if(z===15)b=dec();if(w===15)c=dec();pv(a);if(z===0||z===15)pv(b);if(w===0||w===15)pv(c)}
      pe(b,a);pe(c,b);pe(a,c)}
    out[i]=a;out[i+1]=b;out[i+2]=c}return out}
function filter(b,count,stride,mode){if(!mode||mode==='NONE')return;if(mode==='OCTAHEDRAL'){const A=stride===4?new Int8Array(b.buffer):new Int16Array(b.buffer),mx=stride===4?127:32767;for(let i=0;i<count;i++){const o=i*4;let x=A[o],y=A[o+1];const one=A[o+2];x/=one;y/=one;const z=1-Math.abs(x)-Math.abs(y),t=Math.max(-z,0);x-=x>=0?t:-t;y-=y>=0?t:-t;const h=mx/Math.hypot(x,y,z);A[o]=Math.round(x*h);A[o+1]=Math.round(y*h);A[o+2]=Math.round(z*h)}}
  else if(mode==='EXPONENTIAL'){const I=new Int32Array(b.buffer),F=new Float32Array(b.buffer);for(let i=0;i<I.length;i++){const v=I[i],e=v>>24,m=v<<8>>8;F[i]=Math.pow(2,e)*m}}else throw Error('filter '+mode)}
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
exports.load=file=>{const b=fs.readFileSync(file),jl=b.readUInt32LE(12),j=JSON.parse(b.toString('utf8',20,20+jl)),bin=new Uint8Array(b.buffer,b.byteOffset+20+jl+8),views=new Map();
  const view=i=>{if(views.has(i))return views.get(i);const v=j.bufferViews[i],x=v.extensions&&v.extensions.EXT_meshopt_compression;let r;if(x){const s=bin.subarray(x.byteOffset||0,(x.byteOffset||0)+x.byteLength);if(x.mode==='ATTRIBUTES'){const d=attrs(s,x.count,x.byteStride);filter(d,x.count,x.byteStride,x.filter);r={d,stride:x.byteStride}}else if(x.mode==='TRIANGLES'){const t=tris(s,x.count);r={d:new Uint8Array((x.byteStride===2?Uint16Array.from(t):t).buffer),stride:0}}else throw Error(x.mode)}else r={d:bin.slice(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),stride:v.byteStride||0};views.set(i,r);return r};
  const acc=i=>{const a=j.accessors[i],v=view(a.bufferView),T=CT[a.componentType],n=NC[a.type],sz=T.BYTES_PER_ELEMENT,st=v.stride||n*sz,out=new Float64Array(a.count*n),dv=new DataView(v.d.buffer,v.d.byteOffset),g={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType],div=a.normalized?{5120:127,5121:255,5122:32767,5123:65535}[a.componentType]:1;
    for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){let x=dv[g]((a.byteOffset||0)+k*st+c*sz,true)/div;if(a.normalized&&x<-1)x=-1;out[k*n+c]=x}return out};
  const M=(n)=>{if(n.matrix)return n.matrix;const [x,y,z,w]=n.rotation||[0,0,0,1],[a,b2,c]=n.scale||[1,1,1],[t,u,v]=n.translation||[0,0,0];return [(1-2*(y*y+z*z))*a,2*(x*y+z*w)*a,2*(x*z-y*w)*a,0,2*(x*y-z*w)*b2,(1-2*(x*x+z*z))*b2,2*(y*z+x*w)*b2,0,2*(x*z+y*w)*c,2*(y*z-x*w)*c,(1-2*(x*x+y*y))*c,0,t,u,v,1]},mul=(a,b)=>{const r=Array(16).fill(0);for(let c=0;c<4;c++)for(let q=0;q<4;q++)for(let k=0;k<4;k++)r[c*4+q]+=a[k*4+q]*b[c*4+k];return r};
  const prims=[];const walk=(i,m)=>{const n=j.nodes[i],w=mul(m,M(n));if(n.mesh!=null)for(const p of j.meshes[n.mesh].primitives){const P=acc(p.attributes.POSITION),N=p.attributes.NORMAL!=null?acc(p.attributes.NORMAL):null,U=p.attributes.TEXCOORD_0!=null?acc(p.attributes.TEXCOORD_0):null,I=p.indices!=null?acc(p.indices):null,cnt=P.length/3,Q=new Float64Array(P.length),NN=new Float64Array(P.length);
      const wn=N?N.length/cnt:3;for(let k=0;k<cnt;k++){const x=P[k*3],y=P[k*3+1],z=P[k*3+2];for(let c=0;c<3;c++)Q[k*3+c]=w[c]*x+w[4+c]*y+w[8+c]*z+w[12+c];if(N){const a=N[k*wn],b=N[k*wn+1],d=N[k*wn+2];let v=[0,1,2].map(c=>w[c]*a+w[4+c]*b+w[8+c]*d),l=Math.hypot(...v)||1;for(let c=0;c<3;c++)NN[k*3+c]=v[c]/l}}
      prims.push({name:n.name,mat:p.material,P:Q,N:NN,U,I:Uint32Array.from(I||Array.from({length:cnt},(_,k)=>k)),attr:Object.keys(p.attributes)})}for(const c of n.children||[])walk(c,w)};
  for(const i of j.scenes[j.scene||0].nodes)walk(i,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  const image=i=>{const im=j.images[i];return Buffer.from(view(im.bufferView).d)};return {j,prims,image}};
// loose pieces: triangles that share a position
exports.pieces=pr=>{const key=new Map(),n=pr.P.length/3,w=new Uint32Array(n),up=[];const f=x=>{while(up[x]!==x){up[x]=up[up[x]];x=up[x]}return x};for(let i=0;i<n;i++){const k=Math.round(pr.P[i*3]*2000)+','+Math.round(pr.P[i*3+1]*2000)+','+Math.round(pr.P[i*3+2]*2000);let q=key.get(k);if(q===undefined){q=up.length;up.push(q);key.set(k,q)}w[i]=q}
  for(let t=0;t<pr.I.length;t+=3){const a=f(w[pr.I[t]]),b=f(w[pr.I[t+1]]),c=f(w[pr.I[t+2]]);up[b]=a;up[f(c)]=a}const out=new Map();for(let t=0;t<pr.I.length;t+=3){const r=f(w[pr.I[t]]);let o=out.get(r);if(!o)out.set(r,o={tris:[],lo:[9e9,9e9,9e9],hi:[-9e9,-9e9,-9e9]});o.tris.push(t);for(let q=0;q<3;q++){const v=pr.I[t+q]*3;for(let c=0;c<3;c++){o.lo[c]=Math.min(o.lo[c],pr.P[v+c]);o.hi[c]=Math.max(o.hi[c],pr.P[v+c])}}}return [...out.values()]};
