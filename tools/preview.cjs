// Draws a cockpit to a PNG without a browser or graphics card: node tools/preview.cjs . f16 out.png [yaw] [pitch]
// Outside view: node tools/preview.cjs . f16 out.png out [turn] [height]   (degrees; 0 = from the front) [gear 0..1] [1 = flying with the air brake out]
// OWN='[{"id":"own1","kind":"fighter","name":"X"}]' = planes from the builder to look at, here and in shaders.cjs and figures.cjs
// Shapes and base colours only; displays are flat colours. Good for judging layout, not the final light.
const fs=require('fs'),vm=require('vm'),zlib=require('zlib');let [,,root,name,out,yaw=0,pitch=0,p3]=process.argv;const outside=yaw==='out';if(outside){yaw=0}const rd=f=>fs.readFileSync(root+'/'+f,'utf8');
const h=rd('index.html'),a=h.lastIndexOf('<script>\nconst THREE'),js=h.slice(a+9,h.indexOf('// ===== core.js ====='));
const g={console,performance};g.self=g.window=g;g.addEventListener=()=>{};const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):()=>ctx,set:(t,k,v)=>(t[k]=v,true)});
g.document={createElement:()=>({style:{},getContext:()=>ctx,width:1,height:1}),createElementNS:()=>({style:{}})};vm.createContext(g);
vm.runInContext(js+['core','flight','surfaces','plane','cockpit','cockpits','paints','craft','hangar','arms','fleet','civil','builder'].map(f=>rd('src/'+f+'.js')).join('\n')+(process.env.OWN?'\nFS.builder.use('+process.env.OWN+');':'')+'\nFS.quality="medium";globalThis.FS=FS;globalThis.THREE=THREE;',g);
const {FS,THREE}=g,W=900,H=600,buf=new Float32Array(W*H*3),zb=new Float32Array(W*H).fill(1e9),f=H/2/Math.tan(34*Math.PI/180);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=(y*W+x)*3,t=y/H;const c=t<.5?[.35+.4*t,.5+.4*t,.75+.2*t]:[.25,.3,.16];buf.set(c,k)}
const rot=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch*Math.PI/180,yaw*Math.PI/180,0,'YXZ')).invert(),L=new THREE.Vector3(.35,.8,.45).normalize();
let tris=0;
function draw(geo,at,flat,lit){const P=geo.attributes.position,N=geo.attributes.normal,C=geo.attributes.color,U=geo.attributes.uv,I=geo.index.array,v=[0,1,2].map(()=>new THREE.Vector3()),n=new THREE.Vector3();
 for(let t=0;t<I.length;t+=3){tris++;const s=[],col=[];let ok=true;
  for(let q=0;q<3;q++){const i=I[t+q];v[q].fromBufferAttribute(P,i);if(at)v[q].add(at);n.fromBufferAttribute(N,i);const l=lit?1:.32+.25*Math.max(0,n.y)+.75*Math.max(0,n.dot(L));col.push(flat?flat(U.getX(i),U.getY(i)):[C.getX(i)*l,C.getY(i)*l,C.getZ(i)*l]);v[q].applyMatrix4(rot)}
  // clip against the near plane
  let poly=v.map((p,q)=>[p.x,p.y,p.z,...col[q]]),o=[];for(let q=0;q<3;q++){const A=poly[q],B=poly[(q+1)%3],ia=A[2]<-.3,ib=B[2]<-.3;if(ia)o.push(A);if(ia!==ib){const k=(-.3-A[2])/(B[2]-A[2]);o.push(A.map((x,w)=>x+(B[w]-x)*k))}}
  for(let q=1;q<o.length-1;q++)tri(o[0],o[q],o[q+1])}}
function tri(A,B,C){const p=[A,B,C].map(v=>[W/2+v[0]/-v[2]*f,H/2-v[1]/-v[2]*f,1/-v[2]]),ar=(p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[1][1]-p[0][1])*(p[2][0]-p[0][0]);if(ar>=-1e-9)return; // back face
 const x0=Math.max(0,Math.floor(Math.min(p[0][0],p[1][0],p[2][0]))),x1=Math.min(W-1,Math.ceil(Math.max(p[0][0],p[1][0],p[2][0]))),y0=Math.max(0,Math.floor(Math.min(p[0][1],p[1][1],p[2][1]))),y1=Math.min(H-1,Math.ceil(Math.max(p[0][1],p[1][1],p[2][1])));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const X=x+.5,Y=y+.5,w0=((p[1][0]-X)*(p[2][1]-Y)-(p[1][1]-Y)*(p[2][0]-X))/ar,w1=((p[2][0]-X)*(p[0][1]-Y)-(p[2][1]-Y)*(p[0][0]-X))/ar,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;
  const iz=w0*p[0][2]+w1*p[1][2]+w2*p[2][2],z=1/iz,k=y*W+x;if(z>=zb[k])continue;zb[k]=z;for(let c=0;c<3;c++)buf[k*3+c]=(w0*A[3+c]*p[0][2]+w1*B[3+c]*p[1][2]+w2*C[3+c]*p[2][2])*z}}
