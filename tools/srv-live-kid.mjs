// srv-live.mjs 用的假玩家
import { createRequire } from 'node:module'; const { WebSocket } = createRequire(new URL('../server/package.json', import.meta.url))('ws');
const [, , rooms, people] = process.argv;
for (let r = 0; r < +rooms; r++) for (let p = 0; p < +people; p++) {
  const w = new WebSocket(`ws://127.0.0.1:18787/?r=${r}`, { perMessageDeflate: { threshold: 0 } })   /* 瀏覽器每則都壓 */; let x = 0; w.on('message', () => {}); w.on('error', () => {});
  w.on('open', () => setInterval(() => { x += 0.05; w.send(JSON.stringify({ k: 'm', t: 'st', d: { tm: +(performance.now() / 1000).toFixed(3), sta: 0.9, x: +x.toFixed(2), z: 1.23, y: 0, yaw: 1.234, p: 0, n: 'aaaa', c: '#3E63DD', ch: 'none', b: null, vx: 1.2, vz: 0.5 } })); }, 80));
}
