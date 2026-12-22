// 舉球評分（2026-12-02）：失誤算對人、打手出界／接飛補得分與助攻、好舉球判定、舉球位置表現、結算面板
// 直接把遊戲裡的函式抽出來跑（vmPerfTouch、vmPerfPoint、vmSetGood、vmRateMatch）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);
for (const file of ['gym.html', 'server/match/game-core.mjs']) {
  const s = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r/g, '');
  const grab = (name) => { const m = s.match(new RegExp(`^( *)function ${name}\\([\\s\\S]*?\\n\\1}`, 'm')); assert(m, `${file} 找不到 ${name}`); return m[0]; };
  const pfLine = s.match(/const mrecPf = .*;/)[0].replace('const ', 'var ');
  const match = ({ good, mate = { x: -2, z: 2.5 } } = {}) => {
    const c = {
      performance: { now: () => 1000 }, VB: { ts: 0.7 }, NETS: { men: { h: 2.43 } }, state: { net: 'men' }, NET: { peers: new Map() }, walk: {},
      VM: { team: [['S', 'H'], ['x', 'y']], ai: new Map(), c: {}, six: false, sc: [0, 0], to: 25, touch: { team: 1, n: 3, last: 'x', serve: true }, poss: [null, null], role: { H: 'OH' }, grade: null },
      MREC: { id: 'match', pf: {}, blkR: {}, last: null, save: null, cbF: [false, false], cb: [0, 0], tp: [0, 0] },
      vmMe: () => 'S', vmSide: (t) => (t ? 1 : -1), vm6Front: () => true, vmPos: (id) => (id === 'H' ? mate : { x: -1.8, z: 0 }), vmBallL: (b) => b,
    };
    c.vmTeamOf = (id) => c.VM.team.findIndex((t) => t.includes(id));
    vm.createContext(c); vm.runInContext([pfLine, s.match(/const PF_PTS = .*;/)[0], ...['vmSetGood', 'vmPerfReach', 'vmPerfPts', 'vmPerfTouch', 'vmPerfPoint', 'vmRateMatch'].map(grab)].join('\n'), c);
    if (good !== undefined) c.vmSetGood = () => good;
    // 一下觸球：先記戰績、再更新第幾下（跟 vmOnTouch → judgeTouch 的順序一樣）
    c.hit = (id, kind, grade, b) => {
      const team = c.vmTeamOf(id), T = c.VM.touch;
      c.vmPerfTouch(id, kind, b || { x: 0, z: 0 });
      if (kind === 'block') c.VM.touch = T.team === team ? { ...T, last: id, blk: true } : { team, n: 0, last: id, blk: true };
      else c.VM.touch = { team, n: T.team === team ? T.n + 1 : 1, last: id };
      if (grade) { c.VM.poss[team] = { grade }; c.VM.grade = { team, g: grade }; }
      return c;
    };
    c.pf = (id) => c.mrecPf(id);
    return c;
  };
  const attack = (g) => g.hit('H', 'bump', 'A').hit('S', 'set').hit('H', 'spike');

  // ---- 失誤算對人
  let g = match({ good: 2 }); g.hit('H', 'bump', 'A').hit('S', 'set'); g.vmPerfPoint(1, 'land');
  assert.equal(g.pf('S').e, 0, '舉得好、隊友沒打到：舉球員沒有失誤');
  g = match({ good: 1 }); g.hit('H', 'bump', 'A').hit('S', 'set'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').e, g.pf('S').sg], [0, 0], '打得到但不算好舉球：也沒有失誤');
  g = match({ good: 0 }); g.hit('H', 'bump', 'A').hit('S', 'set'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').e, g.pf('S').eh], [1, 0], '真的舉歪：照算失誤');
  g = match({ good: 2 }); g.hit('H', 'bump', 'A').hit('S', 'set'); g.vmPerfPoint(1);
  assert.equal(g.pf('S').e, 1, '持球、連擊這種犯規：球路再好也算失誤');
  g = match({ good: 0 }); g.hit('H', 'bump', 'C').hit('S', 'set'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').e, g.pf('S').sb, g.pf('H').e, g.pf('H').eb], [0, 1, 1, 1], '隊友接噴（C）、我去救沒救成：算隊友接球失誤，不算我的');
  g = match({ good: 0 }); g.hit('H', 'bump', 'B').hit('S', 'set'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').e, g.pf('S').eh, g.pf('S').et, g.pf('H').e], [1, 1, 1, 0], '隊友接到 B、我沒舉好：我的失誤，只扣一半');
  g = match({ good: 0 }); g.hit('H', 'bump', 'A').hit('S', 'set').hit('H', 'bump'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').et, g.pf('H').e], [1, 0], '舉到沒人打得到、隊友硬救沒救成：算舉球的人');
  g = match({ good: 0 }); g.hit('H', 'bump', 'A').hit('S', 'set').hit('H', 'spike'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').e, g.pf('H').ek, g.pf('H').eh], [0, 1, 1], '壞球硬扣出界：攻擊的人失誤，只扣一半');
  // 12-14「隊友失誤算到我頭上」：接到 B、C 但隊友走得到，卻沒人碰就落地＝隊友漏接
  const up = { x: -4, y: 1, z: 1, vx: 0.8, vy: 7.5, vz: 0.5 }, far = { x: -6, y: 1, z: 1, vx: -8, vy: 4, vz: 8 };
  for (const gr of ['A', 'B', 'C']) {
    g = match(); g.hit('S', 'bump', gr, up); g.vmPerfPoint(1, 'land');
    same([g.pf('S').e, g.pf('H').e, g.pf('H').em], [0, 1, 1], `接到 ${gr}、隊友來得及卻沒碰：隊友漏接`);
  }
  g = match(); g.hit('S', 'bump', 'C', far); g.vmPerfPoint(1, 'land');
  same([g.pf('S').eb, g.pf('H').e], [1, 0], '噴到隊友追不到的地方：還是接球的人失誤');
  g = match({ good: 2 }); g.hit('H', 'bump', 'A').hit('S', 'set').hit('H', 'bump', null, up); g.vmPerfPoint(1, 'land');
  same([g.pf('H').eb, g.pf('S').e], [1, 0], '第三下沒過網：碰的人失誤');
  // 攔網碰到後落地＝被打手，不是攔網的人失誤；被攔死記在攻擊的人
  g = match(); g.hit('x', 'spike').hit('S', 'block'); g.vmPerfPoint(1, 'land');
  same([g.pf('S').e, g.pf('S').bx, g.pf('x').k], [0, 1, 1], '被打手出界：攔網的人沒有失誤');
  g = match(); g.hit('x', 'spike').hit('S', 'block'); g.vmPerfPoint(0, 'land');
  same([g.pf('S').b, g.pf('x').kb, g.pf('x').e], [1, 1, 0], '攔死：攔網得分、攻擊的人記被攔');
  // 犯規算犯規的人，不算最後碰球的人
  g = match(); g.hit('S', 'bump', 'A'); g.vmPerfPoint(1, undefined, 'H');
  same([g.pf('S').e, g.pf('H').e, g.pf('H').ef], [0, 1, 1], '隊友越過中線：算隊友');
  g = match(); g.hit('S', 'bump', 'A'); g.vmPerfPoint(0, undefined, 'x');
  same([g.pf('S').k, g.pf('S').op, g.pf('x').ef], [0, 0, 1], '對手越線：我沒有白拿得分');
  g = match(); g.hit('S', 'serve'); g.vmPerfPoint(1, undefined, null);
  assert.equal(g.pf('S').e, 0, '站位犯規：不算發球的人');
  g = match(); g.vmPerfPoint(1, undefined, 'S'); same([g.pf('S').e, g.pf('S').es], [1, 1], '發球超時、拋了沒打到：發球失誤');
  // 以前沒算到的得分
  g = match(); g.hit('S', 'bump', 'A'); g.vmPerfPoint(0, 'land'); assert.equal(g.pf('S').op, 1, '接球直接過網落地得分');
  g = match(); g.hit('x', 'serve').hit('S', 'bump', 'C', far); g.vmPerfPoint(1, 'land'); same([g.pf('x').av, g.pf('x').a], [1, 0], '發球逼對手接飛');
  // 每個動作都有加分或扣分
  for (const k of ['k', 'b', 'a', 'av', 'op', 'as', 'fs', 'ra', 'rb', 'sg', 'sf', 'bt', 'sv']) assert(Object.values(g.vmPerfPts({ [k]: 2 })).reduce((x, y) => x + y, 0) > 0, `${k} 要加分`);
  for (const k of ['ek', 'es', 'eb', 'et', 'em', 'ef', 'bx', 'kb']) assert(Object.values(g.vmPerfPts({ [k]: 2 })).reduce((x, y) => x + y, 0) < 0, `${k} 要扣分`);
  for (const [grade, eb] of [['A', 0], ['B', 1], ['C', 1]]) {
    g = match(); g.hit('H', 'bump', grade); g.vmPerfPoint(1, 'land');
    assert.equal(g.pf('H').eb, eb, `接球 ${grade} 沒人去碰`);
  }
  g = match({ good: 2 }); g.hit('H', 'bump', 'C').hit('S', 'bump');
  same([g.pf('S').sn, g.pf('S').sg, g.pf('S').sf], [1, 1, 1], '下手把不到位的球舉好也算救球舉球');
  g = match({ good: 2 }); g.hit('S', 'set', 'A');
  assert.equal(g.pf('S').sn, 0, '第一下上手接球不算舉球');

  // ---- 補得分、助攻
  g = attack(match({ good: 2 })); g.vmPerfPoint(0, 'land');
  same([g.pf('H').k, g.pf('S').as], [1, 1], '直接落地只算一次');
  for (const [name, after, how] of [
    ['接飛', [['x', 'bump', 'C']], 'land'], ['打手出界', [['x', 'block']], 'land'], ['攔網碰到再接飛', [['x', 'block'], ['y', 'bump', 'C']], 'land'],
    ['兩人攔網都碰到', [['x', 'block'], ['y', 'block']], 'land'], ['接到標誌桿', [['x', 'bump', 'C']], 'cross'],
  ]) {
    g = match({ good: 2 }); g.VM.six = true; attack(g); g.MREC.last.quick = false;
    after.forEach((a) => g.hit(...a)); g.vmPerfPoint(0, how);
    same([g.pf('H').k, g.pf('H').kc, g.pf('S').as], [1, 1, 1], `${name}：得分、重砲、助攻各一`);
    same([g.pf('H').kl, g.pf('H').ks, g.pf('H').qk], [0, 0, 0]);
  }
  g = attack(match({ good: 2 })); g.MREC.last.quick = true; g.hit('x', 'bump', 'C'); g.vmPerfPoint(0, 'land');
  same([g.pf('H').k, g.pf('H').qk], [1, 0], '影子排球員要直接落地');
  for (const [name, after, how] of [
    ['對手犯規', [['x', 'bump', 'C']], undefined], ['對手接到位但沒人舉', [['x', 'bump', 'A']], 'land'], ['對手接起來後舉壞', [['x', 'bump', 'A'], ['y', 'set']], 'land'],
  ]) {
    g = attack(match({ good: 0 })); after.forEach((a) => g.hit(...a)); g.vmPerfPoint(0, how);
    assert.equal(g.pf('H').k + g.pf('S').as, 0, `${name}：不補得分`);
  }
  g = attack(match({ good: 2 })); g.hit('x', 'block'); g.vmPerfPoint(1, 'land');
  same([g.pf('H').k, g.pf('x').b], [0, 1], '被攔死：攔網得分');

  // ---- 好舉球判定（真的球路；0 隊在 x 負的那邊，T 秒後到 (x, y, z)）
  const shot = (x, y, z, T, more) => ({ x: -1.8, y: 2.3, z: 0, vx: (x + 1.8) / T, vy: (y - 2.3) / T + 4.9 * T, vz: z / T, ...more });
  const q = (b, poor = false) => g.vmSetGood(0, 'S', b, poor);
  g = match();
  assert.equal(q(shot(-1, 2.95, 3.3, 1.45)), 2, '4 號位高球');
  assert.equal(q(shot(-1, 2.95, 3.3, 1)), 2, '平球');
  assert.equal(q(shot(-3.2, 2.95, 3, 1.5)), 1, '離網 3.2 m：打得到、不算好舉球');
  assert.equal(q(shot(-3.2, 2.95, 3, 1.5), true), 2, '隊友接不到位時，離網 3.2 m 算好舉球');
  assert.equal(q(shot(-6, 2.95, 3, 1.5)), 0, '離網太遠');
  assert.equal(q(shot(-1, 2.95, 5.6, 1.3)), 0, '舉出標誌桿外');
  assert.equal(q(shot(1, 2.95, 1, 1)), 0, '舉過網');
  assert.equal(q(shot(-1, 1.2, 2.5, 0.4)), 0, '太低');
  assert.equal(q(shot(-1, 2.95, 3.3, 1.45, { setFault: 'held' })), 0, '持球');
  g = match({ mate: { x: -8.5, z: -4 } });
  assert.equal(q(shot(-1, 2.95, 4, 0.6)), 0, '隊友趕不到');
  g = match({ mate: { x: -1, z: 0.6 } }); g.NET.peers.set('H', { y: 0.6 });
  assert.equal(q(shot(-1, 3.05, 0.6, 0.3)), 2, '快攻：隊友已經跳起來');
  g = match({ mate: { x: -2.2, z: 0.4 } });
  assert.equal(q(shot(-7, 2.95, 1, 1.5)), 0, '球往上飛時經過沒跳起來的隊友：不算');
  g = match({ mate: { x: -5, z: 2 } }); g.VM.six = true; g.vm6Front = () => false;
  assert.equal(q(shot(-1, 2.95, 2, 1.4)), 0, '只有後排的人：前排的球不能打');
  assert.equal(q(shot(-3.6, 3, 2, 1.4)), 2, '後排攻擊');

  // ---- 整場評分
  const rate = (me) => {
    const r = match(); r.VM.sc = [8, 15]; r.VM.bestOf = 1; r.MREC.tp = [8, 15];
    Object.assign(r.pf('S'), { t: 22, rc: 6, sv: 4, k: 1, st: 12, ra: 3 }, me); Object.assign(r.pf('H'), { t: 20, rc: 10, eb: 2, sp: 10, k: 3, e: 5 });
    Object.assign(r.pf('x'), { t: 18, k: 5, sp: 10, rc: 8, e: 2 }); Object.assign(r.pf('y'), { t: 18, k: 4, as: 2, st: 8, sp: 8, e: 2 });
    return r.vmRateMatch().rate.S;
  };
  const old = rate({ as: 3, e: 5 }), now = rate({ as: 3, e: 1, sn: 12, sg: 10 }), bad = rate({ as: 3, e: 1, sn: 12, sg: 3 }), save = rate({ as: 3, e: 1, sn: 12, sg: 10, sf: 4 });
  assert(Number.isFinite(old.rt), '沒有新欄位的舊紀錄也算得出來');
  assert(now.rt >= old.rt + 10 && now.rt > bad.rt && save.rt > now.rt, '舉得好比較高、救爛球再加分');
  assert(now.hx[4] > bad.hx[4], '六角圖的舉球也看品質');
  // 12-22 位置表現改成每種動作照次數加權：舉 12 次（品質 70%＋助攻 30%）、接 6 次（3 次 A 到位：150×3/6＝75）
  assert.equal(now.r, Math.round((12 * (0.7 * (1000 / 12) + 0.3 * 50) + 6 * 75) / 18));
  assert(rate({ as: 3, e: 4, eh: 3 }).f > rate({ as: 3, e: 4 }).f, '救爛球的失誤少扣');
  assert([old, now, bad, save].every((r) => Number.isFinite(r.rt) && r.hx.every(Number.isFinite)));
  console.log(`PASS ${file}：舊算法 ${old.rt} → 好舉球 10/12 ${now.rt}${now.gr}、其中救 4 球 ${save.rt}${save.gr}、好舉球只有 3/12 ${bad.rt}${bad.gr}`);
}

// ---- 結算面板：有舉球才顯示；舊伺服器沒有這些數字也不會壞
// 12-17 修檢查：結算面板後來讀 window（點讚 869801a、分享成績圖 6678433、好友默契 bd5e6ee 用 window.__mrFriends 給測試塞假好友），沙盒補空的 window＋空好友名單
const el = { innerHTML: '', querySelector: () => ({}) }, ui = { document: { getElementById: () => el }, console, window: { __mrFriends: [] } };
vm.createContext(ui); vm.runInContext(fs.readFileSync(path.join(root, 'js/match-result.js'), 'utf8').replaceAll('export function', 'function'), ui);
const my = { rt: 60, gr: 'B', c: 50, f: 50, p: 50, r: 50, w: 50, m: 'st', hx: [0, 0, 0, 0, 80, 0] };
const st = { k: 0, b: 0, a: 0, as: 3, rc: 0, fs: 0, t: 12, e: 0, st: 12, sp: 0, bt: 0, sv: 0, es: 0, eb: 0 };
const show = (x) => { ui.showMatchResult({ won: false, final: '8：15', my, st: { ...st, ...x }, rate: { S: my }, teams: [['S'], []], myTeam: 0, me: 'S', nameOf: String, teamLabel: String }); return el.innerHTML; };
const html = show({ sn: 12, sg: 9, sf: 3 });
assert(html.includes('<b>9／12</b><small>好舉球</small>') && html.includes('<b>3</b><small>救球舉球'));
const oldHtml = show({});
assert(!oldHtml.includes('好舉球</small>') && !oldHtml.includes('undefined'));
// 12-14：點隊友、對手的名字看他的五項分數和數據；別人送來的數據只收數字
{
  const part = {}, box = { scrollTo() {} }, panel = { innerHTML: '', querySelector: (q) => q === '.mr-box' ? box : (part[q] ||= { style: {} }), querySelectorAll: () => [] };
  ui.document.getElementById = () => panel;
  const mate = { ...my, rt: 67, gr: 'B', c: 41, f: 83 }, click = (i) => panel.onclick({ target: { closest: (q) => (q.includes('[data-who]') ? { dataset: i == null ? {} : { who: String(i) } } : null) } });   // 12-17 修檢查：點擊後來先找點讚鈕（869801a）、＋好友鈕（6a11c3c），假的 closest 只對名字列回東西
  const open = (perf) => ui.showMatchResult({ won: true, final: '15：8', my, isMvp: false, st, rate: { S: my, H: mate }, perf, mvp: null, teams: [['S', 'H'], []], myTeam: 0, me: 'S', nameOf: (id) => `<${id}>`, teamLabel: String });
  open({ H: { ...st, k: 7, e: '<img src=x>' } }); click(0);
  assert(part['.mr-head'].innerHTML.includes('<b>67</b>') && part['.mr-head'].innerHTML.includes('&lt;H&gt;'), '抬頭換成隊友的名字和分數');
  assert(part['.mr-body'].innerHTML.includes('這項 41 分') && part['.mr-body'].innerHTML.includes('<b>7</b><small>攻擊得分') && !part['.mr-body'].innerHTML.includes('<img'));
  assert.equal(part['[data-reward]'].style.visibility, 'hidden', '看別人時不顯示自己的經驗');
  click(null); assert(part['.mr-head'].innerHTML.includes('<b>60</b>') && part['[data-reward]'].style.visibility === '', '看我的：回到自己');
  open(undefined); click(0); assert(part['.mr-body'].innerHTML.includes('這項 41 分') && !part['.mr-body'].innerHTML.includes('undefined'), '沒有數據的舊版：只顯示五項分數');
}
console.log('PASS 結算面板');
