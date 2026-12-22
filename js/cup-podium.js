// 12-20 使用者「盃賽有兩個問題 1.沒有寫預賽第幾輪 或是複賽 決賽半決賽 2.打完全確定名次的是不是要有頒獎畫面」
//   大廳盃賽面板（js/cup.js）和比賽頁（決賽打完，src/gym/game/07-net.js 收 ranked-result）共用：
//   matchLabel＝「預賽 第 2 場」這種名稱（只算真的有打的場，輪空不算）；podiumOf＝從賽程表算出冠軍、亞軍、季軍（準決賽輸的兩隊並列）；
//   podiumHtml／showPodium＝頒獎畫面（頒獎台：亞軍左、冠軍中間最高、季軍右，隊名、隊員、冠軍稱號，金色彩帶）
export const TC = ['#E4572E', '#2E86DE', '#17A589', '#F2B134', '#8E5BD8', '#E84393', '#20B2C9', '#7FB33A'];
export const tc = (i) => TC[((i % TC.length) + TC.length) % TC.length];
export const L = (i) => String.fromCharCode(65 + i);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 輪名（跟台北 server/shared/cup.mjs 的 roundName 一樣）：最後一輪決賽、倒數第二準決賽、第一輪預賽、中間複賽
export function roundName(r, R) { const k = R - 1 - r; return k === 0 ? '決賽' : k === 1 ? '準決賽' : r === 0 ? '預賽' : '複賽'; }
// 「預賽 第 2 場」：同一輪有兩場以上（不算輪空）才加第幾場；決賽就是「決賽」
export function matchLabel(br, r, i) {
  const rd = br?.rounds?.[r]; if (!rd) return '';
  const name = roundName(r, br.rounds.length), real = rd.filter((m) => m.st !== 'bye');
  if (real.length < 2) return name;
  const k = rd.slice(0, i + 1).filter((m) => m.st !== 'bye').length;
  return `${name} 第 ${k} 場`;
}

// 名次：[{ p: 1|2|3, t: 隊伍代號 }]；季軍＝準決賽輸的隊（打過才算，輪空、不戰也算輸的那隊）
export function podiumOf(br) {
  const R = br?.rounds?.length || 0, f = R ? br.rounds[R - 1][0] : null;
  if (!f || f.st !== 'done' || !(f.w >= 0)) return [];
  const lose = (m) => (m.w === m.a ? m.b : m.a), out = [{ p: 1, t: f.w }];
  if (lose(f) >= 0) out.push({ p: 2, t: lose(f) });
  if (R >= 2) for (const m of br.rounds[R - 2]) if (m.st === 'done' && lose(m) >= 0) out.push({ p: 3, t: lose(m) });
  return out;
}

const TRO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.2h6v3.6a3 3 0 0 1-6 0zM5 3.6H2.6a2.4 2.4 0 0 0 2.6 3M11 3.6h2.4a2.4 2.4 0 0 1-2.6 3M8 8.8v3M5.6 14h4.8M6.4 11.8h3.2"/></svg>';
const PLACE = { 1: '冠軍', 2: '亞軍', 3: '季軍' };

