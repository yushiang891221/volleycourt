// 球隊主頁（像公會）：企劃見 docs/企劃-球隊系統.md；資料庫見 supabase/019_team_guild.sql
// 有球隊：上方隊名／等級／經驗條／人數／資金，分頁 主頁（公佈欄、動態、捐金幣）、成員（管理、申請審核）、球衣、商店、聊天、球隊戰、所有隊伍（只能看；預設先進自己的隊）
// 沒球隊：左邊大卡＝創立（Lv5＋1000 金幣），右邊＝所有隊伍（Lv3 可以申請加入）；12-14 使用者：拿掉邀請碼、沒球隊不顯示等級表
// 12-21 使用者「球隊的頁面也要做成全部單獨的頁面」「應該是要改成自己一個像是比賽那樣」：整頁（背景＝木地板練球室＝球隊的主場），左邊大卡＝隊徽／隊名／等級／資金／捐款，右邊分頁；介面不放 emoji（隊徽本身除外）
// openTeamHub({ api, progress }) 的 api／progress 可以換成假的（檢查用）
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
import { maskText, hasEmoji, EMOJI_NAME_MSG, badSlur, NAME_MSG } from './profanity.js';   // 12-11 聊天髒話打星號
export const TEAM_CREATE_COST = 1000, TEAM_LEVEL_REQ = 3, TEAM_CREATE_LV = 5;   // 12-21 加入 Lv3、創立 Lv5（supabase/068），金幣不變
export const TEAM_LEVELS = [   // 跟 019 SQL 的 team_level／team_cap 一樣
  { lv: 1, exp: 0, cap: 10, jerseys: 1, open: '公佈欄、聊天室、球衣 1 件' },
  { lv: 2, exp: 3000, cap: 15, jerseys: 2, open: '球隊商店' },
  { lv: 3, exp: 8000, cap: 20, jerseys: 3, open: '球隊戰' },
  { lv: 4, exp: 15000, cap: 25, jerseys: 4, open: '更多花紋（商店）' },
  { lv: 5, exp: 25000, cap: 30, jerseys: 5, open: '球隊徽章外框' },
];
export const ROLE_NAME = { owner: '隊長', vice: '副隊長', member: '隊員' };
import { badgeIcon } from './emoji-compat.js';   // 舊徽章：資料庫存的是舊字，顯示時換成彩色隊徽
import { crestSvg } from './team-crest.js';   // 12-24 自己設計的隊徽（零件拼的）
import { crestDesigner, CREST_CSS } from './team-crest-designer.js';
import { artIcon } from './art-icons.js';
import { uiIcon } from './ui-icons.js';
const TABS = [['home', '主頁'], ['members', '成員'], ['jersey', '球衣'], ['shop', '商店'], ['chat', '聊天'], ['war', '球隊戰'], ['teams', '所有隊伍']];
// 動態的說法
export function logText(l) {
  const a = esc(l.actor || '有人'), t = esc(l.target || '某人');
  return { create: `${a} 建立了球隊`, join: `${a} 加入了球隊`, leave: `${a} 離開了球隊`, kick: `${a} 把 ${t} 移出球隊`, vice: `${a} 把 ${t} 升為副隊長`,
    warmatch: `球隊戰配到對手「${esc(l.data?.vs)}」`, warwin: `球隊戰贏了「${esc(l.data?.vs)}」（+25 積分、+500 經驗）`, warloss: `球隊戰輸給「${esc(l.data?.vs)}」（+100 經驗）`,
    member: `${a} 把 ${t} 改為隊員`, jersey: `${a} 更新了球隊球衣`, buy: l.data?.item === 'crest' ? `${a} 設計了新的隊徽` : `${a} 用 ${Number(l.data?.price || 0).toLocaleString()} 球隊資金買了${{ jersey_slot: '額外球衣格', cap5: '擴充人數', gold: '金色隊名', badge: '徽章 ' + artIcon('team', badgeIcon(l.data?.arg)) }[l.data?.item] || '東西'}`, owner: `${t} 成為新的隊長`, rename: `${a} 把隊名改成「${esc(l.data?.name)}」`, levelup: `球隊升到 Lv${l.data?.level}！`,
    donate: `${a} 捐了 ${Number(l.data?.amount || 0).toLocaleString()} 金幣` }[l.kind] || esc(l.kind);
}
const when = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const day = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('zh-TW'); };
const online = (seen) => seen && Date.now() - new Date(seen).getTime() < 3 * 60 * 1000;   // 3 分鐘內在大廳出現過

