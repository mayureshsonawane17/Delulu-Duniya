import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

# ==============================================================================
# CONFIGURATION
# ==============================================================================
OUTPUT_FILENAME = "player.glb"

def get_default_export_path():
    if os.environ.get("EXPORT_PATH"):
        return os.environ["EXPORT_PATH"]
    search_dirs = [
        "/Users/mayureshsonawane/Desktop/Delulu Duniya",
        os.path.expanduser("~/Desktop/Delulu Duniya"),
    ]
    try:
        if "__file__" in globals():
            sdir = os.path.dirname(os.path.abspath(__file__))
            search_dirs.insert(0, os.path.dirname(sdir) if os.path.basename(sdir) == "build_delulu_player.py" else sdir)
    except Exception:
        pass

    for sdir in search_dirs:
        candidate = os.path.join(sdir, "delulu-duniya-phase1", "public", "assets", "characters", OUTPUT_FILENAME)
        if os.path.exists(os.path.dirname(candidate)):
            return candidate

    out_dir = bpy.path.abspath("//") if bpy.data.filepath else os.path.expanduser("~")
    return os.path.join(out_dir, OUTPUT_FILENAME)

EXPORT_PATH = get_default_export_path()


# ==============================================================================
# 1. SCENE RESET
# ==============================================================================
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ==============================================================================
# 2. PBR MATERIALS (MODERN URBAN STREETWEAR)
# ==============================================================================
def create_pbr_material(name, base_color, roughness=0.6, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def build_materials():
    return {
        "skin": create_pbr_material("Mat_Skin", (0.76, 0.56, 0.44), roughness=0.55),
        "hair": create_pbr_material("Mat_Hair", (0.06, 0.06, 0.08), roughness=0.75),
        "eyes": create_pbr_material("Mat_Eyes", (0.04, 0.04, 0.05), roughness=0.15),
        "hoodie": create_pbr_material("Mat_Hoodie_Main", (0.10, 0.11, 0.14), roughness=0.82),
        "accent": create_pbr_material("Mat_Hoodie_Accent", (0.05, 0.78, 0.72), roughness=0.55),
        "pants": create_pbr_material("Mat_Cargo_Pants", (0.18, 0.20, 0.22), roughness=0.85),
        "sneaker_upper": create_pbr_material("Mat_Sneaker_Upper", (0.90, 0.90, 0.92), roughness=0.45),
        "sneaker_sole": create_pbr_material("Mat_Sneaker_Sole", (0.12, 0.12, 0.14), roughness=0.70),
    }


# ==============================================================================
# 3. CHARACTER MESH GENERATION (STYLIZED URBAN AVATAR, ~1.78m TALL, FACING -Y)
# ==============================================================================
def add_part(bm_list, prim_type, location, scale, rotation=(0, 0, 0), mat_idx=0, segments=16, rings=12, mat_list=None):
    mesh = bpy.data.meshes.new("tmp")
    bm = bmesh.new()

    if prim_type == "cube":
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    elif prim_type == "sphere":
        bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=0.5)
    elif prim_type == "cylinder":
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=segments,
            radius1=0.5, radius2=0.5, depth=1.0
        )
        # Add horizontal loop cuts for clean joint deformation
        bmesh.ops.subdivide_edges(
            bm,
            edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.1],
            cuts=4,
            use_grid_fill=False,
        )

    for v in bm.verts:
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
        v.co.rotate(Euler(rotation, "XYZ"))
        v.co += Vector(location)

    for f in bm.faces:
        f.material_index = mat_idx

    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Part", mesh)
    if mat_list:
        for m in mat_list:
            obj.data.materials.append(m)
    bpy.context.collection.objects.link(obj)
    bm_list.append(obj)
    return obj


