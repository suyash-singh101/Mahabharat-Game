"""Independent check of all seven reusable GLBs, including embedded hero actions."""
import bpy,json,math
from pathlib import Path
root=Path(__file__).resolve().parent
assets=root/'assets'
names=['Abhimanyu','Spearman-A','Spearman-B','Archer-A','Archer-B','Elephant-A','Elephant-B']
output={}
for i,name in enumerate(names):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    sc.render.fps=60
    f=(assets if i==0 else assets/'Enemies')/(name+'.glb')
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(f),import_pack_images=True)
    rig,=[o for o in sc.objects if o.type=='ARMATURE']
    count=len(rig.data.bones)
    assert count==[23,16,16,18,18,28,28][i],count
    labels=['Guard','Approach','Block','Slash','Heavy','Dodge','Evade','Resolve'] if i==0 else ['Charge','Sweep','Guard'] if i>=5 else ['Guard','Hit','Attack','Block','Fall']
    acts=[a.name for a in bpy.data.actions]
    assert all(any(k in s for s in acts) for k in labels),(acts,name)
    skin=[o for o in sc.objects if o.type=='MESH' and o.find_armature()==rig]
    assert len(skin)>=1
    for f in [0,8,20,33,45,65]:
        sc.frame_set(f)
        bpy.context.view_layer.update()
        assert all(math.isfinite(v) for b in rig.pose.bones for row in b.matrix for v in row)
    output[name]={'actions':acts,'bones':count,'skins':len(skin)}
    print('Verified', name,count,labels)
(root/'captures/reusable-glbs.json').write_text(json.dumps(output,indent=2))