const CSS = `
#team-hub{width:min(1180px,96vw);height:min(780px,92vh);max-width:none;max-height:none;padding:0;border:1px solid #2c3b52;border-radius:14px;background:#0f1826;color:#e5edf7;overflow:hidden}
#team-hub *{box-sizing:border-box}#team-hub::backdrop{background:#000a}
#team-hub form{display:flex;flex-direction:column;height:100%;margin:0}
.th-top{display:flex;align-items:center;gap:14px;padding:12px 20px;border-bottom:1px solid #22314a}
.th-top h2{margin:0;font-size:20px;color:#fff}.th-back{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;padding:0 6px}
.th-badge{padding:2px 10px;border-radius:999px;background:#f2b705;color:#16202e;font-weight:800;font-size:13px}
.th-bar{flex:1;max-width:260px;height:10px;border-radius:6px;background:#22314a;overflow:hidden}.th-bar i{display:block;height:100%;background:linear-gradient(90deg,#f07c24,#f2b705)}
.th-stat{color:#b9c8d6;font-size:14px;white-space:nowrap}.th-stat b{color:#fff}
.th-tabs{display:flex;gap:4px;padding:8px 16px 0;border-bottom:1px solid #22314a}
.th-tabs button{padding:10px 16px;border:0;border-bottom:3px solid transparent;background:none;color:#b9c8d6;font:inherit;font-size:15px;cursor:pointer}
.th-tabs button[aria-selected=true]{color:#fff;font-weight:700;border-bottom-color:#f07c24}
.th-body{flex:1;overflow:auto;padding:16px 20px}
.th-cols{display:grid;grid-template-columns:1.3fr 1fr;gap:16px}
.th-box{background:#152236;border:1px solid #26384c;border-radius:12px;padding:14px 16px;margin-bottom:14px}
.th-box h3{margin:0 0 10px;font-size:16px;color:#fff}
.th-note{color:#8fa6ba;font-size:13px;margin:6px 0}.th-err{min-height:20px;color:#ff9c8a;font-size:14px;margin:0 20px 8px}
.th-ok{color:#7ee2a8}
.th-notice{padding:10px 12px;border-radius:10px;background:#1b2b40;margin-bottom:8px;white-space:pre-wrap;line-height:1.5}
.th-notice.pin{border:1px solid #f2b705;background:#2a2f24}.th-notice small{display:block;color:#8fa6ba;margin-top:4px}
.th-notice .th-mini{float:right;margin-left:6px}
.th-log{list-style:none;margin:0;padding:0}.th-log li{padding:6px 0;border-bottom:1px solid #1f2e42;font-size:14px}.th-log small{color:#8fa6ba;margin-left:8px}
#team-hub textarea,#team-hub input[type=text],#team-hub input[type=number]{width:100%;padding:8px 10px;border-radius:8px;border:1px solid #3b5368;background:#0c1522;color:#fff;font:inherit;font-size:15px}
#team-hub textarea{min-height:70px;resize:vertical}
#team-hub button.th-btn{padding:7px 14px;border-radius:9px;border:1px solid #4b647c;background:#1d2c3e;color:#fff;font:inherit;font-size:14px;cursor:pointer}
#team-hub button.th-btn.orange{background:#f07c24;border-color:#f07c24;font-weight:700}#team-hub button.th-btn.red{background:#5c1f22;border-color:#a33}
#team-hub button.th-btn:disabled{opacity:.5;cursor:default}
.th-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}
#team-hub label{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px;margin:0;font-size:14px;color:#dfe8f1;text-align:left}
#team-hub label input[type=checkbox]{width:auto;margin:0}
.th-table{width:100%;border-collapse:collapse;font-size:14px}.th-table th{text-align:left;color:#8fa6ba;font-weight:500;padding:6px 8px;border-bottom:1px solid #26384c}
.th-table td{padding:8px;border-bottom:1px solid #1f2e42;vertical-align:middle}
.th-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#3a4a5e;margin-right:6px}.th-dot.on{background:#3ddc84}
.th-role{padding:1px 8px;border-radius:999px;font-size:12px;background:#26384c}.th-role.owner{background:#f2b705;color:#16202e}.th-role.vice{background:#3a86c8}
.th-code{font-family:Consolas,monospace;font-size:20px;letter-spacing:3px;color:#f2b705}
.th-soon{text-align:center;padding:60px 20px;color:#b9c8d6}.th-soon b{display:block;font-size:22px;color:#fff;margin-bottom:8px}
.th-levels{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}.th-levels td{padding:4px 6px;border-bottom:1px solid #1f2e42}.th-levels tr.now td{color:#f2b705;font-weight:700}
.th-jerseys{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.th-jersey{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px;border-radius:12px;background:#1b2b40;border:1px solid #26384c;min-height:200px;justify-content:center;text-align:center}
.th-jersey canvas{width:150px;height:auto;aspect-ratio:7/6}.th-jersey small{color:#7ee2a8}.th-jersey.th-slot{border-style:dashed;color:#8fa6ba}
.th-chatbox{display:flex;flex-direction:column;height:calc(100% - 4px);min-height:420px;margin:0}.th-chat{flex:1;overflow:auto;padding:6px 4px;display:flex;flex-direction:column;gap:6px;min-height:240px}
.th-msg{max-width:72%;padding:7px 11px;border-radius:12px;background:#1b2b40;line-height:1.45;word-break:break-word;align-self:flex-start}.th-msg small{display:block;color:#8fa6ba;font-size:12px;margin-bottom:2px}
.th-msg.mine{align-self:flex-end;background:#3a2a17;border:1px solid #f07c2466}
.th-gold{color:#f7c948!important;text-shadow:0 0 10px #f7c94866}
.th-shop{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.th-item{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 10px;border-radius:12px;background:#1b2b40;border:1px solid #26384c;text-align:center}
.th-item.on{border-color:#f2b705}.th-item-ic{font-size:34px;line-height:1.2}.th-item-ic .art-ic{width:62px;height:62px}.th-item small{color:#8fa6ba;min-height:32px}.th-price{color:#f2b705;font-weight:700}
.th-war{padding:10px 0}.th-vs{display:flex;align-items:center;justify-content:center;gap:22px;font-size:22px;margin:6px 0 12px}.th-vs span{color:#f07c24;font-weight:900}
#team-hub button.th-btn.th-big{font-size:18px;padding:12px 28px}
.th-search{display:flex;gap:8px;max-width:460px;margin:0 0 14px}.th-search input{flex:1;min-width:0}.th-search button{flex:none}
.th-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:12px}
.th-tc{display:flex;align-items:center;gap:12px;padding:12px;border-radius:6px;background:var(--pl-row,#1b2b40);border:2px solid var(--po-ink,#101723);box-shadow:4px 4px 0 rgba(16,23,35,.55)}
.th-tc.on{border-color:var(--po-sun,#f2b705)}.th-tc>button{flex:none}
.th-tc-main{flex:1;min-width:0}.th-tc-name{display:flex;align-items:center;gap:8px}.th-tc-name b{min-width:0;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.th-tc-name .th-badge{flex:none}
.th-tc small{display:block;margin-top:4px;color:var(--pl-mute,#8fa6ba);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.th-crest{flex:none;display:grid;place-items:center;width:52px;height:58px;font-size:28px;line-height:1;background:var(--po-teal-d,#14736b);clip-path:polygon(0 0,100% 0,100% 68%,50% 100%,0 68%);padding-bottom:8px}
.th-crest.th-crest-art{background:none;clip-path:none;padding-bottom:0}.th-crest-art .art-ic{width:150%;height:150%;margin:-25%}.th-crest-own .art-ic{width:124%;height:124%;margin:-12%}
.th-crest-txt{background:var(--po-clay,#d8583a);color:var(--po-cream,#fff4df);font-size:26px;font-weight:900}
.th-create{display:flex;flex-direction:column;align-items:center;gap:14px;width:min(380px,100%);margin:0 auto;padding:18px 0}
.th-create .th-crest{width:92px;height:104px;font-size:48px;padding-bottom:14px}
html.m-touch .th-create{gap:8px;padding:0}html.m-touch .th-create .th-crest{width:56px;height:62px;font-size:28px;padding-bottom:8px}
#team-hub .th-create input{text-align:center;font-size:18px}.th-create .th-big{width:100%}
.th-needs{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%}.th-need{padding:8px;text-align:center;border-radius:6px;border:2px solid var(--po-clay,#a33);background:var(--pl-row,#1b2b40)}
.th-need b{display:block;font-size:16px;color:var(--pl-red,#ff8a73)}.th-need small{color:var(--pl-mute,#8fa6ba)}.th-need.ok{border-color:var(--po-teal,#1e9489)}.th-need.ok b{color:var(--pl-green,#5fd3c5)}
/* ===== 12-21 整頁球隊（跟比賽頁同一套：整個畫面＋實景背景；背景＝木地板練球室＝球隊的主場）===== */
html body dialog#team-hub{--ink:#101723;--sun:#FFB81C;--clay:#D8583A;--teal:#1E9489;--cream:#FFF4DF;--mute:#A9B6D1;color:var(--cream);border:0!important;border-radius:0!important;box-shadow:none!important;
  background:radial-gradient(ellipse 60% 55% at 50% 0%,rgba(255,214,140,.16),transparent 70%),linear-gradient(180deg,rgba(5,8,15,.8),rgba(5,8,15,.6) 42%,rgba(5,8,15,.95)),url(assets/img/team/home.jpg) center 45%/cover #05080f!important}
html body dialog#team-hub::backdrop{background:#05080f!important}
html:not(.m-touch) body dialog#team-hub{inset:0!important;width:calc(100vw / var(--z,1))!important;max-width:none!important;height:calc(100dvh / var(--z,1))!important;max-height:none!important;clip-path:none!important;padding:24px 44px 22px!important;overflow:hidden!important}
html:not(.m-touch) body dialog#team-hub[open]{animation:thPageIn .3s ease-out}
@keyframes thPageIn{from{opacity:0;transform:scale(1.025)}}
html body dialog#team-hub>form{display:flex!important;flex-direction:column;height:100%;min-height:0}
html body dialog#team-hub .th-top h2::after{content:'TEAM';margin-left:16px;font:400 15px/1 Anton,sans-serif;letter-spacing:.34em;color:var(--sun);-webkit-text-fill-color:var(--sun);text-shadow:none;vertical-align:.5em}
#team-hub .th-page{flex:1;min-height:0;display:grid;grid-template-columns:minmax(300px,400px) minmax(0,1fr);gap:28px}
#team-hub .th-hero{position:relative;display:flex;flex-direction:column;gap:16px;min-height:0;overflow-y:auto;scrollbar-width:thin;padding:26px 26px 34px;
  background:linear-gradient(165deg,rgba(11,27,58,.95) 0%,rgba(11,27,58,.86) 58%,rgba(216,88,58,.5) 100%);clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),calc(100% - 26px) 100%,0 100%);box-shadow:inset 0 0 0 2px rgba(242,193,78,.55)}
#team-hub .th-hero:empty{display:block}
#team-hub .th-h-kick{display:flex;align-items:center;gap:10px;margin:0;font:400 15px/1 Anton,sans-serif;letter-spacing:.3em;color:var(--sun)}
#team-hub .th-h-kick span{padding:4px 10px;background:var(--sun);color:var(--ink);font:900 13px/1 'Noto Sans TC',sans-serif;letter-spacing:.04em;clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%)}
#team-hub .th-h-id{display:flex;align-items:center;gap:18px}
#team-hub .th-h-id .th-crest{width:104px;height:116px;font-size:54px;padding-bottom:14px;box-shadow:none;filter:drop-shadow(4px 4px 0 var(--ink))}
#team-hub .th-h-idt{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
#team-hub .th-h-name{margin:0;font:900 clamp(28px,2.6vw,42px)/1.1 'Noto Sans TC',sans-serif;color:var(--cream);text-shadow:3px 3px 0 var(--clay),0 6px 24px rgba(0,0,0,.5);word-break:break-all}
#team-hub .th-h-lv{display:flex;align-items:center;gap:10px}#team-hub .th-h-lv .th-bar{flex:1;max-width:none;height:10px}
#team-hub .th-h-exp{color:var(--mute);font-size:13px}
#team-hub .th-h-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#team-hub .th-h-stats div{padding:10px 12px;background:rgba(255,244,223,.08);border-left:3px solid var(--sun)}
#team-hub .th-h-stats b{display:block;font:400 26px/1.1 Anton,sans-serif;color:var(--cream);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#team-hub .th-h-stats b i{font-style:normal;font-size:16px;color:var(--mute)}
#team-hub .th-h-stats small{color:var(--mute);font-size:13px;font-weight:700}
#team-hub .th-h-donate{margin-top:auto;padding:14px;background:rgba(16,23,35,.6);border:1.5px solid rgba(255,244,223,.14)}
#team-hub .th-h-donate b{display:flex;align-items:center;gap:6px;font-size:16px}#team-hub .th-h-donate small{display:block;margin:4px 0 2px;color:var(--mute);font-size:13px}
#team-hub .th-h-donate input{flex:1;min-width:0}
#team-hub .th-ic{width:1.15em;height:1.15em;flex:none;vertical-align:-.2em;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#team-hub .th-item-ic .th-ic{width:38px;height:38px;color:var(--sun)}
#team-hub .th-price{display:inline-flex;align-items:center;gap:4px}
#team-hub .th-hero .th-create{align-items:stretch;width:100%;padding:0;gap:14px;text-align:center}#team-hub .th-hero .th-create .th-crest{align-self:center;width:110px;height:124px;font-size:56px;filter:drop-shadow(4px 4px 0 var(--ink))}
#team-hub .th-hero .th-create .th-h-name{font-size:30px}
#team-hub .th-main{display:flex;flex-direction:column;min-height:0;min-width:0}
#team-hub .th-main .th-tabs{flex:none;flex-wrap:wrap;padding:0!important;margin:0 0 4px}#team-hub .th-main .th-tabs:empty{display:none}
#team-hub .th-main .th-err{margin:4px 0;min-height:22px}
#team-hub .th-main .th-body{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;padding:6px 6px 8px 0}
#team-hub .th-box{background:rgba(11,27,58,.86)}
#team-hub .th-box h3{display:flex;align-items:center;gap:10px;font-size:18px}#team-hub .th-box h3::before{content:'';width:5px;height:18px;background:var(--sun);flex:none}
#team-hub .th-sec{display:flex;align-items:center;gap:12px;margin:0 0 12px;flex:none;color:var(--cream);font:900 20px/1.2 'Noto Sans TC',sans-serif;letter-spacing:.06em}#team-hub .th-sec::after{content:'';flex:1;height:1px;background:rgba(255,244,223,.16)}
#team-hub .th-search{max-width:none;flex-wrap:wrap}#team-hub .th-search .th-sec{flex:1 0 100%}#team-hub .th-search input{max-width:360px}
#team-hub .th-pin{margin-right:6px;padding:1px 6px;background:var(--sun);color:var(--ink);font:900 12px/1.4 'Noto Sans TC',sans-serif;font-style:normal}
#team-hub .th-tc{background:rgba(11,27,58,.86)}
#team-hub .th-h-top{display:flex;flex-direction:column;gap:6px}#team-hub .th-h-top>b{color:var(--mute);font-size:13px;letter-spacing:.1em}
#team-hub .th-h-row{display:flex;align-items:center;gap:10px;padding:7px 10px;background:rgba(255,244,223,.05);font-weight:700}
#team-hub .th-h-row i{flex:none;width:22px;font:400 18px/1 Anton,sans-serif;font-style:normal;color:var(--sun)}#team-hub .th-h-row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#team-hub .th-h-row b{font:400 17px/1 Anton,sans-serif;color:var(--cream)}
html.m-touch #team-hub .th-h-top{display:none}
@media (max-height:700px){html:not(.m-touch) #team-hub .th-hero{gap:10px;padding:18px 20px 28px}html:not(.m-touch) #team-hub .th-h-id .th-crest{width:84px;height:94px;font-size:44px}html:not(.m-touch) #team-hub .th-h-stats div{padding:6px 10px}html:not(.m-touch) #team-hub .th-h-row{padding:5px 10px}}
/* 手機：整個畫面，左卡窄一點 */
html.m-touch body dialog#team-hub.m-full>form{display:flex!important;grid-template-columns:none!important}
html.m-touch body dialog#team-hub{background:radial-gradient(ellipse 60% 55% at 50% 0%,rgba(255,214,140,.14),transparent 70%),linear-gradient(180deg,rgba(5,8,15,.82),rgba(5,8,15,.66) 42%,rgba(5,8,15,.95)),url(assets/img/team/home-m.jpg) center 45%/cover #05080f!important}
html.m-touch #team-hub .th-page{grid-template-columns:236px minmax(0,1fr);gap:10px}
html.m-touch #team-hub .th-hero{gap:9px;padding:12px 12px 22px;clip-path:polygon(0 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%)}
html.m-touch #team-hub .th-h-kick{font-size:12px}html.m-touch #team-hub .th-h-kick span{font-size:11px}
html.m-touch #team-hub .th-h-id{gap:10px}html.m-touch #team-hub .th-h-id .th-crest{width:54px;height:60px;font-size:28px;padding-bottom:7px}
html.m-touch #team-hub .th-h-name{font-size:20px;text-shadow:2px 2px 0 var(--clay)}
html.m-touch #team-hub .th-h-stats{gap:5px}html.m-touch #team-hub .th-h-stats div{padding:5px 6px}html.m-touch #team-hub .th-h-stats b{font-size:17px}html.m-touch #team-hub .th-h-stats b i{font-size:12px}html.m-touch #team-hub .th-h-stats small{font-size:11px}
html.m-touch #team-hub .th-h-donate{padding:8px}html.m-touch #team-hub .th-h-donate small{font-size:11px}
html.m-touch #team-hub .th-hero .th-create{gap:7px}html.m-touch #team-hub .th-hero .th-create .th-crest{width:56px;height:62px;font-size:28px}html.m-touch #team-hub .th-hero .th-create .th-h-name{font-size:19px}
html.m-touch body dialog#team-hub.m-full .th-main .th-tabs{flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;width:auto!important;padding:0 0 2px!important;border:0!important;overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none}
html.m-touch body dialog#team-hub.m-full .th-main .th-tabs button{width:auto!important;min-height:32px!important;padding:3px 12px!important;text-align:center!important;justify-content:center!important}
html.m-touch #team-hub .th-main .th-err{min-height:0;margin:2px 0}html.m-touch #team-hub .th-main .th-err:empty{display:none}
html.m-touch #team-hub .th-table th,html.m-touch #team-hub .th-table td{padding:5px 4px;font-size:12px}html.m-touch #team-hub .th-table tr>:nth-child(5){display:none}
html.m-touch #team-hub .th-role{white-space:nowrap}html.m-touch #team-hub .th-table .th-btn{padding:4px 8px!important;font-size:12px!important;margin:2px 0}
html.m-touch #team-hub .th-box{padding:10px 12px;margin-bottom:8px}html.m-touch #team-hub .th-box h3{font-size:15px;margin-bottom:6px}
html.m-touch #team-hub .th-cols{grid-template-columns:1fr;gap:0}
html.m-touch #team-hub .th-sec{font-size:16px;margin-bottom:8px}
html.m-touch #team-hub .th-need{padding:5px 4px}html.m-touch #team-hub .th-need b{font-size:13px;white-space:nowrap}html.m-touch #team-hub .th-need small{font-size:11px}
`;

