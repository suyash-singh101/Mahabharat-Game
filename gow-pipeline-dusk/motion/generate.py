"""Abhimanyu two-source combat motion retarget and weapon contact constraints."""
from extract import *
from scipy.interpolate import PchipInterpolator
mr,gw,he=sources()
FPS=60
V=np.array
norm=np.linalg.norm
def unit(a):return a/max(norm(a),1e-8)
def align(a,b):
 a=unit(a);b=unit(b)
 return R.from_quat(np.r_[np.cross(a,b),1+np.dot(a,b)])
def mix(a,b,t):return (1-t)*V(a)+t*V(b)
def smooth(x):
 k=np.clip(x,0,1)
 return k*k*(3-2*k)
def euler(y,p,r=0):return R.from_euler('YXZ',[y,p,r],degrees=True)
def weighted(q,t):return R.from_rotvec(q.as_rotvec()*t)
def path(keys,t):
 keys=V(keys)
 return PchipInterpolator(keys[:,0],keys[:,1:],axis=0)(t)
def sample(c,t):
 n=len(next(iter(c.values())))
 t=np.clip(t,0,n-1)
 i=min(int(t),n-2)
 return {name:mix(track[i,:3],track[i+1,:3],t-i)*[-1,1,-1] for name,track in c.items()}
def yaw(v):return np.degrees(np.arctan2(-v[2],v[0]))
def solve(start,end,pole,l1,l2):
 d=np.clip(norm(end-start),abs(l1-l2)+.006,l1+l2-.002)
 v=unit(end-start)
 u=unit(pole-np.dot(pole,v)*v)
 forward=(d*d+l1*l1-l2*l2)/(2*d)
 return start+v*forward+u*np.sqrt(max(0,l1*l1-forward*forward)),start+v*d

g=read(hero)[0]
nodes={n['name']:n for n in g['nodes'] if n['name'] in he}
local={k:V(n.get('translation',[0.,0.,0.])) for k,n in nodes.items()}
local['Thigh.L'][1]=-.01129791 # calibrated ready pose
parent={g['nodes'][i]['name']:n for n,node in nodes.items() for i in node.get('children',[])}
rest={k:R.from_quat(v[0,3:]) for k,v in he.items()}
sword='Abhimanyu_Talwar';shield='Abhimanyu_LotusShield'
sw=rest['Hand.R'].inv()*rest[sword]
sh=rest['Hand.L'].inv()*rest[shield]
grip=sw.inv().apply(local[sword])
# Talwar forward edge, vertex at the point. Coordinates are in mesh space.
steel=next(p for p in g['meshes'][nodes[sword]['mesh']]['primitives']
           if 'Steel' in g['materials'][p['material']]['name'])
steel_v=read(hero)[1](steel['attributes']['POSITION']).astype(float)
steel_i=read(hero)[1](steel['indices']).reshape(-1,3)
point=steel_v[np.argmax(steel_v[:,1])]
# Intersect a sphere about the wrist with the steel triangles and take the
# outer cutting edge. The resulting point is on a real edge of the GLB.
edge0=(steel_v[steel_i]+grip).reshape(-1,3)
edge1=(steel_v[np.roll(steel_i,1,axis=1)]+grip).reshape(-1,3)
def edge_at(reach):
 sel=(norm(edge0,axis=1)<=reach)&(norm(edge1,axis=1)>reach)
 x=edge0[sel];v=edge1[sel]-x
 b=np.sum(x*v,axis=1)
 a=np.sum(v*v,axis=1)
 f=(np.sqrt(np.maximum(0,b*b-a*(np.sum(x*x,axis=1)-reach*reach)))-b)/a
 crosses=x+f[:,None]*v-grip
 return crosses[np.argmax(crosses[:,0])]
target=V([0.,1.19,1.35])

