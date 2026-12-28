import json,glob,numpy as np,pickle; from feat import *; from scipy.ndimage import median_filter
GMAP={35:36,36:36,38:38,40:38,37:38,42:42,44:42,46:46,49:49,57:49,52:49,55:49,51:51,53:51,59:51,**{k:43 for k in(41,43,45,47,48,50)}}
D='/home/claude/real/dr/'; TEST=['Crying Lightning','505','Knee Socks','Certain Romance','Summer Romance','Not Even Jail','Pachuco','This Love','Take The Power','Woman','Teddy Picker','Night Fever','Cosmic Girl','Beat it','All Star','I Wish','Take On Me']
def flux(x,h=110):
    n=(len(x)-512)//h; i=np.arange(512)[None]+h*np.arange(n)[:,None]; M=np.log1p(200*np.abs(np.fft.rfft(x[i]*np.hanning(512),axis=1))/np.abs(x).max()); f=np.maximum(M[2:]-M[:-2],0).mean(1); f=np.maximum(f-median_filter(f,61),0); return np.r_[0,f,0],SR/h
out={}
for f in sorted(glob.glob(D+'*.json')):
    b=f[len(D):-5]; x=np.fromfile(D+b+'.f32',np.float32); gt=[(t,GMAP[p]) for t,p in json.load(open(f))['gt'] if p in GMAP]
    if np.abs(x).max()<.02 or len(gt)<60: print(b,'sin batería'); continue
    F,fp=flux(x); F/=np.percentile(F,99); T=np.array([g[0] for g in gt]); wt=np.array([1.5 if g[1] in(36,38) else .7 for g in gt]); at=lambda t: np.interp(t*fp-256/110,np.arange(len(F)),F)
    lg=np.arange(-.2,.2,.005); c=np.arange(0,50,1.); L=[]
    for q in c:
        m=np.abs(T-q)<3.5; L.append(sum(w*at(t+lg) for t,w in zip(T[m],wt[m])) if m.sum()>5 else np.zeros(len(lg)))
    L=np.array(L); L=np.array([x/(x.mean()+1e-6) for x in L]); # camino suave
    C=L.copy(); B=np.zeros(L.shape,int); k=np.arange(len(lg))
    for i in range(1,len(c)):
        s=C[i-1][None]-0.05*np.abs(k[:,None]-k[None]); B[i]=s.argmax(1); C[i]+=s.max(1)
    j=int(C[-1].argmax()); pth=[j]
    for i in range(len(c)-1,0,-1): j=B[i][j]; pth.append(j)
    lag=lg[np.array(pth[::-1])]; T2=T+np.interp(T,c,lag)
    pk=np.flatnonzero((F[1:-1]>F[:-2])&(F[1:-1]>=F[2:])&(F[1:-1]>.12))+1; pt=(pk+256/110)/fp
    sn=np.array([pt[np.abs(pt-t).argmin()] for t in T2]); d=np.abs(sn-T2); main=np.array([g[1] in(36,38,49) for g in gt]); q=float((d[main]<.035).mean()); T3=np.where(d<.04,sn,T2)
    g2=[[float(t),p] for t,(_,p) in zip(T3,gt)]; test=any(k in b for k in TEST); M=mel(x); out[b]=dict(M=M,Y=target(g2,len(M)),q=q,test=test,gt=g2); json.dump(dict(gt=g2),open(D+b+'.json2','w')); print(('P ' if test else '  ')+b[:40].ljust(41),round(q,2),round(len(pt)/50,1),{p:sum(1 for g in g2 if g[1]==p) for p in CL})
pickle.dump(out,open('real.pkl','wb'))
