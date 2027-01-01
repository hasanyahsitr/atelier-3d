#!/usr/bin/env python3
"""Import a SimReady USD asset in Blender 5.2+ and export a plain Y-up GLB.

Usage:
  blender -b --factory-startup --threads 2 --python blender_usd_to_glb.py -- <input.usd[a|c]> <output_raw.glb>
"""

from __future__ import annotations

import os
import sys
import time
import bpy
import numpy as np

SKIPPED_BRANCHES = ("referenceprims", "grasp", "collision", "collider", "proxy")


def log_stage(stage: str, started: float) -> None:
    meshes = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    polygons = sum(len(obj.data.polygons) for obj in meshes)
    print(
        f"[stage] {stage} {time.time() - started:.1f}s "
        f"objects={len(bpy.data.objects)} meshes={len(meshes)} "
        f"datablocks={len(bpy.data.meshes)} polygons={polygons}",
        flush=True,
    )


def belongs_to_skipped_branch(obj: bpy.types.Object) -> bool:
    cur = obj
    while cur is not None:
        if cur.name.lower().startswith(SKIPPED_BRANCHES):
            return True
        cur = cur.parent
    return False


def tile_path(tiled_image: bpy.types.Image, tile_number: int) -> str:
    raw_path = tiled_image.filepath
    if "<UDIM>" in raw_path:
        return raw_path.replace("<UDIM>", str(tile_number))
    return raw_path.replace("1001", str(tile_number))


def uses_tiled_image(material: bpy.types.Material | None) -> bool:
    if material is None or material.node_tree is None:
        return False
    return any(
        node.type == "TEX_IMAGE" and node.image is not None and node.image.source == "TILED"
        for node in material.node_tree.nodes
    )


def material_for_tile(
    material: bpy.types.Material,
    tile_number: int,
    cache: dict[tuple[str, int], bpy.types.Material],
) -> bpy.types.Material:
    key = (material.name, tile_number)
    if key in cache:
        return cache[key]

    tile_mat = material.copy()
    tile_mat.name = f"{material.name}_{tile_number}"
    for node in tile_mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image is not None and node.image.source == "TILED":
            single_path = bpy.path.abspath(tile_path(node.image, tile_number))
            if not os.path.exists(single_path):
                fallback_path = bpy.path.abspath(tile_path(node.image, 1001))
                print(
                    f"[udim] {tile_mat.name}: missing tile {tile_number}, falling back to 1001",
                    flush=True,
                )
                single_path = fallback_path
            single_img = bpy.data.images.load(single_path, check_existing=True)
            single_img.colorspace_settings.name = node.image.colorspace_settings.name
            node.image = single_img
    cache[key] = tile_mat
    return tile_mat


def split_udim_tiles(
    mesh_obj: bpy.types.Object,
    cache: dict[tuple[str, int], bpy.types.Material],
) -> None:
    """Split UDIM-tiled faces into per-tile materials and shift UVs into [0, 1]."""
    mesh = mesh_obj.data
    if mesh.uv_layers.active is None:
        return
    if not any(uses_tiled_image(slot.material) for slot in mesh_obj.material_slots):
        return

    polygon_count = len(mesh.polygons)
    loop_count = len(mesh.loops)
    if polygon_count == 0 or loop_count == 0:
        return

    uvs = np.empty(loop_count * 2, dtype=np.float32)
    mesh.uv_layers.active.data.foreach_get("uv", uvs)
    uvs = uvs.reshape(-1, 2)

    loop_starts = np.empty(polygon_count, dtype=np.int32)
    loop_totals = np.empty(polygon_count, dtype=np.int32)
    material_indices = np.empty(polygon_count, dtype=np.int32)
    mesh.polygons.foreach_get("loop_start", loop_starts)
    mesh.polygons.foreach_get("loop_total", loop_totals)
    mesh.polygons.foreach_get("material_index", material_indices)

    polygon_of_loop = np.repeat(np.arange(polygon_count, dtype=np.int32), loop_totals)
    first_uvs = uvs[loop_starts]
    tile_u = np.maximum(np.floor(first_uvs[:, 0]).astype(np.int32), 0)
    tile_v = np.maximum(np.floor(first_uvs[:, 1]).astype(np.int32), 0)
    tile_offsets = np.stack([tile_u, tile_v], axis=1).astype(np.float32)
    tile_numbers = 1001 + tile_u + 10 * tile_v

    original_materials = [slot.material for slot in mesh_obj.material_slots]
    new_slot_of: dict[tuple[int, int], int] = {}
    new_indices = material_indices.copy()

    for mat_idx, tile_num in sorted(set(zip(material_indices.tolist(), tile_numbers.tolist()))):
        if mat_idx < 0 or mat_idx >= len(original_materials):
            continue
        material = original_materials[mat_idx]
        if not uses_tiled_image(material):
            continue
        pair = (mat_idx, tile_num)
        if pair not in new_slot_of:
            mesh.materials.append(material_for_tile(material, tile_num, cache))
            new_slot_of[pair] = len(mesh.materials) - 1
        selected = (material_indices == mat_idx) & (tile_numbers == tile_num)
        new_indices[selected] = new_slot_of[pair]

    if not new_slot_of:
        return

    mesh.polygons.foreach_set("material_index", new_indices)
    moved_polygons = new_indices != material_indices
    moved_loops = moved_polygons[polygon_of_loop]
    uvs[moved_loops] -= tile_offsets[polygon_of_loop][moved_loops]
    mesh.uv_layers.active.data.foreach_set("uv", uvs.reshape(-1))
    mesh.update()
    print(
        f"[udim] {mesh_obj.name}: {len(new_slot_of)} tile materials, "
        f"{int(moved_polygons.sum())} polygons moved",
        flush=True,
    )


def main() -> None:
    if "--" not in sys.argv:
        raise SystemExit("Usage: blender -b --python blender_usd_to_glb.py -- <input.usd> <output.glb>")
    args = sys.argv[sys.argv.index("--") + 1 :]
    if len(args) < 2:
        raise SystemExit("Missing <input.usd> and <output.glb> arguments")

    input_path = os.path.abspath(args[0])
    output_path = os.path.abspath(args[1])
    started = time.time()

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.usd_import(
        filepath=input_path,
        import_lights=False,
        import_cameras=False,
    )
    log_stage("imported", started)

    to_remove = [obj for obj in bpy.data.objects if belongs_to_skipped_branch(obj)]
    for obj in to_remove:
        if obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)
    log_stage("pruned", started)

    tile_cache: dict[tuple[str, int], bpy.types.Material] = {}
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            split_udim_tiles(obj, tile_cache)
    log_stage("udim", started)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_image_format="AUTO",
        export_apply=True,
        export_yup=True,
    )
    log_stage("exported", started)


if __name__ == "__main__":
    main()
