#!/usr/bin/env python3
"""
Orca 3D Office Asset Optimizer v2 for Blender 5.2+ LTS (Headless Batch Pipeline)

Improvements over v1:
  - Strips animations and resets pose bones to clean REST pose BEFORE computing bounds
    so feet sit accurately at Y=0 (Blender Z=0) and height matches --target-height cleanly.
  - Computes exact vertex world bounds (not coarse object bound_box).
  - Supports re-importing the exported GLB to verify true exported height & feet_z.
"""

import argparse
import json
import os
import sys

import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Optimize GLB v2 for Orca 3D Office plugin")
    parser.add_argument("--input", required=True, help="Input .glb/.gltf path")
    parser.add_argument("--output", required=True, help="Output optimized .glb path")
    parser.add_argument("--target-height", type=float, default=1.60, help="Target height in meters (0 to keep original)")
    parser.add_argument("--target-tris", type=int, default=0, help="Target total triangle budget (0 to keep clean remesh topology)")
    parser.add_argument("--max-tex", type=int, default=512, help="Max texture dimension in pixels (0 to keep original)")
    parser.add_argument("--webp-quality", type=int, default=82, help="WebP quality (1-100)")
    parser.add_argument("--strip-animations", action="store_true", help="Remove animation actions and reset pose")
    parser.add_argument("--no-draco", action="store_true", help="Disable Draco geometry compression")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_custom_shape_objects():
    shapes = set()
    for arm in get_armature_objects():
        if arm.pose:
            for pb in arm.pose.bones:
                if pb.custom_shape:
                    shapes.add(pb.custom_shape)
    return shapes


def purge_bone_shape_helpers():
    shapes = get_custom_shape_objects()
    for arm in get_armature_objects():
        if arm.pose:
            for pb in arm.pose.bones:
                pb.custom_shape = None
    for obj in list(bpy.data.objects):
        if obj in shapes or (obj.type == "MESH" and obj.parent is None and obj.name.startswith("Icosphere") and len(obj.data.vertices) <= 100):
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()


def get_mesh_objects():
    shapes = get_custom_shape_objects()
    return [
        obj for obj in bpy.context.scene.objects
        if obj.type == "MESH"
        and obj not in shapes
        and not (obj.parent is None and obj.name.startswith("Icosphere") and len(obj.data.vertices) <= 100)
    ]


def get_armature_objects():
    return [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]


def count_triangles(meshes):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in meshes:
        eval_obj = obj.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        eval_obj.to_mesh_clear()
    return total


def compute_vertex_world_bounds(meshes):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in meshes:
        eval_obj = obj.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        mw = eval_obj.matrix_world
        for v in me.vertices:
            wc = mw @ v.co
            if wc.x < min_v.x: min_v.x = wc.x
            if wc.y < min_v.y: min_v.y = wc.y
            if wc.z < min_v.z: min_v.z = wc.z
            if wc.x > max_v.x: max_v.x = wc.x
            if wc.y > max_v.y: max_v.y = wc.y
            if wc.z > max_v.z: max_v.z = wc.z
        eval_obj.to_mesh_clear()
    return min_v, max_v


def strip_all_animations_and_reset_pose():
    for obj in bpy.data.objects:
        if obj.animation_data:
            obj.animation_data_clear()
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    for arm in get_armature_objects():
        if arm.pose:
            for pb in arm.pose.bones:
                pb.location = (0.0, 0.0, 0.0)
                pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
                pb.rotation_euler = (0.0, 0.0, 0.0)
                pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()