# Lateral leap for the elephant charge. Keep the airborne centre of mass on
# a parabola while the runtime advances the character root by smoothstep.
def evade(t):
 from scipy.interpolate import CubicHermiteSpline
 root=2.36*smooth(t)
 speed=(2.36-.646)/.5
 g=9.81
 if .25<=t<=.75:
  x=.323+speed*(t-.25)
  y=.786+.5*g*(t-.25)*(.75-t)
 else:
  if t<.25:
   x,y=CubicHermiteSpline([0.,.122,.25],[[0.,.886],[.031,.652],[.323,.786]],
        [[0.,0.],[1.02,0.],[speed,.25*g]])(t)
  else:
   x,y=CubicHermiteSpline([.75,.876,1.],[[2.037,.786],[2.341,.646],[2.36,.886]],
        [[speed,-.25*g],[.94,0.],[0.,0.]])(t)
 hip=V([x-root,y,-.025*np.sin(np.pi*t)**2])
 # Each ankle remains fixed in battlefield coordinates through its plant.
 # Preload over the right leg, raise the lead knee and absorb on the left.
 left=path([[0,.215,0,0],[.1,.215,0,0],[.18,.397,.173,.048],[.25,.663,.29,.095],
            [.37,1.054,.457,.101],[.49,1.515,.487,.067],[.61,1.965,.339,.034],
            [.69,2.345,.232,.012],[.746,2.554,.061,.001],[.77,2.575,0,0],[1,2.575,0,0]],t)
 right=path([[0,-.218,0,0],[.23,-.218,0,0],[.254,-.197,.061,-.001],[.31,.012,.232,-.012],
             [.39,.395,.309,-.061],[.51,.845,.417,-.077],[.63,1.306,.429,-.047],
             [.75,1.697,.317,-.024],[.82,1.963,.185,-.019],[.9,2.142,0,0],[1,2.142,0,0]],t)
 feet={};tilt={}
 for k,step,z,s in [('L',left,.158,1.),('R',right,-.158,-1.)]:
  feet[k]=step+[-root,.112,z]
  tilt[k]=euler(13,22 if k=='R' else 12,-5*s)
  tilt[k]=weighted(tilt[k],smooth(step[1]/.26))
 return hip,feet,tilt