let openNow = false;
export async function openTeamHub({ api, progress } = {}) {
  if (openNow) return; openNow = true;
  if (!document.getElementById('th-css')) { const s = document.createElement('style'); s.id = 'th-css'; s.textContent = CSS + CREST_CSS; document.head.append(s); }
  const P = progress || await import('./progress.js');
  const call = api || ((op, arg) => P.teamApi(op, arg));
  const dlg = document.createElement('dialog'); dlg.id = 'team-hub'; dlg.setAttribute('aria-labelledby', 'th-title');
  dlg.innerHTML = '<form method="dialog"><header class="th-top"></header><div class="th-page"><aside class="th-hero"></aside><section class="th-main"><nav class="th-tabs" role="tablist"></nav><p class="th-err" role="status"></p><div class="th-body"></div></section></div></form>';
  document.body.append(dlg);
  const $q = (s) => dlg.querySelector(s);
  let team = null, prog = {}, tab = 'home', draft = '', apps = [], list = [], listReady = false, listErr = '', query = '', chat = [], chatTimer = 0, chatBusy = false, war = null, warTimer = 0;
  let crestDraft = '';   // 隊徽設計到一半（換分頁再回來接著改）
  const say = (t, good = false) => { const e = $q('.th-err'); e.textContent = t || ''; e.classList.toggle('th-ok', good); };
  const run = async (fn, okText) => { say(''); try { const r = await fn(); if (okText && r !== false) say(okText, true); }   /* 回傳 false＝玩家按了取消，不顯示成功訊息 */ catch (x) { say((x && x.message) || '操作失敗'); } };
  const reload = async () => {
    try { prog = (await P.loadProgress({ force: true })) || P.cachedProgress?.() || prog; } catch {}   // 球隊操作（捐款等）後重讀：一定要最新
    team = await call('mine', 'fresh');   // 12-16 球隊頁打開一定重讀（換頁用的 5 分鐘暫存不算）
    if (team) team.myWear = await call('myWear', 'fresh').catch(() => -1);
    apps = team && ['owner', 'vice'].includes(team.myRole) ? await call('applications').catch(() => []) : [];
    if (!team || tab === 'teams') await loadList();
    draw();
  };
  const loadList = async () => { listErr = ''; list = (await call('list', query).catch((x) => { listErr = (x && x.message) || '請稍後再試'; return []; })) || []; listReady = true; };
  const isMgr = () => team && ['owner', 'vice'].includes(team.myRole), isOwner = () => team && team.myRole === 'owner';

  // ---------- 上方 ----------
  const TOP = '<button class="th-back" aria-label="關閉">←</button><h2 id="th-title">球隊</h2>';
  const drawTop = () => { $q('.th-top').innerHTML = TOP; };
  const coinIc = '<svg class="th-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 9.5h3.8a1.7 1.7 0 0 1 0 3.4h-2.6a1.7 1.7 0 0 0 0 3.4h3.8"/></svg>';
  const drawHero = () => {
    const h = $q('.th-hero');
    if (!team) {   // 沒球隊：創立大卡
      const lv = P.levelOf ? P.levelOf(prog.exp | 0) : 1, coins = prog.coins | 0, okLv = lv >= TEAM_CREATE_LV, okCoin = coins >= TEAM_CREATE_COST;
      const need = (ok, label, now) => `<div class="th-need${ok ? ' ok' : ''}"><b>${ok ? '✓' : '✗'} ${label}</b><small>目前 ${now}</small></div>`;
      h.innerHTML = `<p class="th-h-kick">CREATE</p><div class="th-create">${crest('', draft || '隊')}<h3 class="th-h-name">創立你的球隊</h3>
        <input type="text" id="th-name" maxlength="12" placeholder="隊名（2～12 字）" aria-label="隊名" value="${esc(draft)}">
        <div class="th-needs">${need(okLv, `Lv${TEAM_CREATE_LV}`, `Lv${lv}`)}${need(okCoin, `${TEAM_CREATE_COST.toLocaleString()} 金幣`, `${coins.toLocaleString()}`)}</div>
        <button type="button" class="th-btn orange th-big" data-op="create" data-why="${okLv ? '金幣不夠' : '等級不夠'}" ${okLv && okCoin ? '' : 'disabled'}>創立球隊</button>
        <p class="th-note">Lv${TEAM_LEVEL_REQ} 就可以申請加入右邊的隊伍</p></div>`;
      return;
    }
    const cur = TEAM_LEVELS[team.level - 1], pct = team.next ? Math.round(((team.exp - cur.exp) / (team.next - cur.exp)) * 100) : 100;
    const on = team.members.filter((m) => online(m.seen)).length;
    h.innerHTML = `<p class="th-h-kick">MY TEAM<span>${ROLE_NAME[team.myRole] || ''}</span></p>
      <div class="th-h-id">${crest(team.badge, team.name)}<div class="th-h-idt"><h3 class="th-h-name${team.gold_name ? ' th-gold' : ''}">${esc(team.name)}</h3>
        <div class="th-h-lv"><span class="th-badge">Lv${team.level}</span><span class="th-bar" title="球隊經驗"><i style="width:${pct}%"></i></span></div>
        <small class="th-h-exp">經驗 ${Number(team.exp).toLocaleString()}${team.next ? ` / ${team.next.toLocaleString()}` : '（最高等級）'}</small></div></div>
      <div class="th-h-stats"><div><b>${team.members.length}<i>/${team.cap}</i></b><small>成員</small></div><div><b>${on}</b><small>在線</small></div><div><b>${Number(team.funds).toLocaleString()}</b><small>球隊資金</small></div></div>
      <div class="th-h-top"><b>貢獻最多</b>${[...team.members].sort((x, y) => Number(y.contrib) - Number(x.contrib)).slice(0, 3).map((m, i) => `<div class="th-h-row"><i>${i + 1}</i><span><span class="th-dot${online(m.seen) ? ' on' : ''}"></span>${esc(m.nickname)}</span><b>${Number(m.contrib).toLocaleString()}</b></div>`).join('')}</div>
      <div class="th-h-donate"><b>${coinIc}捐金幣給球隊</b><small>你有 ${(prog.coins | 0).toLocaleString()}・捐 1 金幣＝1 球隊經驗＋1 球隊資金</small>
        <div class="th-row"><input type="number" id="th-amount" min="1" max="100000" step="1" placeholder="金額" aria-label="捐款金額"><button type="button" class="th-btn orange" data-op="donate">捐款</button></div></div>`;
  };
  // ---------- 沒有球隊：分頁 搜尋（有哪些隊伍）／創立 ----------
  const badgeArt = (badge, name) => crestSvg(badge || '', name) || artIcon('team', badgeIcon(badge));
  const crest = (badge, name) => { const art = badgeArt(badge, name); return `<span class="th-crest${art ? ' th-crest-art' : ' th-crest-txt'}${art && !badgeIcon(badge) ? ' th-crest-own' : ''}" aria-hidden="true">${art || esc([...(name || '')][0] || '?')}</span>`; };   // 有徽章用徽章，沒有就用隊名第一個字
  const teamCard = (t, lv) => {
    const why = lv < TEAM_LEVEL_REQ ? `Lv${TEAM_LEVEL_REQ} 才能申請` : !t.open ? '不開放' : t.members >= t.cap ? '已滿' : '';
    const mine = team && t.id === team.id;
    return `<article class="th-tc${t.applied || mine ? ' on' : ''}">${crest(t.badge, t.name)}
      <div class="th-tc-main"><div class="th-tc-name"><b class="${t.gold ? 'th-gold' : ''}">${esc(t.name)}</b><span class="th-badge">Lv${t.level}</span></div><small>隊長 ${esc(t.owner)}・${t.members} / ${t.cap} 人</small></div>
      ${team ? (mine ? '<button type="button" class="th-btn" data-tab="home">我的隊伍</button>' : '') : t.applied ? `<button type="button" class="th-btn" data-op="cancelApply" data-id="${esc(t.id)}">取消申請</button>` : `<button type="button" class="th-btn orange" data-op="apply" data-id="${esc(t.id)}" ${why ? 'disabled' : ''}>${why || '申請加入'}</button>`}</article>`;
  };
  const noPanes = {
    find: (lv) => `<div class="th-search">${team ? '' : '<h3 class="th-sec">所有隊伍</h3>'}<input type="text" id="th-q" maxlength="12" placeholder="搜尋隊名" aria-label="搜尋隊名" value="${esc(query)}"><button type="button" class="th-btn orange" data-op="search">搜尋</button></div>
      ${list.length ? `<div class="th-list">${list.map((t) => teamCard(t, lv)).join('')}</div>`
        : !listReady ? '<p class="th-note">載入中…</p>'
        : listErr ? `<div class="th-soon"><b>隊伍載入失敗</b>${esc(listErr)}<p><button type="button" class="th-btn" data-op="search">再試一次</button></p></div>`
        : query ? `<div class="th-soon"><b>找不到「${esc(query)}」</b><p><button type="button" class="th-btn" data-op="allTeams">看全部隊伍</button></p></div>`
        : '<div class="th-soon"><b>還沒有隊伍</b><p><button type="button" class="th-btn orange" data-op="focusName">創立第一支</button></p></div>'}`,
  };
  const drawNoTeam = () => {
    $q('.th-tabs').innerHTML = '';
    $q('.th-body').innerHTML = noPanes.find(P.levelOf ? P.levelOf(prog.exp | 0) : 1);
  };
  const levelTable = (now) => `<table class="th-levels">${TEAM_LEVELS.map((l) => `<tr class="${l.lv === now ? 'now' : ''}"><td>Lv${l.lv}</td><td>${l.exp.toLocaleString()} 經驗</td><td>${l.cap} 人</td><td>球衣 ${l.jerseys} 件</td><td>開放：${l.open}</td></tr>`).join('')}</table>`;
  // ---------- 有球隊：分頁 ----------
  const drawTabs = () => { $q('.th-tabs').innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${n}${k === 'members' && apps.length ? ` (${apps.length})` : ''}</button>`).join(''); };
  const panes = {
    home: () => `<div class="th-cols"><div>
      <div class="th-box"><h3>公佈欄</h3>${isMgr() ? `<textarea id="th-post" maxlength="200" placeholder="寫給全隊的公告（最多 200 字）"></textarea>
          <div class="th-row"><label><input type="checkbox" id="th-pin"> 置頂</label><button type="button" class="th-btn orange" data-op="post">發佈</button></div>` : ''}
        <div style="margin-top:10px">${team.board.length ? team.board.map((b) => `<div class="th-notice${b.pinned ? ' pin' : ''}">${isMgr() ? `<button type="button" class="th-btn th-mini" data-op="unpost" data-id="${b.id}">刪除</button><button type="button" class="th-btn th-mini" data-op="pin" data-id="${b.id}" data-pinned="${!b.pinned}">${b.pinned ? '取消置頂' : '置頂'}</button>` : ''}${b.pinned ? '<em class="th-pin">置頂</em>' : ''}${esc(b.body)}<small>${esc(b.author)}・${when(b.at)}</small></div>`).join('') : '<p class="th-note">還沒有公告。</p>'}</div></div>
      </div><div>
      <div class="th-box"><h3>球隊動態</h3><ul class="th-log">${team.log.length ? team.log.map((l) => `<li>${logText(l)}<small>${when(l.at)}</small></li>`).join('') : '<li class="th-note">還沒有動態。</li>'}</ul></div>
    </div></div>
    <div class="th-box"><h3>球隊等級</h3>${levelTable(team.level)}</div>`,
    members: () => `${isMgr() && apps.length ? `<div class="th-box"><h3>申請加入（${apps.length}）</h3><table class="th-table"><tr><th>暱稱</th><th>等級</th><th>申請時間</th><th></th></tr>${apps.map((a) => `<tr><td>${esc(a.nickname)}</td><td>Lv${a.level}</td><td>${when(a.at)}</td>
        <td><button type="button" class="th-btn orange" data-op="accept" data-id="${esc(a.id)}">同意</button> <button type="button" class="th-btn" data-op="reject" data-id="${esc(a.id)}">拒絕</button></td></tr>`).join('')}</table></div>` : ''}
      <div class="th-box"><h3>成員（${team.members.length} / ${team.cap}）</h3><table class="th-table"><tr><th>暱稱</th><th>職位</th><th>等級</th><th>貢獻</th><th>加入</th><th></th></tr>
        ${team.members.map((m) => `<tr><td><span class="th-dot${online(m.seen) ? ' on' : ''}"></span>${esc(m.nickname)}</td><td><span class="th-role ${m.role}">${ROLE_NAME[m.role]}</span></td><td>Lv${m.level}</td><td>${Number(m.contrib).toLocaleString()}</td><td>${day(m.joined)}</td><td>${memberActions(m)}</td></tr>`).join('')}</table>
        <p class="th-note">綠點＝最近 3 分鐘在線。貢獻＝算進球隊的比賽經驗＋捐的金幣。</p></div>
      <div class="th-box"><h3>${isOwner() ? '隊長設定' : '我的球隊'}</h3>
        ${isOwner() ? `<div class="th-row"><input type="text" id="th-rename" maxlength="12" value="${esc(team.name)}" style="max-width:220px"><button type="button" class="th-btn" data-op="rename">改隊名</button></div>` : ''}
        ${isMgr() ? `<div class="th-row"><label><input type="checkbox" id="th-open" ${team.open ? 'checked' : ''}> 開放申請加入</label></div>` : ''}
        <div class="th-row"><button type="button" class="th-btn red" data-op="leave">離開球隊</button>${isOwner() ? '<button type="button" class="th-btn red" data-op="disband">解散球隊</button>' : ''}</div>
        </div>`,
    jersey: () => {
      const n = team.jerseyCap || TEAM_LEVELS[team.level - 1].jerseys, list = team.jerseys || [];   // 等級＋商店買的球衣格
      return `<div class="th-box"><h3>球隊球衣（${list.length} / ${n} 件）</h3>
        <div class="th-jerseys">${Array.from({ length: n }, (_, i) => list[i]
          ? `<div class="th-jersey"><canvas data-jt="${i}"></canvas><b>球隊球衣 ${i + 1}</b>${team.myWear === i ? '<small>✓ 你正在穿</small>' : ''}<div class="th-row">
              <button type="button" class="th-btn${team.myWear === i ? '' : ' orange'}" data-op="wearJ" data-id="${i}">${team.myWear === i ? '脫下' : '穿這件'}</button>
              ${isMgr() ? `<button type="button" class="th-btn" data-op="designJ" data-id="${i}">修改</button><button type="button" class="th-btn red" data-op="dropJ" data-id="${i}">刪除</button>` : ''}</div></div>`
          : `<div class="th-jersey th-slot">${isMgr() && i === list.length ? `<button type="button" class="th-btn orange" data-op="designJ" data-id="${i}">＋ 設計第 ${i + 1} 件</button>` : `<span>${i < list.length + 1 ? '還沒設計' : '空格'}</span>`}</div>`).join('')}
        ${TEAM_LEVELS[team.level] ? `<div class="th-jersey th-slot"><span>球隊 Lv${team.level + 1} 多 1 件</span></div>` : ''}</div></div>`;
    },
    shop: () => {
      if (team.level < 2) return soon('球隊商店', '球隊 Lv2 解鎖。用球隊資金（隊員捐的金幣）買全隊共用的東西。');
      const owner = isOwner(), funds = Number(team.funds), owned = team.badges || [];
      const item = (key, arg, icon, name, desc, price, have, max) => { const full = have >= max, poor = funds < price;
        return `<div class="th-item"><span class="th-item-ic">${icon}</span><b>${name}</b><small>${desc}</small><span class="th-price">${coinIc}${price.toLocaleString()}</span>
          <button type="button" class="th-btn orange" data-op="buy" data-id="${key}" data-arg="${esc(arg || '')}" data-name="${esc(name)}" data-price="${price}" data-why="${full ? '' : owner ? '球隊資金不夠' : '只有隊長可以買'}" ${!owner || full || poor ? 'disabled' : ''}>${full ? (max > 1 ? `已買滿（${have}/${max}）` : '已擁有') : max > 1 ? `購買（${have}/${max}）` : '購買'}</button></div>`; };
      return `<div class="th-box"><h3>球隊商店</h3><p class="th-note">球隊資金 ${funds.toLocaleString()}</p>
        <div class="th-shop">
          ${item('jersey_slot', '', IC.shirt, '額外球衣格', '球隊多 1 件球衣可以設計', 2000, team.extra_jerseys | 0, 3)}
          ${item('cap5', '', IC.people, '擴充人數', '人數上限 +5', 3000, (team.extra_cap | 0) / 5, 2)}
          ${item('gold', '', IC.star, '金色隊名', '隊名在球隊主頁和找球隊列表變成金色', 5000, team.gold_name ? 1 : 0, 1)}
        </div></div>
        <div class="th-box"><h3>隊徽</h3><div class="th-row">${owned.length ? '' : crest(team.badge, team.name)}${isMgr() ? '<button type="button" class="th-btn orange" data-op="crest">設計隊徽</button>' : '<span class="th-note">隊長、副隊長可以設計</span>'}</div>
        ${owned.length ? `<div class="th-shop" style="margin-top:12px">${owned.map((b) => { const on = team.badge === b, art = badgeArt(b, team.name);
          return art ? `<div class="th-item${on ? ' on' : ''}"><span class="th-item-ic">${art}</span><b>${on ? '使用中' : '已擁有'}</b>${isMgr() ? `<button type="button" class="th-btn" data-op="badge" data-arg="${on ? '' : esc(b)}">${on ? '不顯示' : '換成這個'}</button>` : ''}</div>` : ''; }).join('')}</div>` : ''}</div>`;
    },
    chat: () => `<div class="th-box th-chatbox"><h3>球隊聊天室</h3><div class="th-chat" aria-live="polite"></div>
      <div class="th-row"><input type="text" id="th-say" maxlength="200" placeholder="說點什麼（Enter 送出，最多 200 字）"><button type="button" class="th-btn orange" data-op="say">送出</button></div>
      <p class="th-note">只有隊員看得到；留最近 100 則。</p></div>`,
    teams: () => noPanes.find(TEAM_LEVEL_REQ),   // 已經有隊的人：只能看，卡片上沒有申請按鈕
    war: () => {
      const st = war;
      if (!st) return '<div class="th-soon"><b>球隊戰</b>載入中…</div>';
      if (st.level < 3) return soon('球隊戰', `球隊 Lv3 解鎖（現在 Lv${st.level}）：排隊配對等級差不多的球隊，6 對 6 比賽。`);
      const rec = st.record, w = st.war, claimText = (c) => (c == null ? '還沒回報' : c === w.me ? '我們贏' : '對方贏');
      const head = `<div class="th-box"><h3>球隊戰</h3><p class="th-note">戰績 <b>${rec.wins}</b> 勝 <b>${rec.losses}</b> 敗・積分 <b>${rec.points}</b>（贏 +25、輸 -10；贏的球隊 +500 經驗、輸的 +100）</p>`;
      let body;
      if (w) body = `<div class="th-war"><div class="th-vs"><b>${esc(team.name)}</b><span>VS</span><b>${esc(w.opponent)}</b></div>
          <p class="th-note">對手 Lv${w.opponentLevel}・積分 ${w.opponentPoints}。房間代碼 <span class="th-code">${esc(w.room)}</span>${w.host ? '（你們是房主隊：隊長先進房）' : ''}</p>
          <div class="th-row"><button type="button" class="th-btn orange" data-op="warEnter">進入球隊戰房間</button></div>
          <p class="th-note">我們回報：${claimText(w.myClaim)}・對方回報：${claimText(w.theirClaim)}${w.status === 'reported' ? '（只有一隊回報的話，30 分鐘後照那一隊的結果）' : ''}</p>
          ${isMgr() ? `<div class="th-row"><button type="button" class="th-btn orange" data-op="warReport" data-id="1">我們贏了</button><button type="button" class="th-btn" data-op="warReport" data-id="0">我們輸了</button></div>` : ''}</div>`;
      else if (st.queued) body = `<div class="th-war"><p>正在找對手…（已經等 ${Math.max(0, Math.round((Date.now() - new Date(st.since)) / 1000))} 秒）</p><p class="th-note">先找等級差 1 以內的球隊，等越久放越寬。配到後這裡會出現房間。</p>
          ${isMgr() ? '<button type="button" class="th-btn" data-op="warLeave">取消排隊</button>' : ''}</div>`;
      else body = `<div class="th-war">${st.canQueue ? '<button type="button" class="th-btn orange th-big" data-op="warQueue">找對手</button><p class="th-note">按下去開始排隊，配對成功後兩隊隊員都可以從這裡進房。</p>' : '<p class="th-note">隊長或副隊長可以按「找對手」開始排隊。</p>'}</div>`;
      const recent = st.recent.length ? `<h3 style="margin-top:14px">最近的球隊戰</h3><ul class="th-log">${st.recent.map((r) => `<li>${r.status === 'disputed' ? '有爭議' : r.won ? '贏' : '輸'}｜vs ${esc(r.vs)}<small>${when(r.at)}</small></li>`).join('')}</ul>` : '';
      return head + body + recent + '</div>';
    },
  };
  const IC = { shirt: '<svg class="th-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3 3 6.5l2.5 4L7 9.6V21h10V9.6l1.5.9 2.5-4L16 3a4 4 0 0 1-8 0z"/></svg>',
    people: '<svg class="th-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.6 3-5.6 6-5.6s5.4 2 6 5.6"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.4.2 4 1.9 4.5 4.9"/></svg>',
    star: '<svg class="th-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z"/></svg>' };
  const soon = (title, text) => `<div class="th-soon"><b>${title}</b>${text}</div>`;
  const memberActions = (m) => {
    if (!team || m.role === 'owner' || m.id === team.owner) return '';
    const btn = (op, label, cls = '') => `<button type="button" class="th-btn ${cls}" data-op="${op}" data-id="${esc(m.id)}" data-name="${esc(m.nickname)}">${label}</button>`;
    const out = [];
    if (isOwner()) { out.push(m.role === 'vice' ? btn('demote', '降為隊員') : btn('promote', '升副隊長')); out.push(btn('transfer', '轉讓隊長')); }
    if (isOwner() || (team.myRole === 'vice' && m.role === 'member')) out.push(btn('kick', '移出', 'red'));
    return out.join(' ');
  };
  // 聊天：分頁打開時每 3 秒抓一次新訊息（只抓比最後一則新的）
  const drawChat = () => {
    const box = $q('.th-chat'); if (!box) return;
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = chat.length ? chat.map((c) => `<div class="th-msg${c.mine ? ' mine' : ''}"><small>${esc(maskText(c.name))}・${when(c.at)}</small>${esc(maskText(c.body))}</div>`).join('') : '<p class="th-note">還沒有人說話，打個招呼吧！</p>';
    if (atEnd || box.dataset.first !== '1') { box.scrollTop = box.scrollHeight; box.dataset.first = '1'; }
  };
  const pullChat = async () => {
    if (chatBusy || !team) return; chatBusy = true;
    try { const more = await call('chat', chat.length ? chat[chat.length - 1].id : 0); if (more && more.length) { chat = [...chat, ...more].slice(-100); drawChat(); } }
    catch (x) { say((x && x.message) || '聊天室連不上'); } finally { chatBusy = false; }
  };
  const chatLoop = () => { clearInterval(chatTimer); if (tab === 'chat' && team && openNow) { pullChat(); chatTimer = setInterval(() => { if (document.hidden) return; pullChat(); }, 3000); } };
  // 球隊戰：分頁打開時每 5 秒問一次狀態（伺服器順便配對）
  const pullWar = async () => { try { const st = await call('warStatus'); const changed = JSON.stringify(st) !== JSON.stringify(war); war = st; if (changed && tab === 'war') $q('.th-body').innerHTML = panes.war(); } catch (x) { say((x && x.message) || '球隊戰狀態讀不到'); } };
  const warLoop = () => { clearInterval(warTimer); if (tab === 'war' && team && openNow) { pullWar(); warTimer = setInterval(() => { if (!document.hidden) pullWar(); }, 5000); } };
  const draw = () => {
    drawTop(); drawHero(); if (!team) { drawNoTeam(); clearInterval(chatTimer); return; } drawTabs(); $q('.th-body').innerHTML = panes[tab]();
    if (tab === 'chat') { drawChat(); chatLoop(); } else clearInterval(chatTimer);
    if (tab === 'war') warLoop(); else clearInterval(warTimer);
    if (tab === 'jersey') import('./jersey-designer.js').then(({ shirtThumb }) => import('./jersey.js').then((J) => {
      for (const cv of dlg.querySelectorAll('canvas[data-jt]')) { const d = J.decodeJersey(team.jerseys[+cv.dataset.jt]); if (!d) continue; const img = shirtThumb(d, 150, 128); cv.width = img.width; cv.height = img.height; cv.getContext('2d').drawImage(img, 0, 0); }
    }));
  };

  // ---------- 按鈕 ----------
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('th-back')) { e.preventDefault(); close(); return; }
    if (b.dataset.tab) { e.preventDefault(); if (team) tab = b.dataset.tab; say(''); draw(); if (tab === 'chat') $q('#th-say')?.focus(); if (team && tab === 'teams') loadList().then(() => { if (tab === 'teams' && openNow) draw(); }); return; }
    const op = b.dataset.op; if (!op) return; e.preventDefault();
    const id = b.dataset.id, name = b.dataset.name, v = (sel) => ($q(sel) || {}).value || '';
    const act = {
      create: () => run(async () => { const n = v('#th-name').trim(); if ([...n].length < 2) throw new Error('隊名要 2～12 字'); if (hasEmoji(n)) throw new Error(EMOJI_NAME_MSG); if (badSlur(n)) throw new Error(NAME_MSG); if (!confirm(`花 ${TEAM_CREATE_COST.toLocaleString()} 金幣創立「${n}」？`)) return false; await call('create', n); tab = 'home'; draft = ''; await reload(); }, '✓ 球隊創立好了！'),
      focusName: () => { $q('#th-name')?.focus(); },
      search: () => run(async () => { query = v('#th-q').trim(); await loadList(); draw(); }),
      allTeams: () => run(async () => { query = ''; await loadList(); draw(); }),
      apply: () => run(async () => { await call('apply', id); await reload(); }, '✓ 已送出申請，等隊長或副隊長同意'),
      cancelApply: () => run(async () => { await call('cancelApply', id); await reload(); }, '已取消申請'),
      post: () => run(async () => { const body = v('#th-post').trim(); if (!body) throw new Error('公告不能是空的'); await call('post', { body, pinned: $q('#th-pin').checked }); await reload(); }, '✓ 已發佈'),
      unpost: () => run(async () => { if (!confirm('刪除這則公告？')) return; await call('unpost', +id); await reload(); }),
      pin: () => run(async () => { await call('pin', { id: +id, pinned: b.dataset.pinned === 'true' }); await reload(); }),
      donate: () => run(async () => { const n = Math.floor(+v('#th-amount')); if (!(n >= 1)) throw new Error('請輸入金額'); if (!confirm(`捐 ${n.toLocaleString()} 金幣給球隊？`)) return false; await call('donate', n); await reload(); }, '✓ 謝謝你的捐款！'),
      say: () => run(async () => { const inp = $q('#th-say'), t = inp.value.trim(); if (!t) return; inp.value = '';   /* 12-30 先清空再送：Enter 按太快會重複送 */
        try { await call('say', t); } catch (x) { const i = $q('#th-say'); if (i && !i.value) i.value = t; throw x; }   /* 沒送成：字放回去 */
        await pullChat(); $q('#th-say')?.focus(); }),
      buy: () => run(async () => { if (!confirm(`用 ${(+b.dataset.price).toLocaleString()} 球隊資金購買「${name}${b.dataset.arg ? ' ' + b.dataset.arg : ''}」？`)) return false; await call('buy', { item: id, arg: b.dataset.arg || null }); await reload(); }, '✓ 購買完成'),
      crest: () => {
        const own = (team.badges || []).filter((x) => x.startsWith('c1.')), price = (team.badges || []).length && !own.length ? 0 : 1000;   // 跟 supabase/080 一樣：買過舊徽章的第一次免費
        const poor = Number(team.funds) < price, base = crestDraft || own[0] || ''; say('');
        crestDesigner($q('.th-body'), { code: base, teamName: team.name, canSave: !poor, saveText: price ? `存檔（${price.toLocaleString()}）` : '存檔（免費）', onChange: (c) => { crestDraft = c; }, onClose: () => { crestDraft = ''; draw(); },
          onSave: (c) => run(async () => { if (!confirm(price ? `用 ${price.toLocaleString()} 球隊資金存成新隊徽？` : '第一次免費，存成新隊徽？')) return false; await call('crest', c); crestDraft = ''; await reload(); }, '✓ 隊徽換好了') });
        if (poor) say('球隊資金不夠，可以先試');
      },
      badge: () => run(async () => { await call('badge', b.dataset.arg || null); await reload(); }, '✓ 徽章已更換'),
      warQueue: () => run(async () => { await call('warQueue'); await pullWar(); }, '開始找對手…'),
      warLeave: () => run(async () => { await call('warLeave'); await pullWar(); }, '已取消排隊'),
      warReport: () => run(async () => { const won = id === '1'; if (!confirm(won ? '回報「我們贏了」？' : '回報「我們輸了」？')) return; const r = await call('warReport', won); await pullWar(); await reload();
        say(r.status === 'done' ? '✓ 結果已結算' : r.status === 'disputed' ? '兩隊回報的結果不一樣，這場記為「有爭議」，不給獎勵' : '✓ 已回報，等對方回報', r.status !== 'disputed'); }),
      warEnter: async () => { const w = war && war.war; if (!w) return; const q = new URLSearchParams({ site: 'bs-shenjing', room: w.room, mode: '6v6' });
        try { const S = await import('./servers.js'); const first = (await S.serverList())[0]; if (first) q.set('server', first.id); } catch {}   /* 球隊戰兩隊都連第一台伺服器，才會在同一個房間 */ if (w.host && isOwner()) { q.set('host', '1'); q.set('srv', '1'); } try { window.VBLobby && VBLobby.carry && VBLobby.carry(q); } catch {} location.href = `gym.html?${q}`; },
      accept: () => run(async () => { await call('decide', { user: id, accept: true }); await reload(); }, '✓ 已加入球隊'),
      reject: () => run(async () => { await call('decide', { user: id, accept: false }); await reload(); }, '已拒絕'),
      promote: () => run(async () => { await call('role', { user: id, role: 'vice' }); await reload(); }, `✓ ${name} 升為副隊長`),
      demote: () => run(async () => { await call('role', { user: id, role: 'member' }); await reload(); }, `✓ ${name} 改為隊員`),
      transfer: () => run(async () => { if (!confirm(`把隊長轉讓給 ${name}？你會變成副隊長。`)) return false; await call('transfer', id); await reload(); }, `✓ ${name} 是新的隊長`),
      kick: () => run(async () => { if (!confirm(`把 ${name} 移出球隊？`)) return false; await call('kick', id); await reload(); }, `已把 ${name} 移出球隊`),
      rename: () => run(async () => { const n = v('#th-rename').trim(); if (hasEmoji(n)) throw new Error(EMOJI_NAME_MSG); if (badSlur(n)) throw new Error(NAME_MSG); await call('rename', n); await reload(); }, '✓ 隊名已更改'),
      designJ: () => run(async () => {
        const i = +id, { openJerseyDesigner } = await import('./jersey-designer.js'), list = [...(team.jerseys || [])];
        const code = await openJerseyDesigner({ code: list[i], slot: i, title: `設計球隊球衣 ${i + 1}`, note: `「${team.name}」的球衣・隊員在造型選穿；退隊後留下當紀念`, saveLabel: '存成球隊球衣' });
        if (!code) return; list[i] = code; await call('jerseys', list); await reload(); say('✓ 球隊球衣已存檔', true);
      }),
      dropJ: () => run(async () => { if (!confirm(`刪除球隊球衣 ${+id + 1}？正在穿的隊員會換回基本球衣。`)) return false; const list = [...team.jerseys]; list.splice(+id, 1); await call('jerseys', list); await reload(); }, '已刪除'),
      wearJ: () => run(async () => {
        const i = +id, off = team.myWear === i, A = await import('./appearance.js');
        await call('wear', off ? -1 : i); A.wearTeamJersey(off ? -1 : i, team.jerseys[i]); await reload();
      }, team && team.myWear === +id ? '已脫下，換回基本球衣' : '✓ 已穿上球隊球衣'),
      leave: () => run(async () => { if (!confirm('確定要離開球隊嗎？24 小時內不能加入別的球隊。')) return false; await call('leave'); await reload(); }, '已離開球隊'),
      disband: () => run(async () => { if (prompt(`解散後無法復原。請輸入隊名「${team.name}」確認：`) !== team.name) return false; await call('disband'); await reload(); }, '球隊已解散'),
    }[op];
    if (act) act();
  });
  dlg.addEventListener('change', (e) => { if (e.target.id === 'th-open') run(async () => { await call('open', e.target.checked); await reload(); }); });
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.isComposing || e.keyCode === 229) return;   // 注音選字中按 Enter 不送出
    e.preventDefault();   // 不擋的話，在輸入框按 Enter 會變成按到「←」把整頁關掉
    const op = { 'th-q': 'search', 'th-say': 'say', 'th-name': 'create' }[e.target.id]; if (op) $q(`[data-op=${op}]`)?.click();
  });
  dlg.addEventListener('input', (e) => { if (e.target.id === 'th-name') { draft = e.target.value; $q('.th-create .th-crest').textContent = [...draft.trim()][0] || '隊'; } });   // 隊徽跟著隊名第一個字換
  const close = () => { if (!openNow) return; openNow = false; clearInterval(chatTimer); clearInterval(warTimer); dlg.close(); dlg.remove(); dispatchEvent(new Event('vb-team-change')); };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  drawTop(); $q('.th-body').innerHTML = '<p class="th-note">載入中…</p>';
  dlg.showModal();
  try { await reload(); } catch (x) { say((x && x.message) || '球隊載入失敗'); }
  return dlg;
}
