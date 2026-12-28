import json,struct,sys,io,numpy as np
from PIL import Image,ImageDraw
from concurrent.futures import ProcessPoolExecutor
DIR=sys.argv[3] if len(sys.argv)>3 else 'obja/glb/'
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(f,pose=None):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);base=28+n
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];c=NC[a['type']];d=np.dtype(CT[a['componentType']]);st=v.get('byteStride') or c*d.itemsize;o=base+v.get('byteOffset',0)+a.get('byteOffset',0)
        r=np.ndarray((a['count'],c),d,b,o,(st,d.itemsize)).astype(float)
        return r/np.iinfo(d).max if a.get('normalized') else r
    im={}
    def pic(i):
        if i not in im:
            v=j['bufferViews'][j['images'][i]['bufferView']];o=base+v.get('byteOffset',0);p=Image.open(io.BytesIO(b[o:o+v['byteLength']])).convert('RGBA');p.thumbnail((2048,2048));im[i]=np.asarray(p)
        return im[i]
    out=[]
    def M(n):
        if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
        x,y,z,w=n.get('rotation',[0,0,0,1]);s=n.get('scale',[1,1,1]);t=n.get('translation',[0,0,0]);R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]);m=np.eye(4);m[:3,:3]=R*s;m[:3,3]=t;return m
    def walk(i,m):
        n=j['nodes'][i];w=m@M(n)
        if 'mesh' in n:
            for p in j['meshes'][n['mesh']]['primitives']:
                if p.get('mode',4)!=4:continue
                P=acc(p['attributes']['POSITION']);P=P@w[:3,:3].T+w[:3,3];I=acc(p['indices'])[:,0].astype(int) if 'indices' in p else np.arange(len(P));U=acc(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else None
                mt=j['materials'][p['material']] if 'material' in p else {};q=mt.get('pbrMetallicRoughness',{});sg=mt.get('extensions',{}).get('KHR_materials_pbrSpecularGlossiness');f=np.array((sg or {}).get('diffuseFactor') or q.get('baseColorFactor',[1,1,1,1]));t=(sg or {}).get('diffuseTexture') or q.get('baseColorTexture')
                out.append((n.get('name',''),mt,P,I.reshape(-1,3),U,f,pic(j['textures'][t['index']]['source']) if t else None))
        for c in n.get('children',[]):walk(c,w)
    st=np.eye(4)
    if pose:                                              # the whole plane stands tilted: undo the turn of its body
        for i,n in enumerate(j['nodes']):
            if n.get('name')==pose:
                up=np.eye(4);
                for q in j['nodes']:
                    if i in q.get('children',[]):up=up@M(q)
                sw=M(j['nodes'][0]);st=sw@np.linalg.inv(M(n))@np.linalg.inv(sw);break
    for r in j['scenes'][j.get('scene',0)]['nodes']:walk(r,st)
    return j,out
def one(k):
    j,L=load(DIR+k+'.glb');rng=np.random.default_rng(1);Ps=[];Cs=[];Ns=[];tot=0
    ar=[]
    for (_,_,P,I,U,f,t) in L:a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]];ar.append(np.linalg.norm(np.cross(b-a,c-a),axis=1)/2)
    T=sum(a.sum() for a in ar)
    for (_,mt,P,I,U,f,t),A in zip(L,ar):
        n=int(500000*A.sum()/T)+len(I)//3+1;w=A/A.sum() if A.sum()>0 else None
        if w is None:continue
        i=rng.choice(len(I),n,p=w);r=rng.random((n,2));s=np.sqrt(r[:,:1]);B=np.hstack([1-s,s*(1-r[:,1:]),s*r[:,1:]]);tri=P[I[i]];Q=(tri*B[:,:,None]).sum(1);N=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-20
        g=np.clip(f[:3],0,1)**(1/2.2);C=np.tile(g*255,(n,1))
        if t is not None and U is not None:
            uv=(U[I[i]]*B[:,:,None]).sum(1)%1;C=t[(uv[:,1]*(t.shape[0]-1)).astype(int),(uv[:,0]*(t.shape[1]-1)).astype(int)][:,:3]*g
        if f[3]<.7 or mt.get('alphaMode')=='BLEND':C=C*.5+np.array([40,70,90])
        Ps.append(Q);Cs.append(C);Ns.append(N)
    P=np.vstack(Ps);C=np.vstack(Cs);N=np.vstack(Ns);lo,hi=P.min(0),P.max(0);S=hi-lo;im=Image.new('RGB',(1140,300),(90,110,130))
    for v,(a,b,d,sgn) in enumerate([(2,1,0,1),(0,2,1,1),(0,1,2,1)]):
        k2=min(360/S[a],280/S[b]);x=((P[:,a]-(lo[a]+hi[a])/2)*k2+190).astype(int);y=(150-(P[:,b]-(lo[b]+hi[b])/2)*k2*(1 if b==1 else -1)).astype(int);o=np.argsort(P[:,d]);sh=.45+.55*np.abs(N[:,d]);A=np.full((300,380,3),(90,110,130),'u1');A[y[o],x[o]]=np.clip(C*sh[:,None],0,255)[o];im.paste(Image.fromarray(A),(v*380,0))
    ImageDraw.Draw(im).text((6,4),f'{k}  x {S[0]:.2f} y {S[1]:.2f} z {S[2]:.2f}  tris {sum(len(l[3]) for l in L)}',fill=(255,255,0));return im
if __name__=='__main__':
    K=sys.argv[2].split(',')
    with ProcessPoolExecutor(4) as e:R=list(e.map(one,K))
    s=Image.new('RGB',(1140*2,300*((len(R)+1)//2)))
    for i,r in enumerate(R):s.paste(r,(i%2*1140,i//2*300))
    s.save(sys.argv[1])
