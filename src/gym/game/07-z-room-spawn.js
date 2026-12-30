// 12-30 進房站哪裡：以前每個人都站在門口同一點，疊在一起，鏡頭在別人身體裡（畫面中間一大片褐色）
//   房主站門口中間；其他人沿著牆左右排開（一格 0.9 公尺），都面向球場、不擋別人。
//   剛開網頁時還不知道房裡誰站哪，先隨機站一格；比我早到的人（SPAWN.early）位置一到，跟他同一格就換到空的格子——只有晚到的人換，兩個人不會同時讓來讓去。
//   積分賽、盃賽會直接站上球場（rankedPlaceOnCourt），離開這一格就不管了。
const SPAWN = { on: false, early: null, x: 0, z: 0, ent: null, at: 0 }, SPAWN_GAP = 0.9;
function spawnAt(k) { const e = SPAWN.ent; return collide(e.x - e.nx * 1.6 - e.nz * k * SPAWN_GAP, e.z - e.nz * 1.6 + e.nx * k * SPAWN_GAP); }
function spawnGo(p) { [walk.x, walk.z] = p; SPAWN.x = p[0]; SPAWN.z = p[1]; }
function roomSpawn(ent) {
  const q = new URLSearchParams(location.search); SPAWN.on = false; if (!q.get('room') || q.get('host') === '1') return;
  Object.assign(SPAWN, { on: true, ent, at: 0, early: null }); spawnGo(spawnAt((1 + Math.floor(Math.random() * 5)) * (Math.random() < 0.5 ? -1 : 1)));
}
function roomSpawnStep() {
  if (VM.on || Math.hypot(walk.x - SPAWN.x, walk.z - SPAWN.z) > 0.7) { SPAWN.on = false; return; }   // 開打了、自己走開了
  if (!SPAWN.early) return; const now = performance.now(); SPAWN.at = SPAWN.at || now;
  const known = [], wait = SPAWN.early.filter((id) => { const p = NET.peers.get(id); if (p?.last) known.push([p.last.x, p.last.z]); return p && !p.last; });
  if (!wait.length || now - SPAWN.at > 8000) SPAWN.on = false;
  const free = (p) => known.every((o) => Math.hypot(p[0] - o[0], p[1] - o[1]) > 0.7); if (free([walk.x, walk.z])) return;
  const ks = []; for (let k = 1; k <= 7; k++) for (const s of [-1, 1]) ks.push([k > 5 ? k : Math.random() * 5, k * s]);   // 近的五格隨機挑，滿了才用更外面的
  for (const [, k] of ks.sort((a, b) => a[0] - b[0])) { const p = spawnAt(k); if (free(p)) { camera.position.x += p[0] - walk.x; camera.position.z += p[1] - walk.z; spawnGo(p); return; } }
}
