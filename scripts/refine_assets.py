"""Offline Blender 4.5 pass for Ortho's metre-scale GLB library.

Run on clean source models (before the detail pass) in a background process:
blender -b --factory-startup --disable-autoexec -P scripts/refine_assets.py -- --source ... --out ...
Only static, local catalogue meshes are supported. No network or external maps.
"""
import argparse
import json
import math
import sys
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree


def shading(m):
    name = m.name.lower()
    if any(w in name for w in ("steel", "brass", "chrome", "alloy", "alu", "metal", "stainless")):
        rough, metallic = (0.22 if "chrome" in name else 0.36), 0.89
    elif any(w in name for w in ("glass", "screen", "mirror", "paint", "water")):
        rough, metallic = 0.16, (0.85 if "mirror" in name else 0.18)
    elif any(w in name for w in ("linen", "blanket", "upholstery", "fabric", "duvet", "woven", "pillow", "throw")):
        rough, metallic = 0.87, 0
    elif any(w in name for w in ("teak", "oak", "walnut", "wood", "rattan")):
        rough, metallic = 0.46, 0
    elif any(w in name for w in ("ceramic", "porcelain", "quartz", "marble")):
        rough, metallic = 0.25, 0
    else:
        rough, metallic = 0.61, 0
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Base Color"].default_value = m.diffuse_color
    m.roughness = rough
    m.metallic = metallic


def steel(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    shading(mat)
    return mat


def limits(points):
    data = list(points)
    return [Vector(op(v[i] for v in data) for i in range(3)) for op in [min, max]]


def load(source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source), merge_vertices=True, import_shading='NORMALS')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = source.stem
    obj.data.name = source.stem
    for m in obj.data.materials:
        shading(m)
    return obj


