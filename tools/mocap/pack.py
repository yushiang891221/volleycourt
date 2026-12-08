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
}
JOG = [[0, 'jogF'], [45, 'jogFL'], [90, 'jogL'], [135, 'jogBL'], [180, 'jogB'], [-135, 'jogBR'], [-90, 'jogR'], [-45, 'jogFR']]
SETS = {
    'm': {'W': [[0, 'walk'], [90, 'walkL'], [180, 'walkB'], [-90, 'walkR']], 'J': JOG,
          'R': [[0, 'run'], [90, 'runL'], [180, 'runB'], [-90, 'runR']]},
    'f': {'W': [[0, 'fwalk'], [90, 'fwalkL'], [180, 'walkB'], [-90, 'fwalkR']], 'J': JOG,
          'R': [[0, 'frun'], [90, 'frunL'], [180, 'frunB'], [-90, 'frunR']]},
}
out = {'v': 1, 'fps': 30, 'clips': {}, 'sets': SETS}
for key, (pack, name) in CLIPS.items():
    c = J(pack, name)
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
    q = []
    for t in range(m):
        q += [round(x * 10000) for x in c['q'][t]]
    out['clips'][key] = {'n': m, 'sp': round(sp, 3), 'st': round(sp * T, 3), 'off': round(off / m, 4), 'y0': round(sum(h[1] for h in H[:m]) / m - R['Hips'], 4), 'q': q, 'sw': sw, 'lo': lo}
    print('%-7s n=%3d sp=%.2f stride=%.2f off=%.2f lo %d..%d swx %d..%d' % (key, m, sp, sp * T, off / m, min(lo), max(lo), min(sw[0::2]), max(sw[0::2])))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
s = json.dumps(out, separators=(',', ':'))
open(OUT, 'w', encoding='utf-8').write(s)
print('bytes', len(s))
