import { SUPABASE_URL, SUPABASE_ANON_KEY } from './auth-config.js';
import { badName, NAME_MSG, badNickChars, NICK_MSG, hasEmoji, EMOJI_NAME_MSG } from './profanity.js';

export function authMode(url = SUPABASE_URL, key = SUPABASE_ANON_KEY) {
  if (!url.trim() || !key.trim()) throw new Error('登入設定不完整，請填寫專案網址與公開金鑰。');
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('登入專案網址格式錯誤。'); }
  if (parsed.protocol !== 'https:') throw new Error('登入專案網址必須使用 HTTPS。');
  return 'account';
}

const EMOJI_MSG = '暱稱不能用表情符號';
export function cleanNickname(value, max = 8) {   // 只有第一次取名才會走到這裡（12-24 使用者：取好就不准再改）；帳號裡以前取的名字（9～12 字、有符號）不經過這裡、照用
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value)) {
    throw new Error('暱稱不能包含控制字元或換行。');
  }
  const nickname = value.trim();
  if ([...nickname].length < 2 || [...nickname].length > max) throw new Error(`暱稱需要 2～${max} 字。`);
  if (hasEmoji(nickname)) throw new Error(EMOJI_MSG);   // 12-16 使用者截圖「emoji 名稱要擋」（資料庫 supabase/053 也會擋）
  if (badNickChars(nickname)) throw new Error(NICK_MSG);   // 12-24 使用者「不能用符號」（資料庫 supabase/078 也會擋，字數 8 字也是）
  if (badName(nickname)) throw new Error(NAME_MSG);   // 12-11 髒話（js/profanity.js；資料庫 supabase/046 也會擋）
  return nickname;
}

// 外觀只認新角色的代碼（r1）；帳號裡還是舊公仔代碼（t2）的人要重新建角色
const weekFlag = { noDaily: false };   // 資料庫還沒有每日任務（supabase/084 沒貼）
export const validAppearance = code => typeof code === 'string' && /^(r1[0-9a-z]{9}|r2[0-9a-z]{12})[0-9]{2}$/.test(code);
export const profileStep = profile => !profile?.nickname ? 'nickname' : !validAppearance(profile.appearance) ? 'creator' : 'lobby';

// 只補空欄位；已存在的雲端資料永遠優先。快取屬於另一帳號時不可帶入。
// 12-16 球隊暫存（team('mine')／team('myWear')）：球隊有任何變動就清掉
export function clearTeamCache() { try { for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k && k.startsWith('vb.c.team.')) sessionStorage.removeItem(k); } } catch { /* 不能用就算了 */ } }
if (typeof addEventListener === 'function') addEventListener('vb-team-change', clearTeamCache);
export function migrationPatch(profile, local = {}) {
  if (local.owner && local.owner !== profile.id) return {};
  const patch = {};
  if (!profile.nickname && local.nickname) {
    try { patch.nickname = cleanNickname(local.nickname); } catch { /* 改由取暱稱畫面處理 */ }
  }
  if (!validAppearance(profile.appearance) && validAppearance(local.appearance)) patch.appearance = local.appearance;
  return patch;
}

function publicError(error) {
  if (error?.code === '23505') return new Error('這個暱稱已有人使用，請換一個。');
  if (/emoji nickname/.test(error?.message || '')) return new Error(EMOJI_MSG);   // supabase/053
  if (/locked nickname/.test(error?.message || '')) return new Error('名字取好就不能改了');   // supabase/078
  if (/symbol nickname/.test(error?.message || '')) return new Error(NICK_MSG);   // supabase/078
  if (/long nickname/.test(error?.message || '')) return new Error('暱稱需要 2～8 字。');   // supabase/078
  if (/bad nickname/.test(error?.message || '')) return new Error(NAME_MSG);   // supabase/046 擋下的髒話暱稱
  if (error?.code === '23514') return new Error('帳號資料庫還不收新角色的外觀（請管理員執行 supabase/028_real_appearance.sql）。');
  if (error) console.warn('[帳號] 儲存失敗', error.code, error.message);
  return new Error('帳號服務暫時無法連線或儲存，請確認網路後重試。');
}

