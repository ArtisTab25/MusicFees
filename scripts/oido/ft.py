import sys; from net import *; from feat import *; from evr import R,red,tab
out,ini,mins,pr=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]); full=len(sys.argv)>5
S1=pickle.load(open('tr.pkl','rb')); S2=pickle.load(open('st.pkl','rb'))+(pickle.load(open('va.pkl','rb')) if full else [])
A=[r for b,r in R.items() if r['q']>=.6 and (full or not r['test'])]; DN=('Ritz','Renegades','R U Mine','Runaway','1979','Freedom'); dev=[r for b,r in R.items() if any(k in b for k in DN) and not r['test']]; RT=[r for r in A if full or not any(r is d for d in dev)]; print(len(RT),len(dev)); rng=np.random.default_rng(1)
m=net(); (m.load_weights(ini+'.weights.h5') if ini!='-' else 0); N=384; opt=tf.keras.optimizers.Adam(1e-3); W=tf.constant([3,3,4,2.5,4,3.5,4],tf.float32); T0=time.time(); step=0; ls=[]
@tf.function(input_signature=[tf.TensorSpec((None,48,N,1)),tf.TensorSpec((None,N,7))])
def st(x,y):
    with tf.GradientTape() as g: z=m(x,training=True); y2=y*.95+.005; l=tf.reduce_mean(tf.nn.sigmoid_cross_entropy_with_logits(y2,z)*(1+W*y))
    opt.apply_gradients(zip(g.gradient(l,m.trainable_variables),m.trainable_variables)); return l
while time.time()-T0<mins*60:
    X=np.zeros((24,48,N,1),np.float32); Y=np.zeros((24,N,7),np.float32)
    for b in range(24):
        u=rng.random()
        if u<pr: r=RT[rng.integers(len(RT))]; M,y=r['M'],r['Y']
        else: M,y=S2[rng.integers(len(S2))] if u<pr+.2 else S1[rng.integers(len(S1))]
        a=rng.integers(0,max(1,len(M)-N)); s=M[a:a+N].T.copy(); y=y[a:a+N].copy()
        if rng.random()<.35: M2,y2=S1[rng.integers(len(S1))] if u>=pr else (lambda r:(r['M'],r['Y']))(RT[rng.integers(len(RT))]); a=rng.integers(0,max(1,len(M2)-N)); s2=M2[a:a+N].T; k=min(s.shape[1],s2.shape[1]); s=s[:,:k]; s=np.maximum(s,s2[:,:k]-rng.uniform(0,.12)); y=np.maximum(y[:k],y2[a:a+N][:k]*(1))
        s+=np.interp(np.arange(48),np.linspace(0,47,5),rng.normal(0,.05,5))[:,None]+rng.normal(0,.03)
        if rng.random()<.4: s+=rng.normal(0,rng.uniform(0,.05),s.shape)
        if rng.random()<.3: k=rng.integers(0,44); s[k:k+rng.integers(1,6)]=s.mean()
        X[b,:,:s.shape[1],0]=s; Y[b,:len(y)]=y
    f=(time.time()-T0)/(mins*60); opt.learning_rate.assign(1.5e-3*(.5+.5*np.cos(np.pi*min(1,f)))+1e-5); ls.append(float(st(X,Y))); step+=1
m.save_weights(out+'.weights.h5'); P=[prob(m,r['M']) for r in dev]; th=np.zeros(7); bf=np.zeros(7)
for t in np.arange(.1,.85,.05):
    s=score([(r['M'],r['Y']) for r in dev],P,[t]*7)
    for c in range(7):
        if s[c]>bf[c]: bf[c]=s[c]; th[c]=t
np.save(out+'.th.npy',th); print(step,np.mean(ls[-200:]).round(4),'th',th.round(2),'dev',bf.round())