// 12-22 球隊賽（supabase/071）寫球隊名字：tn＝隊伍代號 → 隊名（陣列或 Map），沒有就「A 隊」
export function teamLabel(t, tn) { const n = tn?.get?.(t) ?? tn?.[t]; return typeof n === 'string' && n.trim() ? esc(n.trim().slice(0, 12)) : `${L(t)} 隊`; }
// pod＝podiumOf 的結果；names＝隊伍代號 → 隊員名字；opts：{ name 盃名, title 冠軍稱號, mine 自己的隊, big 比賽頁全螢幕, seq 一隊一隊頒（showPodium）, tn 隊名 }
export function podiumHtml(pod, names, opts = {}) {
  if (!pod.length) return '';
  const TN = (t) => teamLabel(t, opts.tn);
  const by = (p) => pod.filter((x) => x.p === p);
  const col = (x) => {
    const ns = (names?.get?.(x.t) || names?.[x.t] || []).map((n) => (typeof n === 'string' ? n : n?.name)).filter(Boolean);
    return `<div class="pd-col p${x.p}${x.t === opts.mine ? ' me' : ''}" style="--tc:${tc(x.t)}">`
      + `<div class="pd-who"><b>${TN(x.t)}</b>${x.t === opts.mine ? '<em>你的隊</em>' : ''}<ol>${ns.slice(0, 6).map((n) => `<li>${esc(n)}</li>`).join('')}</ol></div>`
      + `<div class="pd-step"><span>${x.p === 1 ? TRO : ''}${PLACE[x.p]}</span><i>${x.p}</i></div></div>`;
  };
  const third = by(3);
  return `<div class="pd${opts.big ? ' big' : ''}${opts.seq ? ' seq' : ''}"><div class="pd-fx" aria-hidden="true">${Array.from({ length: 18 }, (_, k) => `<i style="--x:${(k * 53) % 100}%;--d:${(k % 6) * 0.35}s;--r:${(k * 37) % 360}deg"></i>`).join('')}</div>`
    + `<div class="pd-head"><small>${esc(opts.name || '盃賽')}</small><h3>頒獎典禮</h3>${opts.seq ? '<div class="pd-call" aria-live="polite"></div>' : ''}${opts.seq ? '' : by(1).map((x) => `<p>冠軍 <b style="--tc:${tc(x.t)}">${TN(x.t)}</b>${opts.title ? `<span>稱號「${esc(opts.title)}」</span>` : ''}</p>`).join('')}</div>`
    + `<div class="pd-stage">${by(2).map(col).join('') || '<div class="pd-col empty"></div>'}${by(1).map(col).join('')}`
    + `${third.length ? `<div class="pd-thirds">${third.map(col).join('')}</div>` : '<div class="pd-col empty"></div>'}</div>`
    + `<div class="pd-3d" hidden><img alt="頒獎台"><ul class="pd-names">${[1, 2, 3].flatMap(by).map((x) => `<li class="p${x.p}${x.t === opts.mine ? ' me' : ''}" style="--tc:${tc(x.t)}">${PLACE[x.p]}：<b>${TN(x.t)}</b>${x.t === opts.mine ? '<em>你的隊</em>' : ''}</li>`).join('')}</ul></div></div>`;
}

// 12-20 使用者「想要真的放他們的角色的頒獎台」：上面先放平面頒獎台，3D 角色頒獎台拍好就換上去（畫不出來＝留平面的）
//   members：隊伍代號 → [{ name, look?, fake? }]
const SHOT = new Map();   // 畫過的 3D 圖（同一場重畫面板時直接換上，不閃平面的）
// 換上 3D 圖：已經有圖就新圖疊上去淡入（一隊一隊頒時像人走上台），再把舊圖拿掉
function show3d(root, url) {
  const box = root?.querySelector('.pd-3d'), img = box?.querySelector('img:last-of-type'); if (!img || !img.isConnected || !url) return;
  if (img.getAttribute('src') && img.getAttribute('src') !== url) {
    const nx = img.cloneNode(); nx.src = url; nx.classList.add('pd-nx'); img.after(nx);
    setTimeout(() => { for (const o of box.querySelectorAll('img')) if (o !== nx) o.remove(); nx.classList.remove('pd-nx'); }, 650);
  } else img.src = url;
  box.hidden = false; root.querySelector('.pd-stage')?.setAttribute('hidden', ''); root.classList.add('is3d');
}
// 拍 3D 圖（記起來）：opts.trophy：'cup' 大獎盃／'ball' 金色排球（主辦選的，065）；opts.show：已經頒到的名次（一隊一隊頒）
function shot3d(root, pod, members, opts = {}) {
  const tro = opts.trophy === 'ball' ? 'ball' : 'cup', key = JSON.stringify([tro, opts.show ? opts.show.join('') : '', pod.map((x) => [x.p, x.t, (members.get(x.t) || []).map((m) => [m.name, m.look || ''])])]);
  if (SHOT.has(key)) return Promise.resolve(SHOT.get(key));
  const W = Math.round(Math.min(1400, Math.max(700, (root.clientWidth || 700) * Math.min(2, globalThis.devicePixelRatio || 1))));
  return import('./cup-podium3d.js').then((m) => m.podiumShot(pod, members, W, Math.round(W * 0.42), { trophy: tro, show: opts.show })).then((url) => { SHOT.set(key, url); return url; });
}
export function upgrade3d(root, pod, members, opts = {}) {
  if (!root?.querySelector('.pd-3d img') || !pod.length) return;
  shot3d(root, pod, members, opts).then((url) => show3d(root, url)).catch((e) => console.warn('[頒獎台] 3D 畫不出來，留平面的', e));
}