// 注入 client 供離線驗證；不讀寫 UI 或遊戲設定，也不記錄服務回傳內容。
// 球隊錯誤（資料庫丟出的英文代碼）→ 給玩家看的中文
export function teamError(error) {
  const m = (error && error.message) || '', code = error && error.code;
  if (code === 'PGRST202') return '球隊功能還沒開通（要先在 Supabase 執行 019_team_guild.sql）';
  const map = [['level', '要 Lv10 才能加入或建立球隊'], ['already in team', '你已經在一個球隊裡了'], ['cooldown', '離開球隊 24 小時內不能加入或建立別的球隊'],
    ['coins', '金幣不夠'], ['emoji name', EMOJI_NAME_MSG], ['bad name', '隊名要 2～12 字，不能有不適合的字'], ['name taken', '隊名已經有人用了'], ['no team', '找不到這個球隊（可能已經解散了）'],
    ['full', '這個球隊滿了'], ['closed', '這個球隊沒有開放申請'], ['too many applications', '同時最多申請 5 個球隊'], ['not manager', '只有隊長、副隊長可以做這件事'],
    ['not owner', '只有隊長可以做這件事'], ['no permission', '你沒有權限對這位隊員這樣做'], ['too many vice', '副隊長最多 2 個'], ['bad role', '職位只能是副隊長或隊員'], ['not member', '這個人不是隊員'],
    ['no application', '找不到這個申請（可能已經處理過了）'], ['bad notice', '公告要 1～200 字，不能有不適合的字'], ['bad amount', '捐款金額不對'], ['not in team', '你還沒有球隊'],
    ['bad jersey', '球衣的款式或文字不符合規定'], ['too many jerseys', '球衣件數超過球隊等級可以設計的數量'], ['bad chat', '訊息要 1～200 字，不能有不適合的字'], ['shop locked', '球隊商店要球隊 Lv2 才開放'], ['war locked', '球隊戰要球隊 Lv3 才開放'], ['in war', '你們正在打一場球隊戰，先回報結果'], ['no war', '現在沒有進行中的球隊戰'], ['bad report', '回報內容不對'], ['bad crest', '這個隊徽不能用，重新選一次零件'], ['same crest', '跟現在的設計一樣，沒有扣錢'], ['max owned', '這個已經買到上限了'], ['bad item', '沒有這個商品'], ['funds', '球隊資金不夠'], ['too fast', '說太快了，等一下再送'], ['bad wear', '這件球衣已經不在了'], ['not signed in', '尚未登入或登入已失效']];
  const hit = map.find(([k]) => m.includes(k));
  return hit ? hit[1] : `球隊操作失敗（${m.slice(0, 60)}）`;
}
// 12-28 省資料庫硬碟（使用者「開始做開大廳讀取合成一次」，supabase/094_lobby_open.sql）
//   gate()：登入那一步要的四樣（名字外觀、男女外觀、球隊、穿第幾件）一次讀回來，15 秒內各用一次
//   ask()：進大廳 6 秒內，0.12 秒裡面叫到的讀取包成一包；其他時候跟 client.rpc 一樣，馬上送
//   還沒貼 094（找不到函式）：這個分頁都照舊一個一個讀。包裡少了哪一個（那個讀失敗），就單獨再讀那一個
const PACK = new Set(['my_progress', 'my_missions', 'my_looks', 'my_team', 'my_team_wear', 'team_chat_since', 'cup_list', 'heartbeat']), PACK_OFF = 'vb.open.off';
function lobbyReader(client) {
  let until = 0, list = null, held = null;
  const off = () => { try { return sessionStorage.getItem(PACK_OFF) === '1'; } catch { return false; } };
  if (typeof addEventListener === 'function') addEventListener('vb-lobby-enter', () => { until = Date.now() + 6000; });
  // 回 { data }；要各自再讀＝{}；網路斷了、15 秒沒回應（代碼 20、23）＝{ error }（不要再各讀一次，白等）
  async function send(p) {
    const { data, error } = await client.rpc('lobby_open', { p });
    if (!error) return data && typeof data === 'object' ? { data } : {};
    if (error.code === 'PGRST202') try { sessionStorage.setItem(PACK_OFF, '1'); } catch { /* 不能存：下次再試 */ }
    return error.code && !/^\d\d$/.test(error.code) ? {} : { error };
  }
  const pick = (r, name, alone) => (r.error ? { data: null, error: r.error } : r.data && Object.hasOwn(r.data, name) ? { data: r.data[name], error: null } : alone());
  function flush() {
    const now = list; list = null;
    if (now.length === 1) { now[0].ok(client.rpc(now[0].name, now[0].args)); return; }
    const sent = send(Object.fromEntries(now.map((x) => [x.name, x.args || {}])));
    for (const x of now) x.ok(sent.then((r) => pick(r, x.name, () => client.rpc(x.name, x.args))));
  }
  return {
    gate() { held = off() ? null : { at: Date.now(), left: new Set(['profile', 'my_looks', 'my_team', 'my_team_wear']), sent: send({ profile: {}, my_looks: {}, my_team: {}, my_team_wear: {} }) }; held?.sent.catch(() => {}); },
    drop() { held = null; },
    // 登入那一包有這一樣就用它；沒有（或太久了）回 null
    held(name, alone) { const h = held; return h && h.left.delete(name) && Date.now() - h.at < 15000 ? h.sent.then((r) => pick(r, name, alone)) : null; },
    ask(name, args) {
      const alone = () => client.rpc(name, args), h = this.held(name, alone); if (h) return h;
      if (!PACK.has(name) || Date.now() >= until || off() || list?.some((x) => x.name === name)) return alone();
      return new Promise((ok) => { if (!list) { list = []; setTimeout(flush, 120); } list.push({ name, args, ok }); });
    },
  };
}
export function createAccountService(client) {
  let profile = null; const reader = lobbyReader(client);
  const columns = 'id,nickname,appearance';
  async function userId() {
    const { data, error } = await client.auth.getSession();
    if (error) throw publicError(error);
    if (!data?.session?.user?.id) throw new Error('尚未登入或登入已失效，請重新使用 Google 登入。');
    return data.session.user.id;
  }
  async function read() {
    const id = await userId(), alone = () => client.from('profiles').select(columns).eq('id', id).single();
    let got = await reader.held('profile', alone); if (!got || (!got.error && got.data?.id !== id)) got = await alone();
    const { data, error } = got;
    if (error || !data) throw publicError(error);
    profile = data;
    return { ...profile };
  }
  async function save(patch) {
    const id = await userId();
    const changes = {};
    if (Object.hasOwn(patch, 'nickname')) changes.nickname = cleanNickname(patch.nickname);
    if (Object.hasOwn(patch, 'appearance')) {
      if (!validAppearance(patch.appearance)) throw new Error('角色外觀格式錯誤，請重新建立角色。');
      changes.appearance = patch.appearance;
    }
    if (!Object.keys(changes).length) return read();
    const { data, error } = await updateProfile(id, changes);
    if (error || !data) throw publicError(error);
    profile = data;
    return { ...profile };
  }
  // 資料庫還沒執行 supabase/029_face_parts.sql（不收 r2 外觀）時：改存 r1（少眉毛顏色、眼型、眉型），這台電腦還是用完整的 r2
  async function updateProfile(id, changes) {
    const res = await client.from('profiles').update(changes).eq('id', id).select(columns).single();
    if (res.error?.code === '23514' && changes.appearance && realToR1(changes.appearance) !== changes.appearance) {
      console.warn('[帳號] 資料庫還不收 r2 外觀，先存 r1（請執行 supabase/029_face_parts.sql）');
      return client.from('profiles').update({ ...changes, appearance: realToR1(changes.appearance) }).eq('id', id).select(columns).single();
    }
    return res;
  }
  return {
    read, save,
    openGate() { reader.gate(); },   // 登入那一步開始時叫一次（js/account-flow.js）
    async accessToken() {
      const { data, error } = await client.auth.getSession();
      if (error || !data?.session?.access_token || !data.session.user?.identities?.some(i => i.provider === 'google')) throw new Error('請先登入 Google 帳號。');
      return data.session.access_token;
    },
    async whoami() {   // 目前登入的帳號（給玩家自己看：信箱、Google 名字）
      try { const { data } = await client.auth.getSession(); const u = data?.session?.user; return u ? { email: u.email || '', name: u.user_metadata?.full_name || u.user_metadata?.name || '' } : null; } catch { return null; }
    },
    async signedIn() {   // 只判斷有沒有登入，不丟錯
      try { const { data } = await client.auth.getSession(); return data?.session?.user?.id || null; } catch { return null; }
    },
    async migrate(local) {
      const current = await read();
      const patch = migrationPatch(current, local);
      if (!Object.keys(patch).length) return { profile: current, nicknameConflict: false };
      // 暱稱撞名仍保存有效外觀，讓畫面只要求重取暱稱。
      const id = current.id;
      if (await userId() !== id) throw new Error('登入帳號已變更，請重試。');
      const { data, error } = await updateProfile(id, patch);
      if (error?.code === '23505' && patch.nickname) {
        if (patch.appearance) {
          const result = await updateProfile(id, { appearance: patch.appearance });
          if (result.error || !result.data) throw publicError(result.error);
          profile = result.data;
        } else profile = current;
        return { profile: { ...profile }, nicknameConflict: true };
      }
      if (error || !data) throw publicError(error);
      profile = data;
      return { profile: { ...profile }, nicknameConflict: false };
    },
    async signIn(redirectTo) {
      const target = new URL(redirectTo);
      for (const key of ['code', 'error', 'error_code', 'error_description']) target.searchParams.delete(key);
      target.hash = '';
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: target.href, queryParams: { prompt: 'select_account' } } });   // 每次都讓玩家選 Google 帳號（可以換帳號）
      if (error) throw new Error('Google 登入未能開始，請確認網路後重試。');
    },
    // WEB-007 單一登入：登記「目前是這台裝置在用」、查目前登記的是誰（資料表還沒建會丟錯，呼叫端當作功能未開）
    async claimSession(sid) {
      await userId();
      const { error } = await client.from('active_sessions').upsert({ session_id: sid }, { onConflict: 'user_id' });
      if (error) throw new Error('session');
    },
    async activeSession() {
      const id = await userId();
      const { data, error } = await client.from('active_sessions').select('session_id').eq('user_id', id).maybeSingle();
      if (error) throw new Error('session');
      return data?.session_id || null;
    },
    // WEB-010 玩家進度（server/supabase/004_progress.sql）：讀進度、記比賽、稱號、T 輪盤、球隊
    async progress() {
      await userId();
      const { data, error } = await reader.ask('my_progress');
      if (error) throw new Error(error.code === 'PGRST202' ? '戰績功能還沒開通' : '讀取戰績失敗');
      return data;
    },
    async feedbackStatus() {
      await userId();
      const { data, error } = await client.rpc('feedback_status');
      if (error) throw new Error('匿名建議信箱暫時無法讀取，請稍後再試。');
      return data;
    },
    // 七天任務＋球款（supabase/036_login_week.sql）：op＝week 讀面板（arg true＝只讀不寫）、claim 領第幾天、ball 換球
    async week(op, arg) {
      await userId();
      const [fn, args] = op === 'claim' ? ['claim_week_day', { p_day: arg }] : op === 'ball' ? ['set_ball', { p_ball: arg }] : op === 'tee' ? ['pick_week_tee', { p_tee: arg ?? null }] : op === 'follow' ? ['claim_follow_spray', {}] : op === 'daily' ? ['claim_daily', {}] : ['login_week', { p_dry: !!arg }];   // week 的 arg＝true：只讀（測試站）；tee：選限量 T 恤（null＝只讀，supabase/044）；follow：點脆送噴漆（supabase/049）
      if (op === 'week' && !weekFlag.noDaily) {   // 12-24 每日任務（supabase/084）：七天＋每日一次讀回來；還沒貼 084 就照舊只讀七天，這次開網頁不再試
        const r = await reader.ask('my_missions', { p_dry: !!arg }); if (!r.error) return r.data;
        if (r.error.code !== 'PGRST202') throw new Error('讀取任務失敗，請稍後再試'); weekFlag.noDaily = true;
      }
      const { data, error } = await client.rpc(fn, args);
      if (error && op === 'daily') throw new Error('領取失敗，請稍後再試');
      if (error) { const m = error.message || ''; throw Object.assign(new Error(error.code === 'PGRST202' ? '七天任務還沒開通' : m.includes('not yet') ? '這一天的任務還沒全部完成' : m.includes('locked') ? '你還沒有這顆球' : '讀取七天任務失敗，請稍後再試'), { notReady: error.code === 'PGRST202' }); }
      return data;
    },
    async shop(op, id, price) {   // 金幣商店（supabase/087）
      await userId();
      const { data, error } = op === 'buy' ? await client.rpc('shop_buy', { p_item: id, p_price: price }) : await client.rpc('my_shop');
      if (error) { const m = error.message || ''; throw new Error(error.code === 'PGRST202' ? '商店還沒開' : m.includes('not enough coins') ? '金幣不夠' : m.includes('price changed') ? '價格換了，再看一次' : m.includes('not on sale') ? '這件現在沒有賣' : op === 'buy' ? '沒有買成，請再試一次' : '商店打不開，請稍後再試'); }
      return data;
    },
    async cup(op, id, arg) {   // 12-17 辦比賽（supabase/058）：list 比賽清單、get 一場、join 加入／換隊（arg＝隊伍）、leave 退出、checkin 報到、
      //   host 發起辦比賽（arg＝表單）、yes／no 被邀請的主辦同意／拒絕、quit 主辦退出（整場取消、全退）
      await userId();
      const R = { get: ['cup_get', { p_id: id, p_ver: arg ?? null }], join: ['cup_join', { p_id: id, p_team: arg?.t ?? arg, ...(arg?.code ? { p_code: arg.code } : {}) }], leave: ['cup_leave', { p_id: id }], checkin: ['cup_checkin', { p_id: id }],
        host: ['cup_host', { p: arg }], yes: ['cup_host_answer', { p_id: id, p_yes: true }], no: ['cup_host_answer', { p_id: id, p_yes: false }], quit: ['cup_host_quit', { p_id: id }], me: ['cup_me', {}], kick: ['cup_kick_unchecked', { p_id: id }], go: ['cup_start_now', { p_id: id }], edit: ['cup_edit', { p_id: id, p: arg }], fake: ['cup_fake', { p_id: id, p_team: arg?.t, p_n: arg?.n }],
        tpick: ['cup_team_pick', { p_id: id }], team: ['cup_team_join', { p_id: id, p_users: arg?.users ?? arg, ...(arg?.code ? { p_code: arg.code } : {}) }],
        plan: ['cup_plan', { p_id: id, p: arg }], stop: ['cup_stop', { p_id: id, p_why: arg || '' }], put: ['cup_put', { p_id: id, p_name: arg?.name, p_team: arg?.t ?? null }], drop: ['cup_drop_team', { p_id: id, p_team: arg }], delay: ['cup_delay', { p_id: id, p_min: arg }],   // 12-24 主辦工具（supabase/081）
        tleave: ['cup_team_leave', { p_id: id }], gift: ['cup_gift', { p_id: id, p_gift: arg || '' }], prize: ['cup_prize', { p_id: id, p_prize: arg }] /* 12-31 前 4 名獎品、獎金（supabase/100） */ }[op] || ['cup_list', {}];   // 12-22 球隊報名（supabase/071）
      const { data, error: er0 } = await reader.ask(R[0], R[1]), error = er0 || (data?.err ? { message: data.err } : null);   // data.err：邀請碼猜錯（資料庫要記次數，不能用丟錯誤的方式回，會連次數一起退掉）
      if (error) {
        const m = error.message || '', who = (m.match(/: (.+)$/) || [])[1] || '';
        const cr = m.match(/^credit too low: (\d+)\/(\d+)/);   // 12-26 信譽分數（supabase/091）
        const say = error.code === 'PGRST202' ? '比賽功能還沒開通' : cr ? `信譽 ${cr[1]}，要 ${cr[2]} 才能報名` : m.startsWith('member credit too low') ? `「${who}」的信譽分數不夠` : m.includes('host level too low') ? '10 等以上才能辦比賽' : m.includes('co-host level too low') ? `${who} 還沒 10 等`
          : m.includes('co-host not found') ? `找不到「${who}」` : m.includes('need two co-hosts') ? '要再找兩位一起主辦' : m.includes('already hosting') ? '你已經在辦一場比賽了'
          : m.includes('bad prize') ? '每名獎金 0～10000' : m.includes('bad about') ? '比賽說明最多 200 字' : m.includes('bad words') ? '名稱或說明有不能用的字' : m.includes('bad name') ? '比賽名稱 1～20 字、稱號最多 12 字' : m.includes('bad start') ? '開賽時間要在 15 分鐘後到 30 天內'
          : m.includes('wrong code') ? '邀請碼不對' : m.includes('too many tries') ? '邀請碼錯太多次，10 分鐘後再試' : m.includes('bad code') ? '邀請碼 4～12 個英文或數字' : m.includes('member clash') ? '有隊員那個時間已經報了別的比賽' : m.includes('cup clash') ? '你那個時間已經報了別的比賽' : m.includes('member level too high') ? '有隊員超過這場的最高等級'
          : m.includes('level too high') ? '你的等級超過這場的最高等級' : m.includes('too many for round robin') ? '循環賽最多 6 隊' : m.includes('bad plan') ? '改天的時間要一輪比一輪晚，而且還沒過' : m.includes('bad signup') ? '報名截止的時間已經過了' : m.includes('bad notice') ? '公告最多 100 字' : m.includes('bad schedule') || m.includes('bad format') || m.includes('bad checkin') ? '賽程設定不對'
          : m.includes('team cup') ? '這場是球隊賽：請隊長或副隊長幫球隊報名' : m.includes('solo cup') ? '這場是個人賽：點一隊加入' : m.includes('not team manager') ? '只有球隊的隊長或副隊長可以幫球隊報名'
          : m.includes('not team member') ? '只能勾自己球隊的隊員' : m.includes('member level too low') ? '有隊員等級不夠這場的參加等級' : m.includes('member in other team') ? '有隊員已經在別隊報名了' : m.includes('size locked') ? '已經有人報名，不能改幾人制' : m.includes('bad min') ? '每隊至少報到不能超過上場人數' : m.includes('bad roster') ? '人數不對：至少 1 人，最多這場的每隊上限'
          : m.includes('roster in use') ? '有隊伍的人數已經超過，每隊人數不能改這麼少' : m.includes('mode locked') ? '已經有人報名，不能換報名方式' : m.includes('cup full') ? '隊伍已經滿了' : m.includes('bad mode') ? '報名方式不對'
          : m.includes('too fast') ? '太快了，等幾秒再試' : m.includes('too many changes') ? '這場報名、換隊、退出的次數用完了' : m.includes('not host') ? '你不是這場的主辦' : m.includes('not enough teams') ? '報到夠人的隊伍不到兩隊，還不能開始' : m.includes('teams in use') ? '有隊伍已經有人，隊伍數不能這麼少' : m.includes('fee locked') ? '已經有人報名，報名費不能改' : m.includes('level locked') ? '已經有人報名，參加等級不能改' : m.includes('bad level') ? '參加等級 1～100' : m.includes('bad trophy') ? '獎盃只能選大獎盃或金色排球' : m.includes('bad teams') ? '隊伍數 2～16' : m.includes('not enough coins') ? '金幣不夠' : m.includes('level too low') ? '等級不夠，不能參加這場' : m.includes('testers only') ? '目前只有測試帳號可以辦比賽' : m.includes('not tester') ? '只有測試員可以加假人' : m.includes('bad team') ? '沒有這一隊' : m.includes('team full') ? '這隊滿了' : m.includes('signup over') ? '報名已截止'
          : m.includes('checkin not open') ? '還沒到報到時間' : m.includes('checkin over') ? '報到已截止' : m.includes('not joined') ? '你沒有報名'
          : m.includes('cup closed') || m.includes('cup locked') ? '現在不能這樣做' : m.includes('no cup') ? '找不到這場比賽' : '比賽暫時連不上，請稍後再試';
        throw Object.assign(new Error(say), { notReady: error.code === 'PGRST202' });
      }
      return data;
    },
    async invite(op, arg) {   // 12-17 邀請好友送噴漆（supabase/055）：mine＝自己的邀請代碼＋進度、set＝記邀請人、finish＝完成新手教學
      await userId();
      const [fn, args] = op === 'set' ? ['set_inviter', { p_code: arg.code, p_device: arg.device }] : op === 'finish' ? ['finish_invite', {}] : ['my_invite', { p_device: arg }];
      const { data, error } = await client.rpc(fn, args);
      if (error) throw Object.assign(new Error(error.code === 'PGRST202' ? '邀請功能還沒開通' : '讀取邀請失敗，請稍後再試'), { notReady: error.code === 'PGRST202' });
      return data;
    },
    async claimWelcomeMail() {
      await userId();
      const { data, error } = await client.rpc('claim_welcome_mail');
      if (error) throw new Error(error.code === 'PGRST202' ? '系統郵件功能尚未開通，請稍後再試。' : '領取系統郵件失敗，請稍後再試。');
      return data;
    },
    async recordMatch(m) {
      await userId();
      const { data, error } = await client.rpc('record_match', { p_match: m.id, p_level: m.level, p_human: !!m.human, p_won: !!m.won, p_sets: m.sets, p_points: m.points, p_seconds: m.seconds, p_perf: m.perf || {} });
      if (error) throw new Error(error.code === 'PGRST202' ? '戰績功能還沒開通' : error.code === '42501' ? '只有伺服器裁判的比賽會記戰績' : error.message.includes('daily') ? '今天記錄的場數到上限了' : `戰績記錄失敗（${String(error.message || error.code || '').slice(0, 60)}）`);   // 附上原因，方便查
      return data;
    },
    async recordMatchExtra(id, perf) {
      await userId();
      const { data, error } = await client.rpc('record_match_extra', { p_match: id, p_perf: perf || {} });
      if (error) return null;
      return data;
    },
    // 12-10 個人檔案「對戰紀錄」：自己最近 50 場（match_records 只能讀自己的，伺服器每人只留 50 筆）
    async myMatches() {
      await userId();
      const { data, error } = await client.from('match_records').select('match_id,payload,exp_gain,coin_gain,created_at').order('created_at', { ascending: false }).limit(50);
      if (error) throw new Error('對戰紀錄暫時連不上，請稍後重試');
      return data || [];
    },
    // 12-22 詳細對戰紀錄（supabase/072）：最近 20 場、一次 10 場；nick 空＝自己，填暱稱＝看好友的；before＝上一批最後一場的 at
    //   回傳 { rows, more, stats?（第一批才有）, hidden?（看自己時：有沒有關掉給好友看；看好友時 true＝對方不公開） }
    async matchList(nick = null, before = null) {
      await userId();
      const { data, error } = await client.rpc('match_list', { p_nick: nick || null, p_before: before || null });
      if (error) { const m = error.message || ''; throw Object.assign(new Error(error.code === 'PGRST202' ? '詳細對戰紀錄還沒開通' : m.includes('not friend') ? '加好友才看得到對戰紀錄' : m.includes('no user') ? '找不到這個暱稱' : '對戰紀錄暫時連不上，請稍後重試'), { notReady: error.code === 'PGRST202' }); }
      return data || { rows: [], more: false };
    },
    // 點開一場才下載那場的計分板＋逐分紀錄；打完的比賽不會變 → 讀過存在裝置（localStorage，最多 40 場），再看不再下載
    //   回傳 js/match-board.js decodeBoard 要的原始資料；那場沒有計分板（舊紀錄、或台北還沒存）＝null
    async matchBoard(id, nick = null) {
      const key = 'mb1:' + id;
      try { const c = localStorage.getItem(key); if (c) return JSON.parse(c); } catch { /* 讀不到就重抓 */ }
      await userId();
      const { data, error } = await client.rpc('match_board_get', { p_match: id, p_nick: nick || null });
      if (error) throw new Error(error.code === 'PGRST202' ? '詳細對戰紀錄還沒開通' : (error.message || '').includes('not friend') ? '對方沒有公開對戰紀錄' : '這場的紀錄暫時連不上，請稍後重試');
      if (data) {
        try {
          const ix = JSON.parse(localStorage.getItem('mb1:ix') || '[]').filter((k) => k !== key); ix.push(key);
          while (ix.length > 40) localStorage.removeItem(ix.shift());
          localStorage.setItem(key, JSON.stringify(data)); localStorage.setItem('mb1:ix', JSON.stringify(ix));
        } catch { /* 存不下就算了，下次再下載 */ }
      }
      return data || null;
    },
    // 設定「對戰紀錄給好友看」：on＝true 給看（預設）、false 只有自己看得到
    async setMatchesPublic(on) {
      await userId();
      const { error } = await client.rpc('match_privacy_set', { p_hidden: !on });
      if (error) throw new Error(error.code === 'PGRST202' ? '詳細對戰紀錄還沒開通' : '設定沒有存成功，請稍後再試');
      return !!on;
    },
    async setTitle(key) { await userId(); const { error } = await client.rpc('set_title', { p_title: key }); if (error) throw new Error(error.message.includes('locked') ? '這個稱號還沒解鎖' : '套用稱號失敗'); },
    // 個人球衣 J3（supabase/017_my_jerseys.sql）：讀／存我的球衣（最多 3 件）和穿哪一件
    async myJerseys() {
      await userId();
      const { data, error } = await client.rpc('my_jerseys');
      if (error) throw Object.assign(new Error(error.code === 'PGRST202' ? '球衣存帳號功能還沒開通' : '讀取球衣失敗'), { notReady: error.code === 'PGRST202' });
      return data;
    },
    async setMyJerseys(list, wear) {
      await userId();
      const { error } = await client.rpc('set_my_jerseys', { p_list: list, p_wear: wear });
      if (error) { const m = error.message || ''; throw Object.assign(new Error(error.code === 'PGRST202' ? '球衣存帳號功能還沒開通' : m.includes('bad jersey') ? '球衣的款式或文字不符合規定，沒有存進帳號' : '球衣存進帳號失敗，稍後會再試'), { notReady: error.code === 'PGRST202' }); }
    },
    // 男生、女生各一套外觀（supabase/030_sex_looks.sql）：{ m: 代碼或 null, f: 代碼或 null }
    async myLooks() {
      await userId();
      const { data, error } = await reader.ask('my_looks');
      if (error) throw Object.assign(new Error('讀取男女外觀失敗'), { notReady: error.code === 'PGRST202' });
      return data || {};
    },
    // 12-24 配件和「我的 3 格造型」一起存（supabase/086）：equip、mine 給 null＝不動。回傳 true＝配件和 3 格也存進去了；086 還沒貼或那兩樣格式不對時，男女外觀照存、回 false
    async setMyLooks(m, f, equip = null, mine = null) {
      await userId();
      const r = await client.rpc('save_my_looks', { p_m: m, p_f: f, p_equip: equip, p_mine: mine });
      if (!r.error) return true;
      if (r.error.code !== 'PGRST202') { if (!/bad (equip|mine)/.test(r.error.message || '')) throw new Error('男女外觀存進帳號失敗'); console.warn('[外觀] 配件或造型格子的格式不對，沒有存進帳號', r.error.message); }
      const { error } = await client.rpc('set_my_looks', { p_m: m, p_f: f });
      if (error) throw Object.assign(new Error('男女外觀存進帳號失敗'), { notReady: error.code === 'PGRST202' });
      return false;
    },
    // 12-07 遊玩時數（037）：每 60 秒回報一次在線，秒數由資料庫自己算；還沒執行 037 時回 null、不丟錯
    async onlinePing() { await userId(); const { data, error } = await client.rpc('online_ping'); return error ? null : data; },
    async setWheel(w) { await userId(); const { error } = await client.rpc('set_wheel', { p_wheel: w }); if (error) throw new Error('T 輪盤儲存失敗'); },
    // 球隊（004 + 019_team_guild.sql）：op 對到資料庫函式，錯誤轉成中文
    async team(op, arg) {
      const me = await userId();
      // 12-16 省 Supabase 流量：「我的球隊」「穿第幾件」換頁（大廳↔比賽）5 分鐘內用這個分頁存的；arg＝'fresh' 一定重讀（球隊頁打開時）；其他球隊操作都清掉
      const ck = `vb.c.team.${op}.${me}`, cacheable = op === 'mine' || op === 'myWear';
      if (cacheable && arg !== 'fresh') { try { const c = JSON.parse(sessionStorage.getItem(ck) || 'null'); if (c && Date.now() - c.at < 300000) return c.v; } catch { /* 沒存或壞掉：重讀 */ } }
      if (!cacheable && !['list', 'applications', 'history', 'chat', 'warStatus'].includes(op)) { clearTeamCache(); reader.drop(); }   // 只讀的不用清
      if (cacheable) arg = undefined;
      const a = arg || {};
      const call = {
        mine: ['my_team'], create: ['create_team', { p_name: arg }], leave: ['leave_team'], jersey: ['set_team_jersey', { p_jersey: arg }],
        list: ['team_list', { p_query: arg || '' }], apply: ['apply_team', { p_team: arg }], cancelApply: ['cancel_application', { p_team: arg }],
        applications: ['team_applications'], decide: ['decide_application', { p_user: a.user, p_accept: !!a.accept }],
        kick: ['kick_member', { p_user: arg }], role: ['set_member_role', { p_user: a.user, p_role: a.role }], transfer: ['transfer_owner', { p_user: arg }],
        disband: ['disband_team'], rename: ['set_team_name', { p_name: arg }], open: ['set_team_open', { p_open: !!arg }],
        post: ['post_notice', { p_body: a.body, p_pinned: !!a.pinned }], unpost: ['delete_notice', { p_id: arg }], pin: ['pin_notice', { p_id: a.id, p_pinned: !!a.pinned }],
        donate: ['donate_coins', { p_amount: arg }], history: ['my_team_history'],
        jerseys: ['set_team_jerseys', { p_list: arg }], wear: ['set_team_wear', { p_idx: arg }], myWear: ['my_team_wear'],
        chat: ['team_chat_since', { p_after: arg || 0 }], say: ['send_team_chat', { p_body: arg }],
        buy: ['team_buy', { p_item: a.item, p_arg: a.arg ?? null }], badge: ['set_team_badge', { p_badge: arg ?? null }], crest: ['set_team_crest', { p_crest: arg }],
        warStatus: ['war_status'], warQueue: ['war_join_queue'], warLeave: ['war_leave_queue'], warReport: ['war_report', { p_won: !!arg }],
      }[op];
      if (!call) throw new Error('不認得的球隊操作：' + op);
      const { data, error } = await reader.ask(...call);
      if (error) throw new Error(teamError(error));
      if (cacheable) { try { sessionStorage.setItem(ck, JSON.stringify({ at: Date.now(), v: data ?? null })); } catch { /* 存不下就算了 */ } }
      return data;
    },
    // WEB-011 好友、私訊（server/supabase/005_friends.sql）：通用呼叫，錯誤轉成中文
    async rpc(name, args = {}) {
      await userId();
      const { data, error } = await reader.ask(name, args);
      if (error) {
        const m = error.message || '';
        if (name === 'public_profile') throw new Error(error.code === 'PGRST202' ? '個人檔案功能還沒開通' : '個人檔案暫時連不上，請稍後重試');
        throw new Error(error.code === 'PGRST202' ? '好友功能還沒開通' : m.includes('no user') ? '找不到這個暱稱' : m.includes('self') ? '不能加自己好友' : m.includes('too many') ? '好友數量到上限了' : m.includes('not friends') ? '要先成為好友才能私訊' : m.includes('too fast') ? '訊息傳太快了，休息一下' : m.includes('bad text') ? '訊息要 1～300 字' : '好友功能暫時連不上');
      }
      return data;
    },
    // WEB-008 刪除帳號：只能刪自己（server/supabase/003_delete_account.sql），刪完把本機登入狀態也清掉
    async deleteAccount() {
      await userId();
      const { error } = await client.rpc('delete_my_account');
      if (error) throw new Error(error.code === 'PGRST202' ? '刪除帳號功能還沒開通，請稍後再試。' : '刪除帳號失敗，請確認網路後重試。');
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      profile = null;
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw new Error('登出失敗，請確認網路後重試。');
      profile = null;
    }
  };
}

