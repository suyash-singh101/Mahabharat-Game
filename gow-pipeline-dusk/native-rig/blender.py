"""Verify the native take in Blender, then pack an editable copy."""
from pathlib import Path
import json
import bpy
from mathutils import Vector
p=Path.cwd()
glb=p/'assets'/'Abhimanyu-Grip.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene;s.render.fps=30;s.render.fps_base=1.
assert bpy.ops.import_scene.gltf(filepath=str(glb),import_pack_images=True,bone_heuristic='BLENDER')=={'FINISHED'}
armatures=[o for o in s.objects if o.type=='ARMATURE']
print('rigs',[(o.name,len(o.data.bones))for o in armatures])
rig=max(armatures,key=lambda o:len(o.data.bones))
assert all(k in rig.data.bones for k in ['JOLeftWrist1','JORightWrist1','joPelvis1','ZeroJoint','JoHead1'])
actions=list(bpy.data.actions);print('actions',[(a.name,list(a.frame_range))for a in actions][:8])
for a in actions:a.use_fake_user=True
a=next(a for a in actions if a.name=='axeMeleeCombo02')
ad=rig.animation_data
for tr in ad.nla_tracks:tr.mute=True
ad.action=a
if not ad.action_slot:ad.action_slot=a.slots[0]
s.frame_start=0;s.frame_end=158
for o in s.objects:o.select_set(False)
bpy.context.view_layer.objects.active=rig
pts=[]
for frame in [0,8,17,30,42,60,70,95,114,137,158]:
 s.frame_set(frame);bpy.context.view_layer.update()
 def coord(n):return (rig.matrix_world@rig.pose.bones[n].matrix).translation
 pts.append(dict(frame=frame,root=list(coord('ZeroJoint')),head=list(coord('JoHead1')),wrist=list(coord('JORightWrist1'))))
d=(Vector(pts[-1]['root'])-Vector(pts[0]['root'])).length
print('Travel',d,pts[0])
assert abs(d-4.9228987)<.002
s.frame_set(30)
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active;v.region_3d.view_distance=6.7
   v.region_3d.view_location=Vector((0,-2.10,1.02))
   v.region_3d.view_rotation=Vector((.92,.27,-.125)).to_track_quat('-Z','Y')
   v.overlay.show_overlays=False;v.shading.type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.file.pack_all()
dest=glb.with_suffix('.blend')
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(dest))
assert bpy.context.scene.frame_end==158
assert not [x.name for x in bpy.data.images if x.source=='FILE' and not x.packed_file]
(p/'captures'/'Vanguard'/'blender.json').write_text(json.dumps(dict(version=bpy.app.version_string,actions=[a.name for a in bpy.data.actions],rootTravelM=d,bones=max(len(o.data.bones)for o in bpy.context.scene.objects if o.type=='ARMATURE'),poses=pts),indent=2))
