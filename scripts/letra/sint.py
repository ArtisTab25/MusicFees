# Renglones de práctica con tipografías manuscritas libres (OFL, @fontsource). Uso: python3 sint.py <cuántos> <semilla>
import cv2,numpy as np,glob,os,random,sys
from fontTools.ttLib import TTFont
from PIL import Image,ImageDraw,ImageFont
from comun import *
os.makedirs('ttf',exist_ok=True)
for f in sorted(glob.glob('fonts/node_modules/@fontsource/*/files/*-latin-[47]00-normal.woff2')):
    o='ttf/'+os.path.basename(f)[:-6]+'.ttf'
    if not os.path.exists(o):
        t=TTFont(f); t.flavor=None; t.save(o)
FT=sorted(glob.glob('ttf/*.ttf')); BR='../../node_modules/@coderline/alphatab/dist/font/Bravura.otf'
CA={}
def glyph(f,s,sz=64):
    k=(f,s)
    if k not in CA:
        F_=CA.get(f) or ImageFont.truetype(f,sz); CA[f]=F_; b=F_.getbbox(s,anchor='ls'); w,h=b[2]-b[0]+4,b[3]-b[1]+4
        if w<5 or h<5: CA[k]=None
        else:
            im=Image.new('L',(w,h),0); ImageDraw.Draw(im).text((2-b[0],2-b[1]),s,font=F_,fill=255,anchor='ls'); CA[k]=(np.array(im),b[1]-2) # alto respecto a la base
    return CA[k]
def cap(f):
    g=glyph(f,'E'); return -g[1]-2 if g else 40
R=random; TH=48
def percent(h):
    n=int(h*2.2)+8; im=np.zeros((n,n+12),np.uint8); th=max(2,int(h*R.uniform(.06,.13))); a=R.uniform(.35,.95); cx,cy=(n+12)/2,n/2; L=h*R.uniform(.35,.55); dx=L*np.cos(a),L*np.sin(a)
    cv2.line(im,(int(cx-dx[0]),int(cy+dx[1])),(int(cx+dx[0]),int(cy-dx[1])),255,th,cv2.LINE_AA); g=h*R.uniform(.28,.6); e=R.uniform(-.1,.35)*h
    for s in(-1,1):
        x,y=cx+s*g,cy+s*e
        if R.random()<.4: cv2.line(im,(int(x-h*.12),int(y)),(int(x+h*.12),int(y+R.uniform(-2,2))),255,th,cv2.LINE_AA)
        else: cv2.circle(im,(int(x),int(y)),max(1,int(th*R.uniform(.6,1))),255,-1,cv2.LINE_AA)
    return im
def put(cv_,im,x,y,s,shear=0,op=1):
    h,w=im.shape; nw,nh=max(1,int(w*s[0])),max(1,int(h*s[1])); r=cv2.resize(im,(nw,nh),interpolation=cv2.INTER_AREA)
    if shear: M=np.float32([[1,shear,-shear*nh/2+4],[0,1,0]]); r=cv2.warpAffine(r,M,(nw+8,nh))
    x,y=int(x),int(y); a,b=max(0,x),max(0,y); c,d=min(cv_.shape[1],x+r.shape[1]),min(cv_.shape[0],y+r.shape[0])
    if c>a and d>b: cv_[b:d,a:c]=np.maximum(cv_[b:d,a:c],r[b-y:d-y,a-x:c-x]*op)
    return r.shape[1]
SUF=['']*46+['m']*22+['7']*16+['m7']*4+['maj7']*2+['9','6','sus4','dim','°','m6','7']
WORDS=['Intro','Int','Voz','VOZ','voz','A la voz','Coro','Fin','Final','Tema','Solo','D.C.','Da Capo','Puente','al Coda','se repite','dos veces','Guit.','Bajo','ritmo','2 veces','4 veces','3 veces','Trompeta','Acordeón','Fine','todo','Verso','y sigue','break','Marimba','D.S.']
def chord(keys):
    c=R.choice(keys)
    return c+R.choice(SUF)
