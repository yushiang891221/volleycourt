// 內容庫：炫技（可改名字、圖示）、噴漆、排球、七天任務（先只看）
import fs from 'node:fs';
import path from 'node:path';
import { REPO, readText, patchFile, log } from '../lib.mjs';

const UNLOCK = (e) => (e.mail ? '系統郵件送的' : e.lv ? `等級 ${e.lv} 解鎖` : e.ach ? `成就「${e.ach}」解鎖` : '一開始就有');

// ---------- 炫技 ----------
const EMO_FILE = 'js/progress.js';
const lineRe = (key) => new RegExp(`^(  ${key}: \\{ name: ')([^']*)(', icon: ')([^']*)(')`, 'm');
export function emotesGet() {
  const src = readText(path.join(REPO, EMO_FILE));
  const blk = src.match(/export const EMOTES = \{\n([\s\S]*?)\n\};/); if (!blk) return { error: 'js/progress.js 的炫技清單格式變了' };
  const net = readText(path.join(REPO, 'src/gym/game/07-net.js')), keysBlk = net.slice(net.indexOf('const EMO_KEYS = {'));
  const def = (src.match(/DEFAULT_WHEEL = \[(.*?)\]/) || [])[1] || '';
  const list = [];
  for (const m of blk[1].matchAll(/^ {2}(\w+): \{ name: '([^']*)', icon: '([^']*)'(.*)\},?$/gm)) {
    const [, key, name, icon, rest] = m, e = { mail: /mail: true/.test(rest), lv: +(rest.match(/lv: (\d+)/) || [])[1] || 0, ach: (rest.match(/ach: '(\w+)'/) || [])[1] || '' };
    list.push({ key, name, icon, unlock: UNLOCK(e), motion: new RegExp(`^  ${key}: \\[`, 'm').test(keysBlk) || ['hi5', 'taunt'].includes(key),
      voice: fs.existsSync(path.join(REPO, `assets/sfx/emote-${key}.mp3`)), inDefault: def.includes(`'${key}'`) });
  }
  return { list };
}
export function emoteEdit({ key, name, icon }) {
  if (!/^\w{1,12}$/.test(key || '')) throw new Error('沒有這個炫技');
  const n = String(name || '').trim(), ic = String(icon || '').trim();
  if (!n || n.length > 10 || /['\\<>`]/.test(n)) throw new Error('名字要 1～10 個字，不能有引號');
  if (!ic || [...ic].length > 3 || /['\\<>`\s]/.test(ic)) throw new Error('圖示放一個表情符號就好');
  patchFile(EMO_FILE, lineRe(key), (_, a, _n, b, _i, c) => `${a}${n}${b}${ic}${c}`);
  log('content', `炫技 ${key} 改成「${ic} ${n}」`);
  return emotesGet();
}

// ---------- 噴漆、排球（先只看） ----------
export function othersGet() {
  const spraySrc = readText(path.join(REPO, 'js/spray.js')), ballSrc = readText(path.join(REPO, 'js/ball-look.js'));
  const sprays = [...((spraySrc.match(/export const SPRAYS = \{([\s\S]*?)\n\};/) || [])[1] || '').matchAll(/(\w+): \{ name: '([^']*)', from: '([^']*)' \}/g)].map(([, key, name, from]) => ({ key, name, from }));
  const balls = [...((ballSrc.match(/export const BALLS = \{([\s\S]*?)\n\};/) || [])[1] || '').matchAll(/(\w+): \{ name: '([^']*)', img: '([^']*)', from: '([^']*)' \}/g)].map(([, key, name, img, from]) => ({ key, name, img, from }));
  return { sprays, balls };   // 七天任務在 content-week.mjs
}
