// 12-05 流量：把遊戲用的大模型壓小，輸出 *.min.glb（原檔留著給開發頁 avatar-real.html 用，不上線）
// 用法：cd tools/model-opt && npm install && npm run build
//   real_m／real_f：只留遊戲用到的 Human、jersey、shorts、shoes（頭髮、臉、眉、眼是給開發頁的，遊戲用 VRoid 頭）
//   avatar_0／avatar_1：只留 body、head（頭髮、衣褲、護膝等外表遊戲看不到），頂點顏色 float → 16 位元
//   兩者都加 meshopt 壓縮（FILTER 模式：位置仍是 float、不改頂點順序，程式讀頂點、骨架的地方不受影響）
//   VRoid 頭不在這裡處理：直接 gzip 就跟 meshopt 一樣小、而且完全無損（tools/build-cloudflare-pages.cjs 會做）
// 網頁用 js/glb-fetch.js 載入（有 MeshoptDecoder）。改完模型原檔要重跑這支，並把載入網址的 ?v= 加 1。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const models = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/models');
const JOBS = [
  { src: 'real_m.glb', keep: ['Human', 'jersey', 'shorts', 'shoes'] },
  { src: 'real_f.glb', keep: ['Human', 'jersey', 'shorts', 'shoes'] },
  // 公仔：新角色載好後公仔外表會整個藏起來，只借它的骨架做動作（js/avatar-real.js attachReal）→ 只留必要的 body、head
  { src: 'avatar_0.glb', keep: ['body', 'head'] },
  { src: 'avatar_1.glb', keep: ['body', 'head'] },
];

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const job of JOBS) {
  const doc = await io.read(path.join(models, job.src));
  if (job.keep) {
    const keep = new Set(job.keep);
    for (const node of doc.getRoot().listNodes()) if (node.getMesh() && !keep.has(node.getName())) { node.setMesh(null); node.dispose(); }
  }
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const c = prim.getAttribute('COLOR_0'); if (!c || c.getComponentType() !== 5126) continue;
    const src = c.getArray(), out = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = Math.round(Math.max(0, Math.min(1, src[i])) * 65535);
    prim.setAttribute('COLOR_0', doc.createAccessor().setType(c.getType()).setArray(out).setNormalized(true).setBuffer(c.getBuffer()));
  }
  await doc.transform(prune({ keepAttributes: true, keepIndices: true, keepLeaves: true, keepSolidTextures: true }), dedup());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const out = path.join(models, job.src.replace(/\.glb$/, '.min.glb'));
  await io.write(out, doc);
  console.log('寫出', path.relative(models, out));
}
