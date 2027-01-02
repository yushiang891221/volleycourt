// 訪客看到的大廳（js/guest-lobby.js）：每顆按鈕的功能代號都登記過、該鎖的有鎖、兩種大廳都有載、訪客不連大廳也不讀帳號資料、沒有 emoji
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const guest = read('js/guest.js'), gl = read('js/guest-lobby.js'), nw = read('js/lobby-new.js'), pick = read('js/lobby-pick.js'), lobby = read('js/lobby.js'), css = read('css/guest-lobby.css');
const keys = (name) => { const m = guest.match(new RegExp(`${name} = \\{([\\s\\S]*?)\\n\\};`)); assert(m, `js/guest.js 找不到 ${name}`); return [...m[1].matchAll(/(\w+): '/g)].map((x) => x[1]); };
const open = keys('GUEST_OPEN'), locked = keys('GUEST_LOCKED'), known = new Set([...open, ...locked]);

const map = [...gl.slice(gl.indexOf('const MAP'), gl.indexOf('const ALL')).matchAll(/', (?:isNew \? '(\w+)' : )?'(\w+)'\]/g)].flatMap((m) => [m[1], m[2]].filter(Boolean));
const used = [...nw.matchAll(/dataset\.g = '(\w+)'/g)].map((m) => m[1]);
for (const re of [/\[\['rank', '(\w+)'\], \['four', '(ranked)'\], \['room', '(\w+)'\], \['cup', '(\w+)'\]\]/, /'equip-open', -6, '(\w+)'\], \[openTeam, '球隊', 'team-open', 5, '(\w+)'\], \[openRank, '排行', '', 4, '(\w+)'\]/, /dataset\.g = \{ task: '(\w+)', shop: '(\w+)', mail: '(\w+)', fr: '(\w+)', news: '(\w+)', set: '(\w+)' \}/]) { const m = nw.match(re); assert(m, `新大廳的按鈕沒有寫功能代號：${re}`); used.push(...m.slice(1)); }
for (const k of [...map, ...used]) assert(known.has(k), `大廳用了沒登記的功能代號：${k}`);
for (const k of ['ranked', 'room', 'cup', 'equip', 'team', 'board', 'missions', 'mail', 'friends', 'profile', 'issues', 'chat', 'challenge']) assert(used.includes(k), `新大廳這個功能沒有標：${k}`);
for (const k of ['ranked', 'room', 'cup', 'party', 'equip', 'team', 'board', 'missions', 'mail', 'friends', 'profile', 'feedback', 'chat']) assert(map.includes(k), `舊大廳這個功能沒有標：${k}`);
for (const k of ['ranked', 'room', 'cup', 'equip', 'team', 'board', 'missions', 'mail', 'friends', 'profile', 'chat', 'challenge']) assert(locked.includes(k), `訪客應該鎖住：${k}`);
for (const k of ['quick', 'drill', 'class', 'settings', 'issues']) assert(open.includes(k), `訪客應該可以用：${k}`);

assert(locked.includes('feedback') && (read('js/feedback.js').match(/data-g="feedback"/g) || []).length === 1 && read('js/issues.js').includes("VBGuest?.ask('feedback')"), '議題可以看，寄信、提議題、投票和留言要登入');
assert(/module\(\)[^\n]*js\/guest-lobby\.js/.test(pick), '新舊大廳都要載 js/guest-lobby.js');
assert(/function connectLobby\(\)\{if\(client\|\|guest\(\)\)return;/.test(lobby), '訪客不能連大廳');
for (const s of ["() => guest() || import('./friends.js')", "initMailBadge=()=>guest()||", "initInvite=()=>guest()||", 'function welcome(){\n if(guest())return;']) assert(lobby.replace(/\r/g, '').includes(s), `訪客不該跑：${s}`);
assert(/function entered\(\) \{\r?\n  if \(guest\(\)\)/.test(nw) && /pullTeam\(force\) \{\r?\n  if \(guest\(\)/.test(nw), '訪客不讀戰績和球隊聊天');
assert((nw.match(/登入就能玩這些/g) || []).length === 1 && !/'l2-slk'|'l2-gchat'/.test(nw) && /html\.guest #l2 \.l2-top \.g-off, html\.guest #l2 \.l2-chat \{ display: none/.test(css), '訪客大廳只說一次要登入，上面鎖住的圖示和聊天不顯示');
for (const [n, t] of [['js/guest-lobby.js', gl], ['css/guest-lobby.css', css], ['js/guest.js', guest]]) assert(!/\p{Extended_Pictographic}/u.test(t), `${n} 不能有 emoji`);
console.log('PASS 訪客大廳：功能代號、鎖頭、不連大廳、不讀帳號資料');