def build_character_mesh(materials):
    mat_list = list(materials.values())
    mat_idx = {k: i for i, k in enumerate(materials.keys())}
    parts = []

    # --- HEAD & FACE ---
    # Head cranium + jaw silhouette
    add_part(parts, "sphere", (0, 0.0, 1.63), (0.20, 0.22, 0.24), mat_idx=mat_idx["skin"])
    # Stylized hair volume
    add_part(parts, "sphere", (0, 0.02, 1.69), (0.215, 0.23, 0.17), mat_idx=mat_idx["hair"])
    # Eyes (facing -Y)
    add_part(parts, "sphere", (-0.042, -0.095, 1.64), (0.024, 0.018, 0.024), mat_idx=mat_idx["eyes"], segments=10, rings=8)
    add_part(parts, "sphere", (0.042, -0.095, 1.64), (0.024, 0.018, 0.024), mat_idx=mat_idx["eyes"], segments=10, rings=8)
    # Neck
    add_part(parts, "cylinder", (0, 0.0, 1.48), (0.10, 0.10, 0.12), mat_idx=mat_idx["skin"])

    # --- TORSO (OVERSIZED STREETWEAR HOODIE) ---
    # Main hoodie chest & waist
    add_part(parts, "cylinder", (0, 0.0, 1.18), (0.40, 0.26, 0.52), mat_idx=mat_idx["hoodie"])
    # Hoodie collar / folded hood at back
    add_part(parts, "sphere", (0, 0.08, 1.43), (0.26, 0.20, 0.13), mat_idx=mat_idx["accent"])
    # Front kangaroo pocket
    add_part(parts, "cube", (0, -0.125, 1.04), (0.26, 0.06, 0.15), mat_idx=mat_idx["accent"])
    # Pelvis / hoodie hem
    add_part(parts, "sphere", (0, 0.0, 0.92), (0.38, 0.25, 0.20), mat_idx=mat_idx["pants"])

    # --- ARMS & HANDS (A-POSE / T-POSE HYBRID FOR CLEAN SHOULDER WEIGHTING) ---
    for side in (-1, 1):
        # Shoulder cap
        add_part(parts, "sphere", (side * 0.23, 0.0, 1.38), (0.14, 0.14, 0.14), mat_idx=mat_idx["hoodie"])
        # Upper arm sleeve
        add_part(
            parts, "cylinder", (side * 0.34, 0.0, 1.28), (0.115, 0.115, 0.28),
            rotation=(0, side * math.radians(52), 0), mat_idx=mat_idx["hoodie"]
        )
        # Elbow joint
        add_part(parts, "sphere", (side * 0.44, 0.0, 1.19), (0.105, 0.105, 0.105), mat_idx=mat_idx["hoodie"])
        # Forearm sleeve
        add_part(
            parts, "cylinder", (side * 0.54, -0.01, 1.10), (0.095, 0.095, 0.26),
            rotation=(0, side * math.radians(52), 0), mat_idx=mat_idx["hoodie"]
        )
        # Accent wrist cuff
        add_part(
            parts, "cylinder", (side * 0.63, -0.02, 1.02), (0.098, 0.098, 0.045),
            rotation=(0, side * math.radians(52), 0), mat_idx=mat_idx["accent"]
        )
        # Hand
        add_part(
            parts, "sphere", (side * 0.69, -0.025, 0.97), (0.085, 0.06, 0.11),
            rotation=(0, side * math.radians(52), 0), mat_idx=mat_idx["skin"]
        )

    # --- LEGS (RELAXED CARGO TROUSERS) & CHUNKY SNEAKERS ---
    for side in (-1, 1):
        x = side * 0.11
        # Upper leg (thigh)
        add_part(parts, "cylinder", (x, 0.0, 0.70), (0.165, 0.175, 0.42), mat_idx=mat_idx["pants"])
        # Cargo side pocket
        add_part(parts, "cube", (x + side * 0.08, 0.0, 0.66), (0.04, 0.11, 0.13), mat_idx=mat_idx["pants"])
        # Knee
        add_part(parts, "sphere", (x, -0.01, 0.48), (0.145, 0.15, 0.13), mat_idx=mat_idx["pants"])
        # Lower leg (shin)
        add_part(parts, "cylinder", (x, 0.01, 0.28), (0.135, 0.145, 0.38), mat_idx=mat_idx["pants"])
        # Sneaker upper
        add_part(parts, "cube", (x, -0.045, 0.075), (0.115, 0.24, 0.09), mat_idx=mat_idx["sneaker_upper"])
        # Sneaker chunky sole (bottom rests cleanly at Z = 0.0)
        add_part(parts, "cube", (x, -0.045, 0.02), (0.125, 0.26, 0.04), mat_idx=mat_idx["sneaker_sole"])

    # Join all parts into one unified character mesh
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()

    char_obj = bpy.context.active_object
    char_obj.name = "Player_Mesh"
    char_obj.data.name = "Player_Mesh_Data"

    # Clean up orphaned mesh datablocks left over from join
    for block in list(bpy.data.meshes):
        if block.users == 0:
            bpy.data.meshes.remove(block)

    # Assign material slots
    char_obj.data.materials.clear()
    for m in mat_list:
        char_obj.data.materials.append(m)

    # Smooth shading & clean transforms
    bpy.ops.object.shade_smooth()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # UV Unwrap (Smart UV Project for real-time PBR compatibility)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")

    return char_obj


