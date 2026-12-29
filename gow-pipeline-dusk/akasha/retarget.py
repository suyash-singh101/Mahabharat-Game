"""Constrained transfer of the four locomotion clips to the warhorse.

The distal constraint is exact by construction: solve backwards from the
hoof, over the whole loop, for the four segment angles. A mobile scapula
and limited sliding at the hip accommodate the longer humerus and shorter
hind cannon. Balance guide positions, joint angles and cyclic acceleration.
Distances are metres. Source and target +z are both caudal.
"""
from pathlib import Path
import os
import json
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.interpolate import CubicSpline, PchipInterpolator

doc=json.loads(Path('work/akash/input-motion.json').read_text())
ref=doc['reference']
deg=np.pi/180
sides=['BL','BR','FL','FR']
N=144
t=np.arange(N)/N
D1=sparse.diags([np.ones(N-1),-np.ones(N),1.],[1,0,1-N],shape=(N,N)).tocsr()
D2=-D1.T@D1

def ease(x):
    x=np.clip(x,0,1)
    return x*x*(3-2*x)

def angle(v):
    return np.arctan2(v[...,1],v[...,0])

def unit(a):
    return np.stack([np.cos(a),np.sin(a)],-1)

def solve(x,length,rest,goals,goal_angles,front,at_rest):
    sign=1 if front else -1
    # Mobilities, as allowed displacement in metres and angle in degrees.
    sigma=np.array([[.015,.026],[.101,.128],[.106,.106],[.059,.069]])
    angular=np.array([22.,17.,13.,19.])*deg
    if at_rest:
        sigma*=.4
    nvar=x.size
    d1=sparse.kron(D1,sparse.eye(4))
    d2=sparse.kron(D2,sparse.eye(4))
    # Tikhonov penalties on velocity and acceleration, continuous at the seam.
    reg=(d1.T@d1/.129**2+d2.T@d2/.011**2).tocsc()
    p4=goals[:,4]
    def fk(q):
        rods=length[None,:,None]*unit(q)
        return p4[:,None,:]+np.cumsum(rods[:,::-1],axis=1)[:,::-1],rods
    jmask=np.triu(np.ones((4,4)))[None,:,:,None]
    ident=np.broadcast_to(np.eye(4),(N,4,4))
    offset=np.repeat(np.arange(N)[:,None],4,axis=1)*4
    ids=offset+np.arange(4)
    for iteration in range(19):
        actual,rods=fk(x)
        deriv=np.stack([-rods[:,:,1],rods[:,:,0]],2)
        J=(jmask*deriv[:,None]).transpose(0,1,3,2)/sigma[None,:,:,None]
        value=(actual-goals[:,:4])/sigma[None,:,:]
        vals=[value.reshape(N,8),(x-goal_angles)/angular]
        jac=[J.reshape(N,8,4),ident/angular[None,:,None]]
        # Do not pull a closed elbow through the brisket, or the stifle
        # up through the flank. The motion source has a much thinner barrel.
        excess=actual[:,1,0]-(1.027 if front else 1.134)-(goals[:,0,0]-rest[0,0])
        vals.append(np.maximum(excess,0)[:,None]/.046)
        jac.append(J[:,1:2,0,:]*sigma[1,0]*(excess>0)[:,None,None]/.046)
        def bound(w,low,hi,std):
            w=np.array(w)/deg
            turn=x@w
            d=turn-np.clip(turn,low,hi)
            vals.append(d[:,None]/std)
            jac.append((d!=0)[:,None,None]*w[None,None,:]/std)
        bound([1,0,0,0],-74. if front else -30.,22. if front else 77.,4.)
        bound([0,1,0,0],-36. if front else -81.,79. if front else 3.,4.)
        bound([-sign,sign,0,0],16.,132.,3.)
        bound([0,sign,-sign,0],2 if front else 19,111 if front else 106,2.5)
        bound([0,0,1,-1],-87.,35.,4.8)
        bound([0,0,0,1],-105,76,7)
        q=np.concatenate(jac,1)
        r=np.concatenate(vals,1)
        A=np.einsum('nki,nkj->nij',q,q)
        b=np.einsum('nki,nk->ni',q,r)
        blocks=sparse.bsr_matrix((A,np.arange(N),np.arange(N+1)),shape=(nvar,nvar))
        step=spsolve(blocks.tocsc()+reg+sparse.eye(nvar)*.079,b.ravel()+reg@x.ravel())
        x-=np.clip(step.reshape(x.shape),-.415,.415)*(.77 if iteration<14 else .54)
    return x,fk(x)[0]

