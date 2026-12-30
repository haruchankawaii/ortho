import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

MODELS_DIR = r"C:\Users\Fara Daud Ibra\Desktop\ortho\web\assets\models"
THUMBS_DIR = r"C:\Users\Fara Daud Ibra\Desktop\ortho\web\assets\thumbs"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.55, metallic=0.0, alpha=1.0, emissive=(0.0, 0.0, 0.0), emissive_strength=0.0):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if emissive_strength > 0.0 and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (emissive[0], emissive[1], emissive[2], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emissive_strength
    if alpha < 0.99:
        m.blend_method = "BLEND"
    return m


def shade_smooth_obj(obj, auto_angle_deg=35.0):
    me = obj.data
    for p in me.polygons:
        p.use_smooth = True
    # Preserve crisp architectural edges above threshold via EdgeSplit only when desired
    if auto_angle_deg < 179.0:
        mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(auto_angle_deg)
        mod.use_edge_sharp = True


def apply_all_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass


def add_beveled_box(name, size, loc, mat, bevel_w=0.015, segments=2, rot=(0, 0, 0), subsurf=0, smooth=True):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel_w > 0.0:
        bmod = obj.modifiers.new("Bevel", "BEVEL")
        bmod.width = bevel_w
        bmod.segments = segments
        bmod.limit_method = "NONE"
        bmod.use_clamp_overlap = True
    if subsurf > 0:
        smod = obj.modifiers.new("Subsurf", "SUBSURF")
        smod.levels = subsurf
        smod.render_levels = subsurf
    obj.data.materials.append(mat)
    apply_all_modifiers(obj)
    if smooth:
        shade_smooth_obj(obj, 42.0 if subsurf == 0 else 180.0)
        apply_all_modifiers(obj)
    return obj


def add_pillow(name, size, loc, rot, mat, pinch=0.14):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2, use_grid_fill=True)
    sx, sy, sz = size
    for v in bm.verts:
        nx = v.co.x * 2.0
        ny = v.co.y * 2.0
        nz = v.co.z * 2.0
        # Soft pillow inflation in center + gentle corner pinch
        r2 = min(1.0, (nx * nx + ny * ny) * 0.5)
        puff = 1.0 + 0.34 * (1.0 - r2)
        corner = 1.0 + pinch * (abs(nx) * abs(ny))
        edge_taper = max(0.24, 1.0 - 0.62 * (r2 ** 1.35))
        v.co.x = nx * (sx * 0.5) * corner
        v.co.y = ny * (sy * 0.5) * corner
        v.co.z = nz * (sz * 0.5) * edge_taper * puff
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    obj.rotation_euler = rot
    smod = obj.modifiers.new("Subsurf", "SUBSURF")
    smod.levels = 1
    smod.render_levels = 1
    obj.data.materials.append(mat)
    apply_all_modifiers(obj)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_tapered_leg(name, bot_pt, top_pt, r_bot, r_top, mat, segs=12):
    p0 = Vector(bot_pt)
    p1 = Vector(top_pt)
    dv = p1 - p0
    length = dv.length
    mid = (p0 + p1) * 0.5
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r_bot, radius2=r_top, depth=length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    q = Vector((0, 0, 1)).rotation_difference(dv.normalized())
    obj.rotation_euler = q.to_euler()
    obj.data.materials.append(mat)
    shade_smooth_obj(obj, 50.0)
    apply_all_modifiers(obj)
    return obj


