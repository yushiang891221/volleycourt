// 排行榜、好友名單的頭像（12-29 使用者「手機按大廳介面不卡頓」）：以前每次打開都現場用 3D 畫最多 30 顆，放慢 4 倍的手機會一直停
//   現在：畫過的存在這台，下次直接用；沒畫過的只畫看得到的、一次一顆、在背景準備好再畫；面板關掉就停
const KEY = 'po.faces.v1', PX = 128, MAX = 80, ROOM = 500000; let M = null, Q = [], busy = false;
// iPhone 的瀏覽器不會輸出 webp，會偷偷給很大的 PNG，80 張就能把這台的空間塞滿、別的設定存不進去：改存 JPEG，整份最多 50 萬字，超過丟最舊的
const small = (u) => /^data:image\/(webp|jpeg)/.test(u);
function trim(m) { const ks = Object.keys(m); let n = ks.reduce((a, k) => a + k.length + m[k].length, 0); while (ks.length > MAX || n > ROOM) { const k = ks.shift(); n -= k.length + m[k].length; delete m[k]; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch { try { localStorage.removeItem(KEY); } catch { /* 不能存的瀏覽器 */ } } }   // 滿了：頭像讓出來給別的設定用，這次開著的時候還是有
function all() {
  if (M) return M; let old = {}; try { old = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* 壞掉的當作沒有 */ }
  M = Object.fromEntries(Object.entries(old).filter(([, u]) => small(u))); trim(M); if (Object.keys(M).length !== Object.keys(old).length) save(); return M;
}
try { if (localStorage.getItem(KEY)?.includes('data:image/png')) all(); } catch { /* 不能存的瀏覽器 */ }   // 以前存成 PNG 的：一載入就清掉，不用等打開排行
function keep(look, url) { const m = all(); delete m[look]; m[look] = url; trim(m); save(); }
const alive = (im) => im.isConnected && im.closest('dialog')?.open !== false;
const seen = (im) => { const r = im.getBoundingClientRect(); return r.width > 0 && r.bottom > -60 && r.top < innerHeight + 60; };
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
export function drawFaces(imgs) {
  for (const im of imgs) { const L = im.dataset.look; if (!L || im.src) continue; if (all()[L]) im.src = all()[L]; else Q.push(im); }
  run();
}
async function run() {
  if (busy || !Q.length) return; busy = true;
  try {
    await rest(350);   // 面板先滑出來
    let preview = null;
    for (;;) {
      Q = Q.filter((im) => alive(im) && !im.src); if (!Q.length) break;
      const im = Q.find(seen); if (!im) { await rest(300); continue; }   // 剩下的捲到才畫
      const L = im.dataset.look; let url = all()[L];
      if (!url) {
        preview ||= (await import('./character-panel.js')).preview;
        const t = new Image(); await (await import('./gl-safe.js')).lane(() => preview(t, L, { w: PX, h: PX, head: true, jersey: 'orange', offscreen: true, soft: () => true }));   // 跟造型、商店的小圖排同一隊
        if (t.src) { await t.decode().catch(() => {}); const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d'); g.fillStyle = '#0B362B'; g.fillRect(0, 0, PX, PX); g.drawImage(t, 0, 0, PX, PX); url = c.toDataURL('image/webp', .85); if (!small(url)) url = c.toDataURL('image/jpeg', .85); keep(L, url); }
      }
      for (const o of Q) if (o.dataset.look === L) { if (url) o.src = url; else o.dataset.look = ''; }   // 畫不出來就留第一個字
      Q = Q.filter((o) => o.dataset.look && !o.src); await rest(60);
    }
  } catch (e) { console.warn('[頭像]', e); Q = []; } finally { busy = false; }
}
