// 介面調整：設定存在 css/ui-tune.css（開頭註解裡放原始設定，下面是產生的 CSS）；遊戲和大廳都載入這個檔
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { REPO, backup, log, run, touch } from '../lib.mjs';
import { cleanData, toCss, itemsJs } from '../ui/ui-tune-gen.js';

const REL = 'css/ui-tune.css', FILE = path.join(REPO, REL);
const JS_REL = 'js/ui-tune-items.js', JS_FILE = path.join(REPO, JS_REL), IMG_REL = 'assets/img/ui-tune', IMG_DIR = path.join(REPO, IMG_REL);
const START = '/* @@UI-TUNE-DATA', END = '@@ */';

// 預覽頁面
const PAGES = [
  { key: 'game', name: '比賽／練習', url: '/gym.html?pwa=skip&dev&practice', touchsim: true, hint: '練習模式：記分板、體力、蓄力在畫面上；小地圖、道具格、結算要真的比賽才會出現，可以先在清單裡選好調，或在練習裡打幾球再看。' },
  { key: 'intro', name: '開始畫面', url: '/index.html?pwa=skip', touchsim: true, hint: '' },
  // 12-08 使用者：大廳預覽停在開始畫面、按開始又要登入，大廳的東西都點不到 → 預覽直接跳過開始畫面（skipIntro，只影響預覽）
  { key: 'lobby', name: '大廳', url: '/index.html?pwa=skip', touchsim: true, skipIntro: true, hint: '已跳過開始畫面和登入（只有預覽這樣）；本機沒登入，名單、聊天可能是空的。' },
];
// 元件清單（dev：只有電腦版 desktop／只有手機版 mobile；沒寫＝兩邊都有）
const CATALOG = [
  // 比賽／練習
  ['game', '記分板（整個）', '#vm-hud'], ['game', '比分條', '.vm-sb'], ['game', '比賽訊息', '#vm-msg'], ['game', '倒數', '#vm-cd'],
  ['game', '輪轉提示', '#vm-rot'], ['game', '評分字（Perfect 那些）', '#vm-grade'], ['game', '局數戰績板（TAB）', '#tab-board'],
  ['game', '小地圖', '#team-map'], ['game', '道具格', '#fun-items'], ['game', '聊天框', '.walk-ui > .room-chat', 'desktop'],
  ['game', '頭上名條', '.mp-tag'], ['game', '頭上聊天泡泡', '.room-chat-bubble'],
  ['game', '體力條', '#sta'], ['game', '扣球蓄力條', '#wk-chg'], ['game', '舉球蓄力', '#set-charge'], ['game', '時機圈', '#vb-ring'], ['game', '準心', '#wk-cross'],
  ['game', '擊球特效字', '.vb-fx'], ['game', '舉球輪盤', '#set-menu'], ['game', '表情輪盤', '#emo-menu'],
  ['game', '選單按鈕', '#w-menu', 'desktop'], ['game', '選單（下拉）', '#walk-top', 'desktop'], ['game', '☰ 選單按鈕', '#tmenu', 'mobile'],
  ['game', '視角按鈕', '#tview', 'mobile'], ['game', '陀螺儀按鈕', '.tgyro', 'mobile'], ['game', '搖桿', '#joy', 'mobile'], ['game', '動作按鍵區（整組）', '#vpad', 'mobile'],
  ['game', '準備按鈕', '#room-ready'], ['game', '房間資訊', '.room-info'], ['game', '結算面板（開房／積分）', '#mr-panel'], ['game', '結算面板（練習）', '#rk-menu .rk-box'],
  ['game', '精華重播標籤', '.hl-tag'], ['game', '時機提示字', '#vb-cue'], ['game', '按鍵提示字', '#vb-keycue'], ['game', '互動提示（F）', '#wk-act'],
  ['game', '連擊提示', '#wk-combo'], ['game', '操作說明', '#walk-help', 'desktop'], ['game', '按鍵說明', '#wk-keys', 'desktop'], ['game', '畫面下方通知', '#toast'],
  ['game', '拋球條', '#wk-toss'], ['game', '球在畫面外的箭頭', '#ball-arrow'], ['game', '新手教學面板', '.vb-tut-panel'],
  // 大廳
  ['intro', '開始畫面整塊', '#intro-content'], ['intro', '標題 PLAY ONE', '#intro-title'], ['intro', '標語', '#intro-subtitle'], ['intro', '網址更新提醒', '.site-migration-notice'],
  ['intro', '中間的排球', '#ball-start'], ['intro', '開始遊戲鍵', '#start'], ['intro', '帳號說明', '#intro-account'], ['intro', '略過鍵', '#skip'],
  ['lobby', '頂列', 'header.top', 'desktop'], ['lobby', '手機頂列', '.m-topbar', 'mobile'], ['lobby', '分頁列', '.lobby-tabs'], ['lobby', '我的資訊', '#my-summary'],
  ['lobby', '角色舞台', '#party-stage'], ['lobby', '角色名牌', '.party-label'], ['lobby', '積分賽卡片', '.match-card'], ['lobby', '開始配對鍵', '#start-match'],
  ['lobby', '邀請鍵', '#m-invite', 'mobile'], ['lobby', '房間列表', '#custom-page'], ['lobby', '玩家名單', 'aside.players'], ['lobby', '聊天', 'section.chat'],
  ['lobby', '底部功能列', 'footer'], ['lobby', '七天任務按鈕', '#login-week-open'], ['lobby', '跑馬燈', '#po-ticker', 'desktop'], ['lobby', '大廳炫技輪盤', '#lobby-wheel'],
].map(([page, name, sel, dev]) => ({ page, name, sel, dev: dev || null }));

