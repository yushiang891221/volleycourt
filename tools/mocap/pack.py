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
    'sfr12': ('Volley Extras', '12 Sprinting Forward Roll Sprint To Forward Roll To Sprinting'),   # 前滾翻前的低弓箭步（魚躍前壓低重心）
    'gks': ('Soccer Game Pack', 'goalkeeper scoop'),
    # 12-09 側接後滾一圈回到蹲姿：Dive Roll 最後的蹲姿（手撐地）→ 站起來那段，整個姿勢先繞前方的軸轉 90 度＝側躺的方向（往右撲＝頭朝右）
    #   遊戲端（js/avatar-mocap.js rl）再接著同方向轉 270 度：腳從頭上翻過去、滾一圈回到蹲姿（以前公仔的側滾也是這樣轉）
    'rlR': ('Volley Extras', '11 Dive Roll Dive Roll From Standing'),
    'rlL': ('Volley Extras', '11 Dive Roll Dive Roll From Standing'),
    # 12-09 使用者「滾完應該是外側腳跪姿、內側腳弓箭步（往右撲＝右腳跪、左腳弓箭步）」：31 號從跪姿站起來（原本就是右膝跪地、左腳在前），往左撲用左右鏡像
    'knR': ('Standing Up Extras', '31 Standing Standing Up From A Kneeling Position'),
    'knL': ('Standing Up Extras', '31 Standing Standing Up From A Kneeling Position'),
}
ROLLZ = {'rlR': math.pi / 2, 'rlL': -math.pi / 2, 'knR': math.pi / 2, 'knL': -math.pi / 2}
MIRROR = {'knL'}   # 左右鏡像：骨頭左右對調、旋轉照 x→-x 鏡射（q 是相對 T-pose 的世界旋轉，T-pose 左右對稱）   # 姿勢繞角色前方（+z）轉幾弧度（正＝頭往右手邊倒）
# 撲救的片段（時間＝遊戲裡撲出去後幾秒，跟公仔的撲救一樣整段 1.2 秒：撲 0.45 秒＋倒地 0.75 秒）
#   [遊戲秒 t0, t1, 動作, 動作秒 a, b, 貼地（0＝空中只防穿地、1＝最低點貼地）, 從上一段接過來的秒數, 髖高倍數]
#   d：髖往撲的方向離遊戲位置多遠（m；魚躍時遊戲位置在手那端，趴著時髖在後面）
SEQ = {
    # 魚躍（12-09 使用者：撲之前先把重心壓低＝一前一後的弓箭步、胸口貼近大腿（前腳要跨出去，不是原地彎腰拉筋），再跳出去撲；
    #   重心已經壓低了就直接往前飛出去，不要又站起來把重心拉高再往下跳；落地胸口先貼地 → 腹部（腳還在空中）→ 髖 → 大腿 → 膝蓋 → 腳；頭一直看前面盯著球）：
    #   Run To Dive 前腳大步跨出去落地（0.15～0.33 秒）→ 身體越過前腳、往下壓成弓箭步（lo：整個人再壓低幾公尺，腳用 IK 留在原地）
    #   → 蹬出去：身體打直（13 號趴地第一格當飛行姿勢）、hy 指定髖高一路往下 → 胸口先著地、慢慢放平（pt）、腳最後放下（cl）→ 撐起來（13 號）→ 蹲姿手撐地站起來（32 號）
    # 12-10 使用者「魚躍連續」：跨步＋下壓併成一段（以前 1.5 倍速突然變 0.8 倍速）、接下一段時上一段繼續照原速播（第 9 欄）、撐起來不再 5 倍速
    'fwd': {'segs': [[0.0, 0.21, 'rtd', 0.15, 0.40, 1, 0, 1], [0.21, 0.48, 'gu13', 0.0, 0.0, 0, 0.07, 1, 1],
                     [0.48, 0.64, 'gu13', 0.0, 0.3, 1, 0.04, 1], [0.64, 0.98, 'gub', 2.4, 3.9, 1, 0.1, 1, 1], [0.98, 1.2, 'cr32', 0.9, 1.6, 1, 0.12, 1, 1]],
            # d（12-09 使用者「魚躍沒有跳出去、空中往前位移要大一點」→「接到球時太低、要高一點跳遠一點，真的有跳出去的感覺」）：
            #   弓箭步時髖落後、飛出去追上超過遊戲位置、落地再往前滑；起身時髖往後坐到腳跟再站起來
            #   實際乘上撲的速度比例（js/avatar-mocap.js：慢的撲救落後少、飛得也短）
            'd': [[0.06, 0], [0.20, -0.45], [0.62, 0.28], [0.70, 0.28], [0.90, 0.1], [1.05, 0.0], [1.2, 0]],   # 0.20～0.62 一路往前（著地 0.46 時還在動）→ 在地上滑到 0.62 停；js/avatar-mocap.js 再照著地速度補不夠的
            'lo': [[0.06, 0], [0.14, 0.28], [0.19, 0.4], [0.20, 0.4], [0.25, 0]], 'pf': [[0.18, 0], [0.19, 1], [0.20, 1], [0.24, 0]],   # pf：蹬地時前腳釘住（弓箭步還踩穩的時候就記下位置）
            # hy：蹬出去髖往上飛到快站直的高度（接球時離地夠高）再落下，空中約 0.22 秒
            'hy': [[0.20, 0.55], [0.26, 0.8], [0.32, 0.92], [0.37, 0.88], [0.42, 0.64], [0.47, 0.36], [0.52, 0.25]], 'hw': [[0.20, 0], [0.25, 1], [0.48, 1], [0.54, 0]],
            # 身形（12-09 使用者：跳出去時身體有點往上拱、落地時有點往下凹）：ln＝上身往前彎（弓箭步胸口貼大腿 → 飛出去上身微彎 → 落地往後仰一點）、cl＝兩腿往後抬（飛的時候腳放低 → 落地腳翹起來 → 最後放下）
            'ln': [[0.10, 0], [0.17, 0.35], [0.20, 0.35], [0.25, 0.1], [0.30, 0.2], [0.42, 0.15], [0.50, -0.12], [0.64, -0.12], [0.74, 0]],
            # 12-09 使用者給的參考影片（別款沙灘排球手遊的魚躍「做得不錯」）：
            #   蹬出去後「後腳」（先離地那隻）伸直、整條腿往後上方抬高；「蹬地腳」膝蓋彎著垂在下面 → 空中後段蹬地腳伸直也抬起來
            #   → 落地前整個人頭朝下（手、胸先下去）、兩腳膝蓋彎、腳翹得高高的（後腳先勾、蹬地腳晚一點）→ 像搖椅一樣胸口貼地往前滑、腳慢慢放下
            #   （12-09 使用者「落地之後會持續滑行直到腳落地才停住」：0.64 左右腳伸直放平碰到地板 → js/avatar-mocap.js 滑到這時才停，0.68 起身）
            # cl＝兩腿一起往後抬（這版不用）；c1／c2＝後腳／蹬地腳大腿往後抬（弧度，負＝往前垂）
            'cl': [[0.0, 0], [1.2, 0]],
            'c1': [[0.18, 0], [0.24, 0.25], [0.31, 0.45], [0.38, 0.5], [0.45, 0.35], [0.52, 0.3], [0.58, 0.12], [0.63, 0]],
            'c2': [[0.20, 0], [0.25, -0.5], [0.31, -0.45], [0.37, -0.05], [0.44, 0.25], [0.50, 0.35], [0.56, 0.2], [0.62, 0]],
            # kb／kb2＝後腳／蹬地腳小腿往後勾（弧度，負＝伸直）：後腳飛的時候伸直、手快碰地才勾；蹬地腳一離地就彎著垂下、空中伸直、落地再勾（比後腳晚）
            'kb': [[0.18, 0], [0.24, -0.1], [0.30, -0.25], [0.37, -0.2], [0.42, 0.5], [0.47, 1.1], [0.53, 0.9], [0.59, 0.3], [0.64, -0.1], [0.70, -0.1], [0.76, 0]],
            'kb2': [[0.18, 0], [0.23, 0.8], [0.29, 1.15], [0.34, 0.85], [0.39, 0.3], [0.44, 0.5], [0.50, 1.1], [0.56, 0.8], [0.61, 0.25], [0.65, -0.1], [0.71, -0.1], [0.76, 0]],
            # pt＝整個人頭朝下傾幾弧度：空中後段頭慢慢朝下（手、胸先下去、腳在上面）→ 胸口貼地後像搖椅一樣放平
            'pt': [[0.30, 0], [0.38, 0.1], [0.44, 0.3], [0.49, 0.32], [0.55, 0.2], [0.62, 0.05], [0.68, 0]],
            # 接球：一撲出去兩手就併成墊球平台（12-09 跟側坐一樣連續動作，不再先甩回跑步的手）（對準真正的球，js/avatar-real.js diveBump）；
            #   12-09 使用者「接完球用手掌撐地整個又拉高 → 要用手肘撐地、胸口先觸地」：平台一路留到趴地（前臂貼地往前伸），之後才換手掌撐起來；bf＝跟著球的比重（落地後不再對準球）
            'rw': [[0.04, 0], [0.18, 1], [0.54, 1], [0.74, 0]], 'bf': [[0.44, 1], [0.50, 0]], 'aim': [1, 0, -0.25],
            # hf：頭朝撲的方向看、盯著球（動捕原本臉會轉到側邊貼地）
            'hf': [[0.0, 1], [1.2, 1]],
            # yw：起身（gub）的動捕身體會往左轉約 50 度 → 轉回來，起身時正對撲的方向（12-09 使用者：頭會往右撇）
            'yw': [[0.65, 0], [0.72, 0.65], [0.85, 0.95], [0.95, 0.7], [1.02, 0.3], [1.09, 0]]},
    # 側坐救球（12-09 使用者，以往右為例）：往右跨出去、左腳伸直右腳蹲下（側弓箭步）重心壓低 → 就在這時候接球：平台往右伸、面向球飛來的方向，
    #   右肩高左肩低（js/avatar-real.js diveBump）→ 接完球才側身坐下去 → 手撐地坐起來 → 單膝 → 站成預備姿勢
    #   足球守門員撲救（ds2 往右、ds1 往左）的側弓箭步 → 守門員倒地擋球（bb2 往右、bb1 往左）的坐下去、手撐地起身；兩邊動作快慢不同，時間分開對
    #   12-09 使用者「接完之後要在地上坐著一下才爬起來」：坐下去（0.36～0.54，不躺到底）→ 坐在地上手撐著停一下（0.54～0.80 慢放）→ 撐起來站好（0.80～1.2）；總長不變（遊戲倒地時間 1.2 秒）
    #   12-09 使用者「側接要確實做下去、停下來再久一點、不會那麼快就起來、要有後搖」→ 遊戲倒地改 1.25 秒（總長 1.7，05-walk.js）：
    #     整個人倒到地上側躺（0.36～0.58）→ 躺著停一下（0.58～0.78）→ 撐起來坐著（0.78～1.12 慢放）→ 慢慢站起來（1.12～1.7）；不放動捕裡的翻滾（腳翹起來那段）
    # 12-10 使用者「腳伸直轉一圈、應該縮起來轉」→ 倒下去 0.44 秒（開始翻）就縮成一團（0.58 縮好），翻滾整圈都是縮著的
    # 12-10 使用者「跨出去 → 坐下去 → 翻滾 → 跪姿，每一個環節都是分開的、沒有流暢」：以前每段中間有停住的格（跨步停 0.2 秒、坐下停、滾的時候固定一格、跪姿停 0.2 秒）、
    #   接下一段時上一段是凍住的 → 改成每段都一直在動、速度差不多，第 9 欄＝1：接過來的那段時間裡上一段繼續照原速播（不是凍在最後一格），交疊 0.12～0.2 秒；
    #   翻滾提早開始（還在坐下去就開始轉），快翻完時就開始變跪姿、跪下去一路接站起來
    'sideR': {'segs': [[0.0, 0.22, 'ds2', 0.30, 0.53, 1, 0, 1], [0.20, 0.44, 'bb2', 0.40, 0.62, 1, 0.14, 1, 1],
                       [0.44, 0.92, 'rlR', 2.95, 2.95, 1, 0.14, 1, 1], [0.92, 1.65, 'knR', 0.1, 1.2, 1, 0.18, 1, 1]],
              # rl：12-09 使用者「側面接球應該要滾一圈、滾一圈回到蹲姿」→ 側躺後整個人繼續往撲的那側翻（腳從頭上過去）270 度，停在蹲姿再起來；遊戲位置也跟著滾過去（05-walk.js）
              'rl': [[0.44, 0], [1.04, 4.712]], 'rle': 1,   # 12-10 rle：一開始就轉得快（接著撲過去的動能）、越轉越慢
              # 12-10 關鍵格少一點（每個關鍵格速度都會降到 0＝頓一下）、時間跟著提早的坐下去
              'lo': [[0.03, 0], [0.16, 0.36], [0.24, 0.36], [0.46, 0]], 'ln': [[0.05, 0], [0.16, 0.15], [0.24, 0.15], [0.40, 0]],
              'rw': [[0.0, 1], [0.30, 1], [0.42, 0]], 'aim': [0.55, 0.8, -0.45], 'hf': [[0.0, 1], [0.5, 1], [0.75, 0]],
              # tl＝後腳伸直（12-09 使用者：往右側接時左腳往左邊伸直、右腳蹲下去；動捕的後腳膝蓋往下彎快跪地）（js/avatar-mocap.js）
              'tl': [[0.06, 0], [0.14, 1], [0.26, 1], [0.40, 0]]},
    'sideL': {'segs': [[0.0, 0.22, 'ds1', 0.36, 0.60, 1, 0, 1], [0.20, 0.44, 'bb1', 0.46, 0.70, 1, 0.14, 1, 1],
                       [0.44, 0.92, 'rlL', 2.95, 2.95, 1, 0.14, 1, 1], [0.92, 1.65, 'knL', 0.1, 1.2, 1, 0.18, 1, 1]],
              'rl': [[0.44, 0], [1.04, -4.712]], 'rle': 1,
              # 12-10 關鍵格少一點（每個關鍵格速度都會降到 0＝頓一下）、時間跟著提早的坐下去
              'lo': [[0.03, 0], [0.16, 0.36], [0.24, 0.36], [0.46, 0]], 'ln': [[0.05, 0], [0.16, 0.15], [0.24, 0.15], [0.40, 0]],
              'rw': [[0.0, 1], [0.30, 1], [0.42, 0]], 'aim': [0.55, 0.8, -0.45], 'hf': [[0.0, 1], [0.5, 1], [0.75, 0]],
              # tl＝後腳伸直（12-09 使用者：往右側接時左腳往左邊伸直、右腳蹲下去；動捕的後腳膝蓋往下彎快跪地）（js/avatar-mocap.js）
              'tl': [[0.06, 0], [0.14, 1], [0.26, 1], [0.40, 0]]},
}
ACT_OUT = os.environ.get('ACT_OUT', os.path.join(os.path.dirname(OUT), 'act.json'))
ACT_FULL = os.environ.get('ACT_FULL')   # 預覽用：整段動作都放進去
if ACT_OUT:
    import copy
    seq = copy.deepcopy(SEQ); rng = {}
    for S in seq.values():
        G = S['segs']
        for i, g in enumerate(G):
            lo_, hi_ = rng.get(g[2], (9e9, -9e9)); hi2 = max(g[3], g[4])
            if i + 1 < len(G) and len(G[i + 1]) > 8 and G[i + 1][8]: hi2 = g[4] + (g[4] - g[3]) / ((g[1] - g[0]) or 1) * G[i + 1][6]   # 下一段接過來時這段繼續播 → 多留幾格
            rng[g[2]] = (min(lo_, g[3], g[4]), max(hi_, hi2))
    act = {'v': 1, 'fps': 30, 'bones': out['bones'], 'clips': {}, 'seq': seq}
    for key, (pack, name) in ACTS.items():
        if not ACT_FULL and key not in rng: continue
        c = J(pack, name); assert c['bones'] == out['bones']
        H = c['hips']; F = c['feet']; R = c['rest']; n = c['n']; fps = c['fps']
        f0, f1 = (0, n - 1) if ACT_FULL else (max(0, int(rng[key][0] * fps) - 1), min(n - 1, int(math.ceil(rng[key][1] * fps)) + 1))
        q, h = [], []
        for t in range(f0, f1 + 1):
            fr = c['q'][t]
            if key in MIRROR:
                bn = c['bones']; fr2 = []
                for b, nm in enumerate(bn):
                    o = bn.index(nm[:-2] + {'_l': '_r', '_r': '_l'}[nm[-2:]]) if nm[-2:] in ('_l', '_r') else b
                    x, y, z, w = fr[o * 4:o * 4 + 4]; fr2 += [x, -y, -z, w]
                fr = fr2
            if key in ROLLZ:   # 每根骨頭的世界旋轉左乘 Rz
                sz, cz = math.sin(ROLLZ[key] / 2), math.cos(ROLLZ[key] / 2); fr2 = []
                for b in range(0, len(fr), 4):
                    x, y, z, w = fr[b:b + 4]
                    fr2 += [cz * x - sz * y, cz * y + sz * x, cz * z + sz * w, cz * w - sz * z]
                fr = fr2
            q += [round(x * 10000) for x in fr]
            h += [round((H[t][0] - H[f0][0]) * 1000 * (-1 if key in MIRROR else 1)), round(H[t][1] * 1000), round((H[t][2] - H[f0][2]) * 1000)]
        act['clips'][key] = {'n': f1 - f0 + 1, 'fps': fps, 'q': q, 'h': h}
        for S in seq.values():   # 動作秒改成從截下來的第一格算
            for g in S['segs']:
                if g[2] == key: g[3] = round(g[3] - f0 / fps, 4); g[4] = round(g[4] - f0 / fps, 4)
        print('act %-5s frames %d..%d (%d)' % (key, f0, f1, f1 - f0 + 1))
    s = json.dumps(act, separators=(',', ':')); open(ACT_OUT, 'w', encoding='utf-8').write(s); print('act bytes', len(s))