export const PODIUM_CSS = `
.pd { position: relative; overflow: hidden; padding: 14px 16px 0; border: 2px solid #FFB81C; border-radius: 12px; background: radial-gradient(120% 90% at 50% 0%, #1D3F86 0%, #0E2148 55%, #0B1B3A 100%); color: #FFF4DF; font-family: system-ui, 'Noto Sans TC', sans-serif; }
.pd.is3d:not(.big) { padding: 8px 0 0; border: 0; border-radius: 0; background: radial-gradient(ellipse 55% 65% at 50% 62%, rgba(255,190,70,.16), transparent 70%); }   /* 大廳盃賽頁：直接疊在體育館背景上 */
.pd-head { position: relative; z-index: 2; text-align: center; } .pd-head small { display: block; color: rgba(255,244,223,.75); font-size: 13px; font-weight: 800; letter-spacing: .35em; }
.pd-head h3 { margin: 2px 0 0; font: 900 30px/1.05 'Anton', system-ui, 'Noto Sans TC', sans-serif; letter-spacing: .32em; color: #FFB81C; -webkit-text-fill-color: #FFB81C; background: none; text-shadow: 2px 2px 0 #D8583A, 4px 4px 0 #101723; }
.pd-head p { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 10px; margin: 8px 0 0; padding: 4px 14px; border-radius: 999px; background: rgba(5,10,22,.6); color: #FFF4DF; font-size: 15px; font-weight: 800; }
.pd-head p b { color: var(--tc); font-weight: 900; } .pd-head p span { color: #FFE7A8; }
.pd-call { display: flex; justify-content: center; min-height: 48px; margin-top: 6px; }   /* 12-21 一隊一隊頒：上方大字「季軍 C 隊」 */
.pd-call > div { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 2px 10px; padding: 4px 20px; border-radius: 999px; background: rgba(5,10,22,.66); animation: pd-call .5s cubic-bezier(.2,.8,.3,1.3) both; }
.pd-call small { color: var(--mc); font-size: 17px; font-weight: 900; letter-spacing: .25em; } .pd-call b { color: var(--tc); font: 900 30px/1.15 system-ui, 'Noto Sans TC', sans-serif; text-shadow: 2px 2px 0 #101723; }
.pd-call i { color: #FFF4DF; font-style: normal; font-weight: 900; } .pd-call span { color: #FFE7A8; font-size: 15px; font-weight: 800; }
.pd-call em { padding: 0 6px; border-radius: 4px; background: #D8583A; color: #FFF4DF; font-size: 12px; font-style: normal; font-weight: 900; }
.pd.seq .pd-col { animation: none; } .pd.seq .pd-col:not(.on):not(.empty) { visibility: hidden; } .pd.seq .pd-col.on { animation: pd-up .7s cubic-bezier(.2,.8,.3,1.2) both; }
.pd.seq .pd-names li:not(.on) { display: none; } .pd.seq:not(.done) .pd-fx { display: none; }
.pd-3d img.pd-nx { position: absolute; top: 0; left: 0; right: 0; margin: 0 auto; animation: pd-fade .6s ease both; }
@keyframes pd-call { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: none; } } @keyframes pd-fade { from { opacity: 0; } to { opacity: 1; } }
@media (max-height: 460px) { .pd-call { min-height: 32px; margin-top: 2px; } .pd-call > div { padding: 2px 14px; } .pd-call small { font-size: 12px; } .pd-call b { font-size: 20px; } .pd-call span { font-size: 12px; } }
.pd-stage { position: relative; z-index: 1; display: grid; grid-template-columns: 1fr 1.15fr 1fr; align-items: end; gap: 10px; margin-top: 10px; }
.pd-thirds { display: flex; gap: 6px; align-items: end; } .pd-thirds .pd-col { flex: 1; min-width: 0; }
.pd-col { display: flex; flex-direction: column; align-items: stretch; min-width: 0; animation: pd-up .7s cubic-bezier(.2,.8,.3,1.2) both; } .pd-col.p1 { animation-delay: .5s; } .pd-col.p2 { animation-delay: .25s; }
.pd-who { padding: 6px 6px 8px; text-align: center; } .pd-who b { display: block; font: 900 20px/1.1 system-ui, sans-serif; color: var(--tc); text-shadow: 1px 1px 0 #101723; }
.pd-who em { display: inline-block; margin-top: 2px; padding: 0 6px; border-radius: 4px; background: #D8583A; color: #FFF4DF; font-size: 11px; font-style: normal; font-weight: 900; }
.pd-who ol { margin: 4px 0 0; padding: 0; list-style: none; color: #DCE3F0; font-size: 12px; line-height: 1.35; } .pd-who li { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pd-step { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 2px; padding-top: 8px; border-radius: 8px 8px 0 0; border: 2px solid #101723; border-bottom: 0;
  background: linear-gradient(180deg, color-mix(in srgb, var(--tc) 55%, #FFF4DF 8%), color-mix(in srgb, var(--tc) 35%, #0B1B3A)); }
.pd-step span { display: inline-flex; align-items: center; gap: 4px; font: 900 15px system-ui, sans-serif; color: #FFF4DF; text-shadow: 1px 1px 0 #101723; } .pd-step svg { width: 18px; height: 18px; fill: none; stroke: #FFB81C; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.pd-step i { font: italic 900 34px/1 system-ui, sans-serif; font-style: normal; color: rgba(255,244,223,.92); text-shadow: 2px 2px 0 #101723; }
.pd-col.p1 .pd-step { height: 118px; background: linear-gradient(180deg, #FFD15C, #E0A21A 60%, #9C6A0A); } .pd-col.p1 .pd-step i, .pd-col.p1 .pd-step span { color: #101723; text-shadow: none; } .pd-col.p1 .pd-step svg { stroke: #101723; }
.pd-col.p2 .pd-step { height: 84px; background: linear-gradient(180deg, #E6EBF2, #A9B4C4 60%, #6E7A8C); } .pd-col.p2 .pd-step i, .pd-col.p2 .pd-step span { color: #101723; text-shadow: none; }
.pd-col.p3 .pd-step { height: 60px; background: linear-gradient(180deg, #E3A36A, #B5703A 60%, #7A4520); }
.pd-col.p1 .pd-who b { font-size: 26px; } .pd-col.me .pd-who { border-radius: 8px; background: rgba(216,88,58,.18); }
.pd-col.empty { visibility: hidden; } .pd.is3d .pd-fx { display: none; }
.pd-stage[hidden], .pd-3d[hidden] { display: none; } .pd-3d { position: relative; z-index: 1; } .pd-3d img { -webkit-mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent), linear-gradient(180deg, #000 86%, transparent); -webkit-mask-composite: source-in; mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent), linear-gradient(180deg, #000 86%, transparent); mask-composite: intersect; }   /* 圖的左右、下緣淡出，不會看到方角 */
.pd-3d img { display: block; width: 100%; height: auto; aspect-ratio: 1 / 0.42; object-fit: contain; }
@media (max-height: 500px) { .pd:not(.big) .pd-3d img { width: auto; max-width: 100%; max-height: calc(100vh - 120px); margin: 0 auto; }   /* 手機橫放：頒獎台一眼看完 */
  .pd:not(.big) .pd-head small { font-size: 11px; } .pd:not(.big) .pd-head h3 { font-size: 22px; } .pd:not(.big) .pd-head p { margin-top: 4px; padding: 2px 10px; font-size: 12px; } .pd-names li { padding: 4px 9px 5px; font-size: 12px; } .pd-names b { font-size: 12px; } }
.pd.big .pd-3d img { width: auto; max-width: 100%; max-height: calc(100vh - 230px); margin: 0 auto; }
@media (max-height: 460px) { .pd.big .pd-3d img { max-height: calc(100vh - 215px); } .pd.big .pd-names { gap: 4px; padding-bottom: 6px; font-size: 11px; } .pd.big .pd-names li { padding: 3px 9px; } .pd.big .pd-names b { font-size: 11px; } }
.pd-names { position: relative; z-index: 2; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: -4px 0 0; padding: 0 8px 12px; list-style: none; font-size: 14px; font-weight: 800; color: #DCE3F0; }
.pd-names li { display: flex; align-items: center; gap: 2px; min-width: 0; padding: 5px 14px; border: 1px solid rgba(255,244,223,.14); border-left: 4px solid var(--tc); border-radius: 6px; background: rgba(5,10,22,.62); }
.pd-names li.p1 { border-color: rgba(255,184,28,.55); border-left-color: var(--tc); background: linear-gradient(90deg, rgba(255,184,28,.18), rgba(5,10,22,.62)); }
.pd-names li em { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #D8583A; color: #FFF4DF; font-size: 11px; font-style: normal; }
.pd-names b { color: var(--tc); font-weight: 900; font-size: 14px; }
.pd-fx { position: absolute; inset: 0; pointer-events: none; } .pd-fx i { position: absolute; top: -12px; left: var(--x); width: 7px; height: 12px; border-radius: 2px; background: #FFB81C; opacity: 0; transform: rotate(var(--r)); animation: pd-fall 3.2s linear var(--d) 2 both; }
.pd-fx i:nth-child(3n) { background: #FFF4DF; } .pd-fx i:nth-child(4n) { background: #2E86DE; } .pd-fx i:nth-child(5n) { background: #E4572E; }
@keyframes pd-up { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: none; } }
@keyframes pd-fall { 0% { opacity: 0; transform: translateY(0) rotate(var(--r)); } 10% { opacity: 1; } 100% { opacity: 0; transform: translateY(420px) rotate(calc(var(--r) + 540deg)); } }
.pd.big { width: min(760px, 94vw); padding: 18px 20px 0; } .pd.big .pd-head h3 { font-size: 34px; } .pd.big .pd-col.p1 .pd-step { height: 150px; } .pd.big .pd-col.p2 .pd-step { height: 108px; } .pd.big .pd-col.p3 .pd-step { height: 78px; }
@media (max-height: 460px) { .pd.big { padding-top: 8px; } .pd.big .pd-head h3 { font-size: 22px; } .pd.big .pd-head p { margin-top: 4px; font-size: 12px; } .pd.big .pd-col.p1 .pd-step { height: 84px; } .pd.big .pd-col.p2 .pd-step { height: 62px; } .pd.big .pd-col.p3 .pd-step { height: 46px; } .pd.big header p { margin-top: 0; font-size: 12px; } .pd.big .pd-stage { margin-top: 4px; }
  .pd.big .pd-who { padding: 2px 4px 4px; } .pd.big .pd-who ol { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 6px; font-size: 11px; line-height: 1.3; } .pd.big .pd-col.p1 .pd-who b { font-size: 22px; } .pd.big .pd-step i { font-size: 26px; } }
@media (prefers-reduced-motion: reduce) { .pd-col, .pd-fx i, .pd.seq .pd-col.on, .pd-call > div, .pd-3d img.pd-nx { animation: none; } .pd-fx { display: none; } }
#cup-podium-ov { position: fixed; inset: 0; z-index: 2147483000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 12px; background: rgba(5,12,28,.82); }
#cup-podium-ov button { min-height: 40px; padding: 0 28px; border: 2px solid #101723; border-radius: 7px; background: #FFB81C; color: #101723; font: 900 15px system-ui, sans-serif; cursor: pointer; }
`;
function css() { if (document.getElementById('cup-podium-css')) return; const s = document.createElement('style'); s.id = 'cup-podium-css'; s.textContent = PODIUM_CSS; document.head.append(s); }
export function ensureCss() { css(); }