# ==============================================================================
# 4. HUMANOID SKELETON (ARMATURE)
# ==============================================================================
def build_armature():
    arm_data = bpy.data.armatures.new("Player_Armature_Data")
    arm_obj = bpy.data.objects.new("Player_Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = parent
            b.use_connect = connect
        return b

    # Core spine chain
    root = add_bone("Root", (0, 0, 0.0), (0, 0, 0.20))
    hips = add_bone("Hips", (0, 0, 0.90), (0, 0, 1.02), parent=root)
    spine = add_bone("Spine", (0, 0, 1.02), (0, 0, 1.22), parent=hips, connect=True)
    chest = add_bone("Chest", (0, 0, 1.22), (0, 0, 1.43), parent=spine, connect=True)
    neck = add_bone("Neck", (0, 0, 1.43), (0, 0, 1.53), parent=chest, connect=True)
    add_bone("Head", (0, 0, 1.53), (0, 0, 1.76), parent=neck, connect=True)

    # Limbs (Left & Right)
    for side, suffix in ((-1, ".R"), (1, ".L")):
        # Arms
        sh = add_bone(f"Shoulder{suffix}", (side * 0.06, 0, 1.38), (side * 0.22, 0, 1.38), parent=chest)
        ua = add_bone(f"UpperArm{suffix}", (side * 0.22, 0, 1.38), (side * 0.44, 0, 1.19), parent=sh, connect=True)
        la = add_bone(f"LowerArm{suffix}", (side * 0.44, 0, 1.19), (side * 0.65, -0.02, 1.01), parent=ua, connect=True)
        add_bone(f"Hand{suffix}", (side * 0.65, -0.02, 1.01), (side * 0.74, -0.03, 0.94), parent=la, connect=True)

        # Legs
        x = side * 0.11
        ul = add_bone(f"UpperLeg{suffix}", (x, 0, 0.90), (x, -0.01, 0.48), parent=hips)
        ll = add_bone(f"LowerLeg{suffix}", (x, -0.01, 0.48), (x, 0.01, 0.08), parent=ul, connect=True)
        add_bone(f"Foot{suffix}", (x, 0.01, 0.08), (x, -0.14, 0.02), parent=ll, connect=True)

    bpy.ops.object.mode_set(mode="OBJECT")

    # Set Euler XYZ rotation mode on all pose bones for predictable animation curves
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"

    return arm_obj


# ==============================================================================
# 5. SKIN WEIGHTING
# ==============================================================================
def bind_mesh_to_armature(char_obj, arm_obj):
    bpy.ops.object.select_all(action="DESELECT")
    char_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    char_obj.data.validate(verbose=False)


# ==============================================================================
# 6. ANIMATION ACTIONS (7 NAMED ACTIONS, PUSHED TO NLA FOR GLB EXPORT)
# ==============================================================================
def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def key_pose(arm_obj, frame, pose_dict):
    """
    pose_dict: { "BoneName": { "rot": (rx_deg, ry_deg, rz_deg), "loc": (x, y, z) } }
    """
    for bone_name, transforms in pose_dict.items():
        pb = arm_obj.pose.bones.get(bone_name)
        if not pb:
            continue
        if "rot" in transforms:
            rx, ry, rz = transforms["rot"]
            pb.rotation_euler = (math.radians(rx), math.radians(ry), math.radians(rz))
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if "loc" in transforms:
            pb.location = Vector(transforms["loc"])
            pb.keyframe_insert(data_path="location", frame=frame)


def build_action(arm_obj, name, frame_end, keyframes_list):
    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    arm_obj.animation_data.action = action

    reset_pose(arm_obj)
    for frame, pose_dict in keyframes_list:
        key_pose(arm_obj, frame, pose_dict)

    # Smooth bezier interpolation
    fcurves = []
    if hasattr(action, "fcurves"):
        fcurves = list(action.fcurves)
    elif hasattr(action, "layers"):
        for layer in action.layers:
            for strip_item in layer.strips:
                for cb in getattr(strip_item, "channelbags", []):
                    fcurves.extend(cb.fcurves)
    for fcurve in fcurves:
        for kp in fcurve.keyframe_points:
            kp.interpolation = "BEZIER"

    # Push to NLA track so glTF exporter includes every action cleanly
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.action_frame_start = 1
    strip.action_frame_end = frame_end
    arm_obj.animation_data.action = None
    return action


def create_all_animations(arm_obj):
    # Neutral relaxed arm rest offset from A-pose
    arm_down_L = (0, 0, -32)
    arm_down_R = (0, 0, 32)

    # 1. IDLE (Looping, 60 frames @ 30fps = 2.0s)
    build_action(arm_obj, "Idle", 60, [
        (1, {
            "Hips": {"loc": (0, 0, 0.0), "rot": (0, 0, 0)},
            "Spine": {"rot": (1, 0, 0)},
            "Chest": {"rot": (0, 0, 0)},
            "Head": {"rot": (0, 0, 0)},
            "UpperArm.L": {"rot": arm_down_L},
            "UpperArm.R": {"rot": arm_down_R},
            "LowerArm.L": {"rot": (-8, 0, 0)},
            "LowerArm.R": {"rot": (-8, 0, 0)},
        }),
        (30, {
            "Hips": {"loc": (0, 0, -0.015), "rot": (0, 0, 1.5)},
            "Spine": {"rot": (3.5, 0, 0)},
            "Chest": {"rot": (-2.5, 0, 0)},
            "Head": {"rot": (-1.5, 2, 0)},
            "UpperArm.L": {"rot": (2, 0, -30)},
            "UpperArm.R": {"rot": (2, 0, 30)},
            "LowerArm.L": {"rot": (-12, 0, 0)},
            "LowerArm.R": {"rot": (-12, 0, 0)},
        }),
        (60, {
            "Hips": {"loc": (0, 0, 0.0), "rot": (0, 0, 0)},
            "Spine": {"rot": (1, 0, 0)},
            "Chest": {"rot": (0, 0, 0)},
            "Head": {"rot": (0, 0, 0)},
            "UpperArm.L": {"rot": arm_down_L},
            "UpperArm.R": {"rot": arm_down_R},
            "LowerArm.L": {"rot": (-8, 0, 0)},
            "LowerArm.R": {"rot": (-8, 0, 0)},
        }),
    ])

    # 2. WALK (Looping, 32 frames)
    build_action(arm_obj, "Walk", 32, [
        (1, {  # Left foot forward contact
            "Hips": {"loc": (0, 0, -0.02), "rot": (0, 0, -5)},
            "Spine": {"rot": (4, 0, 4)},
            "UpperLeg.L": {"rot": (-24, 0, 0)}, "LowerLeg.L": {"rot": (5, 0, 0)}, "Foot.L": {"rot": (10, 0, 0)},
            "UpperLeg.R": {"rot": (20, 0, 0)}, "LowerLeg.R": {"rot": (12, 0, 0)}, "Foot.R": {"rot": (-10, 0, 0)},
            "UpperArm.L": {"rot": (18, 0, -32)}, "LowerArm.L": {"rot": (-15, 0, 0)},
            "UpperArm.R": {"rot": (-20, 0, 32)}, "LowerArm.R": {"rot": (-22, 0, 0)},
        }),
        (9, {  # Passing Left
            "Hips": {"loc": (0, 0, 0.02), "rot": (0, 0, 0)},
            "Spine": {"rot": (3, 0, 0)},
            "UpperLeg.L": {"rot": (-4, 0, 0)}, "LowerLeg.L": {"rot": (4, 0, 0)}, "Foot.L": {"rot": (0, 0, 0)},
            "UpperLeg.R": {"rot": (-12, 0, 0)}, "LowerLeg.R": {"rot": (38, 0, 0)}, "Foot.R": {"rot": (-8, 0, 0)},
            "UpperArm.L": {"rot": (0, 0, -32)}, "LowerArm.L": {"rot": (-12, 0, 0)},
            "UpperArm.R": {"rot": (0, 0, 32)}, "LowerArm.R": {"rot": (-12, 0, 0)},
        }),
        (17, {  # Right foot forward contact
            "Hips": {"loc": (0, 0, -0.02), "rot": (0, 0, 5)},
            "Spine": {"rot": (4, 0, -4)},
            "UpperLeg.R": {"rot": (-24, 0, 0)}, "LowerLeg.R": {"rot": (5, 0, 0)}, "Foot.R": {"rot": (10, 0, 0)},
            "UpperLeg.L": {"rot": (20, 0, 0)}, "LowerLeg.L": {"rot": (12, 0, 0)}, "Foot.L": {"rot": (-10, 0, 0)},
            "UpperArm.R": {"rot": (18, 0, 32)}, "LowerArm.R": {"rot": (-15, 0, 0)},
            "UpperArm.L": {"rot": (-20, 0, -32)}, "LowerArm.L": {"rot": (-22, 0, 0)},
        }),
        (25, {  # Passing Right
            "Hips": {"loc": (0, 0, 0.02), "rot": (0, 0, 0)},
            "Spine": {"rot": (3, 0, 0)},
            "UpperLeg.R": {"rot": (-4, 0, 0)}, "LowerLeg.R": {"rot": (4, 0, 0)}, "Foot.R": {"rot": (0, 0, 0)},
            "UpperLeg.L": {"rot": (-12, 0, 0)}, "LowerLeg.L": {"rot": (38, 0, 0)}, "Foot.L": {"rot": (-8, 0, 0)},
            "UpperArm.R": {"rot": (0, 0, 32)}, "LowerArm.R": {"rot": (-12, 0, 0)},
            "UpperArm.L": {"rot": (0, 0, -32)}, "LowerArm.L": {"rot": (-12, 0, 0)},
        }),
        (32, {  # Loop back to frame 1
            "Hips": {"loc": (0, 0, -0.02), "rot": (0, 0, -5)},
            "Spine": {"rot": (4, 0, 4)},
            "UpperLeg.L": {"rot": (-24, 0, 0)}, "LowerLeg.L": {"rot": (5, 0, 0)}, "Foot.L": {"rot": (10, 0, 0)},
            "UpperLeg.R": {"rot": (20, 0, 0)}, "LowerLeg.R": {"rot": (12, 0, 0)}, "Foot.R": {"rot": (-10, 0, 0)},
            "UpperArm.L": {"rot": (18, 0, -32)}, "LowerArm.L": {"rot": (-15, 0, 0)},
            "UpperArm.R": {"rot": (-20, 0, 32)}, "LowerArm.R": {"rot": (-22, 0, 0)},
        }),
    ])

    # 3. RUN (Looping, 24 frames)
    build_action(arm_obj, "Run", 24, [
        (1, {
            "Hips": {"loc": (0, 0, -0.04), "rot": (6, 0, -8)},
            "Spine": {"rot": (10, 0, 8)},
            "UpperLeg.L": {"rot": (-42, 0, 0)}, "LowerLeg.L": {"rot": (18, 0, 0)},
            "UpperLeg.R": {"rot": (34, 0, 0)}, "LowerLeg.R": {"rot": (42, 0, 0)},
            "UpperArm.L": {"rot": (38, 0, -28)}, "LowerArm.L": {"rot": (-65, 0, 0)},
            "UpperArm.R": {"rot": (-42, 0, 28)}, "LowerArm.R": {"rot": (-75, 0, 0)},
        }),
        (7, {
            "Hips": {"loc": (0, 0, 0.05), "rot": (6, 0, 0)},
            "Spine": {"rot": (10, 0, 0)},
            "UpperLeg.L": {"rot": (5, 0, 0)}, "LowerLeg.L": {"rot": (20, 0, 0)},
            "UpperLeg.R": {"rot": (-30, 0, 0)}, "LowerLeg.R": {"rot": (70, 0, 0)},
            "UpperArm.L": {"rot": (0, 0, -28)}, "LowerArm.L": {"rot": (-65, 0, 0)},
            "UpperArm.R": {"rot": (0, 0, 28)}, "LowerArm.R": {"rot": (-65, 0, 0)},
        }),
        (13, {
            "Hips": {"loc": (0, 0, -0.04), "rot": (6, 0, 8)},
            "Spine": {"rot": (10, 0, -8)},
            "UpperLeg.R": {"rot": (-42, 0, 0)}, "LowerLeg.R": {"rot": (18, 0, 0)},
            "UpperLeg.L": {"rot": (34, 0, 0)}, "LowerLeg.L": {"rot": (42, 0, 0)},
            "UpperArm.R": {"rot": (38, 0, 28)}, "LowerArm.R": {"rot": (-65, 0, 0)},
            "UpperArm.L": {"rot": (-42, 0, -28)}, "LowerArm.L": {"rot": (-75, 0, 0)},
        }),
        (19, {
            "Hips": {"loc": (0, 0, 0.05), "rot": (6, 0, 0)},
            "Spine": {"rot": (10, 0, 0)},
            "UpperLeg.R": {"rot": (5, 0, 0)}, "LowerLeg.R": {"rot": (20, 0, 0)},
            "UpperLeg.L": {"rot": (-30, 0, 0)}, "LowerLeg.L": {"rot": (70, 0, 0)},
            "UpperArm.R": {"rot": (0, 0, 28)}, "LowerArm.R": {"rot": (-65, 0, 0)},
            "UpperArm.L": {"rot": (0, 0, -28)}, "LowerArm.L": {"rot": (-65, 0, 0)},
        }),
        (24, {
            "Hips": {"loc": (0, 0, -0.04), "rot": (6, 0, -8)},
            "Spine": {"rot": (10, 0, 8)},
            "UpperLeg.L": {"rot": (-42, 0, 0)}, "LowerLeg.L": {"rot": (18, 0, 0)},
            "UpperLeg.R": {"rot": (34, 0, 0)}, "LowerLeg.R": {"rot": (42, 0, 0)},
            "UpperArm.L": {"rot": (38, 0, -28)}, "LowerArm.L": {"rot": (-65, 0, 0)},
            "UpperArm.R": {"rot": (-42, 0, 28)}, "LowerArm.R": {"rot": (-75, 0, 0)},
        }),
    ])

    # 4. SPRINT (Looping, 18 frames, aggressive forward lean)
    build_action(arm_obj, "Sprint", 18, [
        (1, {
            "Hips": {"loc": (0, 0, -0.06), "rot": (14, 0, -12)},
            "Spine": {"rot": (18, 0, 12)},
            "Head": {"rot": (-18, 0, 0)},
            "UpperLeg.L": {"rot": (-60, 0, 0)}, "LowerLeg.L": {"rot": (25, 0, 0)},
            "UpperLeg.R": {"rot": (45, 0, 0)}, "LowerLeg.R": {"rot": (55, 0, 0)},
            "UpperArm.L": {"rot": (55, 0, -25)}, "LowerArm.L": {"rot": (-85, 0, 0)},
            "UpperArm.R": {"rot": (-58, 0, 25)}, "LowerArm.R": {"rot": (-90, 0, 0)},
        }),
        (5, {
            "Hips": {"loc": (0, 0, 0.06), "rot": (14, 0, 0)},
            "Spine": {"rot": (18, 0, 0)},
            "Head": {"rot": (-18, 0, 0)},
            "UpperLeg.L": {"rot": (10, 0, 0)}, "LowerLeg.L": {"rot": (25, 0, 0)},
            "UpperLeg.R": {"rot": (-45, 0, 0)}, "LowerLeg.R": {"rot": (85, 0, 0)},
            "UpperArm.L": {"rot": (0, 0, -25)}, "LowerArm.L": {"rot": (-80, 0, 0)},
            "UpperArm.R": {"rot": (0, 0, 25)}, "LowerArm.R": {"rot": (-80, 0, 0)},
        }),
        (10, {
            "Hips": {"loc": (0, 0, -0.06), "rot": (14, 0, 12)},
            "Spine": {"rot": (18, 0, -12)},
            "Head": {"rot": (-18, 0, 0)},
            "UpperLeg.R": {"rot": (-60, 0, 0)}, "LowerLeg.R": {"rot": (25, 0, 0)},
            "UpperLeg.L": {"rot": (45, 0, 0)}, "LowerLeg.L": {"rot": (55, 0, 0)},
            "UpperArm.R": {"rot": (55, 0, 25)}, "LowerArm.R": {"rot": (-85, 0, 0)},
            "UpperArm.L": {"rot": (-58, 0, -25)}, "LowerArm.L": {"rot": (-90, 0, 0)},
        }),
        (14, {
            "Hips": {"loc": (0, 0, 0.06), "rot": (14, 0, 0)},
            "Spine": {"rot": (18, 0, 0)},
            "Head": {"rot": (-18, 0, 0)},
            "UpperLeg.R": {"rot": (10, 0, 0)}, "LowerLeg.R": {"rot": (25, 0, 0)},
            "UpperLeg.L": {"rot": (-45, 0, 0)}, "LowerLeg.L": {"rot": (85, 0, 0)},
            "UpperArm.R": {"rot": (0, 0, 25)}, "LowerArm.R": {"rot": (-80, 0, 0)},
            "UpperArm.L": {"rot": (0, 0, -25)}, "LowerArm.L": {"rot": (-80, 0, 0)},
        }),
        (18, {
            "Hips": {"loc": (0, 0, -0.06), "rot": (14, 0, -12)},
            "Spine": {"rot": (18, 0, 12)},
            "Head": {"rot": (-18, 0, 0)},
            "UpperLeg.L": {"rot": (-60, 0, 0)}, "LowerLeg.L": {"rot": (25, 0, 0)},
            "UpperLeg.R": {"rot": (45, 0, 0)}, "LowerLeg.R": {"rot": (55, 0, 0)},
            "UpperArm.L": {"rot": (55, 0, -25)}, "LowerArm.L": {"rot": (-85, 0, 0)},
            "UpperArm.R": {"rot": (-58, 0, 25)}, "LowerArm.R": {"rot": (-90, 0, 0)},
        }),
    ])

    # 5. JUMP (Anticipation -> Takeoff -> Apex, 28 frames)
    build_action(arm_obj, "Jump", 28, [
        (1, {  # Neutral start
            "Hips": {"loc": (0, 0, 0.0)}, "Spine": {"rot": (0, 0, 0)},
            "UpperLeg.L": {"rot": (0, 0, 0)}, "LowerLeg.L": {"rot": (0, 0, 0)},
            "UpperLeg.R": {"rot": (0, 0, 0)}, "LowerLeg.R": {"rot": (0, 0, 0)},
            "UpperArm.L": {"rot": arm_down_L}, "UpperArm.R": {"rot": arm_down_R},
        }),
        (7, {  # Crouch anticipation
            "Hips": {"loc": (0, 0, -0.18)}, "Spine": {"rot": (18, 0, 0)},
            "UpperLeg.L": {"rot": (-45, 0, 0)}, "LowerLeg.L": {"rot": (75, 0, 0)},
            "UpperLeg.R": {"rot": (-45, 0, 0)}, "LowerLeg.R": {"rot": (75, 0, 0)},
            "UpperArm.L": {"rot": (35, 0, -25)}, "UpperArm.R": {"rot": (35, 0, 25)},
        }),
        (15, {  # Explosive takeoff
            "Hips": {"loc": (0, 0, 0.16)}, "Spine": {"rot": (-6, 0, 0)},
            "UpperLeg.L": {"rot": (10, 0, 0)}, "LowerLeg.L": {"rot": (5, 0, 0)},
            "UpperLeg.R": {"rot": (10, 0, 0)}, "LowerLeg.R": {"rot": (5, 0, 0)},
            "UpperArm.L": {"rot": (-45, 0, 10)}, "UpperArm.R": {"rot": (-45, 0, -10)},
        }),
        (28, {  # Airborne tucked apex
            "Hips": {"loc": (0, 0, 0.22)}, "Spine": {"rot": (8, 0, 0)},
            "UpperLeg.L": {"rot": (-38, 0, 0)}, "LowerLeg.L": {"rot": (55, 0, 0)},
            "UpperLeg.R": {"rot": (-22, 0, 0)}, "LowerLeg.R": {"rot": (35, 0, 0)},
            "UpperArm.L": {"rot": (-25, 0, 15)}, "UpperArm.R": {"rot": (-25, 0, -15)},
        }),
    ])

    # 6. FALL (Looping airborne pose, 30 frames)
    build_action(arm_obj, "Fall", 30, [
        (1, {
            "Hips": {"loc": (0, 0, 0.0), "rot": (-6, 0, 0)},
            "Spine": {"rot": (6, 0, 0)},
            "UpperLeg.L": {"rot": (-24, 0, 0)}, "LowerLeg.L": {"rot": (40, 0, 0)},
            "UpperLeg.R": {"rot": (-10, 0, 0)}, "LowerLeg.R": {"rot": (22, 0, 0)},
            "UpperArm.L": {"rot": (-18, 0, 25)}, "LowerArm.L": {"rot": (-25, 0, 0)},
            "UpperArm.R": {"rot": (-18, 0, -25)}, "LowerArm.R": {"rot": (-25, 0, 0)},
        }),
        (15, {
            "Hips": {"loc": (0, 0, 0.02), "rot": (-4, 0, 3)},
            "Spine": {"rot": (9, 0, -3)},
            "UpperLeg.L": {"rot": (-18, 0, 0)}, "LowerLeg.L": {"rot": (32, 0, 0)},
            "UpperLeg.R": {"rot": (-18, 0, 0)}, "LowerLeg.R": {"rot": (30, 0, 0)},
            "UpperArm.L": {"rot": (-25, 0, 32)}, "LowerArm.L": {"rot": (-30, 0, 0)},
            "UpperArm.R": {"rot": (-12, 0, -20)}, "LowerArm.R": {"rot": (-20, 0, 0)},
        }),
        (30, {
            "Hips": {"loc": (0, 0, 0.0), "rot": (-6, 0, 0)},
            "Spine": {"rot": (6, 0, 0)},
            "UpperLeg.L": {"rot": (-24, 0, 0)}, "LowerLeg.L": {"rot": (40, 0, 0)},
            "UpperLeg.R": {"rot": (-10, 0, 0)}, "LowerLeg.R": {"rot": (22, 0, 0)},
            "UpperArm.L": {"rot": (-18, 0, 25)}, "LowerArm.L": {"rot": (-25, 0, 0)},
            "UpperArm.R": {"rot": (-18, 0, -25)}, "LowerArm.R": {"rot": (-25, 0, 0)},
        }),
    ])

    # 7. LAND (Impact absorption -> recovery to neutral, 24 frames)
    build_action(arm_obj, "Land", 24, [
        (1, {  # Touchdown
            "Hips": {"loc": (0, 0, -0.05)}, "Spine": {"rot": (8, 0, 0)},
            "UpperLeg.L": {"rot": (-15, 0, 0)}, "LowerLeg.L": {"rot": (25, 0, 0)},
            "UpperLeg.R": {"rot": (-15, 0, 0)}, "LowerLeg.R": {"rot": (25, 0, 0)},
            "UpperArm.L": {"rot": (-10, 0, 15)}, "UpperArm.R": {"rot": (-10, 0, -15)},
        }),
        (7, {  # Deep impact absorption
            "Hips": {"loc": (0, 0, -0.22)}, "Spine": {"rot": (22, 0, 0)},
            "UpperLeg.L": {"rot": (-52, 0, 0)}, "LowerLeg.L": {"rot": (85, 0, 0)},
            "UpperLeg.R": {"rot": (-52, 0, 0)}, "LowerLeg.R": {"rot": (85, 0, 0)},
            "UpperArm.L": {"rot": (15, 0, -10)}, "UpperArm.R": {"rot": (15, 0, 10)},
        }),
        (24, {  # Smooth recovery to standing neutral
            "Hips": {"loc": (0, 0, 0.0)}, "Spine": {"rot": (1, 0, 0)},
            "UpperLeg.L": {"rot": (0, 0, 0)}, "LowerLeg.L": {"rot": (0, 0, 0)},
            "UpperLeg.R": {"rot": (0, 0, 0)}, "LowerLeg.R": {"rot": (0, 0, 0)},
            "UpperArm.L": {"rot": arm_down_L}, "UpperArm.R": {"rot": arm_down_R},
        }),
    ])

    reset_pose(arm_obj)


# ==============================================================================
# 7. VALIDATION & GLB EXPORT
# ==============================================================================
def validate_asset(char_obj, arm_obj):
    required_actions = {"Idle", "Walk", "Run", "Sprint", "Jump", "Fall", "Land"}
    present_actions = {a.name for a in bpy.data.actions}
    missing = required_actions - present_actions

    print("\n================ DELULU DUNIYA ASSET VALIDATION ================")
    print(f"Mesh Name      : {char_obj.name} ({len(char_obj.data.polygons)} polygons)")
    print(f"UV Map Present : {bool(char_obj.data.uv_layers)}")
    print(f"Materials      : {len(char_obj.data.materials)}")
    print(f"Armature Bones : {len(arm_obj.data.bones)}")
    print(f"Vertex Groups  : {len(char_obj.vertex_groups)}")
    print(f"Animations     : {sorted(present_actions)}")
    if missing:
        raise RuntimeError(f"Validation Failed! Missing animations: {missing}")
    if len(char_obj.vertex_groups) == 0:
        raise RuntimeError("Validation Failed! No skin weights / vertex groups found.")
    print("STATUS         : PASSED ALL CHECKS")
    print("================================================================\n")


def export_glb(filepath):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
        export_nla_strips=True,
        export_skins=True,
        export_materials="EXPORT",
    )
    print(f"Exported game-ready GLB to: {filepath}")


# ==============================================================================
# MAIN EXECUTION
# ==============================================================================
def main():
    clear_scene()
    materials = build_materials()
    char_obj = build_character_mesh(materials)
    arm_obj = build_armature()
    bind_mesh_to_armature(char_obj, arm_obj)
    create_all_animations(arm_obj)
    validate_asset(char_obj, arm_obj)
    export_glb(EXPORT_PATH)


if __name__ == "__main__":
    main()
    