# Pesos → src/leer/mano/red.bin (enteros de 8 bits). Uso: python3 exporta.py letra ../../src/leer/mano/red.bin
import sys,json,struct
from net import *
import numpy as np
def exporta(m,o):
    capas=[];data=b'';LS=m.layers;pad='same';i=0
    for a,l in enumerate(LS):
        if isinstance(l,L.ZeroPadding2D): (t,b_),(le,ri)=l.padding; pad=[t,b_,le,ri]
        if isinstance(l,(L.Conv2D,L.Conv1D)):
            d1=isinstance(l,L.Conv1D); pad=[0,0,0,0] if (not d1 and l.padding=='valid' and pad=='same') else pad; w=l.get_weights()[0]; fin=l.use_bias; b=l.get_weights()[1] if fin else np.zeros(w.shape[-1])
            if not fin:
                g,be,mu,va=LS[a+1].get_weights(); s=g/np.sqrt(va+LS[a+1].epsilon); w=w*s; b=be-mu*s
            if d1: w=w[None]
            kh,kw,ci,co=w.shape; q=w.reshape(-1,co); sc=np.abs(q).max(0)/127+1e-12; z=np.round(q/sc).astype(np.int8)
            st=(1,l.strides[0]) if d1 else l.strides; dl=l.dilation_rate[0] if d1 else 1
            capas.append(dict(t='1d' if d1 else '2d',k=[kh,kw],s=list(map(int,st)),pad=pad if not d1 else 'same',dil=int(dl),i=ci,o=co,relu=not fin,res=d1 and not fin,n=int(z.size))); data+=sc.astype('<f4').tobytes()+b.astype('<f4').tobytes()+z.tobytes(); pad='same' if d1 else pad
    h=json.dumps(dict(capas=capas)).encode(); h+=b' '*((4-len(h)%4)%4); open(o,'wb').write(struct.pack('<I',len(h))+h+data); print(o,len(h)+len(data))
if __name__=='__main__': m=net(); m.load_weights(f'{sys.argv[1]}.weights.h5'); exporta(m,sys.argv[2])
