const assert = require('node:assert/strict'), fs = require('node:fs');
const h = fs.readFileSync('index.html','utf8'), js = fs.readFileSync('js/lobby-ranked.js','utf8'), css = fs.readFileSync('css/lobby-ranked.css','utf8');
for (const tab of ['home','custom']) assert(h.includes(`data-page="${tab}"`));
assert(h.includes('id="tab-team"') && !h.includes('data-page="rank"') && !h.includes('tab-locker'));   /* 2026-11-19 使用者：上方只留大廳、自訂房間、練習、球隊 */
const custom=h.split('<section id="custom-page"')[1].split('</section>')[0];
for(const id of ['create','quick','filter','refresh','rooms','rooms-prev','rooms-next']) assert(custom.includes(`id="${id}"`),id);
assert(!h.includes('id="character-info"'));
for(const api of ['window.PlayOneLobby','setParty(','setMyRating(','setMatchState(','onStartMatch']) assert(js.includes(api),api);
assert(js.includes("matchMedia('(pointer: coarse), (max-width: 819px)')"));
// 12-17 修檢查：手機舊大廳（或手機新大廳 6v6）只畫自己，改成 slim() 判斷（提交 77b6806「手機 2v2 要畫隊友；6v6 不要畫」）
assert(js.includes("const slim = () => mobile.matches && (!document.documentElement.classList.contains('po-hud-m') || mode === '6v6');"));
assert(js.includes('setParty(slim() ? party.slice(0, 1) : party)'));
assert(css.includes('.avatar-card'));
assert(!js.includes('match-ai') && !h.includes('match-ai'), '不該再有「直接用 AI 開打」（12-24 使用者拿掉：時間到伺服器會自己補電腦）');
console.log('WEB-027 結構檢查通過；互動與手機畫面由 capture-web027.cjs 驗證。');

