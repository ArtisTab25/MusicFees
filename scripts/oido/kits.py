import glob,os,re,numpy as np,soundfile as sf,subprocess
from functools import lru_cache
from scipy.signal import resample_poly
SR=22050; S='/home/claude/sfzinstruments/'
@lru_cache(4000)
def load(p,mx=3.0):
    x,sr=sf.read(p,always_2d=True); x=x[:int(sr*(mx+.5))].mean(1)
    from math import gcd; g=gcd(sr,SR); y=resample_poly(x,SR//g,sr//g).astype(np.float32)
    a=np.abs(y); 
    if a.max()<1e-6: return y[:10]
    on=int(np.argmax(a>a.max()*0.08)); y=y[max(0,on-20):][:int(SR*mx)].copy(); n=min(len(y),2000); y[-n:]*=np.linspace(1,0,n); return y
def g(*pats): 
    out=[]
    for p in pats: out+=glob.glob(p,recursive=True)
    return sorted(out)
V=S+'virtuosity_drums/Samples/oh/'; R=S+'karoryfer.big-rusty-drums/Samples/'; W=S+'karoryfer.swirly-drums/Samples/'; M=S+'SMDrums/Samples/'; O='/home/claude/crabacus/the-open-source-drumkit/'
MC=glob.escape(M+'SMD Cymbals Stereo (Samples)/')
MD=glob.escape(M+'SMDrum Stereo (Samples)/')
KITS={
 'virt':dict(kick=g(V+'kick/*'),snare=g(V+'snare/*center*'),tomh=g(V+'htom/*'),toml=g(V+'ltom/*'),hc=g(V+'hh/oh_hh_closed*',V+'hh/oh_hh_34*'),ho=g(V+'hh/oh_hh_open*',V+'hh/oh_hh_half*'),ride=g(V+'ride/*ride_ride*',V+'flatride/*'),crash=g(V+'crash/*')),
 'smd':dict(kick=g(MD+'Kik_Stereo/**/*.wav'),snare=g(MD+'Snare65_Reg_Stereo/**/*.wav'),tomh=[x for x in g(MD+'Toms_Stereo/**/*.wav') if '10' in os.path.basename(x) or '12' in os.path.basename(x)],toml=[x for x in g(MD+'Toms_Stereo/**/*.wav') if '14' in os.path.basename(x) or '16' in os.path.basename(x)],hc=g(MC+'Hi-Hat (Samples)/01*/**/*.wav',MC+'Hi-Hat (Samples)/02*/**/*.wav'),ho=g(MC+'Hi-Hat (Samples)/03*/**/*.wav'),ride=g(MC+'Ride (Samples)/Ride 17 (Samples)/**/*.wav',MC+'Ride (Samples)/Ride 20 (Samples)/**/*.wav'),crash=g(MC+'Crash (Samples)/Crash 1*/**/*.wav')),
 'osdk':dict(kick=g(O+'kick/*.wav'),snare=[x for x in g(O+'snare/**/*.wav') if not any(k in x for k in ('bottom','rim','stick','butt'))],tomh=g(O+'toms/small-tom[0-9]*.wav'),toml=g(O+'toms/large-tom[0-9]*.wav'),hc=g(O+'hihat/closed*/*.wav'),ho=g(O+'hihat/half-open*/*.wav'),ride=[x for x in g(O+'ride/*.wav') if 'bell' not in x],crash=g(O+'crash/*.wav')),
 'rusty':dict(kick=g(R+'kick_24/kick/**/*.*',R+'kick_24/sc/**/*.*'),snare=g(R+'snare_14/center/**/*.*'),tomh=g(R+'tom_14/center/**/*.*'),toml=g(R+'tom_18/center/**/*.*'),hc=g(R+'hihat_14/cl/oh/*',R+'hihat_14/tc/oh/*'),ho=g(R+'hihat_14/ho/oh/*',R+'hihat_14/open/oh/*'),ride=g(R+'ride_22/rd/oh/*',R+'ride_sizzle_19/rd/oh/*'),crash=g(R+'crash_17/cr/oh/*',R+'crash_sizzle_17/cr/oh/*')),
 'swirly':dict(kick=g(W+'marching_kick/*.wav'),snare=g(W+'snare_main/*.wav'),tomh=g(W+'tom_mhi/*.wav'),toml=g(W+'tom_floor/*.wav'),hc=g(W+'hat_closed/*.wav',W+'hat_tight/*.wav'),ho=g(W+'hat_open/*.wav',W+'hat_half/*.wav'),ride=g(W+'ride/*.wav'),crash=g(W+'crash/*.wav')),
}
if __name__=='__main__':
    for k,d in KITS.items(): print(k,{a:len(b) for a,b in d.items()})
    for x in ['virt','osdk','rusty']: print(x,[os.path.basename(p) for p in KITS[x]['snare'][:3]+KITS[x]['kick'][:2]+KITS[x]['tomh'][:2]+KITS[x]['toml'][:2]])
    print(glob.glob(M+'*')); print(sorted({os.path.basename(p).split('_')[1] if '_' in p else p for p in g(V+'snare/*')})[:9], os.listdir(O+'toms')[:9], os.listdir(R+'snare_14'), os.listdir(R+'kick_24'),os.listdir(R+'tom_14'))
