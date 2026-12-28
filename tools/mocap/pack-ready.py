# 12-29 樣板一球：等球時的預備姿勢、落地緩衝（真人動捕）→ assets/anim/ready.json
#   用法：python -I tools/mocap/pack-ready.py <bake 資料夾> assets/anim/ready.json
#   只放上半身 11 根骨頭（腿由遊戲的腳步程式＋IK 踩在原地，腳才不會滑）、每秒 15 格；改檔要把 js/avatar-ready.js 裡的 ?v= 加 1
import json, math, os, sys
BAKE, OUT = sys.argv[1], sys.argv[2]
KEEP = ['spine_01', 'spine_02', 'spine_03'] + [b + s for s in ('_l', '_r') for b in ('clavicle', 'upperarm', 'lowerarm', 'hand')]
CLIPS = {   # 名字: (動作包, 動作, 第幾格到第幾格, 循環)
    'a': ('Soccer Game Pack', 'goalkeeper idle (2)', 0, None, 1),   # 壓低、兩手在肚子前面
    'b': ('Soccer Game Pack', 'goalkeeper idle', 0, None, 1),       # 壓低、手放低、重心左右換
    'l': ('Volley Extras', '15 Standing Jump Jumping And Landing In Place', 36, 62, 0),   # 踩到地 → 沉到底 → 撐起來
}
# 三節脊椎往前彎的角度只留幾成：原本的彎法上背太駝，球衣背後會鼓成一團（12-29 量到上背 50 度）
SPINE = {'b': (.8, .72, .66), 'l': (1, .78, .62)}
def straight(q, s):
    x, y, z, w = q; a = -math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z)) * (1 - s) / 2; sn, cs = math.sin(a), math.cos(a)
    return [cs * x + sn * w, cs * y - sn * z, cs * z + sn * y, cs * w - sn * x]   # 左乘「繞左右軸轉回來」
out = {'v': 1, 'bones': KEEP, 'clips': {}}
for k, (pack, name, f0, f1, loop) in CLIPS.items():
    c = json.load(open(os.path.join(BAKE, pack + '__' + name + '.json'), encoding='utf-8'))
    ix = [c['bones'].index(b) * 4 for b in KEEP]; H, R = c['hips'], c['rest']['Hips']
    f1 = c['n'] - 1 if f1 is None else f1
    fr = list(range(f0, f1 + (0 if loop else 1), 2))   # 循環的最後一格＝第一格，不重複放
    mx = sum(H[f][0] for f in fr) / len(fr); my = sum(H[f][1] for f in fr) / len(fr)
    out['clips'][k] = {'n': len(fr), 'fps': 15, 'loop': loop,
        'q': [round(v * 10000) for f in fr for b, i in enumerate(ix) for v in (straight(c['q'][f][i:i + 4], SPINE[k][b]) if k in SPINE and b < 3 else c['q'][f][i:i + 4])],
        'h': [round(v * 1000 / R) for f in fr for v in ((H[f][0] - mx if loop else 0), (H[f][1] - my if loop else H[f][1]))]}   # 髖左右、上下（站直髖高的千分之幾）
    print(k, len(fr), '格', out['clips'][k]['h'][1::2])
s = json.dumps(out, separators=(',', ':')); open(OUT, 'w', encoding='utf-8', newline='').write(s); print('bytes', len(s))
