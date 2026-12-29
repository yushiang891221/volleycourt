// srv-live.mjs 用的假玩家
import { createRequire } from 'node:module'; const { WebSocket } = createRequire(new URL('../server/package.json', import.meta.url))('ws');
const [, , rooms, people, part] = process.argv; let R = [], on = false;   // R＝比賽那條連線一來一回幾毫秒
process.on('message', m => { if (m === 'go') { on = true; R = []; } else process.send(R); });
for (let r = +part; r < +rooms; r += 3) for (let p = 0; p < +people; p++) {
  const w = new WebSocket(`ws://127.0.0.1:18787/?r=${r}`, { perMessageDeflate: { threshold: 0 } })   /* 瀏覽器每則都壓 */; let x = 0; let at = 0; w.on('message', (d, bin) => { if (d.length === 4 && at) { if (on) R.push(performance.now() - at); at = 0; } }); w.on('error', () => {});
  w.on('open', () => setTimeout(() => setInterval(() => { if (!at) { at = performance.now(); w.send('ping'); } }, 500), Math.random() * 500));
  w.on('open', () => setInterval(() => { x += 0.05; w.send(JSON.stringify({ k: 'm', t: 'st', d: { tm: +(performance.now() / 1000).toFixed(3), sta: 0.9, x: +x.toFixed(2), z: 1.23, y: 0, yaw: 1.234, p: 0, n: 'aaaa', c: '#3E63DD', ch: 'none', b: null, vx: 1.2, vz: 0.5 } })); }, 80));
}
