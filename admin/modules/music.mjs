// 音樂：列出遊戲裡每一首歌、試聽、量音量、換歌（自動壓成 128kbps mp3、音量調成跟其他首差不多、舊檔備份）
import fs from 'node:fs';
import path from 'node:path';
import { REPO, DATA, run, backup, lastBackup, patchFile, buildGym, log, readJson, writeJson } from '../lib.mjs';

const COLORS = [['white', '白'], ['blue', '藍'], ['black', '黑'], ['pink', '粉'], ['green', '綠'], ['purple', '紫']];
// ver：檔名後面有 ?v=數字 的（玩家裝置會一直用存著的那份）→ 換歌時要把數字加 1，玩家才會抓新的
export const TRACKS = [
  { key: 'lobby', file: 'assets/bgm/lobby-theme.mp3', name: '大廳主題曲', where: '大廳、主畫面、得分精華', group: '大廳',
    ver: [{ file: 'js/bgm.js' }, { file: 'src/gym/game/09-replay.js', gym: true }] },
  { key: 'dj', file: 'assets/bgm/match-dj-rock.mp3', name: '比賽 DJ', where: '比賽得分後（沒戴耳機的人）', group: '比賽' },
  { key: 'lofi', file: 'assets/bgm/practice-lofi.mp3', name: '練習 lo-fi', where: '練習模式（沒戴耳機的人）', group: '練習' },
  { key: 'snow-lofi', file: 'assets/bgm/snow-rock-carols.mp3', name: '雪地・練習聖誕歌', where: '雪地練習（蓋過耳機的歌）', group: '雪地' },
  { key: 'snow-dj', file: 'assets/bgm/snow-rock-dj.mp3', name: '雪地・比賽 DJ', where: '雪地比賽得分後（蓋過耳機的歌）', group: '雪地' },
  ...COLORS.map(([c, n], i) => ({ key: 'ph-' + c, file: `assets/bgm/phones-${c}.mp3`, name: `${n}色耳機・練習`, where: `戴第 ${i + 1} 款（${n}）耳機時的練習音樂`, group: '耳機', color: c })),
  ...COLORS.map(([c, n], i) => ({ key: 'phdj-' + c, file: `assets/bgm/phones-dj-${c}.mp3`, name: `${n}色耳機・比賽 DJ`, where: `戴第 ${i + 1} 款（${n}）耳機時的比賽 DJ`, group: '耳機', color: c })),
];
const NOTES = path.join(DATA, '音樂備註.json');        // 使用者自己寫的風格名稱、來源、授權
const CACHE = path.join(DATA, '音樂量測.json');        // 長度、音量（照檔案大小＋修改時間快取）
const DEFAULT_NOTES = {
  dj: 'ikoliks〈Uplifting Action Sport Energetic Rock〉Pixabay', lofi: 'ZephiraMusic〈Chill Lofi〉Pixabay',
  'snow-lofi': '平安夜／We Wish You a Merry Christmas／Deck the Halls 搖滾電音版（傳統曲，自己編曲合成）', 'snow-dj': 'Jingle Bells／Deck the Halls 搖滾電音版（傳統曲，自己編曲合成）',
  'phdj-white': 'Piano House', 'phdj-blue': 'Acid Jazz Groove', 'phdj-black': 'Disco Funk Rock', 'phdj-pink': 'Kawaii Friends', 'phdj-green': 'Upbeat Energetic Indie Rock', 'phdj-purple': 'Synthwave Driving',
};
const FFMPEG = process.env.FFMPEG || 'ffmpeg', FFPROBE = process.env.FFPROBE || 'ffprobe';

async function probe(file) {
  const r = await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=codec_type,sample_rate,channels', '-of', 'json', file], { timeout: 30000 });
  if (!r.ok) return null; try { const j = JSON.parse(r.out); const a = (j.streams || []).find((s) => s.codec_type === 'audio'); return a ? { sec: +j.format.duration || 0, kbps: Math.round((+j.format.bit_rate || 0) / 1000), ch: a.channels } : null; } catch { return null; }
}
// 整首的響度（LUFS，越接近 0 越大聲）
async function loudness(file) {
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { timeout: 120000 });
  const m = (r.err || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/); if (!m) return null;
  try { const j = JSON.parse(m[0]); return { lufs: +(+j.input_i).toFixed(1), peak: +(+j.input_tp).toFixed(1) }; } catch { return null; }
}

