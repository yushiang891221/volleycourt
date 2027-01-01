// 27-01-01 比賽地圖上藏著的道具：畫每張畫面時不重算位置（隔 30 張一次）；看得到的、剛打開的、直接叫的都要跟以前一樣準
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/02-render-setup.js'), 'utf8').replace(/\r\n/g, '\n');
const i = src.indexOf('{\n  let draw = false; const su = scene.updateMatrixWorld;'), j = src.indexOf('\n}\n', i); assert(i > 0 && j > i, '找不到那一段');
// 位置只用一個數字代替；步驟照 three.js 的 updateMatrixWorld
class Obj { constructor(x = 0) { Object.assign(this, { x, children: [], parent: null, visible: true, matrixAutoUpdate: true, matrixWorldAutoUpdate: true, matrixWorldNeedsUpdate: false, n: 0 }); const o = this; this.matrix = { v: 0 }; this.matrixWorld = { v: 0, multiplyMatrices(a, b) { this.v = a.v + b.v; } }; }
  add(...a) { for (const c of a) { c.parent = this; this.children.push(c); } return this; }
  updateMatrix() { this.matrix.v = this.x; this.matrixWorldNeedsUpdate = true; }
  updateMatrixWorld(f) { this.n++; if (this.matrixAutoUpdate) this.updateMatrix(); if (this.matrixWorldNeedsUpdate || f) { this.matrixWorld.v = (this.parent ? this.parent.matrixWorld.v : 0) + this.matrix.v; this.matrixWorldNeedsUpdate = false; f = true; } for (const c of this.children) if (c.matrixWorldAutoUpdate || f) c.updateMatrixWorld(f); } }
const scene = new Obj(), buildingGroup = new Obj(), zonesGroup = new Obj(), itemsGroup = new Obj(); scene.add(buildingGroup, zonesGroup, itemsGroup); for (const o of [scene, buildingGroup, zonesGroup, itemsGroup]) o.matrixAutoUpdate = false;
new Function('scene', 'buildingGroup', 'zonesGroup', 'itemsGroup', src.slice(i, j + 2))(scene, buildingGroup, zonesGroup, itemsGroup);
const show = new Obj(3).add(new Obj(1)), hide = new Obj(5).add(new Obj(2)), froze = new Obj(9); hide.visible = false; froze.matrixWorldAutoUpdate = false; itemsGroup.add(show, hide, froze);
scene.updateMatrixWorld(); show.n = hide.n = froze.n = 0; for (let k = 0; k < 300; k++) { show.x = k; scene.updateMatrixWorld(); assert.equal(show.children[0].matrixWorld.v, k + 1, '看得到的每張都要準'); }
assert.equal(show.n, 300); assert(hide.n >= 9 && hide.n <= 11, '藏著的 300 張算了 ' + hide.n + ' 次'); assert.equal(froze.n, 0, '本來就不用算的照舊不算');
hide.x = 40; hide.visible = true; scene.updateMatrixWorld(); assert.equal(hide.children[0].matrixWorld.v, 42, '一打開，那一張就要準');
hide.visible = false; hide.x = 70; itemsGroup.updateMatrixWorld(); assert.equal(hide.children[0].matrixWorld.v, 72, '直接叫：藏著也要算');
scene.updateMatrixWorld(true); show.x = 8; itemsGroup.x = 100; itemsGroup.updateMatrix(); scene.updateMatrixWorld(); assert.equal(show.children[0].matrixWorld.v, 109, '整組搬動，裡面要跟著');
console.log('PASS 藏著的道具不每張重算；看得到的、剛打開的、直接叫的都準');