def details(bm, ob, name):
    dark = len(ob.data.materials)
    ob.data.materials.append(steel("ShadowMetal", (0.045, 0.048, 0.051)))
    warm = len(ob.data.materials)
    ob.data.materials.append(steel("SatinBrass", (0.48, 0.285, 0.112)))
    trim = len(ob.data.materials)
    ob.data.materials.append(steel("LinenPiping", (0.62, 0.55, 0.435)))
    lo, hi = limits(v.co for v in bm.verts)
    size = hi-lo
    w,d,h = size
    cast = BVHTree.FromBMesh(bm)
    def box(center, dims, material, radius=0.001):
        verts = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(Vector(center)) @ Matrix.Diagonal((*dims,1.0)))["verts"]
        edges = {e for v in verts for e in v.link_edges}
        if radius > 0:
            bmesh.ops.bevel(bm, geom=list(edges), offset=min(radius,min(dims)*0.24), segments=1, affect='EDGES', clamp_overlap=True, material=material)
        for v in verts:
            if v.is_valid:
                for f in v.link_faces:
                    f.material_index = material

    def rod(a,b,r,material,segs=8):
        a,b = Vector(a), Vector(b)
        delta = b-a
        transform = Matrix.Translation((a+b)*0.5) @ Vector((0,0,1)).rotation_difference(delta.normalized()).to_matrix().to_4x4()
        verts = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=delta.length, matrix=transform)["verts"]
        for v in verts:
            for f in v.link_faces:
                f.material_index = material
                f.smooth = len(f.verts) == 4

    def face(x,z):
        hit = cast.ray_cast(Vector((x, lo.y-0.2, z)),Vector((0,1,0)))
        return hit[0].y if hit[0] is not None else None

    def front(x,z,width,height,mat,thickness=0.003):
        y = face(x,z)
        if y is not None:
            box((x,y-thickness*0.3,z),(width,thickness,height),mat,0)

    def top(x,y):
        hit = cast.ray_cast(Vector((x,y,hi.z+0.2)),Vector((0,0,-1)))
        return hit[0].z if hit[0] is not None else None

    if name.startswith('bed_') or name == "bunk_bed":
        # Continuous welt follows the actual duvet surface, including its loft.
        for xf in [-0.39,0.39]:
            prev = None
            for j in range(19):
                x,y = xf*w, (-0.41+j*0.023)*d
                z = top(x,y)
                if z is not None and z > h*0.28:
                    now = (x,y,z+0.0006)
                    if prev and abs(z-prev[2]) < 0.04:
                        rod(prev,now,0.0028,trim,6)
                    prev = now
                else:
                    prev = None
    if name.startswith('sofa') or name == 'outdoor_lounge':
        for j in range(3):
            x = (j-1)*w*0.282
            z = 0.39*h
            if face(x,z) is not None:
                front(x,z,w*0.266,0.005,trim,0.005)
    if name in {"fridge_double","water_heater","ac_split","laundry_washer"}:
        for j in range(13):
            front((j-6)*0.025*w,0.13*h,0.009*w,0.038*h,dark,0.003)
        for j in range(3):
            front((0.31+j*0.026)*w,h*0.82,0.012*w,0.007,warm,0.002)
    if name in {"kitchen_stove","kitchen_sink","kitchen_island","kitchen_l_set","wardrobe","bookshelf_credenza","tv_console","foyer_shoe_bench","vanity_mirror","washbasin","bbq_grill_station"}:
        # Inset furniture pulls, mounted with two brass collars.
        for xf in (-0.29,0.29):
            x = xf*w
            z = 0.66*min(1.0,h)
            y = face(x,z)
            if y is not None:
                r = min(0.055,0.085*w)
                for xx in (x-r,x+r):
                    rod((xx,y+0.005,z),(xx,y-0.021,z),0.005,warm)
                rod((x-r-0.009,y-0.021,z),(x+r+0.009,y-0.021,z),0.005,dark,10)
    if name in {"work_desk","study_desk_shelf"}:
        x,y = -0.052*w,-0.112*d
        z = top(x,y)
        if z is not None and z < 0.9:
            box((x,y,z+0.006),(0.35,0.125,0.014),dark,0)
            for j in range(5):
                for k in range(14):
                    box((x+0.023*(k-6.5),y+0.021*(j-2),z+0.014),(0.020,0.016,0.004),trim,0)
    if name in {"car_suv_modern","carport_car","motorcycle_scooter","scooter_motorbike"}:
        for j in range(6):
            front(0.0,h*0.25+j*h*0.019,w*0.35,0.009,dark,0.008)
    if name in {"tv_wall_panel","tv_console"}:
        front(0.0,0.47*h,0.03,0.004,warm)
    if name in {"pergola_wood","pergola_louvre_alu","fence_wood_slat_panel","mini_gazebo","garden_lamp_bollard"}:
        for xf in [-0.46,0.46]:
            for zf in (0.15,0.8):
                y = face(w*xf,h*zf)
                if y is not None:
                    rod((w*xf,y-0.007,h*zf),(w*xf,y+0.004,h*zf),0.012,dark)
    if name in ("car_suv_modern", "carport_car"):
        # Aerodynamic wing-mirror arms connecting the previously detached pods.
        for side in [-1,1]:
            y,z = (-0.641,1.003) if name=="car_suv_modern" else (-0.594,0.89)
            rod((side*0.705,y,z-0.064),(side*0.89,y,z),0.019,dark,12)
    if name=="bathtub_freestanding":
        box(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z+0.009),(w,d,0.021),dark,0.005)
    if name=="coffee_table_rug":
        rod((0.24,-0.04,0.412),(0.24,-0.04,0.4156),0.066,warm,24)
        box((-0.215,0.043,0.413),(0.262,0.206,0.0027),trim,0)
    if name=="toilet_seated":
        for x in [-0.046,0.046]:
            z=top(x,0.39*d)
            if z is not None:
                rod((x,0.39*d,z-0.003),(x,0.39*d,z+0.005),0.019,warm,16)
    # Keep the source envelope, pivot and insertion height exactly, including
    # non-centred wall mounts. Never round off the dimensions in the plan.
    bm.normal_update()


