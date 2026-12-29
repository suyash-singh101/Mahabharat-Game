"""Pack and reopen an editable 60 Hz blocking file from the running viewer."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector,Quaternion
root=Path(__file__).resolve().parent
tmp=root/'work/stage'
cast=['Abhimanyu','Spearman-A','Spearman-B','Archer-A','Archer-B','Elephant-A','Elephant-B']
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.fps=60
sc.render.resolution_x,sc.render.resolution_y=1920,1080
sc.render.resolution_percentage=100
sc.frame_start=0
sc.frame_end=989
sc.sync_mode='FRAME_DROP'
sc.world=bpy.data.worlds.new('Dusk')
sc.world.color=(.28,.22,.21)
for name in cast:
    old=set(sc.objects)
    status=bpy.ops.import_scene.gltf(filepath=str(tmp/(name+'.glb')),import_pack_images=True)
    assert 'FINISHED' in status
    rig,=[o for o in sc.objects if o not in old and o.type=='ARMATURE']
    rig.name=name+' • Rig'
    rig.show_in_front=False
    for o in set(sc.objects)-old:
        if o.type=='MESH' and name!='Abhimanyu':
            for m in o.data.materials:
                if m and o.data.color_attributes:
                    m.use_nodes=True
                    nodes=m.node_tree.nodes
                    p=nodes.get('Principled BSDF')
                    if p:
                        attr=nodes.new('ShaderNodeVertexColor')
                        attr.layer_name=o.data.color_attributes[0].name
                        m.node_tree.links.new(attr.outputs['Color'],p.inputs['Base Color'])
                        p.inputs['Metallic'].default_value=.22
                        p.inputs['Roughness'].default_value=.47
    print('Packed',name,len(rig.data.bones))
def mat(label,color,metal=.1):
    m=bpy.data.materials.new(label)
    m.diffuse_color=(*color,1)
    m.metallic=metal
    m.roughness=.6
    return m
bpy.ops.mesh.primitive_plane_add(size=120,location=(0,0,-.021))
sand=bpy.context.object
sand.name='Rehearsal floor'
sand.data.materials.append(mat('Sand',(.235,.115,.046),.02))
bpy.ops.object.light_add(type='SUN',rotation=(.96,-.27,-.54),location=(1,5,7))
sun=bpy.context.object
sun.data.energy=4.8
sun.data.angle=.068
sun.data.color=(1,.73,.46)
bpy.ops.object.light_add(type='AREA',location=(.4,-1.6,4.4))
bpy.context.object.data.energy=320
bpy.context.object.data.size=6
bpy.ops.object.camera_add()
cam=bpy.context.object
cam.name='Film • First ring'
sc.camera=cam
cam.data.clip_start=.08
cam.data.clip_end=300
cam.data.sensor_fit='HORIZONTAL'
cam.rotation_mode='QUATERNION'
def arrow(index):
    bpy.ops.object.empty_add(type='ARROWS')
    a=bpy.context.object
    a.name='Projectile '+str(index)
    a.rotation_mode='QUATERNION'
    bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=.008,depth=.782,location=(0,-.419,0),rotation=(-math.pi*.5,0,0))
    o=bpy.context.object
    o.parent=a
    o.data.materials.append(mat('Reed',(.17,.061,.016)))
    bpy.ops.mesh.primitive_cone_add(vertices=5,radius1=.024,radius2=0,depth=.087,location=(0,-.0435,0),rotation=(-math.pi*.5,0,0))
    o=bpy.context.object
    o.parent=a
    o.data.materials.append(mat('Iron',(.16,.16,.16),.7))
    return a
arrows=[arrow(i) for i in (1,2)]
corr=Quaternion((1,0,0),math.pi*.5)
def animate(node,i,p,q):
    node.location=corr@Vector(p)
    rot=corr@Quaternion((q[3],*q[:3]))
    if node.rotation_quaternion.dot(rot)<0:rot.negate()
    node.rotation_quaternion=rot
    node.keyframe_insert('location',frame=i)
    node.keyframe_insert('rotation_quaternion',frame=i)
film=json.loads((tmp/'film.json').read_text())
for i,sample in enumerate(film):
    p,q,f=sample['camera']
    animate(cam,i,p,q)
    cam.data.lens=36*9/32/math.tan(math.radians(f)/2)
    cam.data.keyframe_insert('lens',frame=i)
    for node,v in zip(arrows,sample['arrows']):
        if v: animate(node,i,*v)
        node.scale=(1,1,1) if v else (0,0,0)
        node.keyframe_insert('scale',frame=i)
for t,label in [(0,'First rank'),(1.45,'Deflect'),(2.98,'Cut'),(4.48,'Finish'),(5.59,'Release'),(5.95,'Intercept'),(7.53,'Evade'),(9.85,'Second guard'),(11.45,'Cut II'),(12.96,'Finish II'),(14.74,'Last arrow')]:
    sc.timeline_markers.new(label,frame=round(60*t))
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            s=area.spaces.active
            s.overlay.show_overlays=False
            s.shading.type='MATERIAL'
            s.clip_start=.02
            if s.region_3d:
                s.region_3d.view_perspective='CAMERA'
                s.region_3d.view_camera_zoom=14
sc.frame_set(92)
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
dest=root/'assets'/'First-Ring.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(dest))
sc=bpy.context.scene
rigs=[o for o in sc.objects if o.type=='ARMATURE']
assert len(rigs)==7
packed=[im for im in bpy.data.images if im.type=='IMAGE' and im.source=='FILE']
assert packed and all(im.packed_file for im in packed)
report={'blender':bpy.app.version_string,'fps':sc.render.fps,'range':[sc.frame_start,sc.frame_end],'actors':{},'packedImages':len(packed)}
for o in rigs:
    report['actors'][o.name]={'bones':len(o.pose.bones),'positions':[]}
for i in [0,87,179,269,357,452,524,591,687,778,884,989]:
    sc.frame_set(i)
    bpy.context.view_layer.update()
    for o in rigs:
        assert all(math.isfinite(x) for b in o.pose.bones for row in b.matrix for x in row)
        b=o.pose.bones.get('Head') or o.pose.bones.get('Thorax')
        coord=o.matrix_world@b.head
        report['actors'][o.name]['positions'].append([i,*coord])
for name,data in report['actors'].items():
    p=data['positions']
    span=max((Vector(x[1:])-Vector(p[0][1:])).length for x in p)
    print(name,len(p),'poses, probe excursion',span)
    assert span>.007
    if name.startswith('Spearman'): assert p[-1][3]<.48
    if name.startswith('Abhimanyu'):assert span>1.8
    if name.startswith('Elephant-A'):assert span>40
(root/'captures'/'blender.json').write_text(json.dumps(report,indent=2))
print('Verified',dest)
