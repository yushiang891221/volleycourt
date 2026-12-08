# Blender 背景執行：Mixamo FBX → 每格每根骨頭「相對站直零姿勢」的世界旋轉（three.js 座標、面向 +Z、+X＝角色左手）
# 用法：blender -b --factory-startup -t 4 --python bake.py -- <輸出資料夾> <fbx1> <fbx2> ...
import bpy, sys, json, os, math
from mathutils import Quaternion, Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, FILES = argv[0], argv[1:]
os.makedirs(OUT, exist_ok=True)

MAP = {'Hips': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01', 'Head': 'head',
       'LeftShoulder': 'clavicle_l', 'LeftArm': 'upperarm_l', 'LeftForeArm': 'lowerarm_l', 'LeftHand': 'hand_l',
       'RightShoulder': 'clavicle_r', 'RightArm': 'upperarm_r', 'RightForeArm': 'lowerarm_r', 'RightHand': 'hand_r',
       'LeftUpLeg': 'thigh_l', 'LeftLeg': 'calf_l', 'LeftFoot': 'foot_l', 'LeftToeBase': 'ball_l',
       'RightUpLeg': 'thigh_r', 'RightLeg': 'calf_r', 'RightFoot': 'foot_r', 'RightToeBase': 'ball_r'}

def short(n):
    return n.split(':')[-1]

# Blender（Z 上）→ three（Y 上）：(x, y, z) → (x, z, -y)
def cv(v):
    return Vector((v.x, v.z, -v.y))

def cq(q):
    return Quaternion((q.w, q.x, q.z, -q.y))

def mat_q(m):
    m3 = m.to_3x3()
    for i in range(3):
        m3.col[i].normalize()
    return m3.to_quaternion()

def bake(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = 30; sc.render.fps_base = 1
    bpy.ops.import_scene.fbx(filepath=path, use_anim=True, automatic_bone_orientation=False, ignore_leaf_bones=False)
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    mw = arm.matrix_world.copy()
    bones = {short(b.name): b for b in arm.data.bones}
    # 靜止姿勢（全部骨頭）：世界旋轉、頭的位置
    Rq, Rp, kids = {}, {}, {}
    for n, b in bones.items():
        Rq[n] = cq(mat_q(mw @ b.matrix_local)); Rp[n] = cv(mw @ b.head_local)
        kids[n] = [short(c.name) for c in b.children_recursive]
    # 零姿勢：大腿→小腿、小腿→腳 垂直往下，腳維持靜止時的方向；上臂→前臂、前臂→手、手→中指 往下（跟 avatar-real.js loadTpl 一樣）
    q = {n: v.copy() for n, v in Rq.items()}; p = {n: v.copy() for n, v in Rp.items()}
    def rot(n, d):
        h = p[n].copy()
        for m in [n] + kids[n]:
            q[m] = d @ q[m]; p[m] = h + d @ (p[m] - h)
    down = Vector((0, -1, 0))
    def aim(a, b):
        cur = (p[b] - p[a]).normalized(); rot(a, cur.rotation_difference(down))
    for s in ['Left', 'Right']:
        aim(s + 'UpLeg', s + 'Leg'); aim(s + 'Leg', s + 'Foot')
        f = s + 'Foot'; rot(f, Rq[f] @ q[f].inverted())
        aim(s + 'Arm', s + 'ForeArm'); aim(s + 'ForeArm', s + 'Hand'); aim(s + 'Hand', s + 'HandMiddle1')
    Z = {n: q[n].copy() for n in MAP}
    # 面向：左髖→右髖的反方向＝左；前＝左 × 上
    left = (Rp['LeftUpLeg'] - Rp['RightUpLeg']); left.y = 0; left.normalize()
    fwd = left.cross(Vector((0, 1, 0))); fwd.y = 0; fwd.normalize()
    toe = ((Rp['LeftToeBase'] + Rp['RightToeBase']) - (Rp['LeftFoot'] + Rp['RightFoot'])); toe.y = 0; toe.normalize()
    yaw = math.atan2(fwd.x, fwd.z)
    S = Quaternion((0, 1, 0), -yaw); Si = S.inverted()
    # 動畫
    act = arm.animation_data.action if arm.animation_data else None
    f0, f1 = (int(round(act.frame_range[0])), int(round(act.frame_range[1]))) if act else (1, 1)
    pbs = {short(pb.name): pb for pb in arm.pose.bones}
    out = {'file': os.path.basename(path), 'fps': sc.render.fps, 'n': f1 - f0 + 1,
           'H0': round((S @ Rp['Hips']).y - min(Rp['LeftToeBase'].y, Rp['RightToeBase'].y, Rp['LeftFoot'].y, Rp['RightFoot'].y), 5),
           'leg': round((Rp['LeftUpLeg'] - Rp['LeftLeg']).length + (Rp['LeftLeg'] - Rp['LeftFoot']).length, 5),
           'fwdToeDot': round(fwd.dot(toe), 4), 'yaw': round(yaw, 4),
           'rest': {k: round(Rp[k].y, 5) for k in ['Hips', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']},
           'bones': [MAP[n] for n in MAP], 'q': [], 'hips': [], 'feet': []}
    for fr in range(f0, f1 + 1):
        sc.frame_set(fr)
        row = []
        for n in MAP:
            W = cq(mat_q(mw @ pbs[n].matrix))
            D = S @ (W @ Z[n].inverted()) @ Si
            if D.w < 0: D.negate()
            row += [round(D.x, 5), round(D.y, 5), round(D.z, 5), round(D.w, 5)]
        out['q'].append(row)
        h = S @ cv(mw @ pbs['Hips'].head); out['hips'].append([round(h.x, 5), round(h.y, 5), round(h.z, 5)])
        ft = []
        for n in ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']:
            v = S @ cv(mw @ pbs[n].head); ft += [round(v.x, 5), round(v.y, 5), round(v.z, 5)]
        out['feet'].append(ft)
    name = os.path.splitext(os.path.basename(path))[0]
    pack = os.path.basename(os.path.dirname(path))
    with open(os.path.join(OUT, pack + '__' + name + '.json'), 'w', encoding='utf-8') as fp:
        json.dump(out, fp, separators=(',', ':'))
    print('BAKED', pack, name, out['n'], 'frames', 'H0', out['H0'], 'fwdToe', out['fwdToeDot'])

for f in FILES:
    try:
        bake(f)
    except Exception as e:
        print('FAIL', f, repr(e))
