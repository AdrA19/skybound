# Raw downloads -> game frame: nose at +z, wheels on y 0, metres. One mesh per paint
import sys,json,struct,io,re,numpy as np
import obview
from PIL import Image,ImageDraw
def yaw(a):
    c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
D2=np.pi/180
KEEP=lambda *w:(lambda n,m:any(m.startswith(x) for x in w))
C={ # source, nose now points to, span in metres, which paints stay
 'prop':dict(src='c172b',nose='-x',span=11.0),
 'sport':dict(src='sf260',nose='-x',span=8.35,keep=lambda m:m=='DefaultWhite' or m.startswith('transparentExt') or 'inter' in m or 'Seat' in m or 'panel' in m),
 'twin':dict(src='c421',nose='-x',span=12.53,keep=lambda m:m=='DefaultWhite' or m.startswith('transparentExt') or 'inter' in m or 'seat' in m or 'panel' in m),
 'sr22':dict(src='sr22',nose='-x',span=11.68,keep=lambda m:m=='DefaultWhite' or m.startswith('transparentExt') or 'inter' in m or 'textu' in m or 'panel' in m),
 'caravan':dict(src='caravan',nose='-x',span=15.88,keep=lambda m:m=='DefaultWhite' or m=='transparent' or 'inter' in m or 'textu' in m or 'panel' in m),
 'pc12':dict(src='pc12m',nose='pca',span=16.23),
 'extra':dict(src='extra',nose='+z',span=7.5,sit=True,pose='EXTRA330SC',keep=lambda m:m!='Pilote',paint={'Fuselage':'#ECEBE6','Peinture':'#ECEBE6','Capot':'#C2402F','Aile':'#ECEBE6','Aile_Plactic':'#C2402F','Plastic_Rouge':'#C2402F','Plastic_Bleu':'#2C4A6B','Metal':'#9EA3A6','Roue':'#1C1D1E','Siege':'#2A2C2E','Poulis':'#9EA3A6','Helice':'#1C1D1E','Cache':'#1C1D1E'}),
 'b747':dict(src='b747m',nose='-x',span=59.6),
 'crj':dict(src='erj',nose='-x',span=20.04,pitch=1.18,keep=lambda m:m in('DefaultWhite','Transparent') or 'inter' in m,cut=[((1.12,-1,8.5),(4,2.9,11))],mirror=((-1.5,1.0,8.9),(-.1,3.8,10.6))),
 'atr72':dict(src='atrb',nose='+x',span=27.05),
 'g650':dict(src='g600',nose='-z',span=28.5,lift=1.25,gear=[(0,11.1,.27,.2,1.9),(-2.15,-1.6,.44,.3,1.8),(2.15,-1.6,.44,.3,1.8)]),
}
def side(P,px,draw):
    z0,z1,y0,y1=P[:,2].min(),P[:,2].max(),P[:,1].min(),P[:,1].max();W,H=2048,int(px*(y1-y0));kx,ky=W/(z1-z0),H/(y1-y0)
    im=Image.new('RGBA',(W*2,H*2),(236,235,230,255));g=ImageDraw.Draw(im);X=lambda z:(z-z0)*kx*2;Y=lambda y:(y1-y)*ky*2
    draw(g,lambda a,b,c,d,col,r=0:g.rounded_rectangle([X(a),Y(d),X(b),Y(c)],r,fill=col),X,Y);im=im.resize((W,H),Image.LANCZOS)
    U=np.stack([(P[:,2]-z0)/(z1-z0)*.998+.001,(y1-P[:,1])/(y1-y0)*.996+.002],1);return U,np.asarray(im)