def retarget(label,clip):
    frames=clip['frames']
    phase=np.array(clip['phase'])
    idle=label=='Idle'
    fast=label=='Gallop'
    keys=len(frames)
    def track(j):
        return np.array([r[j] for r in frames])
    def fit(a):
        return CubicSpline(np.r_[phase,1.],np.concatenate([a,a[:1]]),bc_type='periodic')(t)
    def monotone(a):
        return PchipInterpolator(np.r_[phase-1,phase,phase+1],np.concatenate([a,a,a]))(t)
    def delta(j):
        return fit(track(j))-np.array(ref[j])
    hips,chest,head=map(delta,['Hips','Chest','Head'])
    stride=0 if idle else np.median(np.concatenate([steps(track(k),ref[k],phase) for k in sides]))
    scale=1.057 if fast else 1.095
    # Height and pitch are taken from the line between hips and chest.
    # Keep the draft horse's longer back under the pad of the cross-piece.
    body=np.zeros((N,7))
    body[:,0]=scale*hips[:,0]
    body[:,1]=scale*(.416*hips[:,1]+.584*chest[:,1])-(.043 if fast else .012 if not idle else 0)
    body[:,2]=scale*(.44*hips[:,2]+.56*chest[:,2])
    body[:,3]=np.arctan2(chest[:,1]-hips[:,1],1.063)*1.21
    body[:,4]=.59*hips[:,4]+.41*chest[:,4]
    body[:,5]=.68*hips[:,5]+.32*chest[:,5]
    # The larger horse has one long cervical joint. Match the direction
    # of the three flexible joints, and the independent angle at the poll.
    neck=(.28*delta('Neck1')+.43*delta('Neck2')+.29*delta('Neck3'))[:,3:6]
    neck[:,0]=.824*neck[:,0]+.176*body[:,3]
    parts=[body[:,:6],neck,head[:,3:6]]
    for name in ['Ear_L','Ear_R','Tail1','Tail2','Tail3','Tail4','Tail5']:
        parts.append(delta(name)[:,3:6])
    print(label,keys,'keys, travel',round(stride,5),'scaled',round(stride*scale,5))
    bands=[]
    for leg in sides:
        front=leg[0]=='F'
        raw=track(leg)
        base=np.array(ref[leg])
        src=fit(raw)
        point=np.array(doc['target'][leg]['markers'])
        hoof=np.array(doc['target'][leg]['points'])
        rest=point[:,1:]
        links=rest[:4]-rest[1:5]
        length=np.linalg.norm(links,axis=1)
        neutral=angle(links)
        v=base[:3,1:3]-base[1:,1:3]
        sample=angle(v)
        angles=src[:,:3,3]+sample
        angles=angles+(neutral[:3]-sample)*(.69 if not idle else 1.)
        # Source contact times come from the fetlock moving backwards at
        # exactly road speed. Include the foot roll, but do not treat the
        # entire flight curve as a treadmill.
        h=raw[:,3]
        base_foot=base[3]
        on=np.abs(h[:,1]-base_foot[1])<.007
        planted=np.ones(N,dtype=bool);blend=np.ones(N)
        if idle:
            start,span,middle,anchor=0.,1.,0.,0.
            shift=np.zeros(N)
        else:
            start_id=np.where(on&~np.roll(on,1))[0][0]
            end_id=np.where(on&~np.roll(on,-1))[0][0]
            start=phase[start_id];span=(phase[end_id]-start)%1
            z=h[:,2]-base_foot[2]
            # The forward station of a flat hoof in the middle of support.
            # Extend the interval to the first roll at either end.
            middle=start+.5*span
            anchor=np.median((z-stride*((phase-middle+.5)%1-.5))[on])
            d=(t-middle+.5)%1-.5
            pad=.097 if fast and front else (.031 if fast else .014)
            half=.5*span+.5*pad
            planted=np.abs(d)<=half
            blend=1.-ease((np.abs(d)-half)/(.103 if fast else .061))
            shift=(src[:,3,2]-base_foot[2])*(1.-blend)+(anchor+stride*d)*blend
            start=(middle-half)%1;span=2*half
        bands.append([start,span,rest[5,1]+anchor*scale])
        # Pitch of the authored hoof. Tilt around the actual low point
        # of the sculpted horn, not an arbitrary pivot above the ground.
        pitch=monotone(h[:,3])
        pitch*=1.-blend
        off=hoof-rest[4]
        pivot=np.cos(pitch)[:,None]*off[:,0]-np.sin(pitch)[:,None]*off[:,1]
        floor=-pivot.min(axis=1)
        swing=monotone(np.maximum(0,h[:,1]-base_foot[1]))
        ankle_to_foot=base_foot[1]-rest[4,0]
        dy=ankle_to_foot*(1.-np.cos(pitch))+.032*np.sin(pitch)
        rise=np.maximum(0.,swing*scale+dy+rest[4,0]-floor)*(1.-blend)
        if fast: rise*=.935 if front else .876
        ankle=np.array([floor+rise,rest[4,1]+shift*scale-ankle_to_foot*np.sin(pitch)-.032*(np.cos(pitch)-1)]).T
        # Fair the vertical profile across the rolling support patch.
        for _ in range(4):
            ankle[:,0]=np.maximum(floor,.25*np.roll(ankle[:,0],-1)+.5*ankle[:,0]+.25*np.roll(ankle[:,0],1))
        ankle[planted,0]=floor[planted]
        ankle[:,0]-=.003
        spring=neutral[3]+.55*pitch+.31*src[:,2,3]
        gait=np.column_stack([angles,spring])
        goals=np.zeros((N,5,2))
        goals[:,:4]=rest[None,:4]+scale*(src[:,:,:][:,:,1:3]-base[None,:,1:3])
        y,z=rest[0]-[1.42,0.]
        cs,sn=np.cos(body[:,3]),np.sin(body[:,3])
        goals[:,0,0]=1.42+y*cs-z*sn+body[:,1]+(.065 if front and fast else -.004 if fast else 0)
        goals[:,0,1]=z*cs+y*sn+body[:,2]+(.218 if front else .117)*shift
        goals[:,4]=ankle
        q,pos=solve(gait.copy(),length,rest,goals,gait,front,idle)
        flex=(q[:,1]-q[:,2])/deg*(1 if front else -1)
        dist=np.linalg.norm(goals[:,0]-pos[:,0],axis=1)
        print(' ',leg,'stance',round(1000*span*clip['duration']),'ms',
              'swing',round(1000*rise.max()),'mm',
              'shift',round(1000*dist.max()),'mm',
              'flex',round(flex.min()),round(flex.max()),'degrees')
        parts.append(np.column_stack([ankle,pitch,q]))
    return np.concatenate(parts,1),bands,float(stride*scale)

def steps(track,rest,phase):
    hoof=track[:,3]
    flat=np.abs(hoof[:,1]-rest[3][1])<.007
    dz=(np.roll(hoof[:,2],-1)-hoof[:,2])/np.diff(np.r_[phase,1])
    return dz[flat&np.roll(flat,-1)]

payload=[]
for key,clip in doc['clips'].items():
    data,bands,length=retarget(key,clip)
    row=np.asarray(data,dtype='<f4')
    assert np.all(np.isfinite(row)) and row.shape==(N,61)
    payload.extend([np.array([N,row.shape[1],clip['duration'],length],'<f4').tobytes(),
                    np.array(bands,'<f4').tobytes(),row.tobytes()])
dst=Path(os.getenv('MOTION','assets/Akasha/Arabian.bin'))
dst.write_bytes(b''.join(payload))
print('Stored retargeted motion',dst,dst.stat().st_size,'bytes')