if(outside){
 // the real plane as the game builds it, seen by a camera that circles it
 FS.sky={patchLit:m=>m,env:null,night:0,hour:12};FS.fx=true;FS.origin={x:0,z:0};FS.combat={armed:true,missiles:6};
 const K=FS.flight.SPECS[name][0],scene=new THREE.Scene(),P=name==='prop'?FS.plane.create(scene):FS.craft.create(scene,name);
 const air=+(process.argv[9]??0);if(P.store)P.was=7;for(let n=0;n<(air?60:1);n++)P.update({brake:air,g:1,tas:120,crashed:null,p:{x:0,y:0,z:0},q:{x:0,y:0,z:0,w:1},w:{x:0,y:0,z:0},v:{x:0,y:0,z:0},spec:K,flapPos:0,gearPos:+(process.argv[8]??1),wheelLoad:[0,0,0],wheelSpin:0,e:0,a:0,r:0,trim:0,eng:0,thr:0,rpm:0,alt:0,ias:0,vs:0,hdg:0,pitch:0,bank:0,onGround:!air,beta:0},.016,false);
 const az=(+(pitch||0))*Math.PI/180,el=(+(p3||15))*Math.PI/180,len=K.liner?K.B*.95:Math.max(K.B*.95,name==='prop'?8:9),D=len*1.0,cp=new THREE.Vector3(Math.sin(az)*Math.cos(el)*D,Math.sin(el)*D,-Math.cos(az)*Math.cos(el)*D),mv=new THREE.Matrix4().lookAt(cp,new THREE.Vector3(0,K.liner?K.B*.03:0,0),new THREE.Vector3(0,1,0)).setPosition(cp).invert();
 rot.identity();const inv=mv,nm=new THREE.Matrix3();P.group.visible=true;scene.updateMatrixWorld(true);
 const seen=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true};L.set(.35,.8,-.45).normalize();
 scene.traverse(o=>{if(!o.isMesh||!seen(o))return;const m=o.material;if(o.isSprite||m.side===THREE.BackSide||(m.transparent&&m.opacity<.25)||m.polygonOffset)return;if(m.blending===THREE.AdditiveBlending)return;
  const b=o.geometry.clone();b.applyMatrix4(o.matrixWorld);const N=b.attributes.normal,C=b.attributes.color,c=m.color||new THREE.Color(1,1,1),cnt=N.count,arr=new Float32Array(cnt*3);
  for(let i=0;i<cnt;i++){const n=new THREE.Vector3().fromBufferAttribute(N,i),l=.3+.25*Math.max(0,n.y)+.8*Math.max(0,n.dot(L));arr[i*3]=(m.vertexColors&&C?C.getX(i):1)*c.r*l;arr[i*3+1]=(m.vertexColors&&C?C.getY(i):1)*c.g*l;arr[i*3+2]=(m.vertexColors&&C?C.getZ(i):1)*c.b*l}
  b.applyMatrix4(inv);b.setAttribute('uv',new THREE.BufferAttribute(arr,3));const A=b.attributes.uv;if(!b.index)b.setIndex([...Array(cnt).keys()]);
  const G2=b;G2.attributes.color=new THREE.BufferAttribute(arr,3);G2.attributes.normal=new THREE.BufferAttribute(new Float32Array(cnt*3),3);raw3(G2)});
}
function raw3(b){draw(b,null,null,true)}
const cells=[[.1,.3,.55],[.05,.12,.16],[.05,.2,.1],[.3,.2,.05],[.04,.16,.09],[.1,.18,.12],[0,0,0],[0,0,0]];
if(outside){}else if(name==='prop'){const S=FS.plane.shapes(),e=new THREE.Vector3(.2,-.5,.05);for(const x of S)draw(x,e)}
else{const s=FS.cockpit.shapes(name),mk=(fn,p)=>{const m=new FS.surfaces.Mesher();fn(m);draw(m.build(),new THREE.Vector3(p[0],p[1],p[2]))};
 draw(s.cabin);draw(s.screen,null,(u,v)=>[.05,.16,.12]);draw(s.dial,null,(u,v)=>[.03,.03,.03]);if(s.deco.attributes.position.count)draw(s.deco,null,(u,v)=>{const k=(Math.floor(u*20)+Math.floor(v*10))%2;return k?[.05,.06,.07]:[.1,.11,.12]});
 for(const m of s.moving)mk(m.shape,m.at)}
const enc=x=>Math.max(0,Math.min(255,Math.round(255*Math.pow(Math.min(1,x),1/2.2)))),raw=Buffer.alloc((W*3+1)*H);for(let y=0;y<H;y++)for(let x=0;x<W*3;x++)raw[y*(W*3+1)+1+x]=enc(buf[y*W*3+x]);
const crcT=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return~c>>>0},ch=(t,d)=>{const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length,0);b.write(t,4,'latin1');d.copy(b,8);b.writeUInt32BE(crc(b.subarray(4,8+d.length)),8+d.length);return b};
const hd=Buffer.alloc(13);hd.writeUInt32BE(W,0);hd.writeUInt32BE(H,4);hd[8]=8;hd[9]=2;fs.writeFileSync(out,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',hd),ch('IDAT',zlib.deflateSync(raw)),ch('IEND',Buffer.alloc(0))]));console.log(name,tris,'triangles');
