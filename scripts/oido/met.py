import sys,json,os,numpy as np; from gen import *; import gen; from gtr import GT as GG, notes; 
BN=notes(g(S+'karoryfer.growlybass/sustain/*')+g(S+'karoryfer.pastabass/samples/linguine/*')); GN=GG['black'][0]+GG['green'][0]
def near(l,p,rng):
    d=min(abs(z[1]-p) for z in l); c=[z for z in l if abs(z[1]-p)==d]; z=c[rng.integers(len(c))]; y=load(z[0]); y=np.interp(np.arange(0,len(y),2**((p-z[1])/12)),np.arange(len(y)),y); return y/np.abs(y).max()
MT={'4/4':(8,[(4,4)]),'3/4':(6,[(2,2,2)]),'5/4':(10,[(6,4),(4,6)]),'7/8':(7,[(4,3),(3,4)]),'6/8':(6,[(3,3)]),'12/8':(12,[(3,3,3,3)])}
def piece(mt,seed):
    rng=np.random.default_rng(seed); n,gr=MT[mt]; gr=gr[rng.integers(len(gr))]; comp=mt in('6/8','12/8'); e=60/(rng.uniform(70,115)*3 if comp else rng.uniform(95,150)*2); bars=int(45/(n*e)); K=KITS[list(KITS)[rng.integers(5)]]; bank={p:[load(x) for x in rng.choice(K[p],4)] for p in ('kick','snare','hc','ride','crash')}
    L=int(SR*(bars*n*e+3)); D=np.zeros(L,np.float32); B=D.copy(); G_=D.copy(); ev=[]; st=np.cumsum((0,)+gr[:-1]); 
    kp={0}|{int(x) for x in rng.choice(np.arange(1,n),rng.integers(1,3),replace=False)}; sn={int(st[i]) for i in range(1,len(st),2)} or {n-2}; 
    if mt=='3/4': sn={2,4} if rng.random()<.5 else {4}
    if comp: sn={3} if n==6 else {3,9}
    kp-=sn; prog=rng.choice([0,5,7,9,2,4],4); key=int(rng.integers(0,12)); cy='hc' if rng.random()<.65 else 'ride'; every=1 if comp or n==7 or rng.random()<.7 else 2; bp=sorted(kp|({int(rng.integers(1,n))} if rng.random()<.6 else set())); gp=sorted({0}|{int(x) for x in rng.choice(np.arange(1,n),rng.integers(1,4),replace=False)})
    def put(T,s,t,a): i=int(max(0,t)*SR); s=s[:L-i]; T[i:i+len(s)]+=s*a
    N=[]
    for b in range(bars):
        r=int(prog[(b if n>=6 else b//2)%4]); mn=r in(9,2,4); ch=[0,3 if mn else 4,7]; sec=(b//8)%2
        for i in range(n):
            t=(b*n+i)*e+rng.normal(0,.006)+.1; R=rng.random
            if (i in kp) != (R()<.06): put(D,bank['kick'][rng.integers(4)],t,.8)
            if (i in sn) != (R()<.03): put(D,bank['snare'][rng.integers(4)],t,.7)
            if i%every==0: y=bank[cy][rng.integers(4)]; put(D,y/np.abs(y).max(),t,.2)
            if i==0 and b%8==0: y=bank['crash'][0]; put(D,y/np.abs(y).max(),t,.4)
            if (i in bp) != (R()<.06): p=28+(key+r-4)%12+(7 if i and R()<.3 else 0); y=near(BN,p,rng)[:int(SR*e*2)]; put(B,y,t,.7)
            if (i in gp) != (R()<.08):
                for c in ch: p=52+(key+r+c-4)%12; put(G_,near(GN,p,rng)[:int(SR*e*2.5)],t,.3); N.append([t,t+e*2,p,.6])
            if sec and R()<.4: p=64+(key+[0,2,4,5,7,9,11][rng.integers(7)])%12; put(G_,near(GN,p,rng)[:int(SR*e*2)],t,.35); N.append([t,t+e,p,.6])
    m=D+B+G_; k=np.abs(m).max(); return m/k,D/k,B/k,[x for x in N if rng.random()>.25],e
if __name__=='__main__':
    os.makedirs('mt',exist_ok=True)
    for j,m in enumerate(MT):
        for i in range(12):
            x,d,b,N,e=piece(m,500*j+i+int(sys.argv[1])); f=f"mt/{m.replace('/','_')}-{i:02d}"; x.astype('f4').tofile(f+'.mix'); d.astype('f4').tofile(f+'.dr'); b.astype('f4').tofile(f+'.ba'); json.dump(dict(ts=m,notes=N,e=e),open(f+'.json','w'))