function loadSupabase() {
  if (globalThis.supabase?.createClient) return Promise.resolve(globalThis.supabase);
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = new URL('./vendor/supabase-2.49.1/supabase.js', import.meta.url).href;
    el.onload = () => (globalThis.supabase?.createClient ? resolve(globalThis.supabase) : reject(new Error('supabase')));
    el.onerror = reject; document.head.appendChild(el);
  });
}
let servicePromise;
export async function getAccountService() {
  authMode();
  if (!servicePromise) servicePromise = (async () => {
    // 12-05 資安：登入程式庫改放自己網站（js/vendor），不再從 esm.sh 載入——外部網站被入侵就能偷登入憑證
    const { createClient } = await loadSupabase();
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, debug: false },
      global: { fetch: (input, init = {}) => fetch(input, { ...init, signal: init.signal || AbortSignal.timeout(15000) }) }
    });
    return createAccountService(client);
  })().catch(() => { servicePromise = null; throw new Error('登入服務載入失敗，請確認網路後重試。'); });
  return servicePromise;
}
// r2 → r1（跟 js/real-look.js 的 realToR1 一樣；這個檔案檢查時會單獨載入，不能 import 別的檔）
function realToR1(code) { return typeof code === 'string' && /^r2[0-9a-z]{12}\d{2}$/.test(code) ? 'r1' + code.slice(2, 11) + code.slice(14, 16) : code; }
