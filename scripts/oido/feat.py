import numpy as np
SR,W,H,NB=22050,1024,441,48
def bank():
    m=lambda f:2595*np.log10(1+f/700); im=lambda z:700*(10**(z/2595)-1); f=im(np.linspace(m(30),m(11000),NB+2))/SR*W; B=np.zeros((NB,W//2+1),np.float32)
    for b in range(NB):
        a,c,d=f[b],max(f[b+1],f[b]+.01),0; d=max(f[b+2],c+.01)
        for k in range(W//2+1): B[b,k]=max(0,min((k-a)/(c-a),(d-k)/(d-c)))
        if B[b].sum()==0: B[b,int(round(c))]=1
        B[b]/=B[b].sum()
    return B
BK=bank(); HN=(.5-.5*np.cos(2*np.pi*np.arange(W)/W)).astype(np.float32)
def mel(x):
    n=max(1,(len(x)-W)//H+1); i=np.arange(W)[None]+H*np.arange(n)[:,None]; M=np.abs(np.fft.rfft(x[i]*HN,axis=1)).astype(np.float32)@BK.T
    r=np.sort(M.max(1))[int(n*.95)]+1e-9; L=np.log10(M/r+1e-3)/3+1  # 0 a ~1
    return L.astype(np.float32)
CL=[36,38,43,42,46,51,49]
def target(gt,n):
    Y=np.zeros((n,7),np.float32)
    for t,p in gt:
        c=CL.index(43 if p in(45,48) else p); f=int(round((t*SR-W/2+W*.25)/H))
        for d,v in((0,1),(-1,.4),(1,.4)):
            if 0<=f+d<n: Y[f+d,c]=max(Y[f+d,c],v)
    return Y
