"""
Shared clean-room anatomical, skeletal, material, and packaging contract
for Abhimanyu PS4-spec Hero Pipeline (Swarm 2).

Coordinate convention inside Blender:
  - Right-handed, Z-up, meters (1 unit = 1 m)
  - Character faces -Y  (exports to glTF/Three.js +Z forward with export_yup=True)
  - +X = character's LEFT, -X = character's RIGHT
  - Feet soles sit strictly at z = 0.000
  - Bare skull top = z = 1.730, hair curls reach z = 1.780 (total height 1.78 m)
"""
from pathlib import Path

ROOT = Path('/Volumes/Suyash-External/Mahabharat-Game')
HERO_DIR = ROOT / 'gow-hero'
SCRIPTS_DIR = HERO_DIR / 'scripts'
CAPTURES_DIR = HERO_DIR / 'captures'
WORK_DIR = HERO_DIR / 'work'
PUB_DIR = ROOT / 'public' / 'gow-hero'
PUB_TEX_DIR = PUB_DIR / 'tex'
FINAL_GLB = PUB_DIR / 'abhimanyu_ps4.glb'

for _d in (CAPTURES_DIR, WORK_DIR, PUB_DIR, PUB_TEX_DIR):
    _d.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------------------
# Hero Dimensions & Anatomical Landmarks (Blender meters: Z-up, -Y forward)
# ---------------------------------------------------------------------------
HERO_HEIGHT = 1.780
BARE_SKULL_TOP_Z = 1.730

HEAD_CENTER = (0.0, 0.004, 1.620)
HEAD_RADII = (0.077, 0.095, 0.106)   # rx, ry, rz of cranium ellipsoid
CHIN_TIP = (0.0, -0.088, 1.498)
MOUTH_CENTER = (0.0, -0.095, 1.542)
NOSE_TIP = (0.0, -0.118, 1.578)
BROW_Z = 1.630

# Separate multi-part eyes
EYE_POS_L = (+0.0315, -0.0755, 1.606)
EYE_POS_R = (-0.0315, -0.0755, 1.606)
EYE_RADIUS_SCLERA = 0.0124
EYE_RADIUS_CORNEA = 0.0130
EAR_POS_L = (+0.080, 0.006, 1.594)
EAR_POS_R = (-0.080, 0.006, 1.594)

# Torso / Limbs cross-section anchors (used by both anatomy & fitted equipment)
NECK_BASE_Z = 1.385
NECK_TOP_Z = 1.495
NECK_RADIUS = 0.056

CHEST_CENTER_Z = 1.280
CHEST_HALF_W = 0.180
CHEST_HALF_D = 0.116

WAIST_Z = 1.045
WAIST_HALF_W = 0.136
WAIST_HALF_D = 0.098

HIP_Z = 0.905
HIP_HALF_W = 0.162
HIP_HALF_D = 0.106

# Arm joints (heroic A-pose, generous armpit clearance for clean skinning)
CLAVICLE_HEAD = (0.034, 0.002, 1.388)
CLAVICLE_TAIL = (0.182, 0.010, 1.378)
SHOULDER_POS = (0.194, 0.010, 1.370)     # (+X=L, -X=R)
ELBOW_POS = (0.354, 0.022, 1.148)
WRIST_POS = (0.494, -0.014, 0.938)
PALM_CENTER_OFFSET = (0.028, -0.008, -0.044)  # relative to wrist
HAND_TIP_POS = (0.562, -0.034, 0.778)

# Leg joints
THIGH_HEAD = (0.096, 0.000, 0.905)
KNEE_POS = (0.106, -0.008, 0.485)
ANKLE_POS = (0.114, 0.010, 0.088)
BALL_POS = (0.118, -0.105, 0.026)
TOE_TIP_POS = (0.120, -0.172, 0.018)
SANDAL_SOLE_H = 0.018

# Core bone hierarchy matching gow-swarms/CONTRACT.md EXACTLY
CORE_BONES = [
    'Hips', 'Spine', 'Chest', 'Neck', 'Head',
    'UpperArm.L', 'ForeArm.L', 'Hand.L',
    'UpperArm.R', 'ForeArm.R', 'Hand.R',
    'Thigh.L', 'Shin.L', 'Foot.L',
    'Thigh.R', 'Shin.R', 'Foot.R',
]

REQUIRED_SOCKETS = [
    'WeaponSocket',     # child of Hand.R
    'GuardSocket',      # child of Hand.L
    'HeadSocket',       # child of Head
    'BowGripSocket',    # child of Hand.L
    'BowStringSocket',  # child of Hand.R
]

# Material naming contract (prefixes matched by Swarm 1 shader upgrader)
MAT_NAMES = {
    'skin_head': 'MAT_Skin_Head',
    'skin_body': 'MAT_Skin_Body',
    'eye_cornea': 'MAT_Eye_Cornea',
    'eye_sclera': 'MAT_Eye_Sclera',
    'hair_cards': 'MAT_Hair_Cards',
    'hair_brows': 'MAT_Hair_Brows',
    'hair_lashes': 'MAT_Hair_Lashes',
    'metal_bronze': 'MAT_Metal_Bronze',
    'metal_gold': 'MAT_Metal_Gold',
    'metal_steel': 'MAT_Metal_Steel',
    'leather_strap': 'MAT_Leather_Strap',
    'cloth_dhoti': 'MAT_Cloth_Dhoti',
    'cloth_sash': 'MAT_Cloth_Sash',
}

# Facial Shape Keys on head mesh
SHAPE_KEYS = [
    'Blink_L',
    'Blink_R',
    'Brow_Frown',
    'Battle_Roar',
    'Jaw_Clench',
    'Focus_Aim',
]

# Authored Animation Clip Names
ACTION_CLIPS = [
    'Combat_Idle',
    'Bow_Draw_Hold_Release',
    'Chariot_Braced_Aim',
    'Sword_Guard_Slash',
]

# Bow & Weapon shared coordinates (local space of BowRoot / Grip centered at origin)
BOW_HEIGHT = 1.440          # -0.720 .. +0.720 along local Z
BOW_BRACE_HEIGHT = 0.175    # resting string at y = +0.175 behind belly (since -Y is forward)
BOW_MAX_DRAW = 0.680        # draw pull distance behind grip