// 比賽頁：決賽打完蓋一層全螢幕頒獎畫面（按「看比賽結算」收起來，下面是原本的結算面板）
//   data＝伺服器 ranked-result 的 cup：{ name, title, podium: [{ p, t, names: [...] }] }；mine＝自己的隊（觀眾沒有）
export function showPodium(data, mine) {
  if (!data || !Array.isArray(data.podium) || !data.podium.length || document.getElementById('cup-podium-ov')) return;
  css();
  const pod = data.podium.filter((x) => [1, 2, 3].includes(x.p) && Number.isInteger(x.t) && x.t >= 0 && x.t < 16).slice(0, 4);
  const names = new Map(pod.map((x) => [x.t, (Array.isArray(x.names) ? x.names : []).slice(0, 6).map((n) => String(n).slice(0, 16))]));
  const tn = new Map(pod.filter((x) => typeof x.tn === 'string').map((x) => [x.t, x.tn]));   // 12-22 隊名（球隊賽）
  const ov = document.createElement('div'); ov.id = 'cup-podium-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '頒獎典禮');
  ov.innerHTML = podiumHtml(pod, names, { name: data.name, title: data.title, mine, big: true, seq: true, tn }) + '<button type="button">看比賽結算</button>';
  ov.querySelector('button').onclick = () => ov.remove();
  document.documentElement.append(ov);   // 掛在 html：大廳／比賽頁 body 可能有 zoom
  const looks = new Map(pod.map((x) => [x.t, (Array.isArray(x.looks) ? x.looks : []).slice(0, 6).map((l) => (typeof l === 'string' ? l.slice(0, 400) : ''))]));
  const members = new Map(pod.map((x) => [x.t, names.get(x.t).map((name, i) => ({ name, look: looks.get(x.t)[i] || '' }))]));
  // 12-21 使用者「頒獎我覺得要一隊一隊頒」：先空台子，再季軍 → 亞軍 → 冠軍一隊一隊上台（每隊停 3 秒），冠軍上台才有彩帶、稱號
  //   每一步的圖一開始就排隊拍（同一個畫布一張一張來）；某一張 5 秒還拍不好就先往下（平面頒獎台照樣一隊一隊出來）
  const root = ov.querySelector('.pd'), order = [3, 2, 1].filter((p) => pod.some((x) => x.p === p));
  const shots = [[], ...order.map((_, i) => order.slice(0, i + 1))].map((show) => shot3d(root, pod, members, { trophy: data.trophy, show }).catch((e) => { console.warn('[頒獎台] 3D 畫不出來，留平面的', e); return null; }));
  const MC = { 1: '#FFB81C', 2: '#DCE3F0', 3: '#E3A36A' };
  const call = (p) => {
    const xs = pod.filter((x) => x.p === p), box = root.querySelector('.pd-call');
    for (const el of root.querySelectorAll(`.pd-col.p${p}, .pd-names li.p${p}`)) el.classList.add('on');
    if (box) box.innerHTML = `<div style="--mc:${MC[p]}"><small>${PLACE[p]}</small>${xs.map((x) => `<b style="--tc:${tc(x.t)}">${teamLabel(x.t, tn)}</b>`).join('<i>・</i>')}`
      + `${xs.some((x) => x.t === mine) ? '<em>你的隊</em>' : ''}${p === 1 && data.title ? `<span>稱號「${esc(String(data.title).slice(0, 12))}」</span>` : ''}</div>`;
    if (p === 1) root.classList.add('done');
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms, null));
  (async () => {
    for (let k = 0; k <= order.length; k++) {
      if (k) call(order[k - 1]);
      const url = await Promise.race([shots[k], wait(5000)]);
      if (!ov.isConnected) return;
      show3d(root, url);
      if (k < order.length) await wait(k ? 3000 : 1200);
    }
  })();
}
