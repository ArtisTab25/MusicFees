# Signos del lector y renglones reales. Ver README: «Lector de hojas a mano».
import cv2,numpy as np,glob,os,re,io,random
V=list("ABCDEFG#bm7%T")+['x','2','3','4','5','6','8','9','S','O','°','/','M','s','d']   # M=maj s=sus d=dim ; 0 es blanco
IX={c:i+1 for i,c in enumerate(V)}; W=960
def enc(s): # «Dm % x3» → índices
    out=[]
    for t in s.split():
        if t in('T','S','O','%'): out.append(IX[t]); continue
        t=t.replace('maj','M').replace('sus','s').replace('dim','d')
        out+=[IX[c] for c in t]
    return out
def dec(ix):
    s='';
    for i in ix:
        c=V[i-1]
        if c in 'ABCDEFGTSOx%' and not s.endswith('/'): s+=' '
        s+=c
    return s.replace('M','maj').replace('s','sus').replace('d','dim').strip()
def cargar(lista):
    """Renglones reales: un archivo con «imagen<TAB>acordes» por línea. Las hojas no van en el repositorio."""
    return [(p,cv2.imread(p,0),s) for p,s in (l.rstrip('\n').split('\t') for l in open(lista))]