def pose(name,duration,hit,motion,t):
 weight=smooth(t/.215)*smooth((duration-t)/.285)
 strike=name in ['Slash','Heavy']
 block=name=='Block'
 leap=name=='Evade'
 run=name=='Approach'
 guard=name=='Guard'
 # World-space targets in the calibrated hero frame. Donor geometry is re-solved
 # with the actual Abhimanyu arm and shin lengths after time warping.
 sourcepath={
 'Guard':[[0,0],[2,60]],'Slash':[[0,0],[.32,2.2],[.55,7.3],[.75,11],[1.2,26]],
 'Heavy':[[0,0],[.44,8.0],[.62,12.1],[.75,14.64],[.95,17.8],[1.5,32]],
 'Block':[[0,0],[.4,9],[.5,11],[.62,14],[1,25]],
 'Dodge':[[0,0],[.42,7.8],[.63,15],[1,23]],
 'Approach':[[0,0],[1,30]]}
 f=path(sourcepath['Dodge' if name=='Evade' else name],t)[0];m=sample(motion,f)
 src=gw['0780'] if run else gw['0019']
 ak=sample(src,22+30*t if run else f if guard else 0)
 a0=sample(gw['0019'],0)
 chest=m['L_UpperArm']-m['R_UpperArm']
 up=unit(m['Neck']-m['Pelvis'])
 sway=m['Pelvis'][1]-motion['Pelvis'][0,1]
 mh=yaw(m['L_Thigh']-m['R_Thigh'])
 # Base guard, feet in a fighting stance
 hip=V([0.,.886,.0]);ht=V([-10.,1.,0.]);ct=V([-17.,8.,0.])
 right=V([-.205,-.302,.279]);left=V([.01,-.206,.302])
 swordrot=V([-28.,46.,17.]);shrot=V([18.,-9.,-10.])
 feet={'L':V([.215,.112,.158]),'R':V([-.218,.112,-.158])}
 if guard or run:
  shoulder=ak['JOLeftUpperArm1']-ak['JORightUpperArm1']
  o=ak['joPelvis1']-a0['joPelvis1']
  ht1=V([yaw(ak['JOLeftUpperLeg1']-ak['JORightUpperLeg1'])*.46,3.,0.])
  ct1=V([yaw(shoulder)*.44-12.,11.,0.])
  if guard:
   b0=sample(motion,0)
   def d(k):return m[k]-b0[k]-m['Pelvis']+b0['Pelvis']
   hip1=hip+o*[.50,.60,.4]+[0,sway*.3,0]
   right1=right+d('R_Hand')*.56;left1=left+d('L_Hand')*.63
   ct1=ct+[.58*(yaw(shoulder)-yaw(a0['JOLeftUpperArm1']-a0['JORightUpperArm1'])),0,-d('Neck')[0]*70]
   ht1=ht+[o[0]*36,0,0]
   sr1=swordrot+V([d('R_Hand')[0],d('R_Hand')[1],0])*83
   sl1=shrot+V([d('L_Hand')[0],d('L_Hand')[1],0])*86
   weight=smooth((duration-t)/.65)
  else:
   # One stride. The two leg lifts follow the source ankle heights.
   for k,side,delay in [('L','Left',.5),('R','Right',0.)]:
    phase=np.clip((t-delay)*2,0,1)
    step=ak['JO'+side+'Ankle1']-ak['joPelvis1']
    feet[k][2]+=.88*(smooth(phase)-t)
    feet[k][1]+=np.sin(phase*np.pi)*np.clip(.075+(step[1]+.71)*.39,.039,.123)
    feet[k][0]+=np.sin(phase*np.pi)*step[0]*.31
   hip1=V([.045*np.sin(2*np.pi*t),.863+o[1]*.53,0.])
   right1=right+[.02,.017,-.04]+(ak['JORightWrist1']-ak['JORightUpperArm1'])*.19
   left1=left+(ak['JOLeftWrist1']-ak['JOLeftUpperArm1'])*.14
   sr1=swordrot+[0.,np.sin(2*np.pi*t)*9.,0.];sl1=shrot
 else:
  r=m['R_Hand']-m['R_UpperArm'];l=m['L_Hand']-m['L_UpperArm']
  spin=yaw(chest)
  torso=V([spin*.57,np.degrees(np.arcsin(up[2]))*.63,-np.degrees(np.arcsin(up[0]))*.56])
  ht1=V([np.clip(mh*.31,-23,22),2,torso[2]*.2])
  if strike:
   # Shoulder, hand extension and body lean are derived from Marius.
   # Retain a shield in the offhand, leaving the cutting arc clear.
   if name=='Slash':
    rh=path([[0,*right],[.28,-.36,-.14,.02],[.4,-.44,.05,.12],[.55,-.06,-.095,.52],
             [.72,.45,-.21,.165],[.88,.33,-.31,.22],[1.09,-.135,-.32,.34],[duration,*right]],t)
    sr1=path([[0,*swordrot],[.23,-72,31,39],[.38,-110,39,61],[.46,-65,32,72],[.55,15,1,78],
              [.64,80,-12,79],[.75,108,-19,64],[.95,65,-23,44],[1.1,5,7,30],[duration,*swordrot]],t)
    power=path([[0,0],[.24,-.62],[.55,1],[.72,.77],[duration,0]],t)[0]
    hip1=V([up[0]*.17,.87+sway*.33,.061*power])
    ct1=torso+[0,2,0]
   else:
    rh=path([[0,*right],[.3,-.345,-.11,.075],[.54,-.14,.39,.24],[.64,-.066,.395,.29],
             [.75,-.065,-.07,.53],[.94,.16,-.42,.24],[1.25,-.195,-.28,.32],[duration,*right]],t)
    sr1=path([[0,*swordrot],[.26,-57,38,27],[.49,-35,89,14],[.61,-14,117,19],[.69,0,65,14],
              [.75,12,7,6],[.85,24,-27,10],[1.,47,-31,30],[1.26,-27,19,16],[duration,*swordrot]],t)
    power=path([[0,0],[.25,-.6],[.62,.35],[.78,1],[1,.68],[duration,0]],t)[0]
    hip1=V([up[0]*.118,.88+sway*.39,.077*power])
    ct1=torso+[0,2,0]
   right1=mix(rh,r*.94,.34)
   right1+=V([-.189,.048,-.072] if name=='Slash' else [-.194,.077,-.066])*np.exp(-((t-hit)/.107)**2)
   left1=mix([.13,-.245,.18],l*.89,.39)
   sl1=V([np.clip(32+spin*.36,-14,76),-4,-22])
  elif block:
   hip1=V([-.026,.848+sway*.25,.05-.09*smooth((t-.48)/.12)])
   ct1=mix([-30,13,2],torso,.37)
   right1=mix([-.22,-.29,.093],r,.38)
   left1=mix([-.195,-.09,.31],l*.86,.47)
   left1[2]-=.12*np.exp(-((t-.592)/.059)**2)
   sl1=V([-5,2-14*np.exp(-((t-.597)/.056)**2),-14]);sr1=V([-54,40,34])
  else:
   hip1=V([up[0]*.23,.817+sway*.23,-.094*smooth((t-.17)/.27)])
   ct1=torso+[0,-13,11]
   right1=mix([-.295,-.32,.13],r,.62)
   left1=mix([.135,-.193,.24],l,.57)
   sl1=V([28,-11,-23]);sr1=V([-65,23,31])
 hip=mix(hip,hip1,weight)
 h=euler(*mix(ht,ht1,weight));c=euler(*mix(ct,ct1,weight))
 right=mix(right,right1,weight);left=mix(left,left1,weight)
 sy,se,sr=mix(swordrot,sr1,weight);shrot=mix(shrot,sl1,weight)
 if leap:hip,feet,tilt=evade(t)
 # Ground lock by projecting the pelvis down into the two ankle reach spheres.
 for k in 'LR':
  d=h.apply(local['Thigh.'+k])-feet[k];dx,dy,dz=d+hip
  reach=norm(local['Shin.'+k])+norm(local['Foot.'+k])-.005
  hip[1]=min(hip[1],np.sqrt(max(0,reach**2-dx*dx-dz*dz))-d[1])
 pos={'Hips':hip};rot={'Hips':h}
 def bone(k,q):
  p=parent[k];pos[k]=pos[p]+rot[p].apply(local[k]);rot[k]=q
 bone('Spine',h*weighted(h.inv()*c,.49));bone('Chest',c)
 face=euler(*mix([0,4,0],(ct1-ct if guard else ct1)*[.105,.27,.26]+V([0,4,0] if guard else [0,0,0]),weight))
 bone('Neck',c*weighted(c.inv()*face,.47));bone('Head',face)
 def segment(k,v):
  p=parent[k];q=rot[p]*rest[p].inv()*rest[k]
  rot[k]=align(q.apply([0,1,0]),v)*q
 def chain(i,j,k,end,pole):
  bone(i,R.identity())
  mid,goal=solve(pos[i],end,pole,norm(local[j]),norm(local[k]))
  segment(i,mid-pos[i]);bone(j,R.identity());segment(j,goal-mid);bone(k,R.identity())
 for k,side,s in [('L','Left',1),('R','Right',-1)]:
  knee=unit(ak['JO'+side+'LowerLeg1']-ak['JO'+side+'UpperLeg1'])
  knee0=unit(a0['JO'+side+'LowerLeg1']-a0['JO'+side+'UpperLeg1'])
  knee=mix(knee0,knee,weight)
  pole=V([.42*s,0,1.])+knee*.41
  if leap:pole[0]+=.21*np.sin(np.pi*t)**2
  chain('Thigh.'+k,'Shin.'+k,'Foot.'+k,feet[k],pole)
  rot['Foot.'+k]=rest['Foot.'+k]
  bone('Toe.'+k,rest['Toe.'+k])
  if leap:
   rot['Foot.'+k]=tilt[k]*rot['Foot.'+k]
   rot['Toe.'+k]=tilt[k]*rot['Toe.'+k]
  clav='Clavicle.'+k
  bone(clav,c*rest['Chest'].inv()*rest[clav])
  shoulder=pos[clav]+rot[clav].apply(local['UpperArm.'+k])
  elbow=m[k+'_Forearm']-m[k+'_UpperArm']
  pole=V([s*.62,-1.,-.31])+unit(elbow)*weight*(.42 if not guard else .0)
  chain('UpperArm.'+k,'ForeArm.'+k,'Hand.'+k,shoulder+(left if k=='L' else right),pole)
 wrist=pos['Hand.R']
 q=euler(sy,-se,sr)*R.from_euler('x',90,degrees=True)
 if strike:
  # Find a point on the curved edge at the correct radius and arc the blade
  # onto the opponent’s sternum while retaining both hand socket transforms.
  tangent=V([10.,-4.,0.]) if name=='Slash' else V([3.,-9.5,0.])
  aim=target+tangent*(t-hit)
  reach=norm(aim-wrist)
  if name=='Slash':
   roll=path([[0,0],[.26,36],[.41,99],[.55,159],[.71,168],[.86,129],[1.06,29],[duration,0]],t)[0]
  else:
   roll=path([[0,0],[.26,8],[.46,31],[.6,-13],[.75,-75],[.91,-26],[1.2,65],[duration,0]],t)[0]
  q=q*R.from_euler('y',roll,degrees=True)
  arm=unit(wrist-pos['ForeArm.R'])
  energy=np.exp(-((t-hit)/.085)**2)
  edge=edge_at(np.clip(reach,.43,.88))
  correction=align(q.apply(grip+edge),aim-wrist)
  q=weighted(correction,energy)*q
  # Limit flexion in the recovery, leaving contact unchanged.
  grip_angle=align(q.apply(grip),arm)
  q=weighted(grip_angle,max(0,1-np.deg2rad(56)/max(grip_angle.magnitude(),.001))*(1-energy))*q
 rot['Hand.R']=q*sw.inv()
 rot['Hand.L']=euler(*shrot)*sh.inv()
 tip=wrist+q.apply(grip+point)
 centre=pos['Hand.L']+rot['Hand.L'].apply(local[shield])
 res={k:((rot[parent[k]].inv()*v) if k!='Hips' else v).as_quat() for k,v in rot.items()}
 return res,pos,tip,centre