def row():
    S=4; f=R.choice(FT); H=20*S; cv_=np.zeros((TH*S,W*S),np.float32); base0=(24+R.uniform(5,14))*S; x=R.uniform(4,80)*S; tot=R.choice([W,W,800,700,620,560])*S-20*S; toks=[]; c0=cap(f)
    keys=R.choice([['G','D','A','C','E'],['F','Bb','Eb','Ab','C','Db'],['A','E','B','F#','C#','G#','D'],list('ABCDEFG'),[a+b for a in 'ABCDEFG' for b in('','#','b')]]); big=H*R.uniform(.75,1.3); dens=R.choice([.2,.6,1.2,2.5,4,6]); line=base0+R.uniform(.0,.7)*H; drift=R.uniform(-.03,.03)
    ink=lambda:R.uniform(.55,1)
    if R.random()<.9: # pentagrama abajo
        p=np.array([[i*W*S//12,line+R.uniform(-1.2,1.2)*S] for i in range(13)],np.int32); cv2.polylines(cv_,[p],False,255*R.uniform(.3,1),R.choice([2,4,6]),cv2.LINE_AA)
    pc=R.choice([.02,.2,.4,.5])
    while x<tot:
        r=R.random(); y0=base0+drift*(x-300*S)+R.uniform(-.13,.13)*H; op=ink()
        if r<pc and toks:
            x+=put(cv_,percent(big*R.uniform(.8,1.1)),x,y0-big*1.65,(1,1),0,op); toks.append('%')
        elif r<pc+.05:
            w=R.choice(WORDS); g=glyph(f,w); 
            if not g or x+g[0].shape[1]*big/c0>W*S: x+=H; continue
            k=big*R.uniform(.6,1)/c0; x+=put(cv_,g[0],x,y0+g[1]*k,(k,k),0,op); toks.append('T')
            if R.random()<.3: cv2.rectangle(cv_,(int(x-g[0].shape[1]*k-8),int(y0-big*1.2)),(int(x+6),int(y0+.25*big)),220,4,cv2.LINE_AA)
        elif r<pc+.09:
            t='x'+R.choice('234568'); k=big*R.uniform(.6,1)/c0
            for c in t:
                g=glyph(f,R.choice('xX') if c=='x' else c)
                if g: x+=put(cv_,g[0],x,y0+g[1]*k,(k,k),0,op)
            toks.append(t)
        elif r<pc+.115:
            q=R.random()<.5; g=glyph(BR,'\ue047' if q else '\ue048'); k=big*R.uniform(1,1.5)/g[0].shape[0]; x+=put(cv_,g[0],x,y0-big*R.uniform(1,1.3),(k,k),0,op); toks.append('S' if q else 'O')
        else:
            t=chord(keys); sh=R.uniform(-.25,.25); ok=True; parts=[]
            for c in t.replace('maj','M').replace('sus','s').replace('dim','d'): parts.append({'M':R.choice(['maj','Maj','ma']),'s':'sus','d':'dim'}.get(c,c))
            y1=y0; q0=big/c0
            for j,c in enumerate(parts):
                f2=f if R.random()<.8 else R.choice(FT); g=glyph(f2,c); 
                if g is None: ok=False; continue
                k=q0*c0/cap(f2)*R.uniform(.88,1.12); up=0
                if j and c in '#b7694°' : k*=R.uniform(.6,1); up=R.uniform(0,.45)*big if R.random()<.6 else 0
                x+=put(cv_,g[0],x,y1-up+g[1]*k,(k*R.uniform(.8,1.2),k),sh,op)+R.uniform(-.18,.12)*big
            toks.append(t)
        x+=big*(.25+R.expovariate(1/dens)) if R.random()<.95 else big*5
    # ruido: barras, alas de repetición, casillas, restos de otros renglones, marca de agua
    for _ in range(R.randint(2,14)):
        q=R.uniform(0,W*S); cv2.line(cv_,(int(q),int(line-R.uniform(-4,14)*S*.5)),(int(q+R.uniform(-8,8)),TH*S),255*ink(),R.choice([4,6,8]),cv2.LINE_AA)
    for _ in range(R.choice([0,0,1,2,3])):
        q=R.uniform(0,W*S); s=R.choice([-1,1]); cv2.line(cv_,(int(q),int(line)),(int(q+s*R.uniform(5,14)*S),int(line-R.uniform(5,14)*S)),255*ink(),R.choice([4,8,14]),cv2.LINE_AA)
    if R.random()<.25:
        q=int(R.uniform(0,W*S*.8)); t=int(R.uniform(0,8)*S); cv2.line(cv_,(q,t),(q+int(R.uniform(60,200)*S),t),230,5,cv2.LINE_AA); cv2.line(cv_,(q,t),(q,t+int(R.uniform(12,30)*S)),230,5,cv2.LINE_AA)
    for _ in range(R.choice([0,0,2,6])):
        g=glyph(f,R.choice(['voz','4 veces','Int','3','Fin','x','notas']))
        if g: k=big*.8/c0; put(cv_,g[0],R.uniform(0,W*S),-g[0].shape[0]*k*R.uniform(.55,.9),(k,k),0,ink())
    if R.random()<.35:
        for _ in range(R.randint(1,3)):
            q,t=R.uniform(0,W*S),R.uniform(-10,60)*S; p=np.array([[q+R.uniform(-60,60)*S,t+R.uniform(-30,30)*S] for _ in range(R.randint(4,9))],np.int32); cv2.polylines(cv_,[p],R.random()<.5,255*R.uniform(.15,.4),4,cv2.LINE_AA)
    if R.random()<.5: n=R.choice([3,5]); cv_=cv2.dilate(cv_,np.ones((n,n))) if R.random()<.5 else cv2.erode(cv_,np.ones((3,3)))
    out=255-np.clip(cv2.resize(cv_,(W,TH),interpolation=cv2.INTER_AREA)*R.uniform(1,1.5),0,255); return out.astype(np.uint8),' '.join(toks)

if __name__=='__main__':
    n=int(sys.argv[1]); R.seed(int(sys.argv[2])); X=np.zeros((n,TH,W),np.uint8); Y=[]
    for i in range(n): X[i],y=row(); Y.append(y)
    np.save(f'w/sx{sys.argv[2]}.npy',X); open(f'w/sy{sys.argv[2]}.txt','w').write('\n'.join(Y))
