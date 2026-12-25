// 12-26 使用者要手機穩定 50～55 張：人物第一次被畫時，three.js 會用處理器把身上每一個點都照骨頭算一次位置（每件最多一萬多點），
//   只為了知道「這件東西的中心在哪」好決定先畫誰。開賽、重播開始一次出現十幾個人 → 那一張整個停住（模擬安卓量到 393 毫秒裡有 327 毫秒是這個）。
//   人物本來就設成不用這個範圍判斷要不要畫（frustumCulled = false），所以平均抽 48 個點估中心就好；半徑放大一點當保險。
//   會用範圍判斷要不要畫的（frustumCulled = true）照原本的全部算。
import { SkinnedMesh, Sphere, Vector3 } from 'three';
const FULL = SkinnedMesh.prototype.computeBoundingSphere, N = 48, V = new Vector3();
export function quickSphere() {
  const n = this.geometry.attributes.position?.count || 0;
  if (this.frustumCulled || n <= N * 2) return FULL.call(this);
  const s = this.boundingSphere ||= new Sphere(), step = n / N; s.makeEmpty();
  for (let i = 0; i < N; i++) { this.getVertexPosition(Math.floor(i * step), V); s.expandByPoint(V); }
  s.radius *= 1.3;
}
if (!FULL.quick) { SkinnedMesh.prototype.computeBoundingSphere = quickSphere; quickSphere.quick = FULL; }
