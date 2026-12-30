"""blender -b --factory-startup --python-exit-code 1 -P scripts/studio-blender.py -- motion-build
Blender 4.3. Import each exported GLB, arrange its clips end to end,
pack textures, then verify the rig and contacts again after reopening.
"""
import bpy
import sys
from pathlib import Path
from mathutils import Vector

folder=Path(sys.argv[sys.argv.index("--")+1]).resolve()
clips=["pullup","scapular","holdpull","supportedcalf","soleusraise","lateral","crunch","wall","singlecalf","curl","bench","goblet","row","press","pullover","bridge","singlebridge","loadedbridge","sideleg","birddog","deadbug"]
labels=["Dominada estricta","Tirón escapular","Dominada con pausa","Gemelo unilateral con carga",
        "Talones con rodillas flexionadas","Elevaciones laterales","Crunch abdominal","Flexiones en pared",
        "Gemelo unilateral con apoyo","Curl de bíceps","Press de banca","Sentadilla goblet",
        "Remo con apoyo","Press en el suelo","Pullover","Puente de glúteos","Puente unilateral",
        "Puente con carga","Abducción lateral","Extensión en cuadrupedia","Dead bug"]
fps=30
starts=[]
length=0
for key in clips:
    starts.append(length+1)
    length+=fps*(8 if key in ("birddog","deadbug") else 4)
assert len(clips)==len(labels)

def aim(obj, point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()

def add_light(location,energy,color):
    bpy.ops.object.light_add(type="AREA",location=location)
    obj=bpy.context.object
    obj.data.energy=energy
    obj.data.color=color
    obj.data.shape="DISK"
    obj.data.size=3
    aim(obj,(0,0,1.1))

for sex in "mf":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.fps=fps
    bpy.ops.import_scene.gltf(filepath=str(folder/("OptiGain-"+sex+".glb")))
    rig=next(o for o in bpy.data.objects if o.type=="ARMATURE")
    assert len(rig.data.bones)==65
    rig.show_in_front=False
    rig.data.display_type='STICK'
    for owner in list(bpy.data.objects)+list(bpy.data.shape_keys):
        ad=owner.animation_data
        if not ad: continue
        actions={t.name:t.strips[0].action for t in ad.nla_tracks}
        if not actions:continue
        assert set(actions)==set(clips),(owner.name,list(actions))
        ad.action=None
        for t in list(ad.nla_tracks):ad.nla_tracks.remove(t)
        ad.use_nla=True
        track=ad.nla_tracks.new()
        track.name="OptiGain"
        for i,key in enumerate(clips):
            action=actions[key]
            strip=track.strips.new(key,starts[i],action)
            strip.name=labels[i]
            strip.extrapolation="NOTHING"
            strip.blend_type='REPLACE'
            strip.use_auto_blend=False
            strip.blend_in=strip.blend_out=0
            assert abs(strip.frame_start-(starts[i]))<.01,(key,strip.frame_start)
    for i,label in enumerate(labels):
        scene.timeline_markers.new("%02d · %s"%(i+1,label),frame=starts[i])
    scene.frame_start=1
    scene.frame_end=length
    scene.render.resolution_x=900
    scene.render.resolution_y=1080
    scene.render.resolution_percentage=100
    scene.render.film_transparent=False
    scene.render.engine="CYCLES"
    scene.cycles.samples=24
    scene.cycles.use_denoising=False
    scene.world=bpy.data.worlds.new("OptiGain")
    scene.world.color=(.032,.045,.065)
    bpy.ops.object.camera_add(location=(2.9,-4.7,1.95))
    camera=bpy.context.object
    camera.name="Studio Camera"
    camera.data.type='ORTHO'
    camera.data.ortho_scale=2.80
    aim(camera,(0,0,1.15))
    scene.camera=camera
    add_light((-2,-3,4),240,(1,.92,.84))
    add_light((2,1.5,3),320,(.55,.73,1))
    add_light((2,-3,1.8),120,(.85,.92,1))
    bpy.ops.mesh.primitive_plane_add(size=24,location=(0,0,-.007))
    ground=bpy.context.object
    ground.name="Floor"
    finish=bpy.data.materials.new("Graphite")
    finish.diffuse_color=(.038,.058,.082,1)
    ground.data.materials.append(finish)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=rig
    scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=="VIEW_3D":
                sp=area.spaces.active
                sp.region_3d.view_perspective='CAMERA'
                sp.region_3d.view_camera_zoom=2
                sp.overlay.show_overlays=False
                sp.shading.type="SOLID"
                sp.shading.color_type="TEXTURE"
    assert len([im for im in bpy.data.images if im.packed_file])>=3
    path=folder/("OptiGain-"+sex+".blend")
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(path))
    scene=bpy.context.scene
    rig=bpy.data.objects["Rig"]
    assert len(rig.animation_data.nla_tracks[0].strips)==len(clips)
    assert len([im for im in bpy.data.images if im.packed_file])>=3
    body=max((o for o in scene.objects if o.type=="MESH"),key=lambda o:len(o.data.vertices))
    deps=bpy.context.evaluated_depsgraph_get()
    for i,key in enumerate(clips):
        if key in ("crunch","bridge","singlebridge","loadedbridge","deadbug","birddog","row","sideleg","press","pullover"):
            finish=starts[i+1] if i+1<len(starts) else scene.frame_end+1
            for j in range(9):
                scene.frame_set(starts[i]+1+round((finish-starts[i]-2)*j/8))
                evaluated=body.evaluated_get(deps)
                lowest=min((evaluated.matrix_world @ v.co).z for v in evaluated.data.vertices)
                assert lowest>=-.008,(sex,key,scene.frame_current,lowest)
        def point(name):
            return rig.matrix_world @ rig.pose.bones[name].head
        scene.frame_set(starts[i]+1)
        start=point("Pelvis")
        head=point("Head")
        hand=point("Load.L")
        toe=point("Toe.L")
        scene.frame_set(starts[i]+67)
        if key in ("pullup","scapular","holdpull"):
            assert (point("Load.L")-hand).length<.0001
            assert point("Pelvis").z-start.z > (.015 if key=="scapular" else .28)
        if key in ("singlecalf","supportedcalf","soleusraise"):
            assert (point("Toe.L")-toe).length<.001
            assert point("Pelvis").z-start.z>.025
        if key in ("bridge","singlebridge","loadedbridge"):
            assert (point("Head")-head).length < .001
            assert point("Pelvis").z-start.z>.14
        if key=="row":
            assert abs(point("Shoe.R").y-point("Shoe.L").y)>.20
        if key=="lateral":assert point("Load.L").x>.48
        if key=="crunch":assert point("Head").z>.22
        print("NLA_OK",sex,key)
