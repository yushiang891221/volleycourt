// 使用者 12-25「我打他會跑出影分身」：隊友切走、由電腦代打時，他的網頁常常還開著、照樣送位置 → 別人的畫面不能把他本人再加回來（同一個人變兩個）
//   用真的連線程式（netOnMessage）跑：真人在場 → 電腦代打 → 他的網頁繼續送位置 → 換回真人。回傳每個階段場上有幾個他
module.exports = async () => {
  const { game } = await require('./emo-core.cjs')(), G = game(true), { g, V } = G, id = 'human-1', t = V.team[0].includes(g.vmMe()) ? 0 : 1, old = V.team[t].find((i) => V.ai.has(i)), out = {};
  V.ai.delete(old); for (const L of [V.team, V.rot]) L[t] = L[t].map((i) => (i === old ? id : i)); V.host = false; V.hostId = 'srv'; V.names[id] = '小明';
  let tm = 1; const st = () => { G.clock += 1000; g.netOnMessage('st', { tm: tm++, x: 3, z: 2, y: 0, yaw: 0, vx: 0, vz: 0, p: 0, n: '小明', c: '#3E63DD' }, id); }, n = () => (V.ai.has(id) ? 1 : 0) + (g.NET.peers.has(id) ? 1 : 0);
  st(); out.真人在場 = n(); g.netOnMessage('vm', { e: 'sub', id, name: '小明（電腦）', team: t }, 'srv'); out.剛代打 = n(); st(); st(); out.代打中他的網頁還在送 = n();
  g.netOnMessage('emo', { e: 'em', k: 'dodge', id, dir: 1, x: 3, z: 2, yaw: 0 }, id); out.代打中他按炫技 = n();
  g.netOnMessage('vm', { e: 'unsub', id, name: '小明' }, 'srv'); st(); out.換回真人 = n(); out.換回後是真人 = g.NET.peers.has(id) && !V.ai.has(id); return out;
};
if (require.main === module) module.exports().then((o) => console.log(JSON.stringify(o)));
