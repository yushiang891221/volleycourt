// 27-01-01 比賽地圖上藏著的道具：畫每張畫面時不重算位置（隔 30 張一次）；看得到的、剛打開的、直接叫的都要跟以前一樣準
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/02-render-setup.js'), 'utf8').replace(/\r\n/g, '\n');
const i = src.indexOf('let sceneDraw = false;'), j = src.indexOf('\n}\n', i); assert(i > 0 && j > i, '找不到那一段');
// 位置只用一個數字代替；步驟照 three.js 的 updateMatrixWorld
class Obj { constructor(x = 0) { Object.assign(this, { x, children: [], parent: null, visible: true, matrixAutoUpdate: true, matrixWorldAutoUpdate: true, matrixWorldNeedsUpdate: false, n: 0 }); const o = this; this.matrix = { v: 0 }; this.matrixWorld = { v: 0, multiplyMatrices(a, b) { this.v = a.v + b.v; } }; }
  add(...a) { for (const c of a) { c.parent = this; this.children.push(c); } return this; }
  updateMatrix() { this.matrix.v = this.x; this.matrixWorldNeedsUpdate = true; }
  updateWorldMatrix(up, down) { assert(!up && !down); if (this.matrixAutoUpdate) this.updateMatrix(); this.matrixWorld.v = this.parent.matrixWorld.v + this.matrix.v; }
  updateMatrixWorld(f) { this.n++; if (this.matrixAutoUpdate) this.updateMatrix(); if (this.matrixWorldNeedsUpdate || f) { this.matrixWorld.v = (this.parent ? this.parent.matrixWorld.v : 0) + this.matrix.v; this.matrixWorldNeedsUpdate = false; f = true; } for (const c of this.children) if (c.matrixWorldAutoUpdate || f) c.updateMatrixWorld(f); } }
const hsrc = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/06-interact.js'), 'utf8').replace(/\r\n/g, '\n'), hi = hsrc.indexOf('let camCarry = false;'), hj = hsrc.indexOf('\nconst skinM', hi); assert(hi > 0 && hj > hi, '找不到雙手那一段');
const scene = new Obj(), camera = new Obj(), hands = new Obj(0.5).add(new Obj(0.25)), buildingGroup = new Obj(), zonesGroup = new Obj(), itemsGroup = new Obj(); scene.add(buildingGroup, zonesGroup, itemsGroup, camera.add(hands)); for (const o of [scene, buildingGroup, zonesGroup, itemsGroup]) o.matrixAutoUpdate = false;
new Function('scene', 'buildingGroup', 'zonesGroup', 'itemsGroup', 'camera', 'hands', src.slice(i, j + 2) + hsrc.slice(hi, hj))(scene, buildingGroup, zonesGroup, itemsGroup, camera, hands);
const show = new Obj(3).add(new Obj(1)), hide = new Obj(5).add(new Obj(2)), froze = new Obj(9); hide.visible = false; froze.matrixWorldAutoUpdate = false; itemsGroup.add(show, hide, froze);
scene.updateMatrixWorld(); show.n = hide.n = froze.n = 0; for (let k = 0; k < 300; k++) { show.x = k; scene.updateMatrixWorld(); assert.equal(show.children[0].matrixWorld.v, k + 1, '看得到的每張都要準'); }
assert.equal(show.n, 300); assert(hide.n >= 9 && hide.n <= 11, '藏著的 300 張算了 ' + hide.n + ' 次'); assert.equal(froze.n, 0, '本來就不用算的照舊不算');
hide.x = 40; hide.visible = true; scene.updateMatrixWorld(); assert.equal(hide.children[0].matrixWorld.v, 42, '一打開，那一張就要準');
hide.visible = false; hide.x = 70; itemsGroup.updateMatrixWorld(); assert.equal(hide.children[0].matrixWorld.v, 72, '直接叫：藏著也要算');
scene.updateMatrixWorld(true); show.x = 8; itemsGroup.x = 100; itemsGroup.updateMatrix(); scene.updateMatrixWorld(); assert.equal(show.children[0].matrixWorld.v, 109, '整組搬動，裡面要跟著');
// 第一人稱的雙手：鏡頭自己更新時只算整雙手，要畫的那一下零件一定是新的
const F = hands.children[0]; itemsGroup.x = 0; scene.updateMatrixWorld(); F.n = 0;
for (let k = 1; k <= 50; k++) { camera.x = k; camera.updateMatrixWorld(true); assert.equal(hands.matrixWorld.v, k + 0.5, '整雙手馬上準'); assert.equal(F.n, k - 1, '零件先不算'); camera.x = k + 7; camera.updateMatrixWorld(); hands.x = 0.5 + k; scene.updateMatrixWorld(); assert.equal(F.matrixWorld.v, k + 7 + 0.5 + k + 0.25, '畫的那一下零件要準'); hands.x = 0.5; }
camera.x = 3; camera.updateMatrixWorld(); hands.updateMatrixWorld(true); assert.equal(F.matrixWorld.v, 3.75, '直接叫雙手：零件也要準');
F.n = 0; hands.visible = false; for (let k = 0; k < 9; k++) { camera.updateMatrixWorld(true); scene.updateMatrixWorld(); } assert.equal(F.n, 0, '藏著就都不算'); camera.x = 20; hands.visible = true; scene.updateMatrixWorld(); assert.equal(F.matrixWorld.v, 20.75, '一打開，那一張就要準');
console.log('PASS 藏著的道具、鏡頭帶著的雙手不多算；看得到的、剛打開的、直接叫的都準');