def normalize_roots(target_height):
    meshes = get_mesh_objects()
    if not meshes:
        return None
    min_v, max_v = compute_vertex_world_bounds(meshes)
    height = max_v.z - min_v.z
    if height <= 1e-6:
        return None

    roots = [obj for obj in bpy.context.scene.objects if obj.parent is None]
    wrapper = bpy.data.objects.new("OrcaAssetRoot", None)
    bpy.context.scene.collection.objects.link(wrapper)
    for r in roots:
        r.parent = wrapper
        r.matrix_parent_inverse = wrapper.matrix_world.inverted()

    scale = (target_height / height) if target_height > 0 else 1.0
    wrapper.scale = (scale, scale, scale)
    bpy.context.view_layer.update()

    min_v2, max_v2 = compute_vertex_world_bounds(meshes)
    cx = (min_v2.x + max_v2.x) * 0.5
    cy = (min_v2.y + max_v2.y) * 0.5
    wrapper.location = (-cx, -cy, -min_v2.z)
    bpy.context.view_layer.update()

    min_v3, max_v3 = compute_vertex_world_bounds(meshes)
    return {
        "orig_height": round(height, 4),
        "new_height": round(max_v3.z - min_v3.z, 4),
        "feet_z": round(min_v3.z, 5),
        "center_xy": [round((min_v3.x + max_v3.x) * 0.5, 5), round((min_v3.y + max_v3.y) * 0.5, 5)],
    }


def decimate_meshes(target_tris):
    if target_tris <= 0:
        return
    meshes = get_mesh_objects()
    current = count_triangles(meshes)
    if current <= target_tris or current == 0:
        return

    ratio = max(0.05, min(1.0, target_tris / float(current)))
    for obj in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj

        arm_mods = [m for m in obj.modifiers if m.type == "ARMATURE"]
        prev_states = [m.show_viewport for m in arm_mods]
        for m in arm_mods:
            m.show_viewport = False

        dec = obj.modifiers.new(name="OrcaDecimate", type="DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = ratio
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)

        for m, st in zip(arm_mods, prev_states):
            m.show_viewport = st


def resize_textures(max_tex):
    if max_tex <= 0:
        return []
    resized = []
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue
        if max(w, h) > max_tex:
            scale = max_tex / float(max(w, h))
            nw = max(16, int(round(w * scale)))
            nh = max(16, int(round(h * scale)))
            img.scale(nw, nh)
            try:
                img.pack()
            except Exception:
                pass
            resized.append({"name": img.name, "from": [w, h], "to": [nw, nh]})
    return resized


def main():
    args = parse_args()
    in_path = os.path.abspath(args.input)
    out_path = os.path.abspath(args.output)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    if not os.path.exists(in_path):
        raise FileNotFoundError(f"Input file not found: {in_path}")

    in_bytes = os.path.getsize(in_path)
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=in_path)
    purge_bone_shape_helpers()

    meshes = get_mesh_objects()
    armatures = get_armature_objects()
    tris_before = count_triangles(meshes)
    bones_count = sum(len(a.data.bones) for a in armatures)
    actions_before = len(bpy.data.actions)

    if args.strip_animations:
        strip_all_animations_and_reset_pose()

    norm_info = normalize_roots(args.target_height)
    decimate_meshes(args.target_tris)
    resized_tex = resize_textures(args.max_tex)

    tris_after = count_triangles(get_mesh_objects())
    actions_after = len(bpy.data.actions)

    export_kwargs = dict(
        filepath=out_path,
        export_format="GLB",
        export_image_format="WEBP",
        export_image_quality=args.webp_quality,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_animations=not args.strip_animations,
        export_draco_mesh_compression_enable=not args.no_draco,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=11,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=10,
    )
    bpy.ops.export_scene.gltf(**export_kwargs)

    # Re-import verification for true exported dimensions
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=out_path)
    purge_bone_shape_helpers()
    vmin, vmax = compute_vertex_world_bounds(get_mesh_objects())
    verified = {
        "height": round(vmax.z - vmin.z, 4),
        "feet_z": round(vmin.z, 5),
    }

    out_bytes = os.path.getsize(out_path)
    report = {
        "input": in_path,
        "output": out_path,
        "in_kb": round(in_bytes / 1024.0, 1),
        "out_kb": round(out_bytes / 1024.0, 1),
        "reduction_pct": round((1.0 - out_bytes / max(1, in_bytes)) * 100.0, 1),
        "tris_before": tris_before,
        "tris_after": tris_after,
        "bones": bones_count,
        "actions_before": actions_before,
        "actions_after": actions_after,
        "normalize": norm_info,
        "verified_reimport": verified,
        "resized_textures": resized_tex,
        "draco": not args.no_draco,
        "under_1mb_budget": out_bytes <= 1024 * 1024,
    }
    print("OPTIMIZE_GLB_REPORT=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
