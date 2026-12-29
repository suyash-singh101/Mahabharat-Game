"""Optional second importer check. Run in Blender background mode from this directory."""
import bpy
import json
from pathlib import Path

result = {}
for name in ["Spearman-A","Spearman-B","Archer-A","Archer-B"]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    file = Path('../assets/Enemies', name+'.glb').resolve()
    bpy.ops.import_scene.gltf(filepath=str(file))
    rigs = [ob for ob in bpy.context.scene.objects if ob.type == 'ARMATURE']
    assert len(rigs) == 1
    rig = rigs[0]
    joints = [b.name for b in rig.data.bones]
    assert all(key in joints for key in ['Head','Hips','Chest','HandL','HandR','FootL','FootR'])
    actions = [a.name for a in bpy.data.actions]
    assert all(any(key in action for action in actions) for key in ['Guard','Attack','Block','Hit','Fall'])
    skin = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH' and any(m.type=='ARMATURE' for m in ob.modifiers)]
    assert len(skin) == 1 and len(skin[0].vertex_groups) >= 16
    result[name] = {'actions':actions,'bones':joints,'skin':skin[0].name,'groups':len(skin[0].vertex_groups)}
    print(name, actions, len(joints))
Path('blender-checks.json').write_text(json.dumps(result, indent=2))