def fix_b747(name,P,I,U,t,mt):
    if name!='Object03-FACES_0':return P,U,t,mt
    def d(g,box,X,Y):
        box(-40,40,0,5.1,(196,200,203,255));box(-40,40,6.15,7.35,(24,78,150,255));dark=(24,30,36,255)
        z=28.6
        while z>-25:
            if not any(abs(z-q)<.7 for q in(27.2,15.5,2.5,-9,-23)):box(z-.14,z+.14,6.62,7.05,dark,5)
            z-=.62
        for q in(27.2,15.5,2.5,-9,-23):box(q-.55,q+.55,5.3,7.6,(120,130,138,255),8);box(q-.5,q+.5,5.35,7.55,(232,232,228,255),8)
        for q in np.arange(19,27.4,.62):box(q-.14,q+.14,8.75,9.15,dark,5)
        g.polygon([(X(29.1),Y(8.95)),(X(29.1),Y(9.62)),(X(30.4),Y(9.55)),(X(31.4),Y(8.95))],fill=dark);[g.line([X(q),Y(9.7),X(q+.12),Y(8.9)],fill=(236,235,230,255),width=5) for q in(29.75,30.4)]
    U,t=side(P,72,d);mt['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1];return P,U,t,mt
def fix_g650(name,P,I,U,t,mt):
    f=mt['pbrMetallicRoughness']['baseColorFactor'];f[:]=[.85,.84,.8,1]
    if name in('tyre','strut'):mt['pbrMetallicRoughness']['baseColorFactor']=[.02,.02,.022,1] if name=='tyre' else [.5,.52,.54,1];return P,U,None,mt
    if name=='window':f[:]=[.012,.016,.02,1]
    if name=='turbine1':                                  # the discs in the engines are dark, the pods white
        a=t[:,:,:3].astype(int);disc=(a[:,:,0]>a[:,:,2]+6);q=np.empty_like(t);q[:]=(236,235,230,255);q[disc]=(22,25,28,255);f[:]=[1,1,1,1];return P,U,q,mt
    if name!='mainbody':return P,U,None,mt
    lift=P[:,1].min()
    def d(g,box,X,Y):
        o=lift;box(-20,20,o,o+.75,(31,42,51,255));box(-20,20,o+.82,o+.92,(185,133,52,255));g.polygon([(X(11.25),Y(o+2.05)),(X(11.35),Y(o+2.6)),(X(12.1),Y(o+2.68)),(X(12.95),Y(o+2.05))],fill=(18,24,30,255));g.line([X(12),Y(o+2.75),X(12.15),Y(o+2)],fill=(236,235,230,255),width=6)
        g.polygon([(X(-14.6),Y(o+6.4)),(X(-10.5),Y(o+6.4)),(X(-8.6),Y(o+3.9)),(X(-10.2),Y(o+3.9)),(X(-12.6),Y(o+5.9)),(X(-14.6),Y(o+5.9))],fill=(31,42,51,255))
    U,t=side(P,120,d);f[:]=[1,1,1,1];return P,U,t,mt
def wheel(x,z,r,w,n=20):
    ring=[(-w/2,r*.62),(-w/2,r*.9),(-w*.3,r),(w*.3,r),(w/2,r*.9),(w/2,r*.62)];P=[(x-w/2,r,z),(x+w/2,r,z)];I=[]
    for a in range(n):
        c,s=np.cos(a/n*2*np.pi),np.sin(a/n*2*np.pi);P+=[(x+dx,r+q*s,z+q*c) for dx,q in ring]
    for a in range(n):
        b=(a+1)%n;A,B=2+a*6,2+b*6
        for q in range(5):I+=[(A+q,A+q+1,B+q),(B+q,A+q+1,B+q+1)]
        I+=[(0,A,B),(1,B+5,A+5)]
    return np.array(P,float),np.array(I)
def rod(a,b,r,n=10):
    a,b=np.array(a,float),np.array(b,float);d=b-a;d/=np.linalg.norm(d);u=np.cross(d,[0,0,1.]);u/=np.linalg.norm(u);v=np.cross(d,u);P=[];I=[]
    for q in(a,b):P+=[q+r*(np.cos(t)*u+np.sin(t)*v) for t in np.arange(n)/n*2*np.pi]
    for i in range(n):k=(i+1)%n;I+=[(i,i+n,k),(k,i+n,k+n)]
    P+=[a,b];I+=[(2*n,k,(k+1)%n) for k in range(n)]+[(2*n+1,n+(k+1)%n,n+k) for k in range(n)];return np.array(P),np.array(I)
def run(k):
    c=C[k]; j,L=obview.load('obja/glb/'+c['src']+'.glb',c.get('pose')); keep=c.get('keep')
    if keep:L=[l for l in L if keep(l[1].get('name',''))]
    A=np.vstack([l[2] for l in L])
    if c['nose']=='pca':
        q=j['nodes'][0]['matrix'];R0=np.array(q).reshape(4,4).T[:3,:3];ang=0
        # turn until left and right match best
        best=None
        for a in np.arange(0,180,0.5):
            B=A@yaw(a*D2).T;w=np.ptp(B[:,0]);
            if best is None or w>best[0]:best=(w,a)
        cand=[]
        for a in np.arange(best[1]-30,best[1]+30,0.5):
            B=A@yaw(a*D2).T;h=np.histogram2d(B[:,0]-np.median(B[:,0]),B[:,2],bins=[np.linspace(-9,9,73),60])[0];cand.append((np.abs(h-h[::-1]).sum(),a))
        a=min(cand)[1];R=yaw(a*D2);B=A@R.T
        # the nose is the end nearer to the wing tips
        zt=B[np.argmax(B[:,0]),2];
        if zt<(B[:,2].min()+B[:,2].max())/2:R=yaw(np.pi)@R
    else:R=yaw({'-x':90,'+x':-90,'+z':0,'-z':180}[c['nose']]*D2)
    A=A@R.T;s=c['span']/np.ptp(A[:,0]);A*=s;off=np.array([-(A[:,0].min()+A[:,0].max())/2,-A[:,1].min(),-(A[:,2].min()+A[:,2].max())/2])
    print(k,'scale %.4f'%s,'size',np.round(np.ptp(A,0),2),'paints',len({l[1].get('name','') for l in L}),'tris',sum(len(l[3]) for l in L))
    if c.get('sit'):                                       # a tail dragger stands on its tail wheel
        from math import atan2
        B=A-A.min(0);zz=A[:,2];front=A[zz>0][:,1].min();r=A[zz<np.percentile(zz,1)+.6];i=np.argmin(r[:,1]);f0=A[zz>0][np.argmin(A[zz>0][:,1])];a=atan2(r[i,1]-f0[1],f0[2]-r[i,2]);X=np.array([[1,0,0],[0,np.cos(a),np.sin(a)],[0,-np.sin(a),np.cos(a)]]);R=X@R;A=A@X.T;off=np.array([-(A[:,0].min()+A[:,0].max())/2,-A[:,1].min(),-(A[:,2].min()+A[:,2].max())/2]);print('  sits',round(a*57.3,1))
    if 'pitch' in c:
        a=c['pitch']*D2;X=np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]]);R=X@R;A=A@X.T;off=np.array([-(A[:,0].min()+A[:,0].max())/2,-A[:,1].min(),-(A[:,2].min()+A[:,2].max())/2])
    if 'lift' in c:off[1]+=c['lift']
    if 'cut' in c:
        L2=[]
        for n,m,P,I,U,f,t in L:
            T=(P@R.T*s+off)[I];gone=np.zeros(len(I),bool)
            for lo,hi in c['cut']:gone|=((T>np.array(lo))&(T<np.array(hi))).all((1,2))
            L2.append((n,m,P,I[~gone],U,f,t))
        L=L2
    if 'mirror' in c:                                     # an open door: the skin of the other side closes the hole
        lo,hi=map(np.array,c['mirror']);add=[]
        for i,(n,m,P,I,U,f,t) in enumerate(L):
            Q=P@R.T*s+off;T=Q[I].mean(1);h=((T>lo)&(T<hi)).all(1);g=((T*[-1,1,1]>[-3,.1,9.1])&(T*[-1,1,1]<[-.5,3.1,10.3])).all(1);L[i]=(n,m,P,I[~g],U,f,t)
            if h.any() and m.get('name')=='DefaultWhite':G=Q*np.array([-.997,1,1])-[0,.003,0];add.append((n,m,(G-off)/s@R,I[h][:,::-1],U,f,t))
        L=L+add
    byname={}
    for n,m,P,I,U,f,t in L:byname.setdefault(id(m),(m,f,t,[]))[3].append((P@R.T*s+off,I,U))
    out={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[]}],'materials':[],'textures':[],'images':[],'accessors':[],'bufferViews':[],'buffers':[]};blob=bytearray();pics={}
    def view(b):
        while len(blob)%4:blob.append(0)
        o=len(blob);blob.extend(b);out['bufferViews'].append({'buffer':0,'byteOffset':o,'byteLength':len(b)});return len(out['bufferViews'])-1
    def acc(a,ct,ty,**x):
        out['accessors'].append(dict(bufferView=view(a.tobytes()),componentType=ct,type=ty,count=len(a),**x));return len(out['accessors'])-1
    if 'gear' in c:
        W=[];S=[]
        for x,z,r,w,top in c['gear']:
            for q in(-1,1):W.append((*wheel(x+q*(w*.5+.07),z,r,w),None))
            S.append((*rod((x-w-.05,r,z),(x+w+.05,r,z),r*.18),None));S.append((*rod((x,r,z),(x,top,z+.05),r*.24),None))
        byname['w']=({'name':'tyre'},[.02,.02,.022,1],None,W);byname['s']=({'name':'strut'},[.5,.52,.54,1],None,S)
    for m,f,t,l in byname.values():
        P=np.vstack([p for p,_,_ in l]).astype('<f4');o=0;I=[]
        for p,i,_ in l:I.append(i+o);o+=len(p)
        I=np.vstack(I).reshape(-1).astype('<u4');U=np.vstack([u if u is not None else np.zeros((len(p),2)) for p,_,u in l]).astype('<f4')
        T=P[I.reshape(-1,3)];fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);N=np.zeros_like(P)
        for q in range(3):np.add.at(N,I.reshape(-1,3)[:,q],fn)
        N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
        name=m.get('name','');f=[float(x) for x in f];hexc=c.get('paint',{}).get(name)
        if hexc:f=[(int(hexc[i:i+2],16)/255)**2.2 for i in(1,3,5)]+[f[3]];t=None
        mt={'name':name,'pbrMetallicRoughness':{'baseColorFactor':f}}
        if m.get('alphaMode')=='BLEND' or f[3]<.9 or name=='Vitre':mt['alphaMode']='BLEND';P=(P-N*.004).astype('<f4')          # apart from its frame, or both count as one piece
        if name=='Vitre':q0=(P.min(0)+P.max(0))/2;P=((P-q0)*.982+q0).astype('<f4')
        hook=globals().get('fix_'+k)
        if hook:P,U,t,mt=hook(name,P,I,U,t,mt)
        if t is not None:
            if id(t) not in pics:
                b=io.BytesIO();Image.fromarray(t).save(b,'PNG');out['images'].append({'bufferView':view(b.getvalue()),'mimeType':'image/png'});out['textures'].append({'source':len(out['images'])-1});pics[id(t)]=len(out['textures'])-1
            mt['pbrMetallicRoughness']['baseColorTexture']={'index':pics[id(t)]}
        out['materials'].append(mt)
        out['meshes'][0]['primitives'].append({'attributes':{'POSITION':acc(P.astype('<f4'),5126,'VEC3',min=[float(x) for x in P.min(0)],max=[float(x) for x in P.max(0)]),'NORMAL':acc(N.astype('<f4'),5126,'VEC3'),'TEXCOORD_0':acc(U.astype('<f4'),5126,'VEC2')},'indices':acc(I,5125,'SCALAR'),'material':len(out['materials'])-1})
    while len(blob)%4:blob.append(0)
    out['buffers']=[{'byteLength':len(blob)}]
    for q in('textures','images'):
        if not out[q]:del out[q]
    h=json.dumps(out).encode();h+=b' '*(-len(h)%4);open('glb3/'+k+'.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(h)+len(blob))+struct.pack('<I4s',len(h),b'JSON')+h+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
if __name__=='__main__':
    for k in sys.argv[1].split(','):run(k)