def add_lathed_mesh(name, profile_rz, loc, mat, segs=24, smooth=True):
    """profile_rz: list of (radius, z) from bottom to top."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segs):
            a = (i / segs) * math.pi * 2.0
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        r0, r1 = rings[j], rings[j + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    # Cap bottom & top cleanly if open (prevents pinhole on lathed lids like toilet_seated!)
    if profile_rz[0][0] > 0.002:
        bm.faces.new(list(reversed(rings[0])))
    if profile_rz[-1][0] > 0.002 and profile_rz[-1][0] < 0.045:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    if smooth:
        shade_smooth_obj(obj, 55.0)
        apply_all_modifiers(obj)
    return obj


def finalize_and_export(name, target_size=None, target_z_min=0.0):
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalize floor alignment & center X/Y cleanly
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    zmin = min(zs)
    for v in obj.data.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= (zmin - target_z_min)

    if target_size is not None:
        cur_x = max(1e-4, max(xs) - min(xs))
        cur_y = max(1e-4, max(ys) - min(ys))
        cur_z = max(1e-4, max(zs) - min(zs))
        sx = target_size[0] / cur_x
        sy = target_size[1] / cur_y
        sz = target_size[2] / cur_z
        for v in obj.data.vertices:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z = target_z_min + (v.co.z - target_z_min) * sz

    obj.data.update()
    out_path = os.path.join(MODELS_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT",
    )
    obj.data.calc_loop_triangles()
    tris = len(obj.data.loop_triangles)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"EXPORTED {name}.glb -> {kb:.1f} KB, {tris} tris")
    return out_path


# =====================================================================
# 1 & 2. SLEEK SCULPTED MODERN SUV / CROSSOVER (carport_car & car_suv_modern)
# Front = -Y, Rear = +Y, Floor = Z=0
# =====================================================================
def build_modern_car(name, body_color, body_w, body_l, body_h, suv_tall=False):
    clear_scene()
    m_body = make_mat("CarPaint", body_color, roughness=0.18, metallic=0.42)
    m_trim = make_mat("CarCladding", (0.075, 0.08, 0.09), roughness=0.62, metallic=0.12)
    m_glass = make_mat("CarSmokedGlass", (0.035, 0.055, 0.085), roughness=0.06, metallic=0.22, alpha=1.0)
    m_pillar = make_mat("CarGlossBlack", (0.025, 0.028, 0.035), roughness=0.14, metallic=0.35)
    m_tire = make_mat("CarTireRubber", (0.055, 0.058, 0.062), roughness=0.84, metallic=0.0)
    m_alloy = make_mat("CarAlloyRim", (0.64, 0.67, 0.71), roughness=0.22, metallic=0.88)
    m_chrome = make_mat("CarChrome", (0.82, 0.85, 0.88), roughness=0.12, metallic=0.95)
    m_drl = make_mat("CarHeadlightLED", (0.98, 0.99, 1.0), roughness=0.10, metallic=0.0, emissive=(0.98, 0.99, 1.0), emissive_strength=1.4)
    m_tail = make_mat("CarTaillightLED", (0.78, 0.04, 0.03), roughness=0.16, metallic=0.1, emissive=(0.82, 0.05, 0.03), emissive_strength=0.9)

    hl = body_l * 0.5
    hw = body_w * 0.5
    belt_z = body_h * (0.58 if not suv_tall else 0.60)
    sill_z = 0.25 if not suv_tall else 0.29

    # Lofted sculpted lower body shell (front -Y to rear +Y)
    # Sections: (y_frac, z_bot, z_top, half_w_bot, half_w_belt)
    if not suv_tall:
        sections = [
            (-1.00, sill_z + 0.06, sill_z + 0.34, hw * 0.72, hw * 0.74),
            (-0.92, sill_z + 0.01, belt_z - 0.14, hw * 0.92, hw * 0.91),
            (-0.62, sill_z,        belt_z - 0.05, hw * 0.98, hw * 0.96),
            (-0.34, sill_z,        belt_z - 0.035, hw * 1.00, hw * 0.96),
            ( 0.45, sill_z,        belt_z - 0.01, hw * 1.00, hw * 0.96),
            ( 0.88, sill_z + 0.02, belt_z + 0.02, hw * 0.94, hw * 0.90),
            ( 1.00, sill_z + 0.10, belt_z,        hw * 0.78, hw * 0.76),
        ]
    else:
        sections = [
            (-1.00, sill_z + 0.07, belt_z - 0.16, hw * 0.80, hw * 0.82),
            (-0.91, sill_z + 0.01, belt_z - 0.07, hw * 0.95, hw * 0.94),
            (-0.56, sill_z,        belt_z - 0.04, hw * 0.99, hw * 0.97),
            (-0.32, sill_z,        belt_z - 0.035, hw * 1.00, hw * 0.97),
            ( 0.56, sill_z,        belt_z - 0.01, hw * 1.00, hw * 0.97),
            ( 0.92, sill_z + 0.03, belt_z + 0.01, hw * 0.94, hw * 0.92),
            ( 1.00, sill_z + 0.10, belt_z - 0.01, hw * 0.82, hw * 0.80),
        ]

    me = bpy.data.meshes.new("LowerBody")
    bm = bmesh.new()
    rings = []
    for yf, zb, zt, wb, wt in sections:
        y = yf * hl
        zm = zb + (zt - zb) * 0.52
        wm = max(wb, wt) * 1.02
        # Keep hood/beltline crown flat under windshield zone (-0.38..+0.88) so paint never pokes through glass!
        crown = 0.024 if yf < -0.42 else 0.002
        pts = [
            (-wb * 0.86, y, zb),
            ( wb * 0.86, y, zb),
            ( wm,        y, zm),
            ( wt,        y, zt),
            ( wt * 0.55, y, zt + crown),
            (-wt * 0.55, y, zt + crown),
            (-wt,        y, zt),
            (-wm,        y, zm),
        ]
        rings.append([bm.verts.new(p) for p in pts])
    for j in range(len(rings) - 1):
        r0, r1 = rings[j], rings[j + 1]
        n = len(r0)
        for i in range(n):
            ni = (i + 1) % n
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    body_obj = bpy.data.objects.new("LowerBody", me)
    bpy.context.collection.objects.link(body_obj)
    body_obj.data.materials.append(m_body)
    smod = body_obj.modifiers.new("Subsurf", "SUBSURF")
    smod.levels = 2
    smod.render_levels = 2
    apply_all_modifiers(body_obj)
    for p in body_obj.data.polygons:
        p.use_smooth = True

    # Sculpted Smoked Glass Cabin Greenhouse (visibly proud of inner core, sloped windshield & rear hatch!)
    g_me = bpy.data.meshes.new("CabinGlass")
    gbm = bmesh.new()
    cab_front_bot = -0.37 * hl
    cab_front_top = -0.06 * hl
    cab_rear_top = (0.62 if not suv_tall else 0.72) * hl
    cab_rear_bot = (0.86 if not suv_tall else 0.91) * hl
    roof_z = body_h - 0.045
    g_bot_z = belt_z - 0.015
    gb_w = hw * 0.905
    gt_w = hw * (0.72 if not suv_tall else 0.76)

    g_rings = [
        [gbm.verts.new((-gb_w * 0.94, cab_front_bot, g_bot_z)),
         gbm.verts.new(( gb_w * 0.94, cab_front_bot, g_bot_z)),
         gbm.verts.new(( gb_w * 0.97, 0.18 * hl,     g_bot_z)),
         gbm.verts.new(( gb_w * 0.91, cab_rear_bot,  g_bot_z + 0.04)),
         gbm.verts.new((-gb_w * 0.91, cab_rear_bot,  g_bot_z + 0.04)),
         gbm.verts.new((-gb_w * 0.97, 0.18 * hl,     g_bot_z))],
        [gbm.verts.new((-gt_w * 0.96, cab_front_top, roof_z)),
         gbm.verts.new(( gt_w * 0.96, cab_front_top, roof_z)),
         gbm.verts.new(( gt_w,        0.24 * hl,     roof_z + 0.02)),
         gbm.verts.new(( gt_w * 0.94, cab_rear_top,  roof_z - 0.01)),
         gbm.verts.new((-gt_w * 0.94, cab_rear_top,  roof_z - 0.01)),
         gbm.verts.new((-gt_w,        0.24 * hl,     roof_z + 0.02))],
    ]
    n = len(g_rings[0])
    for i in range(n):
        ni = (i + 1) % n
        gbm.faces.new((g_rings[0][i], g_rings[0][ni], g_rings[1][ni], g_rings[1][i]))
    gbm.faces.new(g_rings[1])
    bmesh.ops.recalc_face_normals(gbm, faces=gbm.faces)
    gbm.to_mesh(g_me)
    gbm.free()
    glass_obj = bpy.data.objects.new("CabinGlass", g_me)
    bpy.context.collection.objects.link(glass_obj)
    glass_obj.data.materials.append(m_glass)
    bmod = glass_obj.modifiers.new("Bevel", "BEVEL")
    bmod.width = 0.045
    bmod.segments = 2
    bmod.use_clamp_overlap = True
    apply_all_modifiers(glass_obj)
    for p in glass_obj.data.polygons:
        p.use_smooth = True

    # Sculpted Body-Colored Roof Cap + A-Pillars + Gloss-Black B/C Pillars + Roof Rails
    roof_len = cab_rear_top - cab_front_top + 0.14
    roof_cy = (cab_front_top + cab_rear_top) * 0.5 + 0.02
    add_beveled_box("RoofCap", (gt_w * 1.98, roof_len, 0.062), (0, roof_cy, roof_z + 0.018), m_body, bevel_w=0.022, segments=2)

    for sx in (-1, 1):
        # Sloped A-pillar framing the windshield
        add_tapered_leg(
            f"APillar_{sx}",
            (sx * gb_w * 0.91, cab_front_bot + 0.02, g_bot_z + 0.01),
            (sx * gt_w * 0.94, cab_front_top + 0.03, roof_z + 0.01),
            0.042, 0.038, m_body, segs=8,
        )
        # Sleek gloss-black B-pillar & body-colored C-pillar
        add_tapered_leg(
            f"BPillar_{sx}",
            (sx * gb_w * 0.96, 0.18 * hl, g_bot_z + 0.01),
            (sx * gt_w * 0.99, 0.22 * hl, roof_z + 0.01),
            0.038, 0.034, m_pillar, segs=8,
        )
        add_tapered_leg(
            f"CPillar_{sx}",
            (sx * gb_w * 0.91, cab_rear_bot - 0.03, g_bot_z + 0.03),
            (sx * gt_w * 0.94, cab_rear_top - 0.02, roof_z),
            0.056, 0.048, m_body, segs=8,
        )
        # Sleek roof rails
        add_beveled_box(
            f"RoofRail_{sx}",
            (0.032, roof_len * 0.86, 0.035),
            (sx * gt_w * 0.84, roof_cy, roof_z + 0.058),
            m_chrome if suv_tall else m_pillar,
            bevel_w=0.008, segments=1,
        )
        # Sculpted Side Wing Mirrors
        add_beveled_box(
            f"Mirror_{sx}",
            (0.15, 0.13, 0.085),
            (sx * (hw * 1.03), cab_front_bot + 0.18, belt_z + 0.05),
            m_body, bevel_w=0.024, segments=2,
        )
        # Rocker panel lower matte-black trim skirt
        add_beveled_box(
            f"SideSkirt_{sx}",
            (0.08, body_l * 0.44, 0.11),
            (sx * (hw * 0.93), 0.0, sill_z + 0.02),
            m_trim, bevel_w=0.015, segments=1,
        )

    # Front Grille + Recessed Lower Splitter + LED DRL Headlights (-Y front)
    add_beveled_box("FrontGrille", (hw * 1.00, 0.10, 0.22), (0, -hl + 0.11, sill_z + 0.24), m_trim, bevel_w=0.02, segments=2)
    add_beveled_box("FrontChromeBar", (hw * 1.02, 0.05, 0.024), (0, -hl + 0.07, sill_z + 0.34), m_chrome, bevel_w=0.008, segments=1)
    add_beveled_box("FrontSplitter", (hw * 1.32, 0.12, 0.065), (0, -hl + 0.18, sill_z + 0.06), m_trim, bevel_w=0.018, segments=1)
    for sx in (-1, 1):
        add_beveled_box(
            f"Headlight_{sx}",
            (0.32, 0.12, 0.075),
            (sx * hw * 0.66, -hl + 0.10, belt_z - 0.18),
            m_drl, bevel_w=0.018, segments=2, rot=(0, 0, sx * 0.16),
        )

    # Rear Full-Width LED Taillight Bar + Rear Diffuser (+Y rear)
    add_beveled_box("RearLightBar", (hw * 1.56, 0.09, 0.072), (0, hl - 0.07, belt_z - 0.06), m_tail, bevel_w=0.018, segments=2)
    add_beveled_box("RearDiffuser", (hw * 1.46, 0.14, 0.11), (0, hl - 0.09, sill_z + 0.08), m_trim, bevel_w=0.02, segments=1)

    # 4 Sculpted Wheels (24-segment tires + 5-spoke metallic alloy rims + dark arch flares)
    wheel_r = 0.335 if not suv_tall else 0.36
    wheel_w = 0.23
    wheel_ys = [-body_l * 0.315, body_l * 0.315]
    for wi, wy in enumerate(wheel_ys):
        for sx in (-1, 1):
            wx = sx * (hw - wheel_w * 0.44)
            # Tire cylinder
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=24, radius=wheel_r, depth=wheel_w,
                location=(wx, wy, wheel_r), rotation=(0, math.pi * 0.5, 0),
            )
            tire = bpy.context.active_object
            tire.name = f"Tire_{wi}_{sx}"
            tire.data.materials.append(m_tire)
            bmod = tire.modifiers.new("Bevel", "BEVEL")
            bmod.width = 0.045
            bmod.segments = 2
            bmod.use_clamp_overlap = True
            apply_all_modifiers(tire)
            shade_smooth_obj(tire, 55.0)
            apply_all_modifiers(tire)

            # Deep-dish alloy rim hub + outer ring
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=20, radius=wheel_r * 0.66, depth=wheel_w + 0.016,
                location=(wx, wy, wheel_r), rotation=(0, math.pi * 0.5, 0),
            )
            rim = bpy.context.active_object
            rim.name = f"Rim_{wi}_{sx}"
            rim.data.materials.append(m_alloy)
            shade_smooth_obj(rim, 45.0)
            apply_all_modifiers(rim)

            # Dark hub recess + 5 sculpted spokes on outward wheel face
            out_x = wx + sx * (wheel_w * 0.51)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16, radius=wheel_r * 0.52, depth=0.018,
                location=(out_x - sx * 0.005, wy, wheel_r), rotation=(0, math.pi * 0.5, 0),
            )
            hub = bpy.context.active_object
            hub.data.materials.append(m_trim)
            shade_smooth_obj(hub, 45.0)
            apply_all_modifiers(hub)

            for sp in range(5):
                ang = (sp / 5.0) * math.pi * 2.0
                sy = wy + math.cos(ang) * (wheel_r * 0.31)
                sz = wheel_r + math.sin(ang) * (wheel_r * 0.31)
                add_beveled_box(
                    f"Spoke_{wi}_{sx}_{sp}",
                    (0.022, 0.046, wheel_r * 0.58),
                    (out_x + sx * 0.004, sy, sz),
                    m_alloy, bevel_w=0.005, segments=1,
                    rot=(ang + math.pi * 0.5, 0, 0),
                )

            # Dark SUV fender arch trim brow
            add_beveled_box(
                f"Arch_{wi}_{sx}",
                (0.08, wheel_r * 2.15, 0.055),
                (sx * (hw * 0.96), wy, wheel_r * 2.02),
                m_trim, bevel_w=0.016, segments=1,
            )

    return finalize_and_export(name, target_size=(body_w, body_l, body_h), target_z_min=0.0)


# =====================================================================
# 3. SCULPTED TROPICAL INDOOR PLANT (Fiddle-Leaf Fig / Olive in Ribbed Pot)
# =====================================================================
def build_indoor_plant():
    clear_scene()
    m_pot = make_mat("PlanterCeramic", (0.91, 0.89, 0.85), roughness=0.68, metallic=0.0)
    m_soil = make_mat("PottingSoil", (0.12, 0.085, 0.06), roughness=0.95, metallic=0.0)
    m_wood = make_mat("TeakStand", (0.48, 0.31, 0.17), roughness=0.45, metallic=0.0)
    m_bark = make_mat("PlantBark", (0.28, 0.20, 0.13), roughness=0.82, metallic=0.0)
    m_leaf1 = make_mat("LeafDeepEmerald", (0.095, 0.255, 0.105), roughness=0.38, metallic=0.0)
    m_leaf2 = make_mat("LeafFreshOlive", (0.145, 0.325, 0.130), roughness=0.40, metallic=0.0)
    m_leaf3 = make_mat("LeafShadeGreen", (0.065, 0.195, 0.082), roughness=0.42, metallic=0.0)
    leaf_mats = [m_leaf1, m_leaf2, m_leaf3]

    # Mid-century beveled teak 4-leg stand
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0 + math.pi * 0.25
        add_tapered_leg(
            f"StandLeg_{i}",
            (math.cos(a) * 0.165, math.sin(a) * 0.165, 0.0),
            (math.cos(a) * 0.155, math.sin(a) * 0.155, 0.32),
            0.012, 0.015, m_wood, segs=10,
        )
    add_beveled_box("StandCross1", (0.31, 0.028, 0.026), (0, 0, 0.14), m_wood, bevel_w=0.005, segments=1, rot=(0, 0, math.pi * 0.25))
    add_beveled_box("StandCross2", (0.31, 0.028, 0.026), (0, 0, 0.14), m_wood, bevel_w=0.005, segments=1, rot=(0, 0, -math.pi * 0.25))

    # Sculpted lathed ceramic planter pot (z=0.14 .. 0.44)
    pot_prof = [
        (0.115, 0.14), (0.132, 0.16), (0.152, 0.24), (0.158, 0.34),
        (0.156, 0.42), (0.162, 0.435), (0.154, 0.442), (0.142, 0.435), (0.140, 0.38),
    ]
    add_lathed_mesh("CeramicPot", pot_prof, (0, 0, 0), m_pot, segs=24, smooth=True)
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.142, depth=0.03, location=(0, 0, 0.39))
    soil = bpy.context.active_object
    soil.data.materials.append(m_soil)

    # 3 Organically curved woody stems splitting into graceful branches
    stems = [
        [(0.0, 0.0, 0.38), (0.02, -0.01, 0.62), (0.04, 0.02, 0.88), (0.02, 0.03, 1.16)],
        [(-0.03, 0.02, 0.38), (-0.06, 0.04, 0.60), (-0.09, 0.06, 0.84), (-0.11, 0.04, 1.04)],
        [(0.03, -0.02, 0.38), (0.07, -0.05, 0.58), (0.10, -0.07, 0.78), (0.12, -0.05, 0.96)],
    ]
    leaf_anchors = []
    for si, pts in enumerate(stems):
        for k in range(len(pts) - 1):
            r0 = 0.014 - k * 0.0028
            r1 = 0.011 - k * 0.0025
            add_tapered_leg(f"Stem_{si}_{k}", pts[k], pts[k + 1], r0, max(0.004, r1), m_bark, segs=8)
            p0, p1 = Vector(pts[k]), Vector(pts[k + 1])
            if k >= 1:
                for frac in (0.35, 0.70, 1.0):
                    leaf_anchors.append(p0.lerp(p1, frac))

    # Build sculpted arched, cupped fiddle-leaf geometry helper
    def add_sculpted_leaf(idx, anchor, yaw, pitch, scale_len, scale_w, mat):
        me = bpy.data.meshes.new(f"Leaf_{idx}")
        bm = bmesh.new()
        # 5 longitudinal sections x 3 lateral verts (left edge, cupped midrib, right edge)
        cols = []
        prof = [
            (0.00, 0.00, 0.000, 0.000),
            (0.22, 0.42, 0.020, 0.018),
            (0.55, 0.52, 0.032, 0.026),
            (0.84, 0.36, 0.018, 0.014),
            (1.00, 0.02, -0.022, 0.000),
        ]
        for t, wf, arch_z, cup in prof:
            y = t * scale_len
            w = wf * scale_w
            vL = bm.verts.new((-w, y, arch_z + cup))
            vM = bm.verts.new((0.0, y, arch_z - cup * 0.35))
            vR = bm.verts.new(( w, y, arch_z + cup))
            cols.append((vL, vM, vR))
        for j in range(len(cols) - 1):
            aL, aM, aR = cols[j]
            bL, bM, bR = cols[j + 1]
            bm.faces.new((aL, aM, bM, bL))
            bm.faces.new((aM, aR, bR, bM))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(f"Leaf_{idx}", me)
        bpy.context.collection.objects.link(obj)
        obj.location = anchor
        obj.rotation_euler = Euler((pitch, 0.0, yaw), "XYZ")
        # Thin solidify so leaves are visible from both top & underside in Walk View!
        sol = obj.modifiers.new("Sol", "SOLIDIFY")
        sol.thickness = 0.004
        obj.data.materials.append(mat)
        apply_all_modifiers(obj)
        for p in obj.data.polygons:
            p.use_smooth = True
        return obj

    golden = 2.3999632
    idx = 0
    for ai, anc in enumerate(leaf_anchors):
        for sub in range(2):
            yaw = idx * golden + sub * 1.15
            pitch = -0.18 - (idx % 4) * 0.14 + (0.28 if anc.z > 1.05 else 0.0)
            slen = 0.17 + (idx % 3) * 0.032
            sw = 0.105 + (idx % 3) * 0.018
            add_sculpted_leaf(idx, anc, yaw, pitch, slen, sw, leaf_mats[idx % len(leaf_mats)])
            idx += 1

    return finalize_and_export("indoor_plant", target_size=(0.60, 0.58, 1.38), target_z_min=0.0)


# =====================================================================
# 4. SCULPTED JAPANDI 3-SEATER SOFA (sofa_3seat, Back = +Y, Front = -Y)
# =====================================================================
def build_sofa_3seat():
    clear_scene()
    m_teak = make_mat("TeakWood", (0.48, 0.30, 0.16), roughness=0.42, metallic=0.0)
    m_fabric = make_mat("UpholsteryLinen", (0.86, 0.83, 0.77), roughness=0.88, metallic=0.0)
    m_pipe = make_mat("UpholsteryTrim", (0.76, 0.72, 0.65), roughness=0.90, metallic=0.0)
    m_accent = make_mat("AccentTerracotta", (0.68, 0.31, 0.20), roughness=0.84, metallic=0.0)

    # Splayed turned tapered teak legs
    for sx in (-0.94, 0.94):
        for sy in (-0.34, 0.34):
            add_tapered_leg(
                f"Leg_{sx}_{sy}",
                (sx * 1.04, sy * 1.06, 0.0),
                (sx * 0.98, sy * 0.98, 0.18),
                0.017, 0.025, m_teak, segs=12,
            )
    # Beveled solid teak plinth rails
    add_beveled_box("PlinthBase", (2.06, 0.82, 0.068), (0, 0, 0.205), m_teak, bevel_w=0.012, segments=2)

    # Upholstered backrest chassis (+Y) and sculpted tapered armrests
    add_beveled_box("BackChassis", (2.08, 0.15, 0.56), (0, 0.34, 0.52), m_fabric, bevel_w=0.032, segments=2)
    for sx in (-1, 1):
        add_beveled_box("Armrest", (0.145, 0.82, 0.42), (sx * 0.965, 0.0, 0.45), m_fabric, bevel_w=0.038, segments=2)

    # 3 Plush subdivided seat cushions + 3 contoured slightly reclined back cushions
    for i in (-1, 0, 1):
        cx = i * 0.605
        add_beveled_box(f"SeatCush_{i}", (0.585, 0.68, 0.165), (cx, -0.05, 0.325), m_fabric, bevel_w=0.042, segments=2, subsurf=1)
        # Subtle piped front lip detail
        add_beveled_box(f"SeatWelt_{i}", (0.56, 0.022, 0.022), (cx, -0.375, 0.39), m_pipe, bevel_w=0.008, segments=1)
        add_beveled_box(
            f"BackCush_{i}", (0.58, 0.19, 0.41),
            (cx, 0.20, 0.59), m_fabric, bevel_w=0.052, segments=2, rot=(-0.15, 0, 0), subsurf=1,
        )

    # 2 Organically pinched terracotta accent cushions leaning in corners
    add_pillow("ThrowL", (0.39, 0.14, 0.37), (-0.72, 0.06, 0.54), (-0.22, 0.12, 0.36), m_accent, pinch=0.16)
    add_pillow("ThrowR", (0.39, 0.14, 0.37), ( 0.72, 0.06, 0.54), (-0.22, -0.12, -0.36), m_accent, pinch=0.16)

    return finalize_and_export("sofa_3seat", target_size=(2.10, 0.85, 0.82), target_z_min=0.0)


# =====================================================================
# 5 & 6. SCULPTED ARCHITECTURAL BED (bed_king & bed_queen, Head = +Y)
# =====================================================================
def build_bed(name, width, depth, height, duvet_col):
    clear_scene()
    m_teak = make_mat("TeakWood", (0.45, 0.28, 0.15), roughness=0.44, metallic=0.0)
    m_head = make_mat("HeadboardLinen", (0.85, 0.82, 0.76), roughness=0.88, metallic=0.0)
    m_sheet = make_mat("CrispLinen", (0.95, 0.94, 0.92), roughness=0.86, metallic=0.0)
    m_duvet = make_mat("DuvetSage", duvet_col, roughness=0.88, metallic=0.0)
    m_throw = make_mat("BedThrow", (0.64, 0.33, 0.22), roughness=0.90, metallic=0.0)

    hw = width * 0.5
    hd = depth * 0.5

    # Tapered corner legs + beveled solid-teak platform frame
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_tapered_leg(
                f"BedLeg_{sx}_{sy}",
                (sx * (hw - 0.11), sy * (hd - 0.11), 0.0),
                (sx * (hw - 0.09), sy * (hd - 0.09), 0.16),
                0.018, 0.026, m_teak, segs=12,
            )
    add_beveled_box("BedFrame", (width, depth, 0.16), (0, 0, 0.23), m_teak, bevel_w=0.014, segments=2)

    # Channel-tufted headboard framed in beveled teak (+Y)
    add_beveled_box("HeadFrame", (width, 0.075, height - 0.16), (0, hd - 0.042, 0.16 + (height - 0.16) * 0.5), m_teak, bevel_w=0.014, segments=2)
    ribs = 7 if width >= 1.7 else 6
    inner_w = width - 0.12
    rib_w = inner_w / ribs
    for r in range(ribs):
        rx = -inner_w * 0.5 + (r + 0.5) * rib_w
        add_beveled_box(
            f"HeadRib_{r}",
            (rib_w - 0.008, 0.055, height - 0.42),
            (rx, hd - 0.088, 0.40 + (height - 0.42) * 0.5),
            m_head, bevel_w=0.022, segments=2,
        )

    # Rounded plush mattress
    mw = width - 0.08
    md = depth - 0.14
    add_beveled_box("Mattress", (mw, md, 0.24), (0, -0.04, 0.42), m_sheet, bevel_w=0.048, segments=2, subsurf=1)

    # Draped sculpted duvet with organic gentle wave surface & rolled cuff fold
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    duv = bpy.context.active_object
    duv.name = "DrapedDuvet"
    bm = bmesh.new()
    bm.from_mesh(duv.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=4, use_grid_fill=True)
    dw = mw + 0.05
    dd = md * 0.66
    for v in bm.verts:
        nx, ny, nz = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0
        wave = 0.010 * math.sin(nx * 3.8 + ny * 2.4) * (1.0 - abs(ny) * 0.35)
        edge_drop = -0.045 * (abs(nx) ** 6)
        v.co.x = nx * (dw * 0.5)
        v.co.y = -0.35 + ny * (dd * 0.5)
        v.co.z = 0.468 + nz * 0.115 + (wave if nz > 0 else 0.0) + edge_drop
    bm.to_mesh(duv.data)
    bm.free()
    smod = duv.modifiers.new("Subsurf", "SUBSURF")
    smod.levels = 1
    smod.render_levels = 1
    duv.data.materials.append(m_duvet)
    apply_all_modifiers(duv)
    for p in duv.data.polygons:
        p.use_smooth = True

    # Soft rolled duvet fold-over cuff & woven foot runner
    add_beveled_box("DuvetCuff", (dw * 0.99, 0.22, 0.088), (0, 0.22, 0.568), m_sheet, bevel_w=0.036, segments=2, subsurf=1)
    add_beveled_box("FootRunner", (dw + 0.02, 0.34, 0.068), (0, -0.74, 0.565), m_throw, bevel_w=0.025, segments=2, subsurf=1)

    # 4 Sculpted pinched pillows (2 sleeping euro + 2 terracotta accent)
    px = width * 0.23
    add_pillow("PillowMainL", (0.66, 0.42, 0.16), (-px, hd - 0.34, 0.61), (0.36, 0.0, 0.04), m_sheet, pinch=0.14)
    add_pillow("PillowMainR", (0.66, 0.42, 0.16), ( px, hd - 0.34, 0.61), (0.36, 0.0, -0.04), m_sheet, pinch=0.14)
    add_pillow("PillowAccL", (0.44, 0.16, 0.34), (-px * 0.85, hd - 0.52, 0.62), (0.28, 0.0, 0.10), m_throw, pinch=0.18)
    add_pillow("PillowAccR", (0.44, 0.16, 0.34), ( px * 0.85, hd - 0.52, 0.62), (0.28, 0.0, -0.10), m_throw, pinch=0.18)

    return finalize_and_export(name, target_size=(width, depth, height), target_z_min=0.0)


# =====================================================================
# 7. SCULPTED MODERN ONE-PIECE CERAMIC TOILET (toilet_seated, Tank = +Y)
# =====================================================================
def build_toilet_seated():
    clear_scene()
    m_porc = make_mat("PorcelainWhite", (0.95, 0.95, 0.94), roughness=0.12, metallic=0.02)
    m_chrome = make_mat("PolishedChrome", (0.86, 0.88, 0.90), roughness=0.10, metallic=0.95)

    # Smooth 24-segment skirted oval porcelain bowl (lathed & scaled oval along Y)
    bowl_prof = [
        (0.145, 0.00), (0.155, 0.08), (0.168, 0.18), (0.185, 0.29),
        (0.192, 0.38), (0.190, 0.405), (0.145, 0.405), (0.125, 0.30), (0.065, 0.18),
    ]
    bowl = add_lathed_mesh("ToiletBowl", bowl_prof, (0, -0.07, 0), m_porc, segs=24, smooth=True)
    bowl.scale = (0.96, 1.32, 1.0)
    bpy.context.view_layer.objects.active = bowl
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Rear skirt transition to cistern (+Y)
    add_beveled_box("ToiletRearSkirt", (0.32, 0.24, 0.39), (0, 0.19, 0.195), m_porc, bevel_w=0.045, segments=2)
    # Sleek rounded cistern tank + beveled top lid
    add_beveled_box("ToiletCistern", (0.37, 0.185, 0.40), (0, 0.24, 0.575), m_porc, bevel_w=0.036, segments=2, subsurf=1)
    add_beveled_box("ToiletTankLid", (0.385, 0.198, 0.036), (0, 0.24, 0.775), m_porc, bevel_w=0.014, segments=2)

    # Slim contoured soft-close toilet lid & seat rim
    seat = add_lathed_mesh("ToiletLid", [(0.182, 0.406), (0.186, 0.422), (0.175, 0.436), (0.02, 0.440)], (0, -0.07, 0), m_porc, segs=24, smooth=True)
    seat.scale = (0.95, 1.28, 1.0)
    bpy.context.view_layer.objects.active = seat
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Dual-flush chrome button on top of cistern
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.028, depth=0.016, location=(0, 0.24, 0.794))
    btn = bpy.context.active_object
    btn.data.materials.append(m_chrome)
    shade_smooth_obj(btn, 45.0)
    apply_all_modifiers(btn)

    return finalize_and_export("toilet_seated", target_size=(0.39, 0.69, 0.80), target_z_min=0.0)


# =====================================================================
# 8. SCULPTED TEAK DINING TABLE + 4 BENTWOOD CHAIRS (dining_table_4)
# =====================================================================
def build_dining_table_4():
    clear_scene()
    m_teak = make_mat("TeakWood", (0.50, 0.32, 0.17), roughness=0.38, metallic=0.0)
    m_seat = make_mat("ChairLinen", (0.88, 0.85, 0.79), roughness=0.86, metallic=0.0)
    m_vase = make_mat("StonewareVase", (0.91, 0.89, 0.84), roughness=0.52, metallic=0.0)
    m_bowl = make_mat("StonewareBowl", (0.24, 0.26, 0.25), roughness=0.46, metallic=0.0)

    # Sculpted chamfered tabletop + recessed apron + 4 splayed tapered legs
    add_beveled_box("TableTop", (1.20, 0.82, 0.036), (0, 0, 0.742), m_teak, bevel_w=0.012, segments=2)
    add_beveled_box("TableApron", (1.02, 0.64, 0.055), (0, 0, 0.70), m_teak, bevel_w=0.008, segments=1)
    for sx in (-0.50, 0.50):
        for sy in (-0.31, 0.31):
            add_tapered_leg(
                f"TableLeg_{sx}_{sy}",
                (sx * 1.07, sy * 1.09, 0.0),
                (sx, sy, 0.72),
                0.018, 0.028, m_teak, segs=12,
            )

    # Sculpted ceramic vase + stoneware bowl centerpiece
    vase_prof = [(0.042, 0.76), (0.068, 0.82), (0.064, 0.89), (0.034, 0.94), (0.040, 0.96), (0.030, 0.96)]
    add_lathed_mesh("CenterVase", vase_prof, (-0.08, 0.02, 0.0), m_vase, segs=20, smooth=True)
    bowl_prof = [(0.055, 0.76), (0.095, 0.79), (0.102, 0.825), (0.092, 0.825), (0.062, 0.775)]
    add_lathed_mesh("CenterBowl", bowl_prof, (0.12, -0.04, 0.0), m_bowl, segs=20, smooth=True)

    # 4 Ergonomic Bentwood Dining Chairs (2 on -Y, 2 on +Y)
    chair_specs = [
        (-0.32, -0.49, 0.0),
        ( 0.32, -0.49, 0.0),
        (-0.32,  0.49, math.pi),
        ( 0.32,  0.49, math.pi),
    ]
    for ci, (cx, cy, rot_z) in enumerate(chair_specs):
        cs = math.cos(rot_z)
        sn = math.sin(rot_z)
        def to_w(lx, ly, lz):
            return (cx + lx * cs - ly * sn, cy + lx * sn + ly * cs, lz)

        # 4 tapered legs
        for lx, ly in [(-0.18, -0.17), (0.18, -0.17), (-0.18, 0.17), (0.18, 0.17)]:
            is_back = ly < 0
            add_tapered_leg(
                f"ChLeg_{ci}_{lx}_{ly}",
                to_w(lx * 1.12, ly * 1.12, 0.0),
                to_w(lx, ly, 0.82 if is_back else 0.44),
                0.013, 0.017, m_teak, segs=10,
            )
        # Cushioned seat pad
        add_beveled_box(
            f"ChSeat_{ci}", (0.42, 0.40, 0.048), to_w(0, 0.01, 0.455),
            m_seat, bevel_w=0.016, segments=2, rot=(0, 0, rot_z), subsurf=1,
        )
        # Curved ergonomic bentwood backrest rail (5 smooth curved segments)
        pts = [(-0.20, -0.12), (-0.14, -0.19), (0.0, -0.215), (0.14, -0.19), (0.20, -0.12)]
        for k in range(len(pts) - 1):
            p0 = Vector(to_w(pts[k][0], pts[k][1], 0.775))
            p1 = Vector(to_w(pts[k + 1][0], pts[k + 1][1], 0.775))
            mid = (p0 + p1) * 0.5
            seg_len = (p1 - p0).length + 0.012
            ang = math.atan2(p1.y - p0.y, p1.x - p0.x)
            add_beveled_box(
                f"ChBack_{ci}_{k}", (seg_len, 0.028, 0.115), mid,
                m_teak, bevel_w=0.008, segments=2, rot=(0, 0, ang),
            )

    return finalize_and_export("dining_table_4", target_size=(1.20, 1.44, 0.94), target_z_min=0.0)


def main():
    build_modern_car("carport_car", (0.78, 0.80, 0.83), 1.92, 4.20, 1.48, suv_tall=False)
    build_modern_car("car_suv_modern", (0.24, 0.27, 0.31), 1.89, 4.42, 1.62, suv_tall=True)
    build_indoor_plant()
    build_sofa_3seat()
    build_bed("bed_king", 1.80, 2.00, 1.03, (0.46, 0.55, 0.50))
    build_bed("bed_queen", 1.60, 2.00, 1.00, (0.42, 0.49, 0.58))
    build_toilet_seated()
    build_dining_table_4()
    print("ALL_8_HERO_ASSETS_REMASTERED_OK")


if __name__ == "__main__":
    main()
