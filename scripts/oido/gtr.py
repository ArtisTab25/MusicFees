import sys,json,re,os,numpy as np; from kits import *; from scipy.signal import stft as ST, istft, butter,sosfilt,fftconvolve
E_=S+'karoryfer.emilyguitar/'; Y=S+'karoryfer.shinyguitar/Samples/'; B=S+'karoryfer.black-and-green-guitars/Samples/'
def ok(l):
    r=[]
    for p in l:
        try: sf.info(p); r.append(p)
        except Exception: pass
    return r
NN={'c':0,'db':1,'d':2,'eb':3,'e':4,'f':5,'gb':6,'g':7,'ab':8,'a':9,'bb':10,'b':11}
def pit(p):
    m=re.search(r'(?:^|_)([a-g]b?)(\d)(?=_)',os.path.basename(p)); return NN[m[1]]+12*(int(m[2])+1) if m else None
def notes(l): return [(p,pit(p)) for p in ok(l) if pit(p)]
GT={'shiny':(notes([p for p in g(Y+'electric/*') if 'release' not in p and 'mute' not in p and 'perc' not in p]),ok(g(Y+'electric/mute*'))),
 'shinyA':(notes([p for p in g(Y+'acoustic/*') if 'release' not in p and 'mute' not in p and 'perc' not in p]),ok(g(Y+'acoustic/mute*'))),
 'emily':(notes(g(E_+'notes/*')),ok(g(E_+'noises/mute*'))),
 'green':(notes(g(B+'green/ord/*')),ok(g(E_+'noises/mute*'))),'black':(notes(g(B+'black/ord/*')),ok(g(Y+'electric/mute*')))}
def pm(x,rng):
    f,t,Z=ST(x,SR,nperseg=512,noverlap=384); d=rng.uniform(9,24)*(1+f/rng.uniform(500,1500))**rng.uniform(.4,.9); on=np.maximum(0,t-t[np.abs(Z).sum(0).argmax()]); Z=Z*np.exp(-np.minimum(d,90)[:,None]*on[None]); return istft(Z,SR,nperseg=512,noverlap=384)[1].astype(np.float32)
def clip(k,seed,n=26):
    rng=np.random.default_rng(seed); N,D=GT[k]; q=60/rng.uniform(80,160); x=np.zeros(int(SR*(n*q+3)),np.float32); ev=[]; t=.1; mode=rng.choice(['n','m','x'],p=[.45,.35,.2]); dr=rng.uniform(.5,6) if rng.random()<.35 else 0
    lo=min(p for _,p in N); i=0
    while t<n*q*.9:
        if rng.random()<.3: mode=rng.choice(['n','m','x'],p=[.45,.35,.2])
        st=q*rng.choice([.25,.5,1],p=[.25,.55,.2]); c=int(rng.choice([1,2,3,4],p=[.55,.2,.15,.1])); a=int(t*SR)
        if mode=='x': s=load(str(rng.choice(D)))/1; s=s/np.abs(s).max()*rng.uniform(.25,.7); ev.append([t,'x',[]])
        else:
            root=lo+rng.integers(0,20); ps=[root+o for o in (0,7,12,16)[:c]]; s=np.zeros(SR*4,np.float32); got=[]
            for j,p in enumerate(ps):
                cand=[z for z in N if abs(z[1]-p)<=1]; 
                if not cand: continue
                z=cand[rng.integers(len(cand))]; y=load(z[0],3.); y=np.interp(np.arange(0,len(y),2**((p-z[1])/12)),np.arange(len(y)),y); y=y/np.abs(y).max(); o=int(j*rng.uniform(0,.008)*SR); s[o:o+len(y)]+=y[:len(s)-o]; got.append(int(p))
            s=s/np.abs(s).max()*rng.uniform(.5,1); 
            if mode=='m': s=pm(s,rng)
            L=int(st*SR*(rng.uniform(.4,.9) if rng.random()<.35 else 1)); s=s[:max(L,1200)].copy(); m=min(500,len(s)); s[-m:]*=np.linspace(1,0,m); ev.append([t,mode,got])
        s=s[:len(x)-a]; x[a:a+len(s)]+=s; t+=st
    if dr: x=np.tanh(x*dr*3)
    y=sosfilt(butter(1,sorted(rng.uniform(150,6000,2)),'band',fs=SR,output='sos'),x); x=x+rng.uniform(-.4,.8)*y; x+=rng.normal(size=len(x))*10**(rng.uniform(-75,-50)/20); return (x/np.abs(x).max()*.7).astype(np.float32),ev
if __name__=='__main__':
    print({k:(len(a),len(b)) for k,(a,b) in GT.items()}); os.makedirs('g',exist_ok=True)
    for j,k in enumerate(GT):
        for i in range(60): x,ev=clip(k,9000*j+i); x.tofile(f'g/{k}-{i:02d}.f32'); json.dump(ev,open(f'g/{k}-{i:02d}.json','w'))
