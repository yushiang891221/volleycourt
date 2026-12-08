// 道具模式統計彙總（2026-12-08）：node tools/fun-items-report.mjs [logs/fun-items.jsonl]
//   伺服器每場道具賽寫一行（server/match/host.mjs itFlush）；這裡加總成每種道具：用幾次（電腦幾次）、打中率、用的那一球得分率
import fs from 'node:fs';
const file = process.argv[2] || new URL('../logs/fun-items.jsonl', import.meta.url);
const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const NAME = { water: '水球', banana: '香蕉', ice: '冰凍彈', smoke: '煙霧彈', shrink: '縮小光線', shield: '護盾', pan: '平底鍋', dash: '衝刺鞋', spring: '彈簧鞋', magnet: '磁鐵' };
const T = {};
for (const r of rows) for (const [k, o] of Object.entries(r.k || {})) { const t = T[k] || (T[k] = { used: 0, ai: 0, hit: 0, won: 0, lost: 0 }); for (const f of Object.keys(t)) t[f] += +o[f] || 0; }
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '-');
console.log(`共 ${rows.length} 場（${rows[0]?.t?.slice(0, 10) || '-'} ～ ${rows.at(-1)?.t?.slice(0, 10) || '-'}）`);
console.log('道具\t用了\t電腦\t打中\t打中率\t那球得分率');
for (const k of Object.keys(NAME)) { const t = T[k]; if (!t) continue; const hitK = ['water', 'banana', 'shrink', 'shield'].includes(k); console.log(`${NAME[k]}\t${t.used}\t${t.ai}\t${hitK ? t.hit : '-'}\t${hitK ? pct(t.hit, t.used) : '-'}\t${pct(t.won, t.won + t.lost)}`); }
