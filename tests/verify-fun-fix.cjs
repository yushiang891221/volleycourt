'use strict';
// 12-25 娛樂模式健檢修的兩件（不開瀏覽器）
//   1. 道具模式：原房主斷線、換下一位當房主之後，新房主送的「電腦踩到香蕉／水球／縮小／鞋子」台北要收；斷線又回來的舊房主搶不回去；沒當房主的人送的不收
//   2. 黑布、煙牆：「球被擋住也淡淡畫出來」不能隔著布和煙畫；自己這邊、一般模式、煙散了照樣畫
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
(async () => {
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const open = (fun) => { const h = new MatchHost(() => {}); h.owner = 'p1'; h.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], rules: { fun } }); clearInterval(h.timer); h.itStat = null;   /* 不寫道具統計檔 */ return h; };
  const state = (h, id, term, order = [id]) => h.receive('room-settings', { e: 'state', order, term, flow: { phase: 'playing' } }, id);
  const h = open('items');
  try {
    const ais = [...h.g.VM.ai.keys()], A = h.g.VM.ai.get(ais[0]), B = h.g.VM.ai.get(ais[1]), send = (d, id) => h.receive('fun-item', d, id); assert(A && B, '場上要有兩個電腦');
    const quiet = (all, set = all) => { h.ownerAt -= all; h.ownerStAt -= set; };   // 假裝原房主多久沒送東西、多久沒送房間設定
    state(h, 'p1', 2, ['p1', 'p2']); assert.equal(h.ownerTerm, 2, '開賽前就換過房主：照他自己說的次數記'); send({ k: 'slip', by: ais[0] }, 'p2'); assert(!(A.down > 0), '不是房主送的不收');
    state(h, 'p2', 999999); send({ k: 'slip', by: ais[0] }, 'p2'); assert.equal(h.owner, 'p1', '房主還在：亂送很大的次數搶不走'); assert(!(A.down > 0));
    h.ownerNext = null; quiet(3000); state(h, 'p2', 2); assert.equal(h.owner, 'p1', '次數沒變：不能自己說是房主'); state(h, 'p2', 3, ['p1', 'p2']); assert.equal(h.owner, 'p1', '名單第一個不是他：不算');
    h.receive('st', { x: 0, z: 0, y: 0, yaw: 0, p: 0 }, 'p1'); state(h, 'p2', 3); assert.equal(h.owner, 'p1', '原房主剛斷：先記著'); quiet(2000);
    send({ k: 'slip', by: ais[0] }, 'p2'); assert.equal(h.owner, 'p2', '原房主沒聲音了，換 p2'); assert(A.down > 0, '新房主說電腦踩到香蕉：要滑倒');
    send({ k: 'small', by: ais[1] }, 'p2'); assert(B.smallT > h.g.VM.t, '縮小有效'); send({ k: 'dash', by: ais[1] }, 'p2'); assert(B.dashT > h.g.VM.t, '衝刺鞋有效'); send({ k: 'pan', by: ais[1] }, 'p2'); assert(B.panT > h.g.VM.t, '平底鍋有效');
    state(h, 'p1', 0); assert.equal(h.owner, 'p2', '舊房主回來還以為自己是房主：搶不回去'); send({ k: 'pan', by: ais[1], off: 1 }, 'p1'); assert(B.panT > 0, '舊房主送的不收');
    for (const term of [NaN, -1, 1.5, '9', 1e9, undefined]) state(h, 'p1', term); h.receive('room-settings', null, 'p1'); h.receive('room-settings', { e: 'state', order: 'p1', term: 9 }, 'p1'); assert.equal(h.owner, 'p2', '怪資料不算');
    quiet(3000); state(h, 'p1', 4); assert.equal(h.owner, 'p1', 'p2 也走了，又換回 p1');
    quiet(0, 13000); state(h, 'p3', 4); assert.equal(h.owner, 'p3', '兩個人同時接手：退掉的那個不再送設定，換成還在送的（沒下場的人也可以）');
  } finally { h.stop(); }
  const n = open('none'); try { state(n, 'p2', 5); assert.equal(n.owner, 'p1', '一般模式不動'); } finally { n.stop(); }

  const src = read('src/gym/game/07-z-fun-mode.js'), a = src.indexOf('function funVeil(p)'), cut = src.slice(a); assert(a > 0);
  const at = (x) => ({ position: { x, y: 2, z: 0 } }), mk = () => ({ userData: { xray: { visible: true } } });
  const c = vm.createContext({ Math, VM: { c: {} }, FUN: { mode: 'none' }, IT2: { smoke: null }, camera: at(5), toLocalOf: (_, x, z) => [x, z], balls: [], TRAIL: { list: [] }, vbTrailStep() { for (const b of c.balls) b.m.userData.xrayBall.visible = true; }, rpTrail() {}, RP: { trails: new Map() }, vbDirect: () => true, DARK: { k: 0.017 } });
  vm.runInContext(cut, c);
  const look = (mode, x, smoke = null, cam = 5) => { const m = { ...at(x), userData: { xrayBall: { visible: true } } }, b = { m }, T = { b, glow: mk(), core: mk(), halo: mk() }; Object.assign(c, { balls: [b], camera: at(cam) }); c.FUN.mode = mode; c.IT2.smoke = smoke; c.TRAIL.list = [T]; c.vbTrailStep(0.016); return [m.userData.xrayBall.visible, T.halo.userData.xray.visible, T.glow.userData.xray.visible, T.core.userData.xray.visible].map(Number).join(''); };
  assert.equal(look('none', -3), '1111', '一般模式照樣透過網子看得到'); assert.equal(look('dark', -3), '1111', '關燈照樣');
  assert.equal(look('cloth', -3), '0000', '黑布：對面的球、光圈、光帶都不透'); assert.equal(look('cloth', 3), '1100', '黑布：自己這邊的球照樣'); assert.equal(look('cloth', 3, null, -5), '0000', '站在另一邊也一樣');
  assert.equal(look('items', -3), '1111', '道具模式沒有煙'); assert.equal(look('items', -3, { broke: 0, lx: 0.9 }), '0000', '煙牆：後面的球不透'); assert.equal(look('items', 3, { broke: 0, lx: 0.9 }), '1100', '煙牆：這一側的球照樣'); assert.equal(look('items', -3, { broke: 123, lx: 0.9 }), '1111', '煙被衝散就恢復');
  assert(read('src/gym/game/07-z-fun-items2.js').includes('broke: 0, lx: cx }'), '煙牆要記自己在哪'); assert(read('gym.html').includes('function funVeilStep()'), 'gym.html 要重新 build');
  console.log('PASS 娛樂模式：換房主後電腦的道具有效、黑布和煙牆不會被看穿');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
