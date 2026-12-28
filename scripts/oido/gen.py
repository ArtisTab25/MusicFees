import sys,json,numpy as np,os; from kits import *; from scipy.signal import butter,sosfilt,fftconvolve
GM=dict(kick=36,snare=38,tomh=48,toml=43,hc=42,ho=46,ride=51,crash=49); LV=dict(kick=.8,snare=.75,tomh=.65,toml=.7,hc=.2,ho=.25,ride=.22,crash=.42)
def clip(kit,rng,dur=20):
    K=KITS[kit]; bpm=rng.uniform(84,168); q=60/bpm; bars=int(dur/(4*q)); ev=[]; pick=lambda p:[load(x) for x in rng.choice(K[p],min(6,len(K[p])),replace=False)]
    bank={p:pick(p) for p in K if K[p]}
    lane=[rng.choice(['h8','h16','hq','r8','rq','rsw','ho8','hmix'],p=[.2,.1,.05,.2,.08,.15,.07,.15]) for _ in range(2)]
    kp=sorted({0,8,*rng.choice(16,rng.integers(0,4),replace=False)}); 
    for b in range(bars):
        L=lane[0] if b<bars/2 else lane[1]; fill=b%4==3 and rng.random()<.6 and 'tomh' in bank
        t=lambda s:(b*16+s)*q/4
        if b%4==0 and rng.random()<.7: ev.append((t(0),'crash',1))
        for s in kp: 
            if not(fill and s>=8): ev.append((t(s),'kick',.9))
        for s in (4,12):
            if not(fill and s==12): ev.append((t(s),'snare',.95))
        if rng.random()<.3: ev.append((t(int(rng.choice([7,9,15]))),'snare',.3))
        st={'h8':(2,'hc'),'h16':(1,'hc'),'hq':(4,'hc'),'r8':(2,'ride'),'rq':(4,'ride'),'ho8':(2,'ho'),'hmix':(2,'hc')}
        if L=='rsw': H=[(0,'ride'),(4,'ride'),(4+8/3,'ride'),(8,'ride'),(12,'ride'),(12+8/3,'ride')]
        else: n,p=st[L]; H=[(s,p) for s in range(0,16,n)]
        if L=='hmix': H=[(s,'ho' if s in (6,14) and rng.random()<.8 else p) for s,p in H]
        for s,p in H:
            if fill and s>=8: continue
            if any(abs(e[0]-t(s))<.01 and e[1]=='crash' for e in ev): continue
            ev.append((t(s),p,(1 if s%4==0 else .7)))
        if fill:
            for s in range(8,16,2 if rng.random()<.5 else 1): ev.append((t(s),'tomh' if s<12 else 'toml',.9))
    x=np.zeros(int(SR*(bars*4*q+3)),np.float32); gt=[]; lastopen=None; cg=rng.uniform(.6,1.6)
    ev.sort()
    for i,(t,p,v) in enumerate(ev):
        t=max(0,t+.05+rng.normal(0,.005)); s=bank[p][rng.integers(len(bank[p]))]; s=s/np.abs(s).max()*LV[p]*(cg if p in('hc','ho','ride','crash') else 1)*v*rng.uniform(.75,1.15); 
        if p=='ho': # se cierra con el siguiente hi-hat
            nx=[e[0] for e in ev[i+1:] if e[1] in('hc','ho')]; 
            if nx: n=int((nx[0]+.05-t)*SR); s=s[:max(n,300)].copy(); m=min(300,len(s)); s[-m:]*=np.linspace(1,0,m)
        a=int(t*SR); s=s[:len(x)-a]; x[a:a+len(s)]+=s; gt.append([t,GM[p]])
    ir=np.random.default_rng(1).normal(size=int(SR*.35))*np.exp(-np.arange(int(SR*.35))/SR/rng.uniform(.04,.12)); x=x+rng.uniform(0,.05)*fftconvolve(x,ir.astype(np.float32))[:len(x)]
    lo=sosfilt(butter(1,rng.uniform(2000,5000),'high',fs=SR,output='sos'),x); x=x+rng.uniform(-.4,.6)*lo; x=np.tanh(x*rng.uniform(.8,1.8)); x+=rng.normal(size=len(x))*10**(rng.uniform(-75,-52)/20); return (x/np.abs(x).max()*.8).astype(np.float32),gt,bpm
if __name__=='__main__':
    out,n=sys.argv[1],int(sys.argv[2]); os.makedirs(out,exist_ok=True)
    for ki,k in enumerate(KITS):
        for i in range(n):
            x,gt,bpm=clip(k,np.random.default_rng(1000*ki+i)); x.tofile(f'{out}/{k}-{i:02d}.f32'); json.dump(dict(gt=gt,bpm=bpm),open(f'{out}/{k}-{i:02d}.json','w'))
