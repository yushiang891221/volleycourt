// 12-05 流量：載入角色模型的共用工具
// 1. 上線版有預先壓好的 .gz（tools/build-cloudflare-pages.cjs 產生；Cloudflare 不會幫 .glb 壓縮）：瀏覽器支援就抓 .gz 自己解開，小 3～4 倍
//    沒有 .gz（本機開發）、瀏覽器太舊、或抓失敗 → 照舊抓原本的 .glb
// 2. *.min.glb 用了 meshopt 壓縮（tools/model-opt），GLTFLoader 要裝 MeshoptDecoder 才讀得懂
import { BufferAttribute } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const gzUrl = (url) => { const i = url.indexOf('?'); return i < 0 ? url + '.gz' : url.slice(0, i) + '.gz' + url.slice(i); };

export async function fetchGlb(url, { signal } = {}) {
  if (typeof DecompressionStream === 'function') {
    try {
      const r = await fetch(gzUrl(url), { signal });
      if (r.ok) {
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf[0] === 0x1f && buf[1] === 0x8b) return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        if (buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46) return buf.buffer;   // 'glTF'：主機已經自動解壓了
      }
    } catch (e) { if (signal?.aborted) throw e; }
  }
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${url.replace(/^.*\//, '')}: HTTP ${r.status}`);
  return r.arrayBuffer();
}

export function glbLoader() {
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), parse = L.parse.bind(L);
  // meshopt 解開後頂點資料是「交錯排列」（InterleavedBufferAttribute），角色程式（jersey-cuts 的 mergeUnder 等）要一般格式 → 載完先攤平
  L.parse = (data, path, onLoad, onError) => parse(data, path, (gltf) => { try { flatten(gltf.scene); } catch (e) { return onError?.(e); } onLoad(gltf); }, onError);
  return L;
}
function plain(a) {
  if (!a || !a.isInterleavedBufferAttribute) return a;
  const n = a.count, k = a.itemSize, src = a.data.array, st = a.data.stride, out = new src.constructor(n * k);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = src[i * st + a.offset + j];
  const b = new BufferAttribute(out, k, a.normalized); b.name = a.name; return b;
}
function flatten(root) {
  root.traverse((o) => {
    const g = o.geometry; if (!g) return;
    for (const key of Object.keys(g.attributes)) g.setAttribute(key, plain(g.attributes[key]));
    for (const key of Object.keys(g.morphAttributes)) g.morphAttributes[key] = g.morphAttributes[key].map(plain);
  });
}

// 跟 new GLTFLoader().loadAsync(url) 一樣，但走上面兩點
export async function loadGlb(url, opts) {
  const abs = new URL(url, document.baseURI).href;
  return glbLoader().parseAsync(await fetchGlb(abs, opts), abs.replace(/[?#].*$/, '').replace(/[^/]*$/, ''));
}
