import bpy
import math
import os
import sys
from mathutils import Vector

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "assets")
MODELS_DIR = os.getenv("ORTHO_MODEL_DIR", os.path.join(ASSETS,"models"))
THUMBS_DIR = os.getenv("ORTHO_THUMB_DIR", os.path.join(ASSETS,"thumbs"))
os.makedirs(THUMBS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_studio(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 20
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 2

    scene.render.resolution_x = 280
    scene.render.resolution_y = 196
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 88
    scene.render.image_settings.color_mode = "RGB"

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Base Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.15

    # Clean Archival Swiss studio world (#F4F4F0 linear ~= 0.903, 0.903, 0.871)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.91, 0.91, 0.885, 1.0)
    bg.inputs["Strength"].default_value = 0.95
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Camera
    cam_data = bpy.data.cameras.new("ThumbCam")
    cam_data.lens = 58.0
    cam_data.clip_start = 0.02
    cam_data.clip_end = 200.0
    cam_obj = bpy.data.objects.new("ThumbCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # 3-Point Clean Architectural Studio Lighting (Key, Cool Fill, Subtle Rim)
    key_data = bpy.data.lights.new("KeyLight", type="AREA")
    key_data.energy = 160.0
    key_data.size = 4.5
    key_data.color = (1.0, 0.97, 0.92)
    key_obj = bpy.data.objects.new("KeyLight", key_data)
    scene.collection.objects.link(key_obj)

    fill_data = bpy.data.lights.new("FillLight", type="AREA")
    fill_data.energy = 70.0
    fill_data.size = 5.5
    fill_data.color = (0.88, 0.94, 1.0)
    fill_obj = bpy.data.objects.new("FillLight", fill_data)
    scene.collection.objects.link(fill_obj)

    rim_data = bpy.data.lights.new("RimLight", type="AREA")
    rim_data.energy = 65.0
    rim_data.size = 3.5
    rim_data.color = (1.0, 0.98, 0.95)
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    scene.collection.objects.link(rim_obj)

    # Matte Studio Shadow-Catcher / Seamless Paper Floor
    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0.0, 0.0, -0.002))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    fmat = bpy.data.materials.new("StudioPaperMat")
    fmat.use_nodes = True
    bsdf = fmat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.90, 0.90, 0.875, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.94
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.08
    floor.data.materials.append(fmat)

    return cam_obj, key_obj, fill_obj, rim_obj, floor


def look_at(obj, target):
    direction = target - obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    obj.rotation_euler = rot_quat.to_euler()


def get_mesh_bounds(objs):
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    found = False
    for obj in objs:
        if obj.type != "MESH" or not obj.data or len(obj.data.vertices) == 0:
            continue
        found = True
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
    if not found:
        return Vector((-0.5, -0.5, 0.0)), Vector((0.5, 0.5, 1.0))
    return mins, maxs


def main():
    only = set()
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        only = {a.replace(".glb", "").strip() for a in args if a.strip()}
    glb_files = sorted(
        f for f in os.listdir(MODELS_DIR)
        if f.lower().endswith(".glb") and (not only or os.path.splitext(f)[0] in only)
    )
    print(f"Rendering {len(glb_files)} 3D asset thumbnails...")

    clear_scene()
    scene = bpy.context.scene
    cam_obj, key_obj, fill_obj, rim_obj, floor = setup_studio(scene)
    static_names = {cam_obj.name, key_obj.name, fill_obj.name, rim_obj.name, floor.name}

    for idx, fname in enumerate(glb_files):
        stem = os.path.splitext(fname)[0]
        glb_path = os.path.join(MODELS_DIR, fname)
        out_path = os.path.join(THUMBS_DIR, f"{stem}.webp")

        # Remove previous imported objects cleanly
        for obj in list(bpy.data.objects):
            if obj.name not in static_names:
                bpy.data.objects.remove(obj, do_unlink=True)
        for m in list(bpy.data.meshes):
            if m.users == 0:
                bpy.data.meshes.remove(m)
        for mat in list(bpy.data.materials):
            if mat.users == 0 and mat.name != "StudioPaperMat":
                bpy.data.materials.remove(mat)

        bpy.ops.import_scene.gltf(filepath=glb_path)
        imported = [o for o in bpy.data.objects if o.name not in static_names]
        bpy.context.view_layer.update()

        mins, maxs = get_mesh_bounds(imported)
        center = (mins + maxs) * 0.5
        size = maxs - mins
        radius = max(0.25, size.length * 0.5)

        # Position floor directly under the object's base (min Z)
        floor.location.z = mins.z - 0.002

        # Choose flattering 3/4 isometric studio view (front-right, slightly elevated)
        azim = math.radians(-38.0)
        elev = math.radians(24.0)
        if size.z < 0.25 * max(size.x, size.y):
            elev = math.radians(34.0)  # flat objects (rugs, koi pond) viewed slightly higher

        # Compute exact camera distance for 58mm lens on 36mm sensor (aspect 280:196 = 1.428)
        fov_h = 2.0 * math.atan(18.0 / 58.0)
        fov_v = 2.0 * math.atan((18.0 / (280.0 / 196.0)) / 58.0)
        fov_min = min(fov_h, fov_v)
        dist = (radius / math.sin(fov_min * 0.5)) * 1.06

        # Project extents tightly for tall or wide objects
        cx = center.x + dist * math.cos(elev) * math.sin(azim)
        cy = center.y - dist * math.cos(elev) * math.cos(azim)
        cz = center.z + dist * math.sin(elev)
        cam_obj.location = Vector((cx, cy, cz))
        look_at(cam_obj, center)

        # Scale & position 3-point lights proportionally around object radius
        sc = max(1.0, radius * 1.4)
        key_obj.location = center + Vector((sc * 2.2, -sc * 2.4, sc * 2.8))
        key_obj.data.size = sc * 1.8
        key_obj.data.energy = 115.0 * sc * sc
        look_at(key_obj, center)

        fill_obj.location = center + Vector((-sc * 2.8, -sc * 1.4, sc * 1.6))
        fill_obj.data.size = sc * 2.4
        fill_obj.data.energy = 45.0 * sc * sc
        look_at(fill_obj, center)

        rim_obj.location = center + Vector((-sc * 1.2, sc * 2.6, sc * 2.2))
        rim_obj.data.size = sc * 1.8
        rim_obj.data.energy = 50.0 * sc * sc
        look_at(rim_obj, center)

        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        if (idx + 1) % 10 == 0 or idx + 1 == len(glb_files):
            print(f"  Rendered {idx + 1}/{len(glb_files)}: {stem}.webp")

    total_bytes = sum(
        os.path.getsize(os.path.join(THUMBS_DIR, f))
        for f in os.listdir(THUMBS_DIR)
        if f.endswith(".webp")
    )
    print(f"DONE: {len(glb_files)} thumbnails in {THUMBS_DIR} ({total_bytes / 1024:.1f} KB total)")


if __name__ == "__main__":
    main()
