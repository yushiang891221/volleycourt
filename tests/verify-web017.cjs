require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
// 12-10：聊天改成大廳／房間／球隊三個頻道（js/room-chat.js），這段跟著改測新的行為
class Element {
  constructor(tag = 'div') {
    this.tag = tag; this.children = []; this.value = ''; this.hidden = false; this.style = {}; this.dataset = {}; this.className = ''; this.textContent = ''; this.attrs = {};
    this.classes = new Set(); this.listeners = {};
    this.classList = { add: k => this.classes.add(k), remove: k => this.classes.delete(k), contains: k => this.classes.has(k) };
  }
  set innerHTML(_) { throw Error('Chat must use textContent'); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  get lastChild() { return this.children.at(-1); }
  get firstElementChild() { return this.children[0]; }
  contains(el) { for (let e = el; e; e = e.parent) if (e === this) return true; return false; }
  closest() { return null; }
  focus() { this.focused = true; } blur() { this.focused = false; }
  get text() { return this.children.length ? this.children.map(c => c.text).join('') : this.textContent; }
}
let now = 0, online = true, inMatch = false, held = 0, released = 0, gameKeys = 0, lobbyHook = null;
const events = {}, intervals = [], sent = [], bubbles = [], lobbySent = [], notices = [], mount = new Element();
const context = {
  window: {}, document: { hidden: false, body: null, createElement: tag => new Element(tag), createTextNode: t => Object.assign(new Element('#text'), { textContent: t }) },
  performance: { now: () => now }, matchMedia: () => ({ matches: false }), Date,
  setTimeout: () => 0, setInterval: fn => { intervals.push(fn); return intervals.length; }, clearInterval() {},
  addEventListener: (name, fn, capture) => { assert.equal(capture, true); events[name] = fn; }
};
context.window.VBLobby = { id: 'me-lobby' };
context.window.VBGameLobby = { chat: { on: fn => { lobbyHook = fn; fn({ k: 'history', list: [{ id: 'x', name: '阿翔', text: '舊訊息' }] }); }, send: t => { lobbySent.push(t); return true; } } };
vm.runInNewContext(read('js/room-chat.js'), context);
const chat = context.window.RoomChat;
chat.configure({ enabled: () => true, online: () => online, available: () => true, inMatch: () => inMatch, mount: () => mount,
  identity: () => ({ id: 'me', n: '自己' }), publish: d => sent.push(d), team: async () => null,
  hold: () => held++, release: () => released++, bubble: (...args) => bubbles.push(args), notice: t => notices.push(t) });
const tick = () => intervals.forEach(fn => fn());
function key(key, options = {}, type = 'keydown') {
  let stopped = false;
  events[type]({ key, code: key, target: input, preventDefault() {}, stopImmediatePropagation() { stopped = true; }, ...options });
  if (!stopped) gameKeys++;
}
const panel = mount.children[0], tabs = panel.children[0], log = panel.children[1], input = panel.children[2].children[0];
assert.equal(panel.hidden, true);   // 平常完全不顯示
key('Enter', { target: null }); assert.equal(chat.isOpen, true); assert.equal(held, 1); assert.equal(panel.hidden, false);
assert.equal(input.focused, true); assert.equal(panel.dataset.ch, 'lobby');
assert.equal(log.children[0].text, '阿翔舊訊息');   // 剛連上的大廳舊訊息看得到，不算未讀
for (const k of ['w',' ','t','p','g','ArrowUp','Control','1','[']) key(k);
assert.equal(gameKeys, 0);
input.value = '中文'; key('Enter', { isComposing: true }); assert.equal(chat.isOpen, true); assert.equal(lobbySent.length, 0);
key('Escape'); assert.equal(chat.isOpen, false); assert.equal(panel.hidden, true); assert.equal(lobbySent.length, 0);
key('Enter', { target: null }); input.value = ' 大家好 '; key('Enter'); assert.deepEqual(lobbySent, ['大家好']); assert.equal(chat.isOpen, false);
// Tab 換到房間頻道（球隊沒加入 → 沒有球隊分頁）
now = 2000; key('Enter', { target: null }); key('Tab'); assert.equal(panel.dataset.ch, 'room');
assert.deepEqual(tabs.children.map(b => b.dataset.ch).filter(Boolean), ['lobby', 'room']);
input.value = ' \u0000' + '🏐'.repeat(65) + ' '; key('Enter');
assert.equal([...sent[0].t].length, 60); assert.equal(sent[0].t, '🏐'.repeat(60));
key('Enter', { target: null, repeat: true }); assert.equal(chat.isOpen, false);
key('Enter', { target: null }); assert.equal(panel.dataset.ch, 'room'); assert.equal(log.children.at(-1).classes.has('self') || log.children.at(-1).className.includes('self'), true);
input.value = 'too soon'; now = 2999; key('Enter'); assert.equal(sent.length, 1);
key('Enter', { target: null }); input.value = 'ok'; now = 3000; key('Enter'); assert.equal(sent.length, 2);
chat.receive({ id: 'me', n: '<img>', t: '<script>alert(1)</script>' }, 'peer');
assert.equal(bubbles.at(-1)[0], 'peer');
key('Enter', { target: null }); assert.equal(log.children.at(-1).text, '<img><script>alert(1)</script>'); key('Escape');
chat.receive({ n: 'peer', t: '字'.repeat(80) }, 'peer');
assert.equal([...bubbles.at(-1)[1]].length, 60);
// 沒在看的頻道算未讀：大廳來一則 → 分頁上有數字
lobbyHook({ k: 'chat', chat: { id: 'y', name: '小白菜', text: '有人要打嗎' } });
key('Enter', { target: null }); const lobbyTab = tabs.children.find(b => b.dataset.ch === 'lobby');
assert.equal(lobbyTab.children.at(-1).textContent, '1'); key('Escape');
// 比賽中：Enter 打不開；打開時比賽開始 → 自動收起
inMatch = true; key('Enter', { target: null }); assert.equal(chat.isOpen, false);
inMatch = false; key('Enter', { target: null }); assert.equal(chat.isOpen, true); inMatch = true; tick(); assert.equal(chat.isOpen, false); inMatch = false;
assert.ok(released > 0);
// 離開房間：房間分頁消失、房間訊息清掉
online = false; chat.reset(); key('Enter', { target: null }); assert.deepEqual(tabs.children.map(b => b.dataset.ch).filter(Boolean), ['lobby']); key('Escape');
function settings(raw) {
  const c = { window: {}, matchMedia: () => ({ matches: false }), innerWidth: 1600,
    localStorage: { getItem: k => k === 'vb.settings' ? JSON.stringify(raw) : null, setItem() {} },
    dispatchEvent() {}, CustomEvent: class {} };
  vm.runInNewContext(read('js/settings.js'), c); return c.window.VBSettings;
}
const defaults = settings(null).defaults().keys;
assert.equal(defaults.start, 'KeyG');
assert.equal(new Set(Object.values(defaults).filter(Boolean)).size, Object.values(defaults).filter(Boolean).length);
for (const keys of [{ ...defaults, start: 'Enter' }, { ...defaults, start: 'Enter', w: 'KeyG' }, { start: 'Enter' }]) {
  const migrated = settings({ keys }).values.keys;
  assert.equal(migrated.start, 'KeyG'); assert.ok(!Object.values(migrated).includes('Enter'));
  assert.equal(new Set(Object.values(migrated).filter(Boolean)).size, Object.values(migrated).filter(Boolean).length);
}
assert.equal(settings(null).bind('start', 'Enter'), false);
assert.equal(settings({ keys: { ...defaults, start: 'KeyZ' } }).values.keys.start, 'KeyZ');
assert.equal(settings({ keys: { ...defaults, start: 'KeyZ', w: 'Enter' } }).values.keys.start, 'KeyZ');
const gym = read('gym.html');
assert.ok(gym.indexOf('js/room-chat.js') < gym.indexOf('js/settings.js'));
assert.match(gym, /if \(t === 'chat'\) \{ RoomChat.receive\(d, from\)/);
assert.match(gym, /NET.tx.publish\('chat', data\)/);
assert.match(gym, /walk.keys.clear\(\); fly.keys.clear\(\); walk.target = null/);
assert.match(gym, /bubble.label.element.textContent = text/);
assert.match(gym, /chatBubbles.delete\(id\); \}, 4000\)/);
assert.doesNotMatch(read('js/room-chat.js'), /innerHTML/);
assert.match(read('js/settings.js'), /聊天（房間中，固定按鍵）/);
console.log('WEB-017 PASS — channels, keyboard, IME, sanitization, limits, unread, in-match hiding, migration and integration');