let measuring = null;
async function measureAll() {
  const cache = readJson(CACHE, {});
  for (const t of TRACKS) {
    const f = path.join(REPO, t.file); if (!fs.existsSync(f)) continue;
    const st = fs.statSync(f), id = st.size + ':' + Math.round(st.mtimeMs);
    if (cache[t.file]?.id === id && cache[t.file].lufs != null) continue;
    const [p, l] = await Promise.all([probe(f), loudness(f)]);
    cache[t.file] = { id, ...(p || {}), ...(l || {}) }; writeJson(CACHE, cache);
  }
}
export function musicList() {
  if (!measuring) measuring = measureAll().catch(() => {}).finally(() => { measuring = null; });
  const cache = readJson(CACHE, {}), notes = { ...DEFAULT_NOTES, ...readJson(NOTES, {}) };
  return {
    measuring: !!measuring,
    target: targetLufs(cache),
    tracks: TRACKS.map((t) => {
      const f = path.join(REPO, t.file), ex = fs.existsSync(f), st = ex ? fs.statSync(f) : null;
      const c = cache[t.file] && st && cache[t.file].id === st.size + ':' + Math.round(st.mtimeMs) ? cache[t.file] : null;
      return { key: t.key, name: t.name, where: t.where, group: t.group, color: t.color || null, file: t.file, exists: ex, size: st?.size || 0, mtime: st?.mtimeMs || 0,
        sec: c?.sec ?? null, kbps: c?.kbps ?? null, lufs: c?.lufs ?? null, note: notes[t.key] || '', versioned: !!t.ver, hasBackup: !!lastBackup(t.file) };
    }),
  };
}
// 換歌時把音量調到「其他首的中間值」，整個遊戲聽起來差不多大聲
function targetLufs(cache) {
  const v = Object.values(cache).map((c) => c.lufs).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : -14;
}
export function musicNote(key, note) {
  const n = readJson(NOTES, {}); n[key] = String(note || '').slice(0, 120); writeJson(NOTES, n); return { ok: true };
}

async function bumpVersion(t) {
  if (!t.ver) return null;
  const base = path.basename(t.file).replace(/\./g, '\\.'), re = new RegExp(base + '\\?v=(\\d+)');
  let gym = false, to = null;
  for (const v of t.ver) {
    patchFile(v.file, re, (m, n) => { to = +n + 1; return m.replace(/\?v=\d+/, '?v=' + to); });
    gym ||= !!v.gym;
  }
  if (gym) await buildGym();
  return to;
}

// 換歌：上傳的檔案 → 檢查是音樂 → 壓成 mp3（128kbps、44.1kHz、立體聲、音量對齊）→ 備份舊的 → 換上
export async function musicReplace(key, tmpFile, { normalize = true, startSec = 0 } = {}) {
  const t = TRACKS.find((x) => x.key === key); if (!t) throw new Error('沒有這首');
  const p = await probe(tmpFile); if (!p || !(p.sec > 3)) throw new Error('這個檔案讀不到聲音（或短於 3 秒），請換一個 mp3／wav／m4a');
  if (p.sec > 900) throw new Error('超過 15 分鐘，太長了');
  const out = tmpFile + '.mp3', af = [];
  if (normalize) af.push(`loudnorm=I=${targetLufs(readJson(CACHE, {}))}:TP=-1.5:LRA=11`);
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  if (startSec > 0) args.push('-ss', String(startSec));
  args.push('-i', tmpFile, '-vn', '-map_metadata', '-1', '-ac', '2', '-ar', '44100');
  if (af.length) args.push('-af', af.join(','));
  args.push('-c:a', 'libmp3lame', '-b:a', '128k', out);
  const r = await run(FFMPEG, args, { timeout: 300000 });
  if (!r.ok || !fs.existsSync(out)) throw new Error('轉檔失敗：' + r.err.slice(0, 300));
  backup(t.file);
  fs.copyFileSync(out, path.join(REPO, t.file)); fs.rmSync(out, { force: true });
  const v = await bumpVersion(t);
  const q = await probe(path.join(REPO, t.file));
  log('music', `換歌：${t.name}`, { file: t.file, sec: q?.sec, ver: v });
  return { ok: true, sec: q?.sec, ver: v };
}
export async function musicRestore(key) {
  const t = TRACKS.find((x) => x.key === key); if (!t) throw new Error('沒有這首');
  const b = lastBackup(t.file); if (!b) throw new Error('這首沒有備份可以還原');
  const old = fs.readFileSync(b.file);   // 先把要換回的那份讀起來，再備份現在這首（不會被蓋掉）
  backup(t.file);
  fs.writeFileSync(path.join(REPO, t.file), old);
  fs.rmSync(b.file, { force: true });   // 用掉的備份拿掉，下次還原就是更早那份
  const v = await bumpVersion(t);
  log('music', `還原：${t.name}（${b.at} 的備份）`, { file: t.file, ver: v });
  return { ok: true };
}
