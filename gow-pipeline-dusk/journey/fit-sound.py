"""Build the optional material / movement layer for the local campaign.

Inputs are the supplied, isolated Ryse Foley WAVs and the game's own
recordings. Use the project Python with numpy, scipy and ffmpeg on PATH.
Run from the project root. Only the resulting mono bank ships in the
local build. Timing measured from frame zero at 48 kHz.
"""
from collections import defaultdict
from functools import lru_cache
import json, os, subprocess, warnings
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(os.environ.get('RYSE_SFX', ROOT.parent /
    'Ryse_Extracted_Assets/Tier4_Presentation_And_Polish/27_Combat_Sound_Effects/wav'))
DIRS = dict(b='physics_foleys_bodyfall', l='ai_foley', f='foleys',
            a='arrow_impacts', r='arrow_debris', j='arrow_sweetener', p='arrow_flyby',
            t='footsteps', c='combat', h='physics_foleys_barbarian_heavy',
            s='physics_foleys_barbarian_shield')
HZ = 48000
bank, cues = [], defaultdict(list)
rng = np.random.default_rng(54)
samples = lambda ms: int(round(ms * 48))
peak = lambda x: max(.00001, np.max(np.abs(x)))
unit = lambda x: x/peak(x)


def band(x, lo, hi):
    if lo:
        x = signal.sosfilt(signal.butter(2, lo, 'highpass', fs=HZ, output='sos'), x)
    if hi:
        x = signal.sosfilt(signal.butter(2, hi, 'lowpass', fs=HZ, output='sos'), x)
    return x


@lru_cache(None)
def take(name):
    if name[1:].isdigit():
        path = next((SOURCE/DIRS[name[0]]).glob(f'{int(name[1:]):03}_*.wav'))
    else:
        path = ROOT / ('public/combat/'+name+'.wav')
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", wavfile.WavFileWarning)
        rate, a = wavfile.read(path)
    assert a.dtype == np.int16, path
    a = a.astype(float)/32768
    if a.ndim > 1:
        a = a.mean(axis=1)
    if rate != HZ:
        a = signal.resample_poly(a, HZ, rate)
    return a