def separate_finishes(bm):
    """Give flush overlays a real sub-mm reveal. Preserve planar faces.

    On the source kit two parts sometimes ended at exactly the same surface.
    Use the larger plane as the datum and offset only the smaller finish.
    """
    bm.verts.index_update()
    bm.faces.index_update()
    faces = list(bm.faces)
    for step in range(10):
        bm.normal_update()
        vertices = [v.co.copy() for v in bm.verts]
        indices = [[v.index for v in f.verts] for f in faces]
        tree = BVHTree.FromPolygons(vertices, indices, all_triangles=True)
        groups={}
        areas={}
        for f in faces:
            if f in groups:
                continue
            g={f}
            queue=[f]
            while queue:
                a=queue.pop()
                for e in a.edges:
                    for n in e.link_faces:
                        if n not in g and n not in groups and n.normal.dot(f.normal)>0.99999:
                            g.add(n)
                            queue.append(n)
            area=sum(t.calc_area() for t in g)
            for t in g:
                groups[t]=g
                areas[t]=area
        conflicts={}
        for f in faces:
            if f.normal.length < 0.9:
                continue
            mid=f.calc_center_median()
            for sample in (mid,*(mid.lerp(v.co,0.60) for v in f.verts)):
                for pos,normal,j,dist in tree.find_nearest_range(sample,0.000245):
                    other=faces[j]
                    if other == f or normal.dot(f.normal)<0.99899:
                        continue
                    if set(indices[j]).intersection(indices[f.index]):
                        continue
                    a,b,c = (v.co for v in other.verts)
                    q=sample-normal*normal.dot(sample-a)
                    if any((v-u).cross(q-u).dot(normal)<-1e-9 for u,v in ((a,b),(b,c),(c,a))):
                        continue
                    small=min((f,other),key=lambda t:(areas[t],min(k.index for k in groups[t])))
                    if other in groups[f]:
                        conflicts[small.index] = (small,{small})
                    else:
                        conflicts[min(k.index for k in groups[small])] = (small,groups[small])
        if not conflicts:
            return
        for i,(f,region) in conflicts.items():
            delta=f.normal*(0.00048+0.00007*(i%4))
            for v in {v for g in region for v in g.verts}:
                v.co+=delta



def finish_maps(path):
    """Embed reusable seamless, low-contrast albedo tiles in the GLB.

    The PBR colour factor stays in linear space. No material needs a sidecar
    image or a UV atlas bake. One UV unit is one metre, shared by similar parts.
    """
    import struct, zlib
    from functools import lru_cache
    import numpy as np

    def chunk(tag, payload):
        return struct.pack('>I',len(payload))+tag+payload+struct.pack('>I',zlib.crc32(tag+payload))

    @lru_cache(maxsize=None)
    def tile(family):
        n=128
        rng=np.random.default_rng(101)
        y,x=np.mgrid[0:n,0:n]/n*2*math.pi
        jitter=rng.standard_normal((n,n))
        if family == 'wood':
            drift=0.18*np.sin(y*2+0.6*np.sin(x*4))+0.035*np.cos(y*5+2*x)
            vein=x+drift
            light=245+5*np.sin(vein*7)+4*np.cos(vein*17+np.sin(y*3))
            light-=17*np.maximum(np.sin(vein*34+np.cos(x*5)),0)**7
            light+=3*jitter
        elif family == 'cloth':
            light=242+5*np.cos(x*40)+5*np.sin(y*43)+4*jitter
        elif family == 'leaf':
            light=244+4*np.sin(x*7+y*15)+4*jitter-16*np.maximum(0,np.cos(x*3))**20
        elif family == 'stone':
            field=np.cos(3*x+np.sin(4*y+np.cos(2*x)))+np.sin(y*2+np.sin(4*x)+0.07*jitter)
            light=249+2*jitter-27*np.exp(-np.abs(field)*19)-8*np.exp(-np.abs(field)*3)
        else:
            light=244+5*jitter+3*np.cos(x*8)*np.sin(y*4)
        tex=np.clip(light,165,255).astype(np.uint8)
        scan=b''.join(b'\0'+row.tobytes() for row in tex)
        return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,0,0,0,0))
                +chunk(b'IDAT',zlib.compress(scan,9))+chunk(b'IEND',b''))

    raw=path.read_bytes()
    end=20+struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:end])
    body=bytearray(raw[end+8:])
    cache={}
    for mat in doc['materials']:
        label=mat['name'].lower()
        family=None
        for tag,keywords in [
            ('wood',('oak','bark','wood','walnut','teak','rattan','slat','timber','trunk')),
            ('cloth',('fabric','linen','woven','duvet','mattress','pillow','blanket','throw','upholstery','cushi','leather')),
            ('stone',('quartz','marble','carrara','travertine')),
            ('leaf',('leaf','leaves','frond','foliage','plant','tropical')),
            ('grain',('concrete','slate','stone','ceramic','plaster','clay','gravel','soil','terracotta','plinth','rubber','tire','andesite')),
        ]:
            if any(word in label for word in keywords):
                family=tag
                break
        if not family:
            continue
        if family not in cache:
            data=tile(family)
            offset=len(body)
            body.extend(data)
            body.extend(b'\0'*(-len(body)%4))
            view=len(doc['bufferViews'])
            doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)))
            images=doc.setdefault('images',[])
            textures=doc.setdefault('textures',[])
            images.append(dict(bufferView=view,mimeType='image/png',name=family))
            cache[family]=len(textures)
            textures.append(dict(source=len(images)-1))
        mat['pbrMetallicRoughness']['baseColorTexture']={'index':cache[family]}
    doc['buffers'][0]['byteLength']=len(body)
    encoded=json.dumps(doc,separators=(',',':')).encode()
    encoded+=b' '*(-len(encoded)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(encoded)+len(body),len(encoded),b'JSON')+
                     encoded+struct.pack('<I4s',len(body),b'BIN\0')+body)