// WEB-027B：入口唯一、預設收合與收合切換。
assert.equal((h.match(/id="practice"/g) || []).length, 1);
assert(h.split('</header>')[0].includes('id="practice"'));
const footer = h.split('<footer')[1].split('</footer>')[0];
assert(!footer.includes('id="practice"') && footer.includes('id="rank-open"'));   /* 2026-11-19 使用者：排行榜放回底下 */
assert(h.includes('chat panel is-collapsed'));
assert(h.includes('aria-expanded="false" aria-controls="messages chat"'));
assert(css.includes('.messages > :not(:last-child)'));
assert(css.includes('width:max-content'));
assert(js.includes("' is-self'"));
const lobby = fs.readFileSync('js/lobby.js', 'utf8');
let handler, collapsed = true;
const toggle = { setAttribute(k,v) { this[k] = v; }, addEventListener(k,fn) { handler = fn; } };
const messages = { scrollHeight: 123 };
require('node:vm').runInNewContext(lobby.slice(lobby.indexOf("$('chat-toggle').addEventListener")), {
 $: id => id === 'chat-toggle' ? toggle : messages,
 document: { querySelector: () => ({ classList: { toggle: () => collapsed = !collapsed } }) }
});
handler(); assert.equal(toggle['aria-expanded'], 'true'); assert.equal(toggle.textContent, '收合');
assert.equal(messages.scrollTop, 123);
handler(); assert.equal(toggle['aria-expanded'], 'false'); assert.equal(toggle.textContent, '展開');
// 2026-11-30 使用者：大家要真的站在同一座球場上（同一台鏡頭、實際公尺），不是各自縮小貼上去；背景照片是不能走動的球場正面
const court = fs.readFileSync('js/lobby-court.js', 'utf8'), panel = fs.readFileSync('js/character-panel.js', 'utf8');
assert(js.includes("get('lobbygym') === '1'"), '預設是不能走動的等待畫面');
assert(css.includes('lobby-net.jpg') && css.includes('center 85%') && fs.existsSync('assets/img/lobby-net.jpg'), '背景照片');
// 12-17 修檢查：電腦版介面鎖 16:9、3D 球館鋪滿整個螢幕，畫布往外伸多出的 mx／my 要扣回去（提交 062e7c2），仍是同一台鏡頭照背景裁切
assert(court.includes('camera.setViewOffset(v.pw, v.ph, v.x - mx, v.y - my, W, H)') && !panel.includes('setScissor'), '全部的人用同一台鏡頭、照背景照片的裁切畫');
import('../js/lobby-spots.js').then(({ SHOT, SPOTS, SIT_TYPES, project, spotLayout, assignStances }) => {
  assert(css.includes(`center ${SHOT.posY * 100}%`), '照片裁切位置要跟鏡頭設定一樣');
  // 跟 three.js 的鏡頭算出來的位置一樣（腳才會踩在照片的地板上）
  for (const [W, H] of [[954, 480], [1192, 600], [660, 324], [700, 700]]) {
    const net = project(0, 2.43, 0, W, H); assert(Math.abs(net.x - W / 2) < 1e-6, '球網中間在畫面正中間');
    for (const mode of ['2v2', '6v6']) {
      const at = spotLayout(mode, W, H, { right: 190 }); assert.equal(at.length, SPOTS[mode].length);
      for (const q of at) assert(q.footY <= H && q.headY > 0 && q.px > 0 && q.px < W - 190 && Math.abs(q.z) <= 4.5 && q.x < 0 && q.x > -9, `${mode} ${W}x${H} 整個人在畫面裡、在自己的半場`);
      if (mode === '6v6') for (const q of at.slice(1)) assert(q.x > at[0].x && q.height < at[0].height && q.footY < at[0].footY, '自己最前面，後面的人因為透視比較小');
    }
    const phone = spotLayout('6v6', W, H, { count: 1, center: true, left: 170, right: 190, bottom: 18 })[0];
    assert(Math.abs(phone.px - (170 + W - 190) / 2) < 2 && phone.footY <= H - 18, '手機：自己站在左右兩邊卡片的中間');
  }
  // 等待姿勢：抽過就不變、離開就忘掉、搭肩一定成對而且站在一起、沒有搭肩對象就拿球
  const rnd = (list) => { let k = 0; return () => list[k++ % list.length]; };
  const memory = new Map(), ids = ['self', 'a', 'b', 'c', 'd', 'e'];
  const first = assignStances(ids, memory, '6v6', rnd([0.95, 0.1, 0.45, 0.75, 0.62, 0.32])), again = assignStances(ids, memory, '6v6', () => 0);
  assert.deepEqual(first, again);
  assert.deepEqual(first.map(x => x.type), ['stand', 'arm', 'hug', 'arm', 'wide', 'cross']); assert.equal(first[1].mate, 3); assert.equal(first[3].mate, 1);
  const pair = spotLayout('6v6', 1192, 600, { right: 190, stances: first }); assert(Math.abs(pair[1].x - pair[3].x) < 1e-9 && Math.abs(Math.abs(pair[1].z - pair[3].z) - 0.56) < 1e-9);
  assert(pair[2].headY > spotLayout('6v6', 1192, 600, { right: 190 })[2].headY, '坐著的人名牌比較低');
  assert.deepEqual(assignStances(['self', 'a'], new Map(), '2v2', rnd([0.1, 0.95])).map(x => x.mate), [1, 0]);   // 自己也會搭肩
  assert.equal(assignStances(['self'], new Map(), '2v2', () => 0.1)[0].type, 'ball');
  const self = spotLayout('2v2', 1192, 600, { right: 190, stances: [{ type: 'arm', mate: 1 }, { type: 'arm', mate: 0 }] }), alone = spotLayout('2v2', 1192, 600, { right: 190 });
  assert(Math.abs(self[0].px - alone[0].px) < 1e-9, '跟自己搭肩：自己的位置不動');
  assignStances(['self'], memory, '6v6'); assert.deepEqual([...memory.keys()], ['self']);
  for (let n = 0; n < 500; n++) for (const x of assignStances(ids, new Map(), '6v6')) assert(['stand', 'ball', 'arm', ...SIT_TYPES].includes(x.type) && (x.type !== 'arm' || x.mate != null));
  for (const t of SIT_TYPES) assert(court.includes(`type === '${t}'`), t);
  console.log('大廳站位、鏡頭、等待姿勢檢查通過。');
}).catch(e => { console.error(e); process.exit(1); });
// 電腦隊友：配對滿 10 秒每秒進場一個、標明是電腦，不能被當成真人請出隊伍
// 12-17 修檢查：配對改成等 60 秒（6v6 四個真人以上 90 秒）才補 AI，電腦隊友在補 AI 前 10 秒才開始每秒進場一個（提交 e6d27f4「真的等不到才配 AI」）
// 12-22 等多久看時段（晚上 8～11 點 60 秒、其他 25 秒）：照伺服器 mm-status 的 aiAt，舊伺服器沒送才用 60／90（提交 7590c27）
assert(js.includes("const go = (Number(match.aiAt) || (mode === '6v6' && members.length >= 4 ? 90 : 60)) - 10;"));
assert(js.includes('sec >= go ? Math.min(room, sec - go + 1) : 0') && js.includes('BOT_NAMES[') && js.includes('levelLabels(') && js.includes('partyId && !m.ai'));
console.log('WEB-027B 入口、留言板切換、站位與尺寸比例檢查通過。');
// 大廳炫技（使用者 2026-11-19）：不要按鈕列、改按住 T 開輪盤；動作跟遊戲同一份（js/emote-keys.js 由遊戲程式產生）
assert(!js.includes('lobby-emotes') && !css.includes('#lobby-emotes'), '炫技按鈕列拿掉');
assert(js.includes("e.code !== 'KeyT'") && js.includes("e.code === 'KeyT'") && js.includes('P.myWheel()'), '按住 T 開輪盤、放開做動作，輪盤內容跟遊戲一樣');
assert(court.includes("from './emote-keys.js'") && !court.includes("'sway'"), '大廳用遊戲的動作，不再是簡化版跳／轉／搖');
require('node:child_process').execFileSync(process.execPath, ['tools/build-emote-keys.cjs', '--check'], { stdio: 'inherit' });
import('../js/emote-keys.js').then(m => {
  for (const k of Object.keys(m.EMO_KEYS)) for (const dir of [1, -1]) for (let t = 0; t <= m.emoKeyDuration(k) + 0.1; t += 0.05) {   // 左右都要測（往左鏡像曾當掉）
    const p = m.emoKeySample(k, t, dir).pose; for (const f of ['sh', 'el', 'hip', 'kn', 'hab', 'ankle', 'head']) assert(p[f].flat().every(Number.isFinite), `${k} ${dir} ${t} ${f}`);
    assert([p.sp, p.tw, p.lean].every(Number.isFinite), `${k} ${dir} ${t}`);
  }
  console.log('大廳炫技：T 輪盤、遊戲動作、左右鏡像檢查通過。');
}).catch(e => { console.error(e); process.exit(1); });