function readData() {
  if (!fs.existsSync(FILE)) return { desktop: {}, mobile: {}, items: [], texts: {} };
  const t = fs.readFileSync(FILE, 'utf8'), a = t.indexOf(START), b = t.indexOf(END, a);
  if (a < 0 || b < 0) return { desktop: {}, mobile: {}, items: [] };
  try { return cleanData(JSON.parse(t.slice(a + START.length, b))); } catch { return { desktop: {}, mobile: {}, items: [] }; }
}
function linked() {
  const need = [['index.html', 'css/ui-tune.css'], ['src/gym/shell.html', 'css/ui-tune.css'], ['index.html', 'js/ui-tune-items.js'], ['src/gym/shell.html', 'js/ui-tune-items.js']];
  return need.filter(([f, s]) => !fs.readFileSync(path.join(REPO, f), 'utf8').includes(s)).map(([f]) => f);
}
export function uiGet() {
  const miss = linked();
  return { ready: !miss.length, error: miss.length ? '還沒接上：' + [...new Set(miss)].join('、') + ' 沒有載入介面調整的檔案' : null, data: readData(), catalog: CATALOG, pages: PAGES };
}
export function uiSave(raw) {
  const d = cleanData(raw), n = Object.keys(d.desktop).length + Object.keys(d.mobile).length + d.items.length + Object.keys(d.texts).length;
  for (const it of d.items) if (it.kind === 'img' && !fs.existsSync(path.join(REPO, it.src))) throw new Error('圖片不見了：' + it.src);
  const css = `/* 介面調整：Play One 管理平台產生的，不要手改（改了下次存檔會被蓋掉）。
   電腦版＝html 沒有 m-touch、手機版＝html 有 m-touch（js/mobile-gate.js 加的）。用 scale／translate 屬性，會疊在元件原本的 transform 上 */
${START}
${JSON.stringify(d, null, 1)}
${END}
${toCss(d)}
`;
  const js = itemsJs(d.items, d.texts);
  const same = (f, s) => fs.existsSync(f) && fs.readFileSync(f, 'utf8') === s;
  if (same(FILE, css) && same(JS_FILE, js)) return { data: d };
  if (!same(FILE, css)) { backup(REL); fs.writeFileSync(FILE, css); }
  if (!same(JS_FILE, js)) { backup(JS_REL); fs.writeFileSync(JS_FILE, js); }
  pruneImages(d.items);
  const names = [...Object.entries(d.desktop).map(([s, t]) => '電腦 ' + (t.name || s)), ...Object.entries(d.mobile).map(([s, t]) => '手機 ' + (t.name || s)),
    ...d.items.map((it) => (it.dev === 'mobile' ? '手機' : '電腦') + '新增' + (it.kind === 'img' ? '圖片' : '「' + it.text.slice(0, 8) + '」'))];
  log('ui', n ? '介面調整：' + names.slice(0, 6).join('、') + (names.length > 6 ? ` 等 ${names.length} 項` : '') : '介面調整：全部清掉');
  return { data: d };
}

// 上傳圖片：轉成 webp（最寬 1600），放 assets/img/ui-tune/<id>.webp；動圖 gif 原樣保留
export async function uiUpload(buf, name) {
  if (!buf?.length) throw new Error('沒有收到圖片');
  if (buf.length > 15 * 1024 * 1024) throw new Error('圖片太大（最多 15 MB）');
  const ext = (String(name || '').match(/\.(png|jpe?g|webp|gif)$/i) || [])[1]?.toLowerCase();
  if (!ext) throw new Error('只能用 png、jpg、webp、gif 圖片');
  fs.mkdirSync(IMG_DIR, { recursive: true });
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const tmp = path.join(os.tmpdir(), 'ui-up-' + id + '.' + ext); fs.writeFileSync(tmp, buf);
  let out;
  try {
    touch(IMG_REL + '/' + id + (ext === 'gif' ? '.gif' : '.webp'));
    if (ext === 'gif') { out = id + '.gif'; fs.copyFileSync(tmp, path.join(IMG_DIR, out)); }
    else {
      out = id + '.webp';
      const r = await run(process.env.FFMPEG || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-vf', "scale='min(1600,iw)':-2", '-c:v', 'libwebp', '-quality', '86', '-frames:v', '1', path.join(IMG_DIR, out)], { timeout: 60000 });
      if (!r.ok) throw new Error('圖片轉檔失敗：' + r.err.slice(0, 200));
    }
  } finally { fs.rmSync(tmp, { force: true }); }
  const probe = await run(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(IMG_DIR, out)]);
  const [w, h] = probe.out.trim().split(',').map(Number);
  log('ui', '介面調整：上傳圖片 ' + out);
  return { src: IMG_REL + '/' + out, w: w || 200, h: h || 200, kb: Math.round(fs.statSync(path.join(IMG_DIR, out)).size / 1024) };
}
// 存檔後：沒有用到、也還沒提交進 git 的上傳圖片刪掉（提交過的留著，讓 git 記錄刪除時再處理）
async function pruneImagesAsync(items) {
  if (!fs.existsSync(IMG_DIR)) return;
  const used = new Set(items.filter((i) => i.kind === 'img').map((i) => path.basename(i.src)));
  const tracked = new Set((await run('git', ['ls-files', IMG_REL])).out.split(/\r?\n/).map((l) => path.basename(l.trim())).filter(Boolean));
  const gone = fs.readdirSync(IMG_DIR).filter((f) => !used.has(f) && !tracked.has(f));
  for (const f of gone) { touch(IMG_REL + '/' + f); fs.rmSync(path.join(IMG_DIR, f), { force: true }); }
  if (gone.length) log('ui', '介面調整：清掉沒用到的圖片 ' + gone.length + ' 張');
}
function pruneImages(items) { pruneImagesAsync(items).catch(() => {}); }
