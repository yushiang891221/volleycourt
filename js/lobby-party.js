// WEB-028B：使用既有大廳 socket，不影響自訂房間訊息。
import { friendList } from './friends.js';
import { teamApi } from './progress.js';
import { wornForNet } from './appearance.js';
import { devKind } from './device-icon.js';   // 12-18 組隊名牌旁的裝置圖示
const $ = id => document.getElementById(id);
const RECENT = 'po.party.recent';
export function installParty(api, { myLookCode, setMode }) {
  const bridge = () => window.VBPartyBridge;
  const notify = text => bridge()?.notify(text);
  const send = m => { const ok = bridge()?.send(m); if (!ok) notify('大廳尚未連線，請稍後再試'); return !!ok; };
  let party = null, incoming = null, timer = null, friends = [], team = [], loading = 0;
  const readRecent = () => { try { const value = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(value) ? value.filter(n => typeof n === 'string').slice(0, 10) : []; } catch { return []; } };
  function remember(members) {
    const names = members.filter(m => !m.self).map(m => m.name);
    try { localStorage.setItem(RECENT, JSON.stringify([...new Set([...names, ...readRecent()])].slice(0, 10))); } catch {}
  }
  // 好友與球隊 API 只有暱稱可對應；傳送前重新查完整在線名單的連線 id。
  const online = () => (bridge()?.players || []).filter(p => p.id && p.id !== window.VBLobby.id && p.status === '大廳中' && !party?.members.some(m => m.id === p.id));
  function invite(name) {
    if (!api.canLead()) return notify('只有隊長可以邀請');
    const player = online().find(p => p.name === name);
    if (!player) return notify('對方目前不在大廳');
    send({ k:'party-invite', to:player.id, mode:api.getMode(), look:myLookCode() });
  }
  // 12-05 使用者：邀請面板放大、左邊分頁（在線好友／最近隊友／球隊成員／大廳在線玩家）；
  // 每頁都列出全部的人，在線的排最上面；不在大廳（離線、比賽中…）的照樣顯示，只是不能邀請
  const TABS = [['friends', '在線好友', '你的好友'], ['recent', '最近隊友', '最近一起組過隊的人'], ['team', '球隊成員', '你所在球隊的成員'], ['lobby', '大廳在線玩家', '現在連在大廳的所有人']];
  const EMPTY = { friends: '還沒有好友：可以在「好友」面板加好友', recent: '還沒有一起組過隊的人', team: '還沒加入球隊', lobby: '大廳目前沒有其他人' };
  let tab = (() => { try { const t = localStorage.getItem('po.party.tab'); return TABS.some(x => x[0] === t) ? t : 'friends'; } catch { return 'friends'; } })();
  let loaded = false, redraw = 0, lastSig = '';
  const myName = () => (bridge()?.players || []).find(p => p.id === window.VBLobby?.id)?.name || '';
  // 這個人現在的狀態：rank 0＝可以邀請（大廳中）、1＝在線但在忙、2＝已經在隊伍裡、3＝離線
  function statusOf(name) {
    if (party?.members.some(m => !m.self && m.name === name)) return { text: '已在隊伍', cls: 'is-in', rank: 2 };
    const p = (bridge()?.players || []).find(x => x.name === name && x.id !== window.VBLobby?.id);
    if (!p) return { text: '離線', cls: 'is-off', rank: 3 };
    if (p.status === '大廳中') return { text: '大廳中', cls: 'is-on', rank: 0, ok: true };
    return { text: p.status || '在線', cls: 'is-busy', rank: 1 };
  }
  const namesOf = key => key === 'friends' ? friends : key === 'recent' ? readRecent() : key === 'team' ? team
    : (bridge()?.players || []).filter(p => p.id && p.id !== window.VBLobby?.id).map(p => p.name);
  // 排序：可以邀請的 → 在線但在忙 → 已在隊伍 → 離線（同一類照原本順序）
  const listOf = key => { const me = myName(); return [...new Set(namesOf(key))].filter(n => n && n !== me).map((name, i) => ({ name, i, st: statusOf(name) })).sort((a, b) => a.st.rank - b.st.rank || a.i - b.i); };
  function buildDialog() {
    const d = $('party-invite'); if (d.classList.contains('pi')) return;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const head = el('header', 'pi-head'), title = el('h2', '', '邀請隊友'), close = el('button', 'pi-x', '×');
    close.type = 'button'; close.setAttribute('aria-label', '關閉'); close.onclick = () => d.close(); head.append(title, close);
    const nav = el('nav', 'pi-tabs'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', '名單');
    for (const [key, label] of TABS) {
      const b = el('button', 'pi-tab'); b.type = 'button'; b.dataset.tab = key; b.setAttribute('role', 'tab');
      b.append(el('span', '', label), el('b', 'pi-count', '0')); b.onclick = () => { tab = key; try { localStorage.setItem('po.party.tab', key); } catch {} drawLists(); };
      nav.append(b);
    }
    const main = el('div', 'pi-main'), hint = el('p', 'pi-hint'), list = $('party-invite-list') || el('div');
    list.id = 'party-invite-list'; list.className = 'pi-list'; list.setAttribute('role', 'tabpanel'); main.append(hint, list);
    const body = el('div', 'pi-body'); body.append(nav, main);
    const foot = el('footer', 'pi-foot'), link = $('party-link');
    foot.append(el('span', '', '朋友不在線上？'), link);
    if (link) link.textContent = '複製邀請連結';
    d.replaceChildren(head, body, foot); d.classList.add('pi');
    d.addEventListener('close', () => { clearInterval(redraw); redraw = 0; });
  }
  function row(item) {
    const r = document.createElement('div'), dot = document.createElement('i'), name = document.createElement('b'), st = document.createElement('small'), button = document.createElement('button');
    r.className = 'pi-row ' + item.st.cls; dot.className = 'pi-dot';
    name.className = 'pi-name'; name.textContent = item.name; name.title = item.name;
    st.className = 'pi-st'; st.textContent = item.st.text;
    button.type = 'button'; button.textContent = item.st.rank === 2 ? '已加入' : '邀請';
    button.disabled = !item.st.ok || !api.canLead();
    if (item.st.ok && !api.canLead()) button.dataset.why = '只有隊長可以邀請';
    if (!item.st.ok) button.title = item.st.rank === 3 ? '對方不在線上' : item.st.rank === 2 ? '已經在隊伍裡' : '對方不在大廳，沒辦法邀請';
    button.onclick = () => invite(item.name);
    r.append(dot, name, st, button); return r;
  }
  function drawLists(force = true) {
    buildDialog();
    const d = $('party-invite'), box = $('party-invite-list'), info = TABS.find(t => t[0] === tab);
    const sig = JSON.stringify([tab, loaded, api.canLead(), TABS.map(t => listOf(t[0]).map(x => x.name + x.st.rank + x.st.text))]);
    if (!force && sig === lastSig) return; lastSig = sig;   // 自動更新時：沒變就不重畫（不然按鈕會在手指下被換掉）
    for (const b of d.querySelectorAll('.pi-tab')) {
      const on = b.dataset.tab === tab, n = listOf(b.dataset.tab).filter(x => x.st.rank <= 1).length;
      b.setAttribute('aria-selected', on ? 'true' : 'false'); b.querySelector('.pi-count').textContent = n; b.querySelector('.pi-count').title = `${n} 人在線`;
    }
    const items = listOf(tab), nOn = items.filter(x => x.st.rank <= 1).length;
    d.querySelector('.pi-hint').textContent = `${info[2]}・${nOn} 人在線／共 ${items.length} 人　只能邀請「大廳中」的人`;
    box.replaceChildren(...items.map(row));
    if (!items.length) { const e = document.createElement('p'); e.className = 'pi-empty'; e.textContent = !loaded && (tab === 'friends' || tab === 'team') ? '讀取中…' : EMPTY[tab]; box.append(e); }
  }
  async function loadLists() {
    const version = ++loading;
    const results = await Promise.allSettled([friendList(), teamApi('mine')]);
    if (version !== loading) return;
    friends = results[0].status === 'fulfilled' ? results[0].value.filter(f => f.state === 'friend').map(f => f.nickname || f.name) : [];
    team = results[1].status === 'fulfilled' ? (results[1].value?.members || []).map(m => m.nickname || m.name) : [];
    loaded = true; drawLists();
  }
  api.openInvite = name => {
    if (name) return invite(name);
    if (!api.canLead()) return notify('只有隊長可以邀請');
    drawLists(); if (!$('party-invite').open) $('party-invite').showModal(); loadLists();
    clearInterval(redraw); redraw = setInterval(() => { if ($('party-invite').open) drawLists(false); }, 3000);   // 開著的時候每 3 秒更新誰在線（只讀大廳名單，不連網）
  };
  api.onStartMatch = mode => { if (api.canLead()) send({ k:'mm-start', mode }); };
  api.onCancelMatch = () => send({ k:'mm-cancel' });
  // 大廳轉角色、炫技：同步給隊友（轉的時候最多每 0.2 秒送一次，放開時一定送最後的方向）
  let poseT = 0, poseLater = 0;
  api.onSelfPose = (yaw, final) => {
    if (!party?.id) return; clearTimeout(poseLater);
    const go = () => { poseT = Date.now(); send({ k:'party-pose', yaw }); };
    if (final || Date.now() - poseT >= 200) go(); else poseLater = setTimeout(go, 200 - (Date.now() - poseT));
  };
  api.onSelfEmote = e => { if (party?.id) send({ k:'party-emote', e }); };
  // 2026-12-11 換姿勢：停手 0.4 秒才送最後選的（伺服器記在隊員身上、整隊重發）；舊伺服器的隊員資料沒有 stance 欄位 → 不送（會跳「不支援的組隊訊息」）
  let stanceLater = 0;
  const stanceOK = () => !!party?.id && party.members.some(p => 'stance' in p);
  api.onSelfStance = s => { clearTimeout(stanceLater); if (stanceOK()) stanceLater = setTimeout(() => { stanceLater = 0; if (stanceOK()) send({ k:'party-stance', s }); }, 400); };
  api.leaveParty = () => send({ k:'party-leave' });
  api.kickMember = id => { if (api.canLead()) send({ k:'party-kick', id }); };
  api.onMode = mode => { if (!api.canLead()) return; if (party?.id) send({ k:'party-mode', mode }); else setMode(mode); };
  // 12-16 揪團卡（js/lobby.js 留言板）：隊長按「揪團」→ 伺服器開隊伍、留言板出現卡片；別人按卡片「加入」＝用隊伍代碼加入
  window.VBLfg = {
    post: () => { if (!api.canLead()) return notify('只有隊長可以揪團'); send({ k:'lfg', mode:api.getMode() }); },
    join: code => { if (party?.id && party.members.length > 1) return notify('你已經在隊伍裡，先離開隊伍才能加入別人'); send({ k:'party-join-code', code, look:myLookCode() }); },
  };
  $('party-link').onclick = () => { if (api.canLead()) send({ k:'party-link', mode:api.getMode() }); };
  function clearIncoming() {
    clearInterval(timer); timer = null; incoming = null;
    if ($('party-incoming').open) $('party-incoming').close();
  }
  function respond(accept) {
    if (!incoming) return;
    if (Date.now() >= incoming.deadline) { clearIncoming(); return; }
    if (send({ k:accept ? 'party-accept' : 'party-decline', partyId:incoming.partyId, ...(accept ? { look:myLookCode() } : {}) }) || !accept) clearIncoming();   /* 拒絕：就算大廳斷線送不出去也要關掉視窗（邀請 30 秒後自己失效） */
  }
  $('party-accept').onclick = () => respond(true);
  $('party-decline').onclick = () => respond(false);
  $('party-incoming').addEventListener('cancel', e => { e.preventDefault(); respond(false); });
  async function copyLink() {
    try { await navigator.clipboard.writeText($('party-copy-url').value); notify('已複製邀請連結'); return true; }
    catch { $('party-copy-url').focus(); $('party-copy-url').select(); return false; }
  }
  $('party-copy-button').onclick = copyLink;
  async function receive(m) {
    if (m.k === 'party') {
      party = m.id ? m : null;
      const members = party ? [...m.members.filter(p => p.self), ...m.members.filter(p => !p.self)].map(p => ({ ...p, isLeader:p.leader })) : [];
      api.setPartyInfo(m); window.PlayOneLobby.setParty(members);
      { const mine = window.PlayOneLobby.getStance?.() || '', self = m.members.find(p => p.self);   /* 剛組隊、重新連上：伺服器還不知道自己選的姿勢就補送 */
        if (party && mine && self && 'stance' in self && self.stance !== mine && !stanceLater) api.onSelfStance(mine); }
      if (party) {
        remember(m.members);
        // 用連結建立隊伍或重新整理後，也補齊自己目前的外觀。
        { const self = m.members.find(p => p.self);   /* 12-11 連穿的球衣一起補（新伺服器才有 tj，給隊友畫你的衣服） */
          if (self && (self.look !== myLookCode() || ('tj' in self && JSON.stringify(self.tj || 0) !== JSON.stringify(wornForNet())) || ('dv' in self && self.dv !== devKind()))) send({ k:'party-look', look:myLookCode(), tj:wornForNet(), dv:devKind() }); }   /* 12-18 dv：新伺服器才有（舊的沒這欄就不補送） */
      }
      drawLists();
    } else if (m.k === 'party-invited') {
      clearIncoming();
      incoming = { ...m, deadline:Date.now() + Math.min(30000, Math.max(0, Number(m.expiresIn) || 0)) };
      $('party-incoming-title').textContent = `${m.from} 邀請你一起打 ${{ '4v4': '4 對 4', '6v6': '6 對 6' }[m.mode] || '2 對 2'}`;
      $('party-incoming').showModal();
      const tick = () => { if (!incoming) return; const seconds = Math.max(0, Math.ceil((incoming.deadline - Date.now()) / 1000)); $('party-countdown').textContent = `${seconds} 秒後邀請失效`; if (!seconds) clearIncoming(); };
      timer = setInterval(tick, 250); tick();
    } else if (m.k === 'party-link') {
      const url = new URL('index.html', location.href); url.searchParams.set('party', m.code);
      try { const c = await (await import('./invite.js')).myCode(); if (c) url.searchParams.set('ref', c); } catch { /* 沒帶也能組隊 */ }   // 12-17 組隊連結也算邀請（新朋友點進來玩完教學，隊長拿噴漆）
      $('party-copy-url').value = url.href;
      if (!await copyLink() && !$('party-copy').open) { $('party-copy').showModal(); $('party-copy-url').select(); }
    } else if (m.k === 'party-pose') api.setRemoteYaw?.(m.id, m.yaw);
    else if (m.k === 'party-emote') api.playRemoteEmote?.(m.id, m.e);
    else if (m.k === 'party-back') backs.add(m.id);
    else if (m.k === 'party-error') notify(m.reason);
    else if (m.k === 'party-sent') notify(`已邀請 ${m.name}`);
    else if (m.k === 'party-declined') notify(`${m.name} 拒絕了邀請`);
  }
  function ready() {
    const url = new URL(location.href), code = url.searchParams.get('party');
    if (code !== null && send({ k:'party-join-code', code, look:myLookCode() })) {
      url.searchParams.delete('party'); history.replaceState(history.state, '', url.href);
    }
    loadLists();
  }
  // 12-09 使用者：積分賽打完選「跟隊友繼續配對」（js/match-result.js 存 po.again）→ 回到大廳後，隊長等隊友都回到大廳（最多 60 秒）就自動開始配對
  let again = null; const backs = new Set();   // 已經回到大廳的隊友（party-back）
  try { again = JSON.parse(sessionStorage.getItem('po.again')); sessionStorage.removeItem('po.again'); } catch { again = null; }
  if (again && !(Date.now() - (Number(again.at) || 0) < 120000)) again = null;
  if (again) {
    const t0 = Date.now(), note = text => { const el = $('match-note'); if (el) el.textContent = text; };
    note('跟隊友繼續：等隊友回到大廳…');
    const wait = setInterval(() => {
      const stop = text => { again = null; clearInterval(wait); note(text); };
      if ($('start-match')?.classList.contains('mm-on')) return stop('');   // 已經在配對了
      if (Date.now() - t0 > 60000) return stop('隊友還沒到齊：人到齊後由隊長按開始配對');
      if (!party || party.members.length < 2) return;
      const me = party.members.find(p => p.self); if (!me) return;
      if (!me.leader) { if (bridge()?.ready && (Date.now() - t0) % 3000 < 1000) bridge().send({ k:'party-back' }); return note('跟隊友繼續：等隊長開始配對'); }   // 隊友：每 3 秒告訴隊長「我回來了」
      if (!party.members.every(m => m.self || (m.online && backs.has(m.id)))) return;
      stop(''); api.onStartMatch(party.mode);
    }, 1000);
  }
  addEventListener('vb-party-message', e => { receive(e.detail).catch(() => notify('組隊畫面更新失敗，請重新整理')); });
  addEventListener('vb-party-ready', ready);
  addEventListener('vb-look-change', () => { if (bridge()?.ready) send({ k:'party-look', look:myLookCode(), tj:wornForNet(), dv:devKind() }); });
  addEventListener('pagehide', clearIncoming);
  new MutationObserver(drawLists).observe($('players'), { childList:true });
  if (bridge()?.party) receive(bridge().party);
  if (bridge()?.ready) ready();
}