def layer(name, db, speed=1, at=0, cut=0, lo=55, hi=16100, span=1500):
    a = take(name)[samples(cut):samples(cut+span)]
    a = signal.resample_poly(a, 100, round(100*speed))
    a = unit(band(a, lo, hi))*10**(db/20)
    n = min(samples(27), len(a)//3)
    a[-n:] *= np.linspace(1, 0, n)
    return np.pad(a, (samples(at), 0))


def sum_layers(length, parts):
    x = np.zeros(samples(length))
    for a in parts:
        n = min(len(x), len(a))
        x[:n] += a[:n]
    return x


def body(x, db, modes):
    # Strike excites a set of inharmonic modes in the wood, iron or hide.
    # The response follows the transient of this specific take. The longest
    # resonances belong to a free haft or the lip of the shield.
    source = x[:samples(66)] * np.linspace(1,0,samples(66))**2
    out = np.zeros_like(x)
    t = np.arange(len(out))/HZ
    for f, decay, level in modes:
        impulse = np.sin(t*2*np.pi*f*rng.uniform(.978,1.022))*np.exp(-t*1000/decay)
        out += level*unit(signal.fftconvolve(source, impulse)[:len(x)])
    return x + peak(x)*10**(db/20)*unit(out)


def save(name, length, x, attack=.9, release=49, level=.58):
    x = band(x, 33, 17900)
    n = min(len(x), samples(length))
    x = x[:n]
    x[:samples(attack)] *= np.linspace(0,1,samples(attack))
    x[-samples(release):] *= np.linspace(1,0,samples(release))
    # Peak-limited for close layers. Preserve headroom for simultaneous
    # contacts and offscreen arrows. No DC or gap between adjacent takes.
    x = level*unit(np.tanh(1.36*unit(x)))
    start = sum(map(len,bank))+samples(22)
    bank.append(np.pad(x,(samples(22),samples(30))))
    cues[name].append([round(start/HZ,5),round(len(x)/HZ,5)])


def hit(name, length, modes, wet, *layers, **kw):
    x = sum_layers(length, layers)
    if modes:
        x = body(x, wet, modes)
    save(name, length, x, **kw)


iron = [(64,73,1),(129,66,.72),(338,93,.37),(977,181,.23),(2117,73,.1)]
rim = [(82,52,1),(147,71,.86),(211,48,.61),(398,86,.35),(754,64,.26)]
edge = [(194,55,.56),(581,85,.64),(1279,107,1),(2831,77,.34)]
hide = [(72,47,.82),(123,52,1),(290,38,.65),(739,32,.31)]
haft = [(162,49,.7),(471,72,1),(1257,66,.67),(2324,34,.25)]
L = layer
for i in range(3):
    def v(group, n):
        return group+str(n+i)
    hit('blade', 484, edge, -10,
        L(v('c',5), -3, 1.24, 0, 11, 552), L('strike', -4,.93,4,58,66,3190),
        L(v('a',41),-5,.79,10,13,63,1809),L(v('h',18),-12,1.37,15,174,1018,8670))
    hit('rim', 589, rim, -3,
        L('b'+str(18+i%2),-3,.84,0,20,48,2768), L(v('c',28),-5,.93,1,17,346,8151),
        L(v('a',32),-5,.69,3,3),L(v('r',74),-10,.96,39,11))
    hit('club', 722, iron, -1.6,
        L(v('c',13),-2,.987,0,36,39,3420),L(v('c',9),-5,.817,3,20,335,8239),
        L(v('c',1),-13,.526,14,12,573,7103),L('b5',-13,1.35,83,30,469))
    hit('shield', 513, rim, -3.6,
        L(v('c',20),-3,.87,0,22,71,5091),L(v('a',34),-4,1.188,1,0,337),
        L(v('r',74),-9,.86,18,8),L('guard',-10,.834,32,14,1335))
    hit('clash', 796, edge, -7,
        L(v('c',32),-4,.837,0,10,429),L(v('c',1),-6,.73,4,10,162,3677),
        L('guard',-8,1.16,17,19,2707),L(v('f',55),-14,.95,21,0,1686))
    hit('shaft', 463, haft, -4.5,
        L(v('c',28),-6,1.04,0,14,201,6138),L(v('a',32),-5,.68),
        L(v('r',74),-7,1.27,14,12),L('guard',-13,1.36,8,0,5021))
    hit('wound', 554, hide, -5.7,
        L(v('c',9),-5,.9,2,13,44,2372),L(v('a',44),-4,.72,0,20,59,6504),
        L('hit',-7,.94,21,84,391,5134),L(v('h',18),-12,1.29,29,183,601))
    hit('pierce', 482, hide, -6.3,
        L(v('a',42),-3,1.28,0,18),L(v('a',5),-7,1.03,8,3,237),
        L(v('r',1),-6,.76,14,10,551,9195),L(v('a',54),-14,.881,28,11,1964))
    hit('embed', 424, haft, -5.2,
        L(v('a',32),-4,.92),L(v('j',32),-6,.86,5,14,71,3748),
        L(v('r',74),-4,1.14,19,9),L(v('a',52),-12,1.032,13,18,1119))
    hit('twang', 386, haft, -5.4,
        L(v('a',32),-8,1.397,0,1,598),L(v('r',21),-6,1.31,0,11,1755),
        L(v('p',1),-5,1.27,5,[20,71,23][i],215,5060),L('swing',-9,1.18,16,147,207))
    hit('whizz', 402, None, 0,
        L(v('p',1),-3,.96,0,[16,39,0][i],391),L(v('a',54),-14,1.31,44,13,1625),
        L('swing',-12,1.61,0,10,593),attack=7)
    hit('stride', 308, None, 0,
        L(v('t',43),-3,.83,0,3,78),L(v('t',65),-4,1.22,21,12,889),
        L(v('h',18),-13,1.267,16,197,2083),level=.322)
    hit('weight', 532, None, 0,
        L(v('s',4),-7,1.18,0,136,348),L(v('h',18),-8,1.11,3,179,536,8063),
        L(v('f',55),-11,1.33,37,29,1692),level=.328,attack=12)
    hit('drop', 844, hide, -6,
        L(v('f',11),-3,1.143,0,21,73),L('b5',-7,.92,0,25,62),
        L(v('h',18),-10,1.15,61,111,528),L(v('t',37),-6,1.07,16,9))

# A loose axle scrapes and chatters, a gada plants once on its head.
hit('turn', 746, rim, -6,
    L('f72',-2,.733,0,62),L('s9',-5,.84,0,79,385),L('h12',-7,.811,114,176,237),
    L('b20',-8,.736,57,21,171),L('b21',-11,.73,333,20,274),attack=7)
hit('lift', 687, iron, -5.5,
    L('f73',-3,.78,0,43),L('h4',-7,1.01,0,223,819),
    L('c2',-14,.54,14,21,1160),L('f56',-8,.793,237,16),attack=5)
hit('rest', 560, iron, -5,
    L('f76',-3,.727,0,3,63,3236),L('c1',-12,.614,7,9,877),
    L('t37',-9,.94,18,15),L('b6',-14,1.22,67,21))
hit('debris', 1546, rim, -6,
    L('b18',-1,.62,0,11),L('b1',-7,1.12,106,50),L('c57',-10,1.05,76,13,301,6587),
    L('b21',-11,1.117,711,16),L('b20',-15,1.28,1026,52),release=309)
hit('pass', 1080, None, 0,
    L('p4',-5,1.12,0,578,156),L('p1',-7,.857,69,11),
    L('p3',-6,1.11,298,4),L('p2',-3,1.39,441,9),attack=54,release=221)
# The scale and attack of a whoosh depend on where the weapon is held.
# Each curve peaks 90-110 ms in. The simulation chooses when it starts.
for k, rate, lo, hi, length in [('cut',1.33,175,12261,311),
                                ('arc',.84,69,4941,422),
                                ('rush',.714,44,3475,463),
                                ('jab',1.61,279,9956,286)]:
    x = sum_layers(length,[
        L('swing', -2,rate,0,round(193-95*rate),lo,hi),
        L('p1', -8,rate*.797,38,12,lo,hi),
        L('h18',-13,1.13,12,134,1180,7816)])
    t = np.arange(len(x))/HZ
    save(k,length,x*np.exp(-np.abs(t-.096)*10.7),attack=34,release=78,level=.421)

def write():
    target = ROOT/'public/journey/arms.mp3'
    raw = np.hstack(bank)
    cmd = ['ffmpeg','-v','error','-y','-f','f32le','-ar',str(HZ),'-ac','1','-i','-',
           '-codec:a','libmp3lame','-q:a','1','-write_xing','1',str(target)]
    subprocess.run(cmd,input=raw.astype('<f4').tobytes(),check=True)
    out = subprocess.run(['ffmpeg','-v','error','-i',str(target),'-f','f32le','-'],
                         stdout=subprocess.PIPE,check=True)
    audible = np.frombuffer(out.stdout, dtype='<f4')
    assert len(audible)==len(raw)
    for k, clips in cues.items():
        for s, duration in clips:
            a = audible[round(s*HZ):round((s+duration)*HZ)]
            assert .183<peak(a)<.849, (k,peak(a))
            if k in ('blade','club','rim','clash','shield','shaft','pierce','embed','twang'):
                onset = np.argmax(np.abs(a)>.16*peak(a))/HZ
                assert onset<.039, (k,onset)
    js = ['// Generated by fit-sound.py. Offsets and lengths in seconds.',
          'export const arms={']
    for key,values in cues.items():
        js.append(f"  {key}:"+json.dumps(values,separators=(',',':'))+',')
    js.extend(['}', ''])
    Path(__file__).with_name('arms.mjs').write_text('\n'.join(js))
    print(len(cues),'families /',len(bank),'variations /',len(raw)/HZ,'seconds /',target.stat().st_size,'bytes')

if __name__ == '__main__':
    write()
