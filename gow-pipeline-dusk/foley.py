"""Local effects-only mix. Inputs are individually named WAV cues."""
from pathlib import Path
from functools import lru_cache
import wave, json, subprocess
import numpy as np
from scipy.signal import resample_poly, sosfilt, butter
root=Path('../../Ryse_Extracted_Assets/Tier4_Presentation_And_Polish')
bank=root/'27_Combat_Sound_Effects/wav'
crowd=root/'28_Environmental_Audio/wav/crowd_battle'
sr=48000
samples=int(sr*16.5)
mix=np.zeros((samples,2))
log=[]
@lru_cache(None)
def read(file):
 with wave.open(str(file)) as f:
  assert f.getsampwidth()==2
  x=np.frombuffer(f.readframes(f.getnframes()),'<i2').astype(float).reshape(-1,f.getnchannels()).mean(1)/32768.
  if f.getframerate()!=sr:x=resample_poly(x,sr,f.getframerate())
 return x
def cue(t,bankname,num,amount,pan=0.,rate=1.,start=0.,duration=4.,fade=.028,align=True):
 p=next((crowd if bankname=='crowd' else bank/bankname).glob('%03d_*'%num))
 assert not ('drum' in p.name or 'music' in p.name)
 x=read(p)[round(start*sr):round((start+duration*rate)*sr)]
 if rate!=1:x=resample_poly(x,100,round(rate*100))
 if align:
  nz=np.nonzero(abs(x)>.12*abs(x).max())[0]
  x=x[max(0,nz[0]-int(.004*sr)):]
 i=round(t*sr);x=x[:min(len(x),samples-i)]
 x=x/(np.abs(x).max()+1e-6)
 n=min(len(x)//2,round(sr*fade))
 x[-n:]*=np.linspace(1,0,n)
 x[:max(1,n//18)]*=np.linspace(0,1,max(1,n//18))
 mix[i:i+len(x)]+=x[:,None]*amount*np.sqrt([(1-pan)/2,(1+pan)/2])
 log.append([t,str(p.relative_to(root)),amount,pan,rate])
for n,pan,gain in [(3,-.57,.135),(5,.52,.134),(9,-.4,.103),(11,.42,.101)]:
 cue(0,'crowd',n,gain,pan,start=1.09,duration=16.5,align=False,fade=.52)
for i,t in enumerate([.17,.72,1.19,2.11,2.37,3.56,4.26,5.18,6.59,7.2,8.02,8.47,9.55,10.51,10.85,11.9,12.74,13.81,14.6,15.47]):
 cue(t,'footsteps',37+i%10,.15 if i!=10 else .27,(-1)**i*.31,.93+.05*(i%4))
 cue(t+.025,'ai_foley',37+i%7,.069,(-1)**i*.28)
for i,t in enumerate([1.45,9.85]):
 p=.21*(-1)**i
 cue(t-.34,'foleys',66+i,.217,p*2,1.14)
 cue(t,'combat',20+i,.81,p,.9+i*.08)
 cue(t+.008,'combat',1+i,.44,p*.5,1.05)
for i,t in enumerate([2.98,4.48,11.45,12.96]):
 p=.29 if i<2 else -.29
 cue(t-.218,'foleys',67+i%2,.29,-p,1.2 if i%2==0 else .84)
 cue(t,'combat',32+i,.68,p,1.08-i*.06)
 cue(t+.009,'combat',5+i,.69,p,.95 if i%2==0 else .79)
 cue(t+.17,'ai_foley',41+i%2,.17,p)
for i,t in enumerate([5.51,13.99]):
 p=.72*(-1)**i
 cue(t,'physics_foleys_bodyfall',5,.57,p,.86+i*.13)
 cue(t+.009,'combat',61+i,.33,p,.97)
 cue(t+.102,'physics_foleys_bodyfall',2,.24,p,1.02)
for i,t in enumerate([5.95,14.74]):
 cue(t-.355-i*.08,'foleys',66+i,.317,-.32,1.57)
 cue(t-.202,'arrow_flyby',1+i,.47,.23,1.46)
 cue(t,'arrow_impacts',31+2*i,.82,.35,1.12)
 cue(t+.003,'combat',22+i,.51,.22,1.1)
 cue(t+.49,'footsteps',40+i,.12,.61)
for i in range(18):
 t=4.78+.308*i
 vol=.47*np.exp(-((t-8.18)/1.51)**2)
 p=np.clip(.34*(t-7.4),-.56,.71)
 cue(t,'combat',13+i%3,vol,p,.56+.04*(i%4))
 cue(t+.012,'footsteps',37+i%3,vol*.66,p,.55)
 cue(t+.1,'physics_foleys_bodyfall',5+i%3,vol*.41,p,.59)
mix=sosfilt(butter(3,37,btype='highpass',fs=sr,output='sos'),mix,axis=0)
mix[:24000]*=np.linspace(0,1,24000)[:,None]
mix[-17300:]*=np.linspace(1,0,17300)[:,None]
mix=.875*np.tanh(2.54*mix)
args='ffmpeg -hide_banner -loglevel error -y -f f32le -ar 48000 -ac 2 -i pipe:0 -c:a aac -b:a 208k -movflags +faststart assets/Foley.m4a'.split()
subprocess.run(args,input=mix.astype('<f4').tobytes(),check=True)
Path('captures/foley.json').write_text(json.dumps(sorted(log),indent=1))
print(len(log),'cues, peaks',abs(mix).max(axis=0),'RMS',np.sqrt((mix**2).mean(axis=0)))

