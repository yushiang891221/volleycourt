# 把 bake 出來的動作挑出移動要用的，壓成遊戲讀的 assets/anim/loco.json
#   q：每格 22 根骨頭的旋轉（×10000 取整）；sw：骨盆左右前後晃（扣掉直線前進，mm）；lo：最低的腳離「站好」多高（mm，騰空時 > 0）
#   off：右腳落地那一格（0～1，對齊各動作的步伐）；sp：原始速度 m/s；st：一個循環走多遠 m
import json, os, sys, math
BAKE, OUT = sys.argv[1], sys.argv[2]

def J(pack, name):
    return json.load(open(os.path.join(BAKE, pack + '__' + name + '.json'), encoding='utf-8'))

CLIPS = {
    'walk': ('Locomotion Pack', 'walking'),
    'walkL': ('Locomotion Pack', 'left strafe walking'),
    'walkR': ('Locomotion Pack', 'right strafe walking'),
    'walkB': ('Volley Extras', '02 Walking Backwards Female Walk Backwards'),
    'jogF': ('Soccer Game Pack', 'jog forward'),
    'jogFL': ('Soccer Game Pack', 'jog forward diagonal (2)'),
    'jogL': ('Soccer Game Pack', 'jog strafe left'),
    'jogBL': ('Soccer Game Pack', 'jog backward diagonal (2)'),
    'jogB': ('Soccer Game Pack', 'jog backward'),
    'jogBR': ('Soccer Game Pack', 'jog backward diagonal'),
    'jogR': ('Soccer Game Pack', 'jog strafe right'),
    'jogFR': ('Soccer Game Pack', 'jog forward diagonal'),
    'run': ('Locomotion Pack', 'running'),
    'runL': ('Locomotion Pack', 'left strafe'),
    'runR': ('Locomotion Pack', 'right strafe'),
    'runB': ('Volley Extras', '03 Running Backward Backwards Running'),
    'fwalk': ('Female Locomotion Pack', 'walking'),
    'fwalkL': ('Female Locomotion Pack', 'left strafe walk'),
    'fwalkR': ('Female Locomotion Pack', 'right strafe walk'),
    'frun': ('Female Locomotion Pack', 'running'),
    'frunL': ('Female Locomotion Pack', 'left strafe'),
    'frunR': ('Female Locomotion Pack', 'right strafe'),
    'frunB': ('Volley Extras', '04 Running Backward Female Run Backward'),
    # 側並步（兩腳不交叉）：足球守門員側步，原本蹲很低 → SOFT 往站直拉一點變微蹲
    'gkL': ('Soccer Game Pack', 'goalkeeper sidestep'),
    'gkR': ('Soccer Game Pack', 'goalkeeper sidestep (2)'),
}
# 往站直拉多少（0＝原樣）：只拉骨盆、脊椎、腿；步幅、離地高度照比例縮（不然腳會滑）
SOFT = {'gkL': 0.18, 'gkR': 0.18}
ARM_SOFT = {'gkL': 0.45, 'gkR': 0.45}   # 守門員兩手張開像翅膀 → 往下放
ARM_BONES = {'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r'}
# 手往「平均姿勢」收（0＝不收）：試過 0.45 → 跑步前臂一直平舉在胸前、側並步手跑到臉前面，不能用
#   擺手太刻意、太快（12-09 使用者）改在遊戲裡處理：js/avatar-mocap.js 手慢半拍跟上
ARM_DAMP = 0.0
# 12-09 使用者：側並步腳步太快 → 一步走遠一點、步頻放慢（兩支原本步頻不同，統一）
STRIDE = {'gkL': 1.45, 'gkR': 1.45}
SOFT_BONES = {'pelvis', 'spine_01', 'spine_02', 'spine_03', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'}
# 12-09 使用者：慢的橫移＝交叉步（走路那層），一般、快的橫移＝側並步（守門員側步）
JOG = [[0, 'jogF'], [45, 'jogFL'], [90, 'gkL'], [135, 'jogBL'], [180, 'jogB'], [-135, 'jogBR'], [-90, 'gkR'], [-45, 'jogFR']]
SETS = {
    'm': {'W': [[0, 'walk'], [90, 'walkL'], [180, 'walkB'], [-90, 'walkR']], 'J': JOG,
          'R': [[0, 'run'], [90, 'gkL'], [180, 'runB'], [-90, 'gkR']]},
    'f': {'W': [[0, 'fwalk'], [90, 'fwalkL'], [180, 'walkB'], [-90, 'fwalkR']], 'J': JOG,
          'R': [[0, 'frun'], [90, 'gkL'], [180, 'frunB'], [-90, 'gkR']]},
}
USED = {k for st in SETS.values() for tier in st.values() for _, k in tier}
out = {'v': 1, 'fps': 30, 'clips': {}, 'sets': SETS}
for key, (pack, name) in CLIPS.items():
    if key not in USED: continue
    c = J(pack, name)
    kS = SOFT.get(key, 0.0); kA = ARM_SOFT.get(key, 0.0)
    if 'bones' not in out:
        out['bones'] = c['bones']; out['rest'] = {k: round(v, 4) for k, v in c['rest'].items()}; out['leg'] = c['leg']
    n = c['n']; m = n - 1   # 循環：最後一格＝第一格
    H = c['hips']; F = c['feet']; R = c['rest']
    T = m / c['fps']
    dx, dz = H[m][0] - H[0][0], H[m][2] - H[0][2]
    sp = math.hypot(dx, dz) / T
    sw, lo, hr = [], [], []
    for t in range(m):
        k = t / m
        sw += [round((H[t][0] - H[0][0] - dx * k) * 1000), round((H[t][2] - H[0][2] - dz * k) * 1000)]
        f = F[t]
        hl = min(f[1] - R['LeftFoot'], f[7] - R['LeftToeBase']); hrr = min(f[4] - R['RightFoot'], f[10] - R['RightToeBase'])
        lo.append(round(min(hl, hrr) * 1000)); hr.append(hrr)
    mx, mz = sum(sw[0::2]) / m, sum(sw[1::2]) / m   # 晃動置中（第一格不一定在中間）
    sw = [round(v - (mx if i % 2 == 0 else mz)) for i, v in enumerate(sw)]
    thr = min(hr) + 0.02
    pl = [h < thr for h in hr]
    off = next((t for t in range(m) if pl[t] and not pl[t - 1]), 0)
    frames = []
    for t in range(m):
        fr = list(c['q'][t])
        if kS or kA:
            for b, bn in enumerate(c['bones']):
                k = kS if bn in SOFT_BONES else kA if bn in ARM_BONES else 0
                if not k: continue
                x, y, z, w = fr[b * 4:b * 4 + 4]; sg = 1 if w >= 0 else -1
                x, y, z, w = x * (1 - k), y * (1 - k), z * (1 - k), w * (1 - k) + k * sg
                L = math.sqrt(x * x + y * y + z * z + w * w); fr[b * 4:b * 4 + 4] = [x / L, y / L, z / L, w / L]
        frames.append(fr)
    if ARM_DAMP:
        for b, bn in enumerate(c['bones']):
            if bn not in ARM_BONES: continue
            r0 = frames[0][b * 4:b * 4 + 4]; mean = [0.0] * 4
            for fr in frames:
                qq = fr[b * 4:b * 4 + 4]; sg = 1 if sum(a * c0 for a, c0 in zip(qq, r0)) >= 0 else -1
                for i in range(4): mean[i] += qq[i] * sg
            L = math.sqrt(sum(v * v for v in mean)); mean = [v / L for v in mean]
            for fr in frames:
                qq = fr[b * 4:b * 4 + 4]; sg = 1 if sum(a * c0 for a, c0 in zip(qq, mean)) >= 0 else -1
                qq = [qq[i] * (1 - ARM_DAMP) + mean[i] * sg * ARM_DAMP for i in range(4)]
                L = math.sqrt(sum(v * v for v in qq)); fr[b * 4:b * 4 + 4] = [v / L for v in qq]
    q = []
    for fr in frames:
        q += [round(x * 10000) for x in fr]
    if kS: lo = [round(v * (1 - kS)) for v in lo]
    out['clips'][key] = {'n': m, 'sp': round(sp, 3), 'st': round(STRIDE.get(key, sp * T * (1 - kS)), 3), 'off': round(off / m, 4), 'y0': round(sum(h[1] for h in H[:m]) / m - R['Hips'], 4), 'q': q, 'sw': sw, 'lo': lo}
    print('%-7s n=%3d sp=%.2f stride=%.2f off=%.2f lo %d..%d swx %d..%d' % (key, m, sp, sp * T, off / m, min(lo), max(lo), min(sw[0::2]), max(sw[0::2])))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
s = json.dumps(out, separators=(',', ':'))
open(OUT, 'w', encoding='utf-8').write(s)
print('bytes', len(s))

# ---- 撲救類（不循環）：assets/anim/act.json（12-09 魚躍、側坐救球改用動捕）
#   h：髖的位置（x、z 相對第一格，y＝離地高度，mm）；lo：最低的腳離「站好」多高（mm）
ACTS = {
    'rtd': ('Volley Extras', '10 Run To Dive Diving From A Run Pose'),
    'gu13': ('Volley Extras', '13 Getting Up Getting Up From Stomach'),
    'gub': ('Volley Extras', '13 Getting Up Getting Up From Stomach'),   # 同一個動作的撐起來那段（中間趴著不動的不放）
    'su29': ('Standing Up Extras', '29 Standing Up Standing Up From Lying On Stomach'),
    'sf30': ('Standing Up Extras', '30 Standing Up Standing Up From A Soccer Fall'),
    'kn31': ('Standing Up Extras', '31 Standing Standing Up From A Kneeling Position'),
    'cr32': ('Standing Up Extras', '32 Stand Standing From Crouched Hands On Ground'),
    'bb1': ('Soccer Game Pack', 'goalkeeper body block'),
    'bb2': ('Soccer Game Pack', 'goalkeeper body block (2)'),
    'bb3': ('Soccer Game Pack', 'goalkeeper body block (3)'),
    'ds1': ('Soccer Game Pack', 'goalkeeper diving save'),
    'ds2': ('Soccer Game Pack', 'goalkeeper diving save (2)'),
    'dr11': ('Volley Extras', '11 Dive Roll Dive Roll From Standing'),
}
# 撲救的片段（時間＝遊戲裡撲出去後幾秒，跟公仔的撲救一樣整段 1.2 秒：撲 0.45 秒＋倒地 0.75 秒）
#   [遊戲秒 t0, t1, 動作, 動作秒 a, b, 貼地（0＝空中只防穿地、1＝最低點貼地）, 從上一段接過來的秒數, 髖高倍數]
#   d：髖往撲的方向離遊戲位置多遠（m；魚躍時遊戲位置在手那端，趴著時髖在後面）
SEQ = {
    # 魚躍：Run To Dive 踩地起跳 → 低飛（原本髖 1 m 高，壓到 0.7 倍）→ 接趴地（13 號起身的第一格）滑出去 → 撐起來（13 號）→ 蹲姿手撐地站起來（32 號）
    #   Run To Dive 最後幾格頭朝下、腳翹到垂直 → 0.85 秒就接趴地
    'fwd': {'segs': [[0.0, 0.08, 'rtd', 0.40, 0.50, 1, 0, 1], [0.08, 0.30, 'rtd', 0.50, 0.85, 0, 0, 0.7],
                     [0.30, 0.46, 'gu13', 0.0, 0.1, 1, 0.16, 1], [0.46, 0.62, 'gu13', 0.1, 0.3, 1, 0, 1],
                     [0.62, 0.92, 'gub', 2.4, 3.9, 1, 0.06, 1], [0.92, 1.2, 'cr32', 0.9, 1.6, 1, 0.08, 1]],
            'd': [[0, 0], [0.2, -0.25], [0.4, -0.5], [0.62, -0.55], [0.92, -0.3], [1.2, 0]],
            # 接球（12-09 使用者：飛出去到落地中間少了接球）：起跳後兩手併成墊球平台往前伸（平台朝上），落地前放開去撐地
            'rw': [[0.03, 0], [0.12, 1], [0.30, 1], [0.38, 0]], 'aim': [1, 0, -0.25]},
    # 側坐救球：足球守門員 body block（bb1 往左倒、bb2 往右倒）：跨步坐下去 → 側躺腳翻起來 → 坐起 → 單膝 → 站成預備姿勢
    #   接球：坐下去的時候兩手併成平台往球那側斜前下方伸，躺下去前放開
    'sideL': {'segs': [[0.0, 1.2, 'bb1', 0.25, 2.45, 1, 0, 1]], 'd': [[0, 0], [0.4, 0.25], [0.8, 0.25], [1.2, 0]],
              'rw': [[0.06, 0], [0.2, 1], [0.5, 1], [0.62, 0]], 'aim': [0.55, 0.8, -0.45]},
    'sideR': {'segs': [[0.0, 1.2, 'bb2', 0.25, 2.45, 1, 0, 1]], 'd': [[0, 0], [0.4, 0.25], [0.8, 0.25], [1.2, 0]],
              'rw': [[0.06, 0], [0.2, 1], [0.5, 1], [0.62, 0]], 'aim': [0.55, 0.8, -0.45]},
}
ACT_OUT = os.environ.get('ACT_OUT', os.path.join(os.path.dirname(OUT), 'act.json'))
ACT_FULL = os.environ.get('ACT_FULL')   # 預覽用：整段動作都放進去
if ACT_OUT:
    import copy
    seq = copy.deepcopy(SEQ); rng = {}
    for S in seq.values():
        for g in S['segs']: lo_, hi_ = rng.get(g[2], (9e9, -9e9)); rng[g[2]] = (min(lo_, g[3], g[4]), max(hi_, g[3], g[4]))
    act = {'v': 1, 'fps': 30, 'bones': out['bones'], 'clips': {}, 'seq': seq}
    for key, (pack, name) in ACTS.items():
        if not ACT_FULL and key not in rng: continue
        c = J(pack, name); assert c['bones'] == out['bones']
        H = c['hips']; F = c['feet']; R = c['rest']; n = c['n']; fps = c['fps']
        f0, f1 = (0, n - 1) if ACT_FULL else (max(0, int(rng[key][0] * fps) - 1), min(n - 1, int(math.ceil(rng[key][1] * fps)) + 1))
        q, h = [], []
        for t in range(f0, f1 + 1):
            q += [round(x * 10000) for x in c['q'][t]]
            h += [round((H[t][0] - H[f0][0]) * 1000), round(H[t][1] * 1000), round((H[t][2] - H[f0][2]) * 1000)]
        act['clips'][key] = {'n': f1 - f0 + 1, 'fps': fps, 'q': q, 'h': h}
        for S in seq.values():   # 動作秒改成從截下來的第一格算
            for g in S['segs']:
                if g[2] == key: g[3] = round(g[3] - f0 / fps, 4); g[4] = round(g[4] - f0 / fps, 4)
        print('act %-5s frames %d..%d (%d)' % (key, f0, f1, f1 - f0 + 1))
    s = json.dumps(act, separators=(',', ':')); open(ACT_OUT, 'w', encoding='utf-8').write(s); print('act bytes', len(s))
