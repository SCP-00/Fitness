"""Run with blender -b --factory-startup -t 2 -P scripts/check-blender.py."""
import bpy,json,pathlib,math
root=pathlib.Path(__file__).resolve().parent.parent
for key in ['m','f']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path=root/'ui/studio'/(key+'-detail.glb')
    bpy.ops.import_scene.gltf(filepath=str(path))
    arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    mesh=max((o for o in bpy.context.scene.objects if o.type=='MESH'),key=lambda o:len(o.data.vertices))
    weights=[sum(g.weight for g in v.groups) for v in mesh.data.vertices]
    bones=arm.data.bones
    for side in 'LR':
        for finger in ('Thumb','Index','Middle','Ring','Little'):
            for digit in (1,2,3):
                joint=f'{finger}.{digit}.{side}'
                assert joint in bones and joint in mesh.vertex_groups,joint
    assert min(weights)>.999 and max(weights)<1.001
    assert len(bones)>=60 and len(mesh.data.vertices)>70000
    images=[im.name for im in bpy.data.images if im.packed_file]
    assert images
    print('RIG_REPORT',json.dumps(dict(avatar=key,bones=len(bones),vertices=len(weights),
            minWeight=min(weights),maxWeight=max(weights),packedTextures=len(images),
            targets=[k.name for k in mesh.data.shape_keys.key_blocks])))