def build():
 out={'fps':FPS,'clips':{}}
 for name,duration,hit,src in [
   ('Slash',1.2,.55,'marius/evr_stand_com_shld_atk_quik_01_lf_to_rf_01'),
   ('Heavy',1.5,.75,'mrus_com_a_to_c_swd_atk_fwd_01'),
   ('Block',1.,.5,'mrus_com_idle_arrw_dflct_0'),
   ('Dodge',1.,.5,'marius/evr_stand_com_shld_dodge_bwd_01'),
   ('Approach',1.,.5,'mrus_com_idle_lf_01'),
   ('Guard',2.,1.,'mrus_com_idle_lf_01'),
   ('Evade',1.,.5,'marius/evr_stand_com_shld_dodge_bwd_01')]:
  frames=[pose(name,duration,hit,mr[src],t) for t in np.linspace(0,duration,int(FPS*duration)+1)]
  rots={}
  for k in frames[0][0]:
   series=np.array([f[0][k] for f in frames])
   for i in range(1,len(series)):
    if np.dot(series[i-1],series[i])<0:series[i]*=-1
   rots[k]=series
  conv=lambda z:np.round(z,7).tolist()
  out['clips'][name]=dict(duration=duration,contact=hit,source=src,gow='0780' if name=='Approach' else '0019',rotations={k:conv(v) for k,v in rots.items()},hips=conv([f[1]['Hips'] for f in frames]),tip=conv([f[2] for f in frames]),shield=conv([f[3] for f in frames]))
  f=frames[round(hit*FPS)]
  if name in ('Slash','Heavy'):
   out['clips'][name].update(contactPoint=target.tolist(),edge=conv(edge_at(norm(target-f[1]['Hand.R']))))
  if name=='Approach':out['clips'][name]['stride']=.88
  if name=='Evade':out['clips'][name].update(lateral=2.36,airborne=[.25,.75])
  print(name, 'wrist',f[1]['Hand.R'].round(3),'tip',f[2].round(3),'shield',f[3].round(3),'min y',round(min(t[2][1] for t in frames),3))
  for k,v in rots.items():
   mag=np.rad2deg((R.from_quat(v[:-1]).inv()*R.from_quat(v[1:])).magnitude())
   if np.max(mag)>30:print('   fast turn',k,np.argmax(mag),np.round(max(mag),2))
 Path('hero-temp.json').write_text(json.dumps(out,separators=(',',':'),allow_nan=False))
 Path('hero-temp.json').replace('hero.json')
if __name__=='__main__':build()

