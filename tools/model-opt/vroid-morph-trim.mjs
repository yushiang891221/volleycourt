// 12-07 省流量：VRoid 頭的表情形狀（morph target）54 個裡，遊戲只在捏臉時把眉型的 BRW_*（js/real-look.js 的 mo）加進眉毛，之後就丟掉（js/avatar-real.js）。
// 只保留「眉毛那一塊（FaceBrow）的 BRW_* 表情」；以後要用到眼睛、嘴巴的表情，從備份原檔重跑並把下面的條件放寬。
// 沒用到的表情資料改成 0：檔案格式、表情編號都不變（舊快取的檔案照樣能用），gzip 後變很小。用到的完全不動，畫面一模一樣。
// 用法：node tools/model-opt/vroid-morph-trim.mjs（在 repo 根目錄；會直接改 assets/models/vroid/*.glb，原檔備份在 volleygame/素材原檔/壓縮前備份-1207）
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { VROID_MORPHS } from '../../js/vroid-morphs.js';
const dir = 'assets/models/vroid', SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, BYTES = { 5126: 4, 5123: 2, 5125: 4, 5121: 1, 5122: 2, 5120: 1 };
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const name = file.replace(/\.glb$/, ''), used = new Set(Object.entries(VROID_MORPHS[name] || {}).filter(([k]) => k.startsWith('BRW_')).map(([, v]) => v));
  const b = fs.readFileSync(path.join(dir, file)), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bin = b.subarray(20 + jl + 8);   // BIN 區塊的內容
  const before = zlib.gzipSync(b, { level: 9 }).length; let zeroed = 0, kept = 0;
  for (const m of j.meshes) for (const p of m.primitives) { const brow = /FaceBrow/.test(j.materials[p.material]?.name || ''); (p.targets || []).forEach((t, i) => {
    if (brow && used.has(i)) { kept++; return; }
    for (const acc of Object.values(t)) {
      const a = j.accessors[acc]; if (a.sparse || a.bufferView == null) continue;
      const bv = j.bufferViews[a.bufferView], el = SIZE[a.type] * BYTES[a.componentType], stride = bv.byteStride || el, start = (bv.byteOffset || 0) + (a.byteOffset || 0);
      for (let k = 0; k < a.count; k++) bin.fill(0, start + k * stride, start + k * stride + el);
      zeroed++;
    }
  }); }
  fs.writeFileSync(path.join(dir, file), b);
  console.log(name, 'used', [...used].sort((x, y) => x - y).join(','), 'kept', kept, 'zeroed', zeroed, 'gz KB', Math.round(before / 1024), '→', Math.round(zlib.gzipSync(b, { level: 9 }).length / 1024));
}
