# Entrena el lector de acordes a mano (TensorFlow). Salida: w/letra.weights.h5
import os; os.environ['TF_CPP_MIN_LOG_LEVEL']='3'
import tensorflow as tf,numpy as np,cv2,sys,time,random
from comun import *
L=tf.keras.layers; NC=len(V)+1
def red():
    i=L.Input((TH_,None,1)); x=i
    def cb(x,f,k,s,p='same'): x=L.Conv2D(f,k,strides=s,padding=p,use_bias=False)(x); return L.ReLU()(L.BatchNormalization(momentum=.98)(x))
    x=cb(x,16,(5,5),(2,2)); x=cb(x,32,(3,3),(2,1)); x=cb(x,48,(3,3),(2,2)); x=cb(x,64,(3,3),(2,1)); x=L.SpatialDropout2D(.05)(x)
    x=cb(x,96,(3,3),(1,1),'valid') if False else cb(L.ZeroPadding2D((0,1))(x),96,(3,3),(1,1),'valid')   # alto 3 → 1
    x=L.Reshape((-1,96))(x)
    for d in (1,2):
        y=L.Conv1D(96,5,padding='same',dilation_rate=d,use_bias=False)(x); y=L.ReLU()(L.BatchNormalization(momentum=.98)(y)); x=L.Add()([x,y]); x=L.Dropout(.1)(x)
    x=L.Conv1D(NC,1)(x); return tf.keras.Model(i,x)
TH_=48
def fit(im):
    if im.shape[1]>=W: return im[:,:W]
    return np.pad(im,((0,0),(0,W-im.shape[1])),constant_values=255)
def aug(im,real):
    h,w=im.shape; r=random
    if real:
        s=r.uniform(.8,1.25); sx=s*r.uniform(.88,1.14); sh=r.uniform(-.22,.22); M=np.float32([[sx,sh,-sh*24+(r.uniform(-8,8))],[r.uniform(-.004,.004),s,24-24*s+r.uniform(-4,5)]]); im=cv2.warpAffine(im,M,(W,h),borderValue=255,flags=cv2.INTER_LINEAR)
        if r.random()<.35: im=(cv2.erode if r.random()<.6 else cv2.dilate)(im,np.ones((2,2),np.uint8))
        if r.random()<.5: # ondulación
            g=cv2.resize(np.random.normal(0,1.6,(3,24)).astype(np.float32),(W,h),interpolation=cv2.INTER_CUBIC); g2=cv2.resize(np.random.normal(0,1.2,(3,24)).astype(np.float32),(W,h),interpolation=cv2.INTER_CUBIC); yy,xx=np.mgrid[0:h,0:W].astype(np.float32); im=cv2.remap(im,xx+g,yy+g2,cv2.INTER_LINEAR,borderValue=255)
    f=im.astype(np.float32)
    if r.random()<.6: f=cv2.GaussianBlur(f,(3,3),r.uniform(.3,1))
    f=255-(255-f)*r.uniform(.6,1.25); 
    if r.random()<.6: f+=np.random.normal(0,r.uniform(1,12),f.shape)
    if r.random()<.4: f-=cv2.resize(np.abs(np.random.normal(0,r.uniform(3,18),(4,40))).astype(np.float32),(W,h))
    return np.clip(f,0,255)
def carga(real,sint=(1,2)):
    X=[np.load(f'w/sx{k}.npy') for k in sint]; Y=[enc(l) for k in sint for l in open(f'w/sy{k}.txt').read().split('\n')]; X=np.concatenate(X); return X,Y
def lote(XS,YS,real,vac,n,pr):
    A=np.zeros((n,48,W,1),np.float32); T=[]
    for i in range(n):
        q=random.random()
        if real and q<pr: im,s=random.choice(real)[1:]; A[i,:,:,0]=aug(fit(im),True); T.append(enc(s))
        elif vac and q<pr+.02: k,im,s=random.choice(vac); A[i,:,:,0]=aug(fit(im),True); T.append([])
        else: j=random.randrange(len(YS)); A[i,:,:,0]=aug(XS[j],random.random()<.5); T.append(YS[j])
    m=max(1,max(map(len,T))); D=np.zeros((n,m),np.int32); 
    for i,t in enumerate(T): D[i,:len(t)]=t
    return (255-A)/255,D,np.array([len(t) for t in T],np.int32)
def lee(m,rows):
    out=[]
    for k,im,s in rows:
        g=im.astype(np.float32); w=(im.shape[1]+3)//4*4; g=np.pad(g,((0,0),(0,w-im.shape[1])),constant_values=255); z=m((255-g[None,:,:,None])/255,training=False).numpy()[0]; a=z.argmax(1); q=[int(c) for i,c in enumerate(a) if c and (i==0 or a[i-1]!=c)]; out.append((k,s,dec(q)))
    return out
def solo(s): return [t for t in s.split() if t[0] in 'ABCDEFG%']
def dist(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        d=p[0];p[0]=i
        for j,y in enumerate(b,1): d,p[j]=p[j],min(p[j]+1,p[j-1]+1,d+(x!=y))
    return p[-1]
def mide(m,rows,ver=False):
    e=n=pf=0
    for k,s,r in lee(m,rows):
        a,b=solo(s),solo(r); d=dist(a,b); e+=d;n+=len(a);pf+=d==0
        if ver and d: print('  ',k,'|',s,'→',r)
    return f'{100-100*e/max(1,n):.1f}% ({n-e}/{n}) renglones perfectos {pf}/{len(rows)}'
def entrena(real,vac,pasos,pr,nom,ev,m=None,lr=2e-3,B=24):
    XS,YS=carga(None); m=m or red(); t0=time.time(); sch=tf.keras.optimizers.schedules.CosineDecay(1e-4,pasos,alpha=.02,warmup_target=lr,warmup_steps=200); op=tf.keras.optimizers.AdamW(sch,weight_decay=2e-3,clipnorm=5)
    @tf.function(input_signature=[tf.TensorSpec((None,48,W,1),tf.float32),tf.TensorSpec((None,None),tf.int32),tf.TensorSpec((None,),tf.int32)])
    def paso(x,y,l):
        with tf.GradientTape() as g:
            z=m(x,training=True); p=tf.reduce_mean(tf.nn.ctc_loss(y,z,l,tf.fill([tf.shape(x)[0]],tf.shape(z)[1]),logits_time_major=False,blank_index=0)/tf.cast(l+2,tf.float32))
        op.apply_gradients(zip(g.gradient(p,m.trainable_variables),m.trainable_variables)); return p
    from concurrent.futures import ThreadPoolExecutor
    ex=ThreadPoolExecutor(1); f=ex.submit(lote,XS,YS,real,vac,B,pr); s=0
    for i in range(1,pasos+1):
        x,y,l=f.result(); f=ex.submit(lote,XS,YS,real,vac,B,pr); p=float(paso(x,y,l)); s=.98*s+.02*p if i>1 else p
        if i%500==0 or i==pasos: print(nom,i,f'{s:.3f}',f'{time.time()-t0:.0f}s',*[f'{a}: {mide(m,r)}' for a,r in ev.items()],flush=True); m.save_weights(f'w/{nom}.weights.h5')
    return m
if __name__=='__main__': # python3 red.py <pasos> <lista de renglones reales> [pesos de partida]
    R=cargar(sys.argv[2]); m=red()
    if len(sys.argv)>3: m.load_weights(sys.argv[3])
    entrena(R,None,int(sys.argv[1]),.6 if len(sys.argv)>3 else .3,'letra',{'reales':R},m)
