import os; os.environ['TF_CPP_MIN_LOG_LEVEL']='3'
import tensorflow as tf,numpy as np,pickle,sys,time
L=tf.keras.layers
def net(C=48,out=7):
    i=L.Input((48,None,1)); x=i
    def cb(x,f,k,s,p='same'): x=L.Conv2D(f,k,strides=s,padding=p,use_bias=False)(x); return L.ReLU()(L.BatchNormalization(momentum=.98)(x))
    x=cb(x,12,(5,3),(2,1)); x=cb(x,20,(3,3),(2,1)); x=cb(x,28,(3,3),(2,1)); x=L.SpatialDropout2D(.08)(x); x=cb(x,C,(6,1),(1,1),'valid'); x=L.Reshape((-1,C))(x)
    for d in (1,2,4,8):
        y=L.Conv1D(C,5,padding='same',dilation_rate=d,use_bias=False)(x); y=L.ReLU()(L.BatchNormalization(momentum=.98)(y)); x=L.Add()([x,y]); x=L.Dropout(.12)(x)
    return tf.keras.Model(i,L.Conv1D(out,1,bias_initializer=tf.keras.initializers.Constant(-3))(x))
def pick(P,th):
    ev=[]
    for c in range(P.shape[1]):
        p=P[:,c]; q=np.pad(p,2); m=(p>=th[c])&(p>=q[1:-3])&(p>q[3:-1])&(p>=q[:-4])&(p>q[4:]); ev.append(np.flatnonzero(m))
    return ev
def score(D,PS,th):
    R=np.zeros((P7,3))
    for (M,Y),P in zip(D,PS):
        for c,e in enumerate(pick(P,th)):
            g=np.flatnonzero(Y[:,c]==1); u=set(); tp=0
            for t in g:
                k=[x for x in e if abs(x-t)<=2 and x not in u]
                if k: u.add(k[0]); tp+=1
            R[c]+=[tp,len(g),len(e)]
    return 200*R[:,0]/(R[:,1]+R[:,2]+1e-9)
P7=7
def prob(m,M): return tf.sigmoid(m(M.T[None,:,:,None],training=False))[0].numpy()
def tune(D,PS,n):
    th=np.zeros(n); bf=np.zeros(n)
    for t in np.arange(.15,.85,.05):
        s=score(D,PS,[t]*n); 
        for c in range(n):
            if s[c]>bf[c]: bf[c]=s[c]; th[c]=t
    return th,bf
if __name__=='__main__':
    out,mins=sys.argv[1],float(sys.argv[2]); D=[]
    for f in sys.argv[3].split(','): D+=pickle.load(open(f,'rb'))
    X2=pickle.load(open(sys.argv[5],'rb')) if len(sys.argv)>5 else []; xv=[d for i,d in enumerate(X2) if i%9==4]; X2=[d for i,d in enumerate(X2) if i%9!=4]
    rng=np.random.default_rng(0); dv=[d for i,d in enumerate(D) if i%28==0]; tr=[d for i,d in enumerate(D) if i%28]; te=pickle.load(open(sys.argv[4],'rb')) if len(sys.argv)>4 else None
    m=net(); (m.load_weights(sys.argv[6]+'.weights.h5') if len(sys.argv)>6 else None); N=384; T0=time.time(); step=0; tot=mins*60; opt=tf.keras.optimizers.Adam(2e-3)
    W=tf.constant([3,3,4,2.5,4,3.5,4],tf.float32)
    @tf.function(input_signature=[tf.TensorSpec((None,48,N,1)),tf.TensorSpec((None,N,7))])
    def st(x,y):
        with tf.GradientTape() as g:
            z=m(x,training=True); l=tf.nn.sigmoid_cross_entropy_with_logits(y,z); l=tf.reduce_mean(l*(1+W*y))
        opt.apply_gradients(zip(g.gradient(l,m.trainable_variables),m.trainable_variables)); return l
    ls=[]
    while time.time()-T0<tot:
        X=np.zeros((24,48,N,1),np.float32); Y=np.zeros((24,N,7),np.float32)
        for b in range(24):
            M,y=X2[rng.integers(len(X2))] if X2 and rng.random()<.5 else tr[rng.integers(len(tr))]; a=rng.integers(0,max(1,len(M)-N)); s=M[a:a+N].T.copy(); y=y[a:a+N]
            s+=np.interp(np.arange(48),np.linspace(0,47,5),rng.normal(0,.05,5))[:,None]+rng.normal(0,.03)
            if rng.random()<.4: s+=rng.normal(0,rng.uniform(0,.05),s.shape)
            if rng.random()<.3: k=rng.integers(0,44); s[k:k+rng.integers(1,6)]=s.mean()
            X[b,:,:s.shape[1],0]=s; Y[b,:len(y)]=y
        opt.learning_rate.assign(2e-3*(.5+.5*np.cos(np.pi*min(1,(time.time()-T0)/tot)))+1e-5); ls.append(float(st(X,Y))); step+=1
        if step%300==0: print(step,round(time.time()-T0),np.mean(ls[-300:]).round(4),flush=True)
    m.save_weights(out+'.weights.h5'); dv=(dv[::3] if xv else dv)+xv; P=[prob(m,d[0]) for d in dv]; th,bf=tune(dv,P,7); print('umbrales',th.round(2),'dev',bf.round()); np.save(out+'.th.npy',th)
    if te: print('PRUEBA kick snare tom hhc hho ride crash',score(te,[prob(m,d[0]) for d in te],th).round())
