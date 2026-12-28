# Datos para la red: varía tono, duración, ecualización y cuela otros instrumentos (como deja la separación).
import sys,numpy as np; import gen; from kits import *; from kits import load as load0
from multiprocessing import Pool
from feat import mel,target
G=S+'karoryfer.black-and-green-guitars/Samples/'
TON=[p for p in g(G+'*/ord/*_mf_*')+g(S+'karoryfer.growlybass/sustain/*')+g(S+'karoryfer.pastabass/samples/linguine/*')]
def _ok(p):
    try: sf.info(p); return True
    except Exception: return False
TON=[p for p in TON if _ok(p)]; assert len(TON)>50
def shift(x,r): n=int(len(x)/r); return np.interp(np.arange(n)*r,np.arange(len(x)),x).astype(np.float32)
def one(a):
    kit,seed=a; rng=np.random.default_rng(seed); R={}
    def ld(p,mx=3.0):
        d=p.rsplit('/',2)[-2]; r=R.setdefault(d,rng.uniform(.84,1.2)); x=shift(load0(p),r); 
        dk=R.setdefault('d'+d,rng.uniform(0,3) if rng.random()<.5 else 0); return x*np.exp(-np.arange(len(x))/SR*dk)
    gen.load=ld; x,gt,bpm=gen.clip(kit,rng); gen.load=load0
    from scipy.signal import butter,sosfilt
    if rng.random()<.6: 
        f=sorted(rng.uniform(150,9000,2)); y=sosfilt(butter(1,f,'band',fs=SR,output='sos'),x); x=x+rng.uniform(-.7,1.2)*y
    if rng.random()<.3: x=sosfilt(butter(2,rng.uniform(7000,10500),fs=SR,output='sos'),x)
    if rng.random()<.6: # lo que se cuela
        z=np.zeros(len(x)+SR*4); q=60/bpm; t=0
        while t<len(x)/SR-1:
            for p in rng.choice(TON,rng.integers(1,4)): 
                s=load0(p)[:int(SR*q*2)]; a=int(t*SR); z[a:a+len(s)]+=s/np.abs(s).max()
            t+=q*float(rng.choice([.5,1,2]))
        z=z[:len(x)]; x=x+z/np.abs(z).max()*np.abs(x).max()*10**(rng.uniform(-38,-16)/20)
    return (x/np.abs(x).max()*.8).astype(np.float32),gt
def okf(p):
    try: return len(load0(p))>2000
    except Exception: return False
def job(a): x,g_=one(a); M=mel(x); return M,target(g_,len(M))
if __name__=='__main__':
    import time,pickle; t=time.time(); out,n,base=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); L=[(k,base+7919*j+i) for j,k in enumerate(sys.argv[4].split(',')) for i in range(n)]
    with Pool(2) as p: D=p.map(job,L,chunksize=8)
    pickle.dump(D,open(out,'wb')); print(len(D),sum(len(d[0]) for d in D)/50/60,'min',time.time()-t)
