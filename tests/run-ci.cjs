'use strict';
// GitHub Actions 自動檢查跑的清單（.github/workflows/checks.yml）。本機也可以跑：node tests/run-ci.cjs
//   清單只放「在乾淨匯出上連跑三次都通過」的檢查（12-17 盤點，詳見 tests/自動檢查盤點.md）。
//   12-17 起部署前一定要這裡全綠（交接/00_共同規則.md）：偶爾才失敗的檢查先拿掉並告訴總機，免得卡住所有部署。
//   新寫的檢查：確定在乾淨的 game-site 上會過，再加進 LIST。
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');

const LIST = [
  // 打包與核心（最重要：gym.html 要跟原始碼一致、伺服器比賽核心是最新的）
  'verify-gym-build', 'verify-headless', 'verify-fp-arms', 'verify-sw-code-cache',
  // 動作：真的讓角色做撲救／接球／舉球／攔網／扣球，量頭和手（無畫面 Chrome，約 15 秒）
  'verify-move-poses',
  // 第一人稱看不穿自己的身體：三種穿搭 × 所有動作 × 往上下看，量看到身體裡面幾 %（無畫面 Chrome，約 2 分鐘；每個檢查上限 4 分鐘）
  'verify-fp-clip',
  // 介面：無畫面 Chrome 開新手教學面板、按鍵說明、窄畫面，量位置和大小（約 3 秒；12-17 改成 Linux 也找得到瀏覽器）
  'verify-controls-ui',
  // 比賽、AI、規則
  'verify-ai-serve-net', 'verify-ai-takeover', 'verify-arena-ball', 'verify-beach-sand', 'verify-beach-walk', 'verify-block-landing', 'verify-bot-look',
  'verify-engine-ai', 'verify-engine-ball', 'verify-ext-save', 'verify-gyro-axes', 'verify-hall-fixed', 'verify-hi5-offcourt', 'verify-highlight-cut',
  'verify-jersey', 'verify-jump-serve', 'verify-landing-ring', 'verify-left-hand', 'verify-manual-set-match', 'verify-pass-ring', 'verify-peer-jump',
  'verify-peer-smooth', 'verify-replay-balls', 'verify-replay-float', 'verify-serve-again', 'verify-serve-toss-net', 'verify-set-high', 'verify-sex-looks',
  'verify-sim-touch', 'verify-sleeves', 'verify-solo-1v1', 'verify-tutorial-physics', 'verify-tutorial-v3', 'verify-wheel-backrow',
  // 12-17 修好加回來的（程式改了、檢查沒跟著改）
  'verify-3v3-back-sets', 'verify-ai-attack-routing', 'verify-engine-rules', 'verify-match-sync', 'verify-web006', 'verify-web015', 'verify-web003b',
  'verify-manual-controls', 'verify-srv-host', 'verify-gl-load', 'verify-warm-early', 'verify-web018', 'verify-web020', 'verify-web021', 'verify-web022', 'verify-web011',
  // 積分賽、房間、組隊
  'verify-ranked-host-absent', 'verify-ranked-like', 'verify-ranked-nudge', 'verify-ranked-start-guard', 'verify-ranked-stuck-alert', 'verify-rk-forfeit',
  'verify-rk-perf', 'verify-rk-seat-all', 'verify-room-ready-anywhere', 'verify-room-side', 'verify-room-view', 'verify-party-again', 'verify-team-again', 'verify-lfg',
  'verify-ranked-referee', 'verify-position-setters', 'verify-set-rating', 'verify-web019', 'verify-web027', 'verify-cups-server',
  // 大廳、帳號、伺服器、網站
  'verify-feedback', 'verify-feedback-cf', 'verify-heartbeat', 'verify-invite', 'verify-lobby-feed', 'verify-ops-auth', 'verify-ops-online', 'verify-profanity', 'verify-sb-quiet',
  'verify-web001c', 'verify-web003a', 'verify-web005c', 'verify-web005f', 'verify-web012', 'verify-web013', 'verify-web017', 'verify-web023', 'verify-web028',
  'verify-web029', 'verify-web029b', 'verify-web030',
  'verify-web002-state', 'verify-web002b', 'verify-web004', 'verify-web005e', 'verify-web014', 'verify-web016', 'verify-web028b', 'verify-chat-week',
  // 資料庫（PGlite 測試資料庫，要先 cd server && npm ci）
  'verify-friend-affinity-db', 'verify-friend-detail-db', 'verify-heartbeat-db', 'verify-leaderboard-tabs-db', 'verify-login-week-db', 'verify-nickname-emoji-db',
  'verify-player-likes-db', 'verify-server-record-db', 'verify-team-db', 'verify-web031-db', 'verify-web030-db', 'verify-online-time-db', 'verify-cups-db',
];

// 要跑比較久的檢查（毫秒）：第一人稱破圖檢查本機約 2 分鐘，GitHub 機器慢一倍以上（12-17 4 分鐘上限曾不夠）
const SLOW = { 'verify-fp-clip': 420000 };
const summary = process.env.GITHUB_STEP_SUMMARY, rows = [];
let bad = 0; const t0 = Date.now();
for (const name of LIST) {
  const f = ['.cjs', '.mjs'].map((e) => path.join(root, 'tests', name + e)).find(fs.existsSync);
  if (!f) { bad++; console.log(`FAIL  ${name}：檔案不見了`); rows.push([name, '檔案不見了', 0]); continue; }
  const t = Date.now(), r = spawnSync(process.execPath, [f], { cwd: root, encoding: 'utf8', timeout: SLOW[name] || 240000, maxBuffer: 64e6 });
  const sec = (Date.now() - t) / 1000, ok = r.status === 0;
  rows.push([name, ok ? '通過' : r.signal ? `超過 ${(SLOW[name] || 240000) / 60000} 分鐘` : '失敗', sec]);
  if (ok) { console.log(`PASS  ${name} (${sec.toFixed(1)}s)`); continue; }
  bad++;
  const out = ((r.stdout || '') + '\n' + (r.stderr || '')).split('\n').filter((l) => l.trim() && !/^\s+at /.test(l));
  console.log(`::group::FAIL  ${name} (${sec.toFixed(1)}s)`); console.log(out.slice(-25).join('\n')); console.log('::endgroup::');
  // 12-17 晚：錯誤標示多帶幾行（Node 的「哪一句判斷」在錯誤第二行以後；GitHub 不登入只看得到這個標示）
  const ei = Math.max(0, out.findIndex((l) => /FAIL|Error|錯誤/.test(l))), eTxt = out.slice(ei, ei + 8).map((l) => l.trim()).filter(Boolean).join('\n').slice(0, 900) || out.at(-1) || '';
  console.log(`::error title=${name}::${eTxt.replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
}
const total = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`\n${LIST.length} 個檢查：${LIST.length - bad} 通過、${bad} 失敗，共 ${total} 秒`);
if (summary) {
  const fails = rows.filter((r) => r[1] !== '通過');
  fs.appendFileSync(summary, `## ${bad ? '有 ' + bad + ' 個檢查失敗' : '全部通過'}（${LIST.length} 個，${total} 秒）\n\n` +
    (fails.length ? '| 檢查 | 結果 |\n|---|---|\n' + fails.map((r) => `| ${r[0]} | ${r[1]} |`).join('\n') + '\n\n' : '') +
    '<details><summary>每個檢查花的時間</summary>\n\n| 檢查 | 結果 | 秒 |\n|---|---|---|\n' + rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2].toFixed(1)} |`).join('\n') + '\n\n</details>\n');
}
process.exit(bad ? 1 : 0);