def remake(src, out):
    ob = load(src)
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    before = limits(v.co for v in bm.verts)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.000008)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=0.000003)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    # Restrict new geometry to long, hard manufacturing edges. Existing soft
    # upholstery, fine fittings and leaf silhouettes retain their topology.
    long = [e for e in bm.edges if e.is_manifold and e.calc_length() > 0.025
            and min(t.calc_length() for v in e.verts for t in v.link_edges) > 0.018
            and e.calc_face_angle(0.0) > 1.28 and e.calc_face_angle(0.0) < 1.86 and e.is_convex]
    if long and len(me.polygons) < 3500 and src.stem != "pergola_louvre_alu":
        bmesh.ops.bevel(bm, geom=long, offset=0.0025, segments=2, affect='EDGES',
                        clamp_overlap=True, harden_normals=True, material=-1)
    details(bm,ob,src.stem)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=0.000003)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    # Separate the open edge of a trim strip that was welded onto a larger,
    # parallel panel. Retain it as its own inset before the reveal pass.
    for e in list(bm.edges) if src.stem in {"fish_pond_koi","sofa_l_shape","vertical_garden"} else []:
        if not e.is_valid:
            continue
        incident=list(e.link_loops)
        for i,one in enumerate(incident):
            for two in incident[i+1:]:
                if one.vert!=two.vert or one.face.normal.dot(two.face.normal)<0.999:
                    continue
                f=min((one.face,two.face),key=lambda face:face.calc_area())
                bmesh.ops.split_edges(bm, edges=list(f.edges))
                for vert in f.verts:
                    vert.co-=f.normal*0.0005
    separate_finishes(bm)
    after = limits(v.co for v in bm.verts)
    for v in bm.verts:
        for i in range(3):
            v.co[i] = before[0][i]+(v.co[i]-after[0][i])*(before[1][i]-before[0][i])/(after[1][i]-after[0][i])
    bm.normal_update()
    # Triplanar mapping in metres. Textures keep their scale across the library.
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        axis = max(range(3), key=lambda i:abs(f.normal[i]))
        for loop in f.loops:
            p = loop.vert.co
            u,v=p[(axis+1)%3],p[(axis+2)%3]
            # Adjacent components meeting at a sharp edge may share a plane but
            # require opposite facing texture axes at the seam.
            if f.normal[axis]<0:
                u=-u
            loop[uv].uv = (u,v)
    for edge in bm.edges:
        edge.smooth = edge.is_manifold and edge.calc_face_angle(0) < math.radians(48)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.to_mesh(me)
    bm.free()
    me.validate()
    me.update()
    bpy.ops.object.material_slot_remove_unused()
    bpy.ops.export_scene.gltf(filepath=str(out/src.name),export_format="GLB",use_selection=True,
                              export_apply=True,export_normals=True,export_texcoords=True,
                              export_materials="EXPORT",export_cameras=False,export_lights=False)
    finish_maps(out/src.name)
    return {"asset":src.stem,"tris":len(me.polygons),"before":[list(x) for x in before],
            "after":[list(x) for x in limits(v.co for v in me.vertices)]}


def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('--source',type=Path,default=Path('web/assets/models'))
    cli.add_argument('--out',type=Path,default=Path('target/refined'))
    cli.add_argument('--only',nargs='*')
    args=cli.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.source.resolve() == args.out.resolve():
        raise ValueError("Choose a staging directory separate from the input models")
    args.out.mkdir(parents=True,exist_ok=True)
    report=[]
    for file in sorted(args.source.glob('*.glb')):
        if args.only and file.stem not in args.only:
            continue
        result=remake(file,args.out)
        print('PROOF',result['asset'],result['tris'],flush=True)
        report.append(result)
    (args.out/'audit.json').write_text(json.dumps(report,indent=2),encoding='utf8')


if __name__ == '__main__':
    main()
