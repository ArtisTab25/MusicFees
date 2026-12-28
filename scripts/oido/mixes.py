# Mezclas de batería con guitarras y bajo a volumen normal, estéreo 44.1 kHz, para pasarlas por el separador de la app.
import sys,json,numpy as np,os,gen; from gen2 import *; from scipy.signal import resample_poly
out,kits,n,base=sys.argv[1],sys.argv[2].split(','),int(sys.argv[3]),int(sys.argv[4]); os.makedirs(out,exist_ok=True)
for k in kits:
    for i in range(n):
        rng=np.random.default_rng(base+i*31+len(k)); x,gt,bpm=gen.clip(k,rng,15); q=60/bpm; z=np.zeros(len(x)+SR*4); t=0
        while t<len(x)/SR-1:
            for p in rng.choice(TON,rng.integers(1,5)): s=load0(p)[:int(SR*q*2)]; a=int(t*SR); z[a:a+len(s)]+=s/np.abs(s).max()*(.5+.5*rng.random())
            t+=q*float(rng.choice([.5,.5,1,2]))
        z=np.tanh(z[:len(x)]*rng.uniform(.5,2)); m=x/np.abs(x).max()+z/np.abs(z).max()*rng.uniform(.35,.9); y=resample_poly(m/np.abs(m).max()*.85,2,1).astype(np.float32); y.tofile(f'{out}/{k}-{i:02d}.mix'); json.dump(dict(gt=gt,bpm=bpm),open(f'{out}/{k}-{i:02d}.json','w'))
