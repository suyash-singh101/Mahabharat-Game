# Abhimanyu combat motion

`hero.json` drives the original Yuva rig in `../assets/Abhimanyu.glb`. Each clip stores 21 local bone rotations, absolute XYZW, plus local hips positions. The two extra rig joints are the original quiver and scarf sockets. The talwar, shield and gloves retain their authored hand offsets. The asset and source libraries are read only.

Apply the clip after the hero's initial calibration. At time `t` in seconds, use frame `t * fps`, slerp rotations and linearly interpolate hips. The final frame is included. Every clip meets the first Guard pose at both ends. Each strike stores its actual steel mesh contact coordinate in `edge`, corresponding to `contactPoint` in hero space at time `contact`. The other contact times mark the representative poses. The approach moves 0.88 m along +Z over one cycle when the root advances linearly. The runtime controls root travel for every clip. For Evade, apply `2.36 * smoothstep(0, 1, t)` metres along local +X at a fixed yaw over exactly one second. A right-foot push and left-foot landing surround a half-second airborne interval from 0.25 to 0.75 s. The pelvis compensates for the runtime easing to maintain constant lateral speed and a gravitational arc in flight.

| Clip | Seconds | Key instant | Donor contribution |
|---|---:|---:|---|
| Slash | 1.20 | 0.55 | Ryse quick shield and sword attack |
| Heavy | 1.50 | 0.75 | Ryse forward sword attack |
| Block | 1.00 | 0.50 | Ryse arrow deflection |
| Dodge | 1.00 | 0.50 | Ryse backward dodge |
| Approach | 1.00 | 0.50 | Ragnarök Atreus 0780 stride and Ryse idle elbow directions |
| Evade | 1.00 | 0.50 | Dodge upper body with a lateral leap solved for this rig |
| Guard | 2.00 | 1.00 | Ragnarök Atreus 0019 and Ryse Marius idle |

The full donor clip names are in the JSON. `extract.py` samples the supplied Ryse `mrus_base.glb`, Ragnarök `Rotation-Lab-v2/Atreus-Motions.glb` and hero rig. `generate.py` maps donor shoulder and hip turns, reach, weight shifts and elbow or knee planes onto the hero. It adds authored wrist arcs, re-solves limb lengths with two-bone IK and places a steel triangle edge through [0, 1.19, 1.35] m on both cuts. Donor root travel is excluded.

## Rebuild and check

From this directory, using the existing local Python environment with NumPy and SciPy, run

```sh
PYTHON=../../.tools/Hunyuan3D-2/.venv/bin/python
"$PYTHON" -B generate.py
"$PYTHON" -B verify.py
```

The optional CPU mesh checks also use Pillow and Numba.

```sh
"$PYTHON" -B check.py -65
"$PYTHON" -B check.py 25
```

`pose-65.jpg` and `pose25.jpg` show the skinned mesh with diagnostic colors. The 529 exported poses pass quaternion continuity, seam, support ankle, blade position and shield clearance checks. Both strikes put the steel edge within 0.001 mm of the nominal target in the unblended, calibrated rig. The shield test samples blade vertices against a thick disk. Terrain, root retiming, facial layers, opponent timing and actual rendering frame rates require separate checks in the integrated battlefield. The 60 Hz sampling rate is independent of rendering performance.
