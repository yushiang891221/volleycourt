// 自動產生（node tools/build-headless.cjs）：不要直接改，改 src/gym/game 再重新產生。
// 沒有畫面的比賽核心（B4）：遊戲本來的比賽程式，畫面／音效／提示換成空殼。每呼叫一次 createGameCore 就是一間獨立的比賽。
import * as THREE from 'three';
import { ballSubstep, ballSubsteps, sandSink, sandDepth, wetBounce, wetImpact } from '../../engine/ball.js';
import { touchCounts, judgeTouch, judgeCross, scorePoint, judgeLanding } from '../../engine/rules.js';
import { createAi } from '../../engine/ai.js';
import fs from 'node:fs';
// 比賽畫格同步（網頁是另外載入的 js/match-sync.js）：直接讀檔執行，給它一個 module 物件拿 VBMatchSync（不管 Node 把 .js 當 CommonJS 或模組都一樣）
if (!globalThis.VBMatchSync) { const mod = { exports: {} }; new Function('module', fs.readFileSync(new URL('../../js/match-sync.js', import.meta.url), 'utf8'))(mod); globalThis.VBMatchSync = mod.exports; }
// 3～5 人制的站位（網頁是另外載入的 js/court-formations.js，會掛在 globalThis.CourtFormations）
if (!globalThis.CourtFormations) new Function(fs.readFileSync(new URL('../../js/court-formations.js', import.meta.url), 'utf8'))();
export const STUBS = ["chestHands","chestHit","chestTick","pointGo","selfStart","selfFrame","selfEvent","selfInfo","selfStop","selfNoPick","blkcFeed","blkcFrame","blktStop","guestJudgeFailed","vsAiStart","vsAiAgain","vmAwayNote","vmAwayLeft","toast","sfx","mapStep","mapSwitch","mapRoomRule","vbHitStop","vmSay","vbImpact","vbBurst","vbFloorImpact","vbShake","vbScreenFlash","netBallHit","vmStop","vm6Menu","vmOpenMenu","unlockMouse","peerTagsAll","vmRenderAi","vbWallFx","vbTrailStart","vmTrailPush","vmMark","vmOut","netBallSound","netFxHit","netFxStep","ballShadowSync","updateTweens","updateDoors","updateWind","vbBlockFx","vbPop","vmGradeShow","emoBubble","brkUi","toBtn","cupSeatMsg","cupGoBtn","cupGoMsg","cupCanRun","shareNote","bonkStep","vmShout","labelSprite","vmServeHint","renderRoomRules","vm6RotToast","recHit","recEvent","vbFx","tutEv","makeAvatar","avDrive","spkStart","spkStop","spkEvent","spkTick","spkMv","spkBall","spkEl","renderUseBar","setMenuClose","setMenuPick","vbManualSetCancel","vbNpcToggle","netPeerPlayback","netJumpAnchor","netDiveD","netDiveAt","myLeft","peerTossSync","peerTossDraw","avTossHand","tossHandoff","rkOnNet","refreshPeerAppearance","emoOnNet","avPoseOf","langziReceive","renderMpList","rkPeerAi","makeRacket","sqFromMotion","myPoseCode","rkAiState","hlOnPoint","hlReset","hlPanelBtn","hlSkipSeen","vmResultHlBtn","fpSetCup","fpCupAt","vbAudioEvent","ambTick","ambTouch","emoBubble","vbWarmSeats","vbWarmTake","vbWarmClear","vbWarmFx","emoHi5Hands","emoShXZ","emoHi5Fp","emoAvOf","moveFxHit"];
// 伺服器上沒有網頁：DOM／畫布一律給「什麼都不做、怎麼用都不會壞」的假物件（three.js 建貼圖時也會用到 document）
const dummy = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : k === 'then' ? undefined : dummy, apply: () => dummy, construct: () => dummy, set: () => true });
if (!globalThis.document) globalThis.document = { createElementNS: () => dummy, createElement: () => dummy };
export function createGameCore(S = {}) {
  const env = S.env || {};
  const document = env.document || { getElementById: () => null, createElement: () => dummy, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: dummy, head: dummy };
  const window = env.window || { addEventListener() {}, dispatchEvent() {} };
  const performance = env.performance || globalThis.performance;
  const localStorage = env.localStorage || { getItem: () => null, setItem() {} };
  const location = env.location || { search: '', hostname: 'server' };
  const matchMedia = env.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));   /* 12-06：網頁有 PHONE_VIEW＝matchMedia(...)，伺服器沒有這個函式會整個開不了賽 */
  const requestAnimationFrame = () => 0, addEventListener = () => {}, setTimeout = env.setTimeout || globalThis.setTimeout, clearTimeout = env.clearTimeout || globalThis.clearTimeout;
  const realBreath = S.realBreath || (() => null);
  const loadBallTextures = S.loadBallTextures || (() => null);
  const makeBallMaterial = S.makeBallMaterial || (() => null);
  const LOGIN_TIP = S.LOGIN_TIP || (() => null);
  const guestLogin = S.guestLogin || (() => null);
  const TRIAL_URL = S.TRIAL_URL || (() => null);
  const trialStep = S.trialStep || (() => null);
  const markTrialDone = S.markTrialDone || (() => null);
  const CSS2DObject = S.CSS2DObject || class extends THREE.Object3D { constructor(el) { super(); this.element = el; } };
  const normalizeLook = S.normalizeLook || (() => null);
  const myLookCode = S.myLookCode || (() => null);
  const readLook = S.readLook || (() => null);
  const practiceLook = S.practiceLook || (() => null);
  const decodeJersey = S.decodeJersey || (() => null);
  const aiLook = S.aiLook || (() => null);
  const readWornJersey = S.readWornJersey || (() => null);
  const myTitle = S.myTitle || (() => null);
  const drawSpray = S.drawSpray || (() => null);
  const SPRAYS = S.SPRAYS || (() => null);
  // 省計算用（tools/headless-fast.cjs）
  const FAST_ROT = { r: NaN, c: 1, s: 0 };
  function fastRot(deg) { const r = (deg * Math.PI) / 180; FAST_ROT.r = deg; FAST_ROT.c = Math.cos(r); FAST_ROT.s = Math.sin(r); return FAST_ROT; }
  const FAST_ROOM = { items: null, n: -1, on: null, sand: null, b: null, list: null, B: null }, FAST_NETS = { items: null, n: -1, v: null }, FAST_SEGS = { items: null, n: -1, stow: -1, v: null }, FAST_ST = { skip: false };
  function fastRoom() {
    const F = FAST_ROOM, items = state.items;
    if (F.items === items && F.n === items.length && F.on === BALL_OPEN.on && F.sand === BALL_OPEN.sand && F.b === state.building) return F;
    F.items = items; F.n = items.length; F.on = BALL_OPEN.on; F.sand = BALL_OPEN.sand; F.b = state.building; F.list = []; F.B = hallBounds();
    for (const it of items) {
      const def = CAT[it.type]; if (!def || def.court || def.wall || def.ceiling || it.type === 'referee' || it.type === 'netwall' || mapHidden(it.type) || (it.h || def.h || 0) < 0.35) continue;
      const { w, d } = sizeOf(it), r = (it.rot * Math.PI) / 180; F.list.push({ it, x: it.x, z: it.z, c: Math.cos(r), s: Math.sin(r), hx: w / 2 + 0.26, hz: d / 2 + 0.26 });
    }
    return F;
  }
  const GAME_RNG = { s: 0 };
  function gameRandom() { if (!GAME_RNG.s) return Math.random(); GAME_RNG.s = (GAME_RNG.s * 16807) % 2147483647; return GAME_RNG.s / 2147483647; }
  const fxRandom = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const GUEST = S.GUEST || false, TRIAL = S.TRIAL || false;
  const gameAccount = S.gameAccount || null;
  const VS_AI = S.VS_AI || null;
  const LOBBY_MODE = new URLSearchParams(location.search).get('lobby') === '1';
  const $ = S.$ || (() => dummy);
  function uiT(s) { const L = globalThis.VBI18n; return L ? L.t(s) : s; }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NETS = { men: { label: '男網 2.43 m', h: 2.43 }, women: { label: '女網 2.24 m', h: 2.24 }, mixed: { label: '混網 2.35 m', h: 2.35 } };
  const CAT = {
    vb: { label: '排球場（標準規格）', group: '球場', w: 25, d: 18, court: 'vb', play: [18, 9], color: '#4E9468', tag: true },
    vbs: { label: '排球場（精簡）', group: '球場', w: 24, d: 15, court: 'vb', play: [18, 9], color: '#4E9468', tag: true },
    vbt: { label: '排球場（並排、兩側不留緩衝）', group: '球場', w: 25, d: 9, court: 'vb', play: [18, 9], color: '#4E9468', tag: true },
    bd: { label: '羽球場', group: '球場', w: 17.4, d: 8.1, court: 'bd', play: [13.4, 6.1], color: '#3C8A63', tag: true },
    pb: { label: '匹克球場', group: '球場', w: 18.3, d: 9.1, court: 'pb', play: [13.41, 6.1], color: '#2F6F86', tag: true },
    bk: { label: '籃球 3 對 3 半場', group: '球場', w: 17, d: 13, court: 'bk', play: [15, 11], color: '#B5763E', tag: true },
    bench: { label: '長椅', group: '休息與服務', w: 2, d: 0.45, h: 0.45, color: '#B98A57' },
    sofa: { label: '沙發', group: '休息與服務', w: 2.2, d: 0.9, h: 0.85, color: '#3E4A5E' },
    table: { label: '桌椅組', group: '休息與服務', w: 1.6, d: 1.6, h: 0.75, color: '#D8C3A0' },
    rug: { label: '休息區地墊', group: '休息與服務', w: 6, d: 4, h: 0.02, color: '#8A8F7A', resize: true, tag: true },
    counter: { label: '櫃台', group: '休息與服務', w: 3, d: 0.8, h: 1.1, color: '#2A2F3A', resize: true, tag: true },
    vending: { label: '販賣機', group: '休息與服務', w: 1, d: 0.8, h: 1.8, color: '#B8352E', tag: true },
    water: { label: '飲水機', group: '休息與服務', w: 0.5, d: 0.5, h: 1.15, color: '#D9E2EA' },
    locker: { label: '置物櫃', group: '休息與服務', w: 1.8, d: 0.5, h: 1.9, color: '#5E6B7A', resize: true, tag: true },
    plant: { label: '植栽', group: '休息與服務', w: 0.6, d: 0.6, h: 1.5, color: '#4F7A4A' },
    aed: { label: 'AED', group: '休息與服務', w: 0.45, d: 0.2, h: 0.5, color: '#2E9E5B', tag: true },
    foldtable: { label: '白色折疊桌', group: '休息與服務', w: 1.8, d: 0.75, h: 0.74, color: '#EDEFF0', resize: true },
    foldchair: { label: '折疊椅', group: '休息與服務', w: 0.46, d: 0.5, h: 0.82, color: '#ECEEF0' },
    campchair: { label: '木製露營椅', group: '休息與服務', w: 0.55, d: 0.62, h: 0.8, color: '#9C7A55' },
    camptable: { label: '木製露營小桌', group: '休息與服務', w: 0.6, d: 0.6, h: 0.6, color: '#9C7A55' },
    desk: { label: '辦公桌（電腦）', group: '休息與服務', w: 1.4, d: 0.7, h: 0.75, color: '#F2F2F0' },
    cubby: { label: '木格置物櫃', group: '休息與服務', w: 1.6, d: 0.35, h: 1.5, color: '#C89A62', resize: 'w', tag: true },
    shoerack: { label: '鞋架', group: '休息與服務', w: 0.6, d: 0.3, h: 1.0, color: '#1F2124' },
    fridge: { label: '小冰箱', group: '休息與服務', w: 0.55, d: 0.55, h: 1.3, color: '#E9ECEE', tag: true },
    standac: { label: '落地冷氣', group: '休息與服務', w: 0.55, d: 0.38, h: 1.8, color: '#F1F2F3' },
    floorfan: { label: '立扇', group: '休息與服務', w: 0.45, d: 0.45, h: 1.2, color: '#1F2124' },
    curtain: { label: '更衣簾', group: '休息與服務', w: 1.2, d: 1.0, h: 2.1, color: '#7A5A3E', tag: true },
    steelsink: { label: '不鏽鋼洗手台', group: '休息與服務', w: 0.6, d: 0.5, h: 0.9, color: '#C8CCD0', tag: true },
    purifier: { label: '淨水器', group: '休息與服務', w: 0.3, d: 0.4, h: 0.45, color: '#E9ECEE' },
    coffee: { label: '長茶几（矮桌）', group: '休息與服務', w: 1.2, d: 0.5, h: 0.42, color: '#B98A57', resize: 'w' },
    lowcubby: { label: '矮木格置物櫃', group: '休息與服務', w: 1.2, d: 0.35, h: 0.9, color: '#C89A62', resize: 'w', tag: true },
    shelf: { label: '置物鐵架', group: '休息與服務', w: 1.8, d: 0.45, h: 2.0, color: '#2A2F3A', resize: 'w' },
    toilet: { label: '馬桶', group: '休息與服務', w: 0.45, d: 0.7, h: 0.8, color: '#F6F6F3', zoneOK: true },
    stall: { label: '廁所隔間（含馬桶）', group: '休息與服務', w: 0.95, d: 1.5, h: 2.0, color: '#D9D4CB', resize: true, zoneOK: true },
    urinal: { label: '小便斗', group: '休息與服務', w: 0.45, d: 0.4, h: 1.4, color: '#F6F6F3', zoneOK: true },
    sinkrow: { label: '洗手台（含鏡子）', group: '休息與服務', w: 1.2, d: 0.55, h: 1.9, color: '#ECEAE5', resize: 'w', zoneOK: true },
    showerstall: { label: '淋浴間', group: '休息與服務', w: 1.0, d: 1.1, h: 2.1, color: '#D7E6EA', zoneOK: true },
    warmmat: { label: '暖身墊＋滾筒', group: '比賽設備', w: 0.6, d: 1.7, h: 0.15, color: '#22304A', zoneOK: true },
    ballbasket: { label: '可折疊球籃', group: '比賽設備', w: 0.62, d: 0.62, h: 0.8, color: '#22304A' },
    flipscore: { label: '翻分板（桌上型）', group: '比賽設備', w: 0.6, d: 0.35, h: 0.6, color: '#F4F4F2' },
    whiteboard: { label: '戰術白板（移動式）', group: '比賽設備', w: 1.3, d: 0.6, h: 1.85, color: '#F4F4F2', tag: true },
    packac: { label: '箱型冷氣（落地大台）', group: '空調', w: 1.2, d: 0.6, h: 1.9, color: '#E9ECEE', tag: true },
    watertall: { label: '飲水機（冰溫熱）', group: '休息與服務', w: 0.45, d: 0.45, h: 1.4, color: '#C8CCD0', tag: true },
    speaker: { label: '音響喇叭（腳架）', group: '牆面', w: 0.9, d: 0.9, h: 1.95, color: '#1F2124' },
    bins: { label: '分類回收桶', group: '休息與服務', w: 0.95, d: 0.36, h: 0.78, color: '#8E9399', tag: true },
    wallfan: { label: '工業壁扇', group: '空調', w: 0.6, d: 0.35, h: 0.6, mountY: 2.6, color: '#1F2124', wall: true, zoneOK: true },
    exhaust: { label: '排風扇（牆面）', group: '空調', w: 0.64, d: 0.12, h: 0.64, mountY: 4.5, color: '#B9BCC0', wall: true, zoneOK: true },
    tv: { label: '壁掛電視', group: '牆面', w: 1.24, d: 0.06, h: 0.72, mountY: 2.0, color: '#15181D', wall: true, zoneOK: true, tag: true },
    clock: { label: '掛鐘', group: '牆面', w: 0.35, d: 0.05, h: 0.35, mountY: 3.0, color: '#1F2124', wall: true, zoneOK: true },
    wc: { label: '廁所（舊版房間）', group: '空間', w: 5, d: 4.5, h: 2.6, color: '#C9D6DC', room: true, resize: true, tag: true },
    shower: { label: '淋浴間（舊版房間）', group: '空間', w: 3, d: 4, h: 2.6, color: '#C3D6D3', room: true, resize: true, tag: true },
    changing: { label: '更衣室（舊版房間）', group: '空間', w: 4, d: 4, h: 2.6, color: '#D3CBDC', room: true, resize: true, tag: true },
    office: { label: '辦公室（舊版房間）', group: '空間', w: 4, d: 3, h: 2.6, color: '#D9CBB0', room: true, resize: true, tag: true },
    referee: { label: '裁判台', group: '比賽設備', w: 0.8, d: 0.8, h: 2.2, color: '#E8E2D6', zoneOK: true },
    scoreboard: { label: '計分板', group: '比賽設備', w: 1.4, d: 0.5, h: 1.6, color: '#1F2933', zoneOK: true, tag: true },
    ballcart: { label: '球車', group: '比賽設備', w: 1, d: 0.6, h: 1, color: '#E0B33A' },
    bleacher: { label: '觀眾席', group: '比賽設備', w: 6, d: 2.4, h: 1.2, color: '#8D99A6', resize: true, tag: true },
    netwall: { label: '隔網', group: '比賽設備', w: 18, d: 0.1, h: 5, color: '#1F2933', resize: 'w', tag: true },
    banner: { label: '牆面布幕／海報', group: '牆面、消防與安全', w: 8, d: 0.04, h: 3.6, mountY: 0.4, color: '#E9E9E6', wall: true, zoneOK: true, resize: 'w' },
    aircon: { label: '冷氣（掛牆）', group: '牆面、消防與安全', w: 1.2, d: 0.32, h: 0.42, mountY: 2.8, color: '#F2F4F6', wall: true, zoneOK: true },
    extinguisher: { label: '滅火器', group: '牆面、消防與安全', w: 0.35, d: 0.3, h: 0.6, mountY: 0, color: '#D7262B', wall: true, zoneOK: true },
    emlight: { label: '緊急照明燈', group: '牆面、消防與安全', w: 0.4, d: 0.12, h: 0.15, mountY: 2.6, color: '#F4F4F2', wall: true, zoneOK: true },
    exitsign: { label: '避難方向指示燈', group: '牆面、消防與安全', w: 0.45, d: 0.06, h: 0.2, mountY: 2.3, color: '#1E9E4A', wall: true, zoneOK: true },
    smoke: { label: '偵煙器（天花板）', group: '牆面、消防與安全', w: 0.2, d: 0.2, h: 0.06, color: '#F4F4F2', ceiling: true },
    crashpad: { label: '防撞墊（牆面）', group: '牆面、消防與安全', w: 6, d: 0.06, h: 2, mountY: 0, color: '#1E2A44', wall: true, zoneOK: true, resize: 'w', tag: true },
    firstaid: { label: '急救箱', group: '牆面、消防與安全', w: 0.42, d: 0.16, h: 0.32, mountY: 1.4, color: '#F4F4F2', wall: true, zoneOK: true },
    cctv: { label: '監視器（安全）', group: '牆面、消防與安全', w: 0.25, d: 0.25, h: 0.15, mountY: 3.2, color: '#1F2933', wall: true, zoneOK: true },
    heater: { label: '熱水器', group: '牆面、消防與安全', w: 0.45, d: 0.45, h: 0.9, mountY: 1.2, color: '#E8ECEF', wall: true, zoneOK: true },
    panel: { label: '配電盤', group: '牆面、消防與安全', w: 0.8, d: 0.25, h: 1.2, mountY: 0.6, color: '#8A96A6', wall: true, zoneOK: true, tag: true },
    light: { label: 'LED 條燈', group: '天花板', w: 2.4, d: 0.2, h: 0.1, color: '#F4F1E6', ceiling: true },
    fan: { label: '大型吊扇', group: '天花板', w: 7.3, d: 7.3, h: 1.2, color: '#3A4654', ceiling: true, diam: true, tag: true },
    camera: { label: '網路攝影機（智慧球場，掛牆）', group: '天花板', w: 0.4, d: 0.4, h: 0.3, color: '#22303F', ceiling: true, tag: true },
  };
  let state = null;
  let history = [];
  let snapOn = true;
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function sizeOf(it) { const d = CAT[it.type]; return { w: it.w ?? d.w, d: it.d ?? d.d }; }
  const host = S.host || { appendChild() {}, clientWidth: 1280, clientHeight: 720 };
  const renderer = S.renderer || { domElement: {}, setSize() {}, render() {} };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
  async function sendTextures(list) {
    for (const t of list) {
      if (TEX_SENT.get(t) === t.version) continue;
      await realBreath(true); if (renderer.getContext().isContextLost()) return;
      const jt = performance.now(); try { renderer.initTexture(t); TEX_SENT.set(t, t.version); globalThis.vbPerfJob?.('送貼圖', performance.now() - jt); } catch (e) { /* 不支援就等畫的時候再送 */ }
    }
  }
  const TEX_SENT = new WeakMap();
  const FLOOR_PO = { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 };
  var PHONE_VIEW = matchMedia('(pointer: coarse)').matches;
  const perf = { n: 0, sum: 0 };
  let colliders = [];
  const matCache = new Map();
  function mat(color, extra) {
    const key = color + (extra ? JSON.stringify(extra) : '');
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, envMapIntensity: 0.3, ...(extra || {}) }));
    return matCache.get(key);
  }
  function worldUV(geo) {
    const p = geo.parameters, uv = geo.attributes.uv;
    const dims = [[p.depth, p.height], [p.depth, p.height], [p.width, p.depth], [p.width, p.depth], [p.width, p.height], [p.width, p.height]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
    return geo;
  }
  function box(g, w, h, d, color, x = 0, y = 0, z = 0, extra) {
    const m = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d)), color && color.isMaterial ? color : mat(color, extra));
    m.position.set(x, y + h / 2, z);
    g.add(m);
    return m;
  }
  function tag(g, text, y, cls = '', x = 0, z = 0) {
    const el = document.createElement('div');
    el.className = 'tag ' + cls;
    el.textContent = text;
    const o = new CSS2DObject(el);
    o.position.set(x, y, z);
    o.userData.isTag = true;
    g.add(o);
    return o;
  }
  const PLAY = { vb: [18, 9], bd: [13.4, 6.1], pb: [13.41, 6.1], bk: [15, 11] };
  function extraLayout(kind, fw, fd) {
    const [pw, pd] = PLAY[kind];
    if (kind === 'bk' || kind === 'vb') return [{ x: 0, z: 0, r: (fw >= fd) !== (pw >= pd) }];
    const gap = 0.9, m = 0.3, fit = (a, b) => Math.max(0, Math.floor((a - 2 * m + gap) / (b + gap)));
    const A = [fit(fw, pw), fit(fd, pd)], Bv = [fit(fw, pd), fit(fd, pw)];
    const useB = Bv[0] * Bv[1] > A[0] * A[1], [nx, nz] = useB ? Bv : A, [sx, sz] = useB ? [pd, pw] : [pw, pd];
    const out = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push({ x: (i - (nx - 1) / 2) * (sx + gap), z: (j - (nz - 1) / 2) * (sz + gap), r: useB });
    return out.slice(0, 6);
  }
  let netTex = null;
  const netTexW = (() => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const c = cv.getContext('2d'); c.strokeStyle = 'rgba(245,245,240,0.9)'; c.lineWidth = 1.4;
    for (let x = 0; x <= 256; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 64); c.stroke(); } for (let y = 0; y <= 64; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  function netTexture(tone) {
    if (tone === 'white') return netTexW;
    if (netTex) return netTex;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const c = cv.getContext('2d');
    c.strokeStyle = 'rgba(20,20,20,0.85)'; c.lineWidth = 1.2;
    for (let x = 0; x <= 256; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 64); c.stroke(); }
    for (let y = 0; y <= 64; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
    netTex = new THREE.CanvasTexture(cv);
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    return netTex;
  }
  function net(g, span, top, depth, tape = '#FFFFFF') {   // 羽球、匹克球的普通網；排球網在 03-venue-net-look.js
    const t = netTexture().clone(); t.needsUpdate = true; t.repeat.set(span / 2, depth / 0.5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(span, depth), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, forceSinglePass: true /* 12-25 省計算：網面是一片，正反一次畫完；預設分兩次畫，而且每張畫面都當成材質換過、重新核對畫法兩次 */, depthWrite: false }));
    m.rotation.y = Math.PI / 2; m.position.set(0, top - depth / 2, 0); m.userData.netMesh = { span, depth, base: m.geometry.attributes.position.array.slice() }; g.add(m);
    const tp = box(g, 0.02, 0.07, span, tape, 0, top - 0.07, 0); if (tp) tp.userData.netTape = true;
  }
  function outlinePoly() {
    const { L, W, poly } = state.building;
    return poly || [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]];
  }
  function hallBounds() {
    const P = outlinePoly(), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }
  function inside(poly) { if (state.building.poly) return poly.every(([x, z]) => pip(x, z, state.building.poly) || nearestEdge(x, z, state.building.poly).d < 0.05); const { L, W } = state.building; return poly.every(([x, z]) => Math.abs(x) <= L / 2 + 0.03 && Math.abs(z) <= W / 2 + 0.03); }
  function netFxHit(...a) { return S.netFxHit ? S.netFxHit(...a) : undefined; }
  function netFxStep(...a) { return S.netFxStep ? S.netFxStep(...a) : undefined; }
  const ARENA_X = 22, ARENA_Z = 17, ARENA_R = 5;
  const ARENA_HIDE = new Set(['water', 'clock', 'plant', 'camera', 'speaker', 'bins']);
  function arenaClamp(x, z, pad = 0.45) {
    const X = ARENA_X - pad, Z = ARENA_Z - pad, r = ARENA_R - pad * 0.5; x = clamp(x, -X, X); z = clamp(z, -Z, Z);
    const dx = Math.abs(x) - (X - r), dz = Math.abs(z) - (Z - r), d = Math.hypot(dx, dz);
    if (dx > 0 && dz > 0 && d > r) { x = Math.sign(x) * (X - r + dx * r / d); z = Math.sign(z) * (Z - r + dz * r / d); }
    return [x, z];
  }
  const ARENA_SEGS = (() => {
    const X = ARENA_X, Z = ARENA_Z, c = ARENA_R, P = [[-X + c, -Z], [X - c, -Z], [X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c]];
    return P.map((p, i) => [...p, ...P[(i + 1) % P.length]]);
  })();
  const PADDY_WY = 0.27, PADDY_OX = 17.2, PADDY_OZ = 12.2, PADDY_BANK = 0.36;
  function paddyBallUp(x, y, z) {
    const u = 1 - clamp((y - BALL_R) / 0.8, 0, 1); if (!u) return 0;
    const bank = clamp((Math.max(x - PADDY_OX, z - PADDY_OZ) + 0.1) / 0.5, 0, 1), top = (PADDY_WY - 0.03) * (1 - bank) + PADDY_BANK * bank;
    return top * Math.pow(u, 1.5) + (u > 0.99 && !bank ? Math.sin(performance.now() * 0.0045 + x * 3) * 0.008 : 0);
  }
  const MAPX = { kind: null, g: null, save: null, t: 0, sea: null, seaU: null, sandMat: null, marks: new Map() };
  const MAP_HIDE = new Set(['water', 'speaker', 'clock', 'plant', 'camera', 'scoreboard']);
  const BALL_OPEN = { on: false, sand: false, wet: false };
  const CART_ON = new URLSearchParams(location.search).has('practice') && !VS_AI;
  const mapHidden = (type) => (type === 'ballcart' && !CART_ON) || (BALL_OPEN.on && (BALL_OPEN.sand ? MAP_HIDE : ARENA_HIDE).has(type));
  const mapSoft = (k = MAPX.kind) => k === 'beach' || k === 'snow' || k === 'paddy';
  function mapRoomRule(...a) { return S.mapRoomRule ? S.mapRoomRule(...a) : undefined; }
  function mapMeshY(x, z) {
    const G = MAPX.gnd; if (!G || !mapSoft()) return 0;
    const cell = (L, v) => { let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= v) a = m; else b = m; } return a; };
    const i = cell(G.xs, x), j = cell(G.zs, z), y = (p, q) => G.pos[(q * G.nx + p) * 3 + 1];
    const u = clamp((x - G.xs[i]) / (G.xs[i + 1] - G.xs[i]), 0, 1), v = clamp((z - G.zs[j]) / (G.zs[j + 1] - G.zs[j]), 0, 1), b = y(i + 1, j), c = y(i, j + 1);
    if (u + v <= 1) { const a = y(i, j); return a + (b - a) * u + (c - a) * v; }
    const d = y(i + 1, j + 1); return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  function mapStep(...a) { return S.mapStep ? S.mapStep(...a) : undefined; }
  function toast(...a) { return S.toast ? S.toast(...a) : undefined; }
  function snap(v) { return snapOn ? Math.round(v * 2) / 2 : Math.round(v * 100) / 100; }
  const share = { mode: 'unknown', known: null, timer: null, busy: false, pending: false };
  function polyArea(P) { let a = 0; for (let i = 0; i < P.length; i++) { const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % P.length]; a += x1 * z2 - x2 * z1; } return a / 2; }
  function pip(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
  function edgesOf(P) {
    const ccw = polyArea(P) > 0;   // with x east / z south, positive area means clockwise on the map
    return P.map((a, i) => {
      const b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      let nx = dz / len, nz = -dx / len;            // one of the two normals
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (pip(mx + nx * 0.3, mz + nz * 0.3, P)) { nx = -nx; nz = -nz; }   // make it point outward
      return { a, b, dx: dx / len, dz: dz / len, len, nx, nz, mx, mz, ccw };
    });
  }
  function nearestEdge(x, z, P) {
    let best = null;
    for (const e of edgesOf(P)) {
      const t = Math.max(0, Math.min(e.len, (x - e.a[0]) * e.dx + (z - e.a[1]) * e.dz));
      const px = e.a[0] + e.dx * t, pz = e.a[1] + e.dz * t, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { e, t, px, pz, d };
    }
    return best;
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const f2 = (v) => (Math.round(v * 100) / 100);
  const X = (x) => f2(x * S), M = (m) => f2(m * S);
  let mode = 'plan';
  const walk = { on: false, x: 0, z: 0, yaw: 0, pitch: -0.04, keys: new Set(), target: null, joy: { x: 0, y: 0 }, zoneKey: '', lastZ: 0, saved: null, look: null, off: new Set(), sit: null, hold: null, focus: null, lastF: 0, score: [0, 0], sets: [0, 0], drinks: 0, dark: false, open: new Set(), bags: new Map(), spike: null, paused: false, clickT: 0 };
  const EYE = 1.62;
  const STOW = new Set();
  function solidSegsFull(ballOnly) {
    const out = [];
    for (const it of state.items) {
      const def = CAT[it.type]; if (!def || STOW.has(it.id)) continue;
      if (it.type === 'netwall') { const { w } = sizeOf(it); out.push([...toWorldOf(it, -w / 2, 0), ...toWorldOf(it, w / 2, 0)]); continue; }
      if (ballOnly || !def.court) continue;
      const use = it.mode === 'lines' ? def.court : it.use || def.court;
      if (use === 'vb') out.push([...toWorldOf(it, 0, -5.5), ...toWorldOf(it, 0, 5.5)]);
      else if (use === 'bd' || use === 'pb') {
        const hw = use === 'bd' ? 3.05 : 3.35;
        for (const L of use === def.court ? [{ x: 0, z: 0, r: false }] : extraLayout(use, def.w, def.d)) out.push(L.r ? [...toWorldOf(it, L.x - hw, L.z), ...toWorldOf(it, L.x + hw, L.z)] : [...toWorldOf(it, L.x, L.z - hw), ...toWorldOf(it, L.x, L.z + hw)]);
      }
    }
    return out;
  }
    function solidSegs(ballOnly) { if (!ballOnly) return solidSegsFull(ballOnly); const F = FAST_SEGS, items = state.items; if (F.items !== items || F.n !== items.length || F.stow !== STOW.size) { F.v = solidSegsFull(true); F.items = items; F.n = items.length; F.stow = STOW.size; } return F.v; }
  function toWorldOf(it, lx, lz) { const R = it.rot === FAST_ROT.r ? FAST_ROT : fastRot(it.rot); return [it.x + lx * R.c + lz * R.s, it.z - lx * R.s + lz * R.c]; }
  function toLocalOf(it, x, z) { const R = it.rot === FAST_ROT.r ? FAST_ROT : fastRot(it.rot), dx = x - it.x, dz = z - it.z; return [dx * R.c - dz * R.s, dx * R.s + dz * R.c]; }
  function updateTweens(...a) { return S.updateTweens ? S.updateTweens(...a) : undefined; }
  function updateDoors(...a) { return S.updateDoors ? S.updateDoors(...a) : undefined; }
  function blockers() {
    const out = colliders.slice();
    for (const d of zoneDoors) if (d.t < 0.6) out.push(d.seg);
    for (const d of mainDoors) if (d.t < 0.6) out.push(d.seg);
    return out;
  }
  const scoreCv = document.createElement('canvas');
  const scoreTex = new THREE.CanvasTexture(scoreCv);
  function drawScore() {
    let live = null; try { live = VM.on && VM.sc; } catch (e) { /* 頁面剛載入時 VM 還沒宣告 */ }
    const [a, b] = live ? [VM.sc[1], VM.sc[0]] : walk.score, sets = live ? [(VM.sets || [0, 0])[1], (VM.sets || [0, 0])[0]] : walk.sets;   // 比賽中：記分板左右跟球場方向對齊
    const key = `${a}:${b}:${sets[0]}:${sets[1]}`; if (drawScore.k === key) return; drawScore.k = key;
    const c = scoreCv.getContext('2d');
    /* 12-24 使用者給了黑底黃字的翻牌記分板照片：「數字的地方用這種黑黃」→ 大翻牌黃字＝分數、中間小翻牌白字＝局數，上面掛環 */
    c.fillStyle = '#3A3F47'; c.fillRect(0, 0, 1024, 512); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#B8322B'; c.fillRect(0, 0, 508, 66); c.fillStyle = '#2F5FA8'; c.fillRect(516, 0, 508, 66);
    c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.fillText(uiT('主隊'), 200, 35); c.fillText(uiT('客隊'), 824, 35);
    const card = (x, y, w, h, t, col, px, rings) => {
      c.fillStyle = '#0B0C0E'; c.fillRect(x + 6, y + 8, w, h); c.fillStyle = '#5B616B'; c.fillRect(x + 3, y + 4, w, h);   // 底下疊著的牌
      c.fillStyle = '#16181C'; c.fillRect(x, y, w, h);
      c.fillStyle = col; c.font = `400 ${px}px Anton, Impact, "Arial Narrow", sans-serif`; c.fillText(t, x + w / 2, y + h / 2 + px * 0.05, w - 24);
      for (const k of rings) { c.fillStyle = '#0B0C0E'; c.fillRect(x + w * k - 13, y - 22, 26, 42); c.fillStyle = '#7C838E'; c.fillRect(x + w * k - 8, y - 18, 5, 32); }   // 掛環
    };
    card(24, 100, 352, 388, String(a), '#FFD21F', 330, [0.2, 0.5, 0.8]); card(648, 100, 352, 388, String(b), '#FFD21F', 330, [0.2, 0.5, 0.8]);
    card(396, 100, 108, 176, String(sets[0]), '#FFFFFF', 140, [0.5]); card(520, 100, 108, 176, String(sets[1]), '#FFFFFF', 140, [0.5]);
    scoreTex.needsUpdate = true;
  }
  const ballsGroup = new THREE.Group();
  const balls = [];
  const BALL_R = 0.105;
  const BALL_TEX = loadBallTextures(undefined, (t) => { sendTextures([t]); });
  const ballMat = makeBallMaterial(BALL_TEX);
  const BALL_VIS = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW ? (typeof pfGate === 'function' && pfGate(location.hostname, location.search, true, null) != null ? 1.4 : 1.54) : 1.125;
  const BALL_FAR = 1;
  function ballFarK(d) { return 1 + (BALL_FAR - 1) * clamp((d - 2.5) / 6.5, 0, 1); }
  function ballLift(y, k = 1) { return (BALL_VIS * k - 1) * (BALL_R * clamp(1 - (y - BALL_R) / 0.6, 0, 1) - Math.max(0, BALL_R - y) /* 沙灘：畫得比較大的球也照比例埋進沙裡 */); }
  function ballDrawUp(x, y, z, k = 1, m = null) {
    return ballLift(y, k) + (y < BALL_R - 0.008 && m ? m.userData.sandY || 0 : 0) /* 沙灘：釘在沙裡的球照那裡的沙面高低畫（沙地有幾公分起伏，不然高的地方整顆被埋掉） */ + (BALL_OPEN.wet ? paddyBallUp(x, y, z) : 0);
  }
  const BALL_SAVE = new Float32Array(16);
  const LIVE_BALLS = new Set(), LIVE_AVS = new Set();
  function ballPullOn(m) { LIVE_BALLS.add(m); const p = m.userData.pull, e = m.matrixWorld.elements; if (p && p.t > (touchPass.prev || 0)) {   /* 只用這一格算出來的（上一次畫之後才設的） */ e[12] += p.x; e[13] += p.y; e[14] += p.z; m.userData.pd = p; } }
  function ballPullOff(m) { const p = m.userData.pd; if (p) { const e = m.matrixWorld.elements; e[12] -= p.x; e[13] -= p.y; e[14] -= p.z; m.userData.pd = null; } }
  function ballLiftBefore(_r, _s, cam) {
    ballPullOn(this);
    const e = this.matrixWorld.elements, c = BALL_FAR > 1 && cam ? cam.matrixWorld.elements : null, k = c ? ballFarK(Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14])) : 1;
    const d = ballDrawUp(e[12], e[13], e[14], k, this), q = this.userData.wsq, st = this.userData.vst; this.userData.lifted = d; this.userData.drawK = k;
    (this.userData.drawAt || (this.userData.drawAt = new THREE.Vector3())).set(e[12], e[13] + d - (q ? BALL_R * BALL_VIS * k * (1 - q[1]) : 0) /* 落地壓扁：底不動、中心往下，光圈以前沒跟著（沙、雪、水差 2.2 公分，室內最多約 6 公分） */, e[14]); this.userData.drawF = frameNo;   // 這一格球實際畫在哪（連線平滑、拉到手上、貼地抬高都算進去）：光圈跟著它
    if (st && !q) { const s = st[3], w = k / Math.sqrt(s), h = k * s - w; BALL_SAVE.set(e); this.userData.saved = true; for (const i of [0, 4, 8]) { const o = e[i] * st[0] + e[i + 1] * st[1] + e[i + 2] * st[2]; for (let j = 0; j < 3; j++) e[i + j] = e[i + j] * w + st[j] * o * h; } e[13] += d; return; }   /* 12-14 動作特效新版：被打的球沿著飛的方向壓扁、拉長（07-z-move-fx2.js） */
    if (q || k > 1) { const w = (q ? q[0] : 1) * k, h = (q ? q[1] : 1) * k; BALL_SAVE.set(e); this.userData.saved = true; for (const i of [0, 4, 8]) e[i] *= w; for (const i of [1, 5, 9]) e[i] *= h; for (const i of [2, 6, 10]) e[i] *= w; e[13] += d - BALL_R * BALL_VIS * (k - h); return; }
    e[13] += d;
  }
  function ballLiftAfter() { if (this.userData.saved) { const e = this.matrixWorld.elements; for (let i = 0; i < 16; i++) e[i] = BALL_SAVE[i];   /* three.js 的 elements 是一般陣列，沒有 .set */ this.userData.saved = false; this.userData.lifted = 0; ballPullOff(this); return; } const d = this.userData.lifted; if (d) { this.matrixWorld.elements[13] -= d; this.userData.lifted = 0; } ballPullOff(this); }
  const BALL_SPIN_STEP = 0.45;
  function ballSpinRate(b) {
    if (!b.spinW || b.float || b.m.position.y <= BALL_R + 0.03) return 0;
    const w = b.spinW.length(); if (w < 0.01) return 0;
    return w >= 28 ? clamp(b.v.length() * 0.9, 10, 26) : Math.min(w, 26);
  }
  const BALL_GEO = new THREE.SphereGeometry(BALL_R * BALL_VIS, 56, 36);
  const BALL_GEO_DECOR = new THREE.SphereGeometry(BALL_R * BALL_VIS, 24, 16);
  function newBallMesh(decor) { const m = new THREE.Mesh(decor ? BALL_GEO_DECOR : BALL_GEO, ballMat); m.castShadow = true; m.rotation.set(fxRandom() * 6, fxRandom() * 6, fxRandom() * 6); if (!decor) { m.onBeforeRender = ballLiftBefore; m.onAfterRender = ballLiftAfter; } return m; }
  const hands = new THREE.Group();
  const skinM = new THREE.MeshStandardMaterial({ color: '#D9A57E', roughness: 0.6 }), sleeveM = new THREE.MeshStandardMaterial({ color: '#F2B705', roughness: 0.7 });
  const trimM = new THREE.MeshStandardMaterial({ color: '#1C1C21', roughness: 0.7 }), wristM = new THREE.MeshStandardMaterial({ color: '#F4F4F0', roughness: 0.85 });
  const FP_UA = 0.34, FP_FA = 0.32;
  const FP_SH = [0.19, -0.27, 0.06];
  const unitCyl = (rTop, rBot, seg = 16) => { const g = new THREE.CylinderGeometry(rTop, rBot, 1, seg, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; };
  function mkArm(side) {
      const G = (up) => { const g = new THREE.Group(); up.add(g); return g; }, fore = G(hands), upper = G(hands), elbow = G(hands), hand = G(hands), parts = { fm: G(fore), foreSl: G(fore), cuff: G(fore), band: G(fore), um: G(upper), upSl: G(upper), upCuff: G(upper), elbow }, th = G(hand), thj = G(th);
      th.position.set(-side * 0.04, 0.004, 0.026); th.rotation.y = -side * 0.85; thj.position.z = 0.034; th.userData.j = thj;
      return { side, fore, upper, hand, fingers: [], th, parts, meshes: [], cur: null };
    }
  const armL = mkArm(-1), armR = mkArm(1);
  const FP_HD = new Set(['cock', 'swing', 'toss', 'toss2', 'jumpUp', 'jumpBack']), FP_FR = new THREE.Vector3();
  function fpFlip() { return FP_HD.has(pose) && myLeft(); }
  function fpMirW(v, dir) {   // 世界座標左右翻（照鏡頭的左右）；dir＝方向（不是位置）
    FP_FR.setFromMatrixColumn(camera.matrixWorld, 0).normalize(); const d = dir ? v.dot(FP_FR) : v.dot(FP_FR) - camera.position.dot(FP_FR);
    return v.addScaledVector(FP_FR, -2 * d);
  }
  const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const mir = (p) => ({ ...p, e: [-p.e[0], p.e[1], p.e[2]], w: [-p.w[0], p.w[1], p.w[2]], f: [-p.f[0], p.f[1], p.f[2]], n: [-p.n[0], p.n[1], p.n[2]] });
  function pair(L, ball, pitch) { return { L, R: mir(L), ball, pitch }; }
  const POSE = {
    // 拿著球：兩手托在球的兩側
    hold: pair({ e: [-0.22, -0.42, -0.18], w: [-0.165, -0.25, -0.51], f: [0.0, 0.75, -0.66], n: [1, 0.1, 0], c: 0.3 }, [0, -0.17, -0.56]),
    // 舉球預備（2026-11-24 重做）：兩手在額頭前上方托住球的後下方，掌心朝球、十指張開微彎成碗狀，
    //   兩根大拇指往臉的方向、和食指圍成三角形的窗；手肘往外。sp＝手指張開幾倍、ts＝大拇指往後朝臉
    //   2026-12-02 照使用者的實體照片重做：前臂從畫面左右下角斜斜進來、手在畫面上半部看得到手背，四指靠攏微彎朝上、大拇指往斜上方
    set: pair({ e: [-0.78, -0.66, -0.28], w: [-0.245, -0.03, -0.245], f: [0.16, 0.98, 0.0], n: [0.12, 0.0, -0.99], c: 0.3, sp: 1, ts: 1 }, [0, 0.2, -0.55], 0.38),
    // 舉球出手：手臂打直往球的方向送，手腕往兩側外翻（2026-12-02 使用者；跟第三人稱一樣：手指朝外上、掌心朝前外）
    setPush: pair({ e: [-1.0, -0.25, 0.1], w: [-0.19, 0.04, -0.3], f: [-0.08, 0.92, -0.38], n: [-0.42, -0.35, -0.84], c: 0.15, sp: 1.4, ts: 0.6 }, [0, 0.3, -0.52], 0.38),
    // 背舉出手：手往頭頂上後方推（以前姿勢表沒有這個，背舉時手會跳回拿球的樣子）
    setBack: pair({ e: [-0.24, 0.05, -0.22], w: [-0.05, 0.3, -0.32], f: [-0.4, 0.6, 0.7], n: [0.5, 0.8, 0.1], c: 0.15, sp: 1.8, ts: 0.8 }, [0, 0.4, -0.2], 0.5),
    // 背舉出手後仰頭看球（練習版 Q／E，照使用者給的第一人稱照片）：兩手在畫面下半部往球的方向張開，看得到手背、十指張開，球從兩手中間飛出去
    setBackOut: pair({ e: [-0.36, -0.3, -0.24], w: [-0.23, -0.13, -0.44], f: [-0.12, 0.96, -0.25], n: [0.15, -0.25, -0.95], c: 0.14, sp: 1.9, ts: 0.8 }, [0, 0.3, -0.6], 0.5),
  };
  let pose = 'hold';
  const FP_CUP = { w: 0, c: new THREE.Vector3(), open: 0, ball: null, ballT: 0, w0: 0 };
  const _w1 = new THREE.Vector3(), _w2 = new THREE.Vector3(), _w0 = new THREE.Vector3();
  const _ikD = new THREE.Vector3(), _ikP = new THREE.Vector3();
  const FP_H5D = new THREE.Vector3(0, -0.085, 0), FP_UP = new THREE.Vector3(0, 1, 0);
  const FP_PIV = new THREE.Vector3(0, -0.27, 0.06), _tiltQ = new THREE.Quaternion(), _tiltE = new THREE.Euler(), _tiltP = new THREE.Vector3();
  function fpElbow(arm, c) {
    const shP = arm.sh || (arm.sh = new THREE.Vector3(FP_SH[0] * arm.side, FP_SH[1], FP_SH[2])), E = arm.el || (arm.el = new THREE.Vector3());
    _ikD.copy(c.w).sub(shP); let d = _ikD.length(); _ikD.divideScalar(d || 1);
    const k = Math.max(1, d / ((FP_UA + FP_FA) * 0.995)), ua = FP_UA * k, fa = FP_FA * k;   // 手伸得比手臂還遠：整隻等比例拉長一點點（不會斷開）
    d = Math.max(d, Math.abs(ua - fa) + 1e-3);
    const a = (ua * ua - fa * fa + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ua * ua - a * a));
    _ikP.copy(c.e).sub(shP); _ikP.addScaledVector(_ikD, -_ikP.dot(_ikD));   // 手肘往哪邊彎：姿勢表的手肘位置（扣掉沿手臂方向的部分）
    if (_ikP.lengthSq() < 1e-6) _ikP.set(arm.side, -1, 0.2).addScaledVector(_ikD, -_ikD.dot(_ikP.set(arm.side, -1, 0.2)));
    _ikP.normalize();
    E.copy(shP).addScaledVector(_ikD, a).addScaledVector(_ikP, h);
  }
  const _npW = new THREE.Vector3(), _npO = new THREE.Vector3(), _npL = new THREE.Vector3();
  function fpNetPlane() {
    const ct = typeof vbCourt === 'function' && vbCourt(); if (!ct || Math.abs(ct.lx) > 1.5) return null;
    const r = (ct.c.rot * Math.PI) / 180, sg = Math.sign(ct.lx) || 1;
    return { x: ct.c.x, z: ct.c.z, nx: sg * Math.cos(r), nz: -sg * Math.sin(r), top: NETS[state.net].h };
  }
  function fpSetCup(...a) { return S.fpSetCup ? S.fpSetCup(...a) : undefined; }
  function cupPose(tgt, cup, side) {   // 手腕在球的後下方兩側、手指往球頂包、掌心朝球心
    const B = cup.b, Wr = [B.x + side * 0.112, B.y - 0.075, B.z + 0.075], to = [B.x - Wr[0], B.y + 0.05 - Wr[1], B.z - Wr[2]], m = (a, c) => a.map((v, i) => v + (c[i] - v) * cup.w);
    return { ...tgt, w: m(tgt.w, Wr), f: m(tgt.f, [-side * 0.38, 0.78, -0.5]), n: m(tgt.n, to), e: m(tgt.e, [side * 0.75, -0.62, -0.15]), c: tgt.c + (0.48 - tgt.c) * cup.w };
  }
  function applyPose(dt, snap) {
    const fresh = hands.visible && !hands.userData.shown; hands.userData.shown = hands.visible;
    if (fresh && (pose === 'setPush' || pose === 'setBack')) { const p0 = pose; pose = 'set'; applyPose(0, true); pose = p0; }   // 手剛出現就是舉球：從額頭前的準備手型開始推，不要從拿球的位置慢慢飄過來
    const flip = fpFlip(); hands.scale.x = 1;   // 左撇子：這裡也照右撇子算，最後再翻（fpRealArms 同一套）
    camera.updateMatrixWorld(true);
    const NP = fpNetPlane();
    if (NP && flip) { _npW.set(NP.x, 0, NP.z); fpMirW(_npW); NP.x = _npW.x; NP.z = _npW.z; _npW.set(NP.nx, 0, NP.nz); fpMirW(_npW, true); NP.nx = _npW.x; NP.nz = _npW.z; }
    const P = POSE[pose] || POSE.hold, k = snap ? 1 : 1 - Math.exp(-dt * 18), CUP = fpSetCup(); FP_CUP.w = CUP ? CUP.w : 0; FP_CUP.ball = CUP ? CUP.ball : null; if (CUP) FP_CUP.open = CUP.open;
    for (const [arm, tgt0] of [[armL, P.L], [armR, P.R]]) {
      let tgt = CUP ? cupPose(tgt0, CUP, arm.side) : tgt0;
      // 拋球（2026-12-14 使用者「手沒有細節」）：飄球＝兩手從左右下方捧著球一起往上送；跳發＝左手掌心朝上托著球送。球離手後手腕往上撥（回到 POSE.toss／toss2）
      const two = pose === 'toss2', tossT = (two || (pose === 'toss' && arm.side < 0)) && walk.jserve && !walk.jserve.hit && walk.jserve.t < JS_REL + 0.02;
      if (tossT) { hands.worldToLocal(_npO.copy(walk.jserve.ball.position)); if (flip) _npO.x = -_npO.x; const sx = arm.side;
        tgt = two ? { ...tgt0, w: [_npO.x + sx * 0.115, _npO.y - 0.1, _npO.z + 0.07], e: [_npO.x + sx * 0.26, _npO.y - 0.46, _npO.z * 0.45], f: [-sx * 0.12, 0.3, -0.95], n: [-sx * 0.62, 0.74, -0.25], c: 0.35 }
          : { ...tgt0, w: [_npO.x - 0.02, _npO.y - 0.145, _npO.z + 0.085], e: [_npO.x - 0.16, _npO.y - 0.5, _npO.z * 0.45], f: [0.06, 0.12, -0.99], n: [0.05, 0.98, 0.15], c: 0.3 }; }
      const H5 = pose === 'hi5' && EMO.mine && EMO.mine.w > 0.01 ? EMO.mine : null, h5 = H5 && H5[arm.side < 0 ? 'l' : 'r'];
      if (h5) { const fw = h5.f; /* 12-16 巴頭：f＝手指朝哪（擊掌沒給＝手指朝上） */ hands.worldToLocal(_npO.copy(h5.p).addScaledVector(h5.n, -(0.038 + H5.back)).add(fw ? _npL.copy(fw).multiplyScalar(-0.085) : FP_H5D)); hands.worldToLocal(_w1.copy(h5.p).add(fw || _npL.copy(h5.n).multiplyScalar(0.12).add(FP_UP))).sub(hands.worldToLocal(_npL.copy(h5.p))); hands.worldToLocal(_npW.copy(h5.p).add(h5.n)).sub(hands.worldToLocal(_npL.copy(h5.p))); const L5 = (a, b) => a + (b - a) * H5.w;
        tgt = { ...tgt0, w: [L5(tgt0.w[0], _npO.x), L5(tgt0.w[1], _npO.y), L5(tgt0.w[2], _npO.z)], f: [_w1.x, _w1.y, _w1.z], n: [_npW.x, _npW.y, _npW.z] }; }
      else if (H5 && H5.one) tgt = { ...tgt0, e: [tgt0.e[0], -0.8, -0.1], w: [tgt0.w[0], -1.0, -0.2] };   /* 12-16 巴頭只用一隻手：另一隻放下（畫面外） */
      if (!arm.cur || snap) arm.cur = { e: V3(tgt.e), w: V3(tgt.w), f: V3(tgt.f).normalize(), n: V3(tgt.n).normalize(), c: tgt.c };
      const c = arm.cur;
      // 按住 V 斜手臂平台：滑鼠往右＝右手高、左手低，往左反過來。12-23 使用者「手就不要左右伸了」：以兩手中間為軸滾，手留在身體正前方，長度不變
      const rt = (pose === 'bump' || pose === 'bumpHit') && walk.recv && walk.recv.hold ? (walk.recvTilt || 0) / 0.8 : 0;
      arm.tilt = Math.abs(rt - (arm.tilt || 0)) < 0.15 ? rt : (arm.tilt || 0) + (rt - (arm.tilt || 0)) * k;   /* recvTilt 本身已經有速度上限：直接照它畫，看到的手就是判定的位置；放開 V 才平滑收回 */
      const tl = arm.tilt; _tiltE.set(0, 0, tl * 0.45, 'YXZ'); _tiltQ.setFromEuler(_tiltE);   /* 右手往上 */ const tiltC = tl ? _tiltP.set(0, (tgt.e[1] + tgt.w[1]) / 2, FP_PIV.z) : FP_PIV;
      const rotP = (a) => V3(a).sub(tiltC).applyQuaternion(_tiltQ).add(tiltC), rotD = (a) => V3(a).applyQuaternion(_tiltQ);
      (arm.sh || (arm.sh = new THREE.Vector3())).copy(rotP([FP_SH[0] * arm.side, FP_SH[1], FP_SH[2]]));
      const kt = h5 ? Math.max(k, 0.8) : CUP ? Math.max(k, CUP.w) : tossT ? Math.max(k, clamp(walk.jserve.t / 0.12, 0, 1) ** 2) : rt || Math.abs(tl) > 0.02 ? Math.max(k, 1 - Math.exp(-dt * 45)) : k;   // 包著球：手緊跟著球（不平滑，不然會落後）   // 轉平台時手緊跟著（不要比判定慢）
      c.e.lerp(rotP(tgt.e), kt); c.w.lerp(rotP(tgt.w), kt); c.f.lerp(rotD(tgt.f).normalize(), k).normalize(); c.n.lerp(rotD(tgt.n).normalize(), k).normalize(); c.c += (tgt.c - c.c) * k;
      // 網子：指尖（手腕往手指方向 17 cm）離網面至少 6 cm；手腕已經高過網子上緣＝手伸過網上方（攔網本來就可以），不擋
      if (NP) {
        hands.localToWorld(_npW.copy(c.w)); const wy = _npW.y;
        hands.localToWorld(_npW.copy(c.w).addScaledVector(c.f, 0.17));
        const sd = Math.min((_npW.x - NP.x) * NP.nx + (_npW.z - NP.z) * NP.nz, (hands.localToWorld(_npO.copy(c.w)).x - NP.x) * NP.nx + (_npO.z - NP.z) * NP.nz);
        if (wy < NP.top + 0.05 && sd < 0.06) {
          hands.worldToLocal(_npO.set(0, 0, 0)); hands.worldToLocal(_npL.set(NP.nx * (0.06 - sd), 0, NP.nz * (0.06 - sd))).sub(_npO);
          c.w.add(_npL); c.e.add(_npL);
        }
      }
      // 手肘：肩膀和手腕固定，兩段手臂長度固定，往姿勢表的 e 那一側彎
      fpElbow(arm, c);
      // 前臂：手肘 → 手腕；上臂：手肘 → 肩膀（肩膀在畫面外，所以手臂一路延伸到畫面邊緣）
      arm.fore.position.copy(arm.el); arm.parts.elbow.position.copy(arm.el); arm.upper.position.copy(arm.el);
      hands.localToWorld(_w1.copy(c.w)); arm.fore.lookAt(_w1); arm.fore.scale.set(1, 1, arm.el.distanceTo(c.w));
      hands.localToWorld(_w1.copy(arm.sh)); arm.upper.lookAt(_w1); arm.upper.scale.set(1, 1, arm.el.distanceTo(arm.sh));
      // 手：在手腕，手指朝 f，掌心朝 n
      c.hs = (c.hs || new THREE.Vector3()).lerp(_w0.set(...(tgt.hs || [0, 0, 0])).applyQuaternion(_tiltQ), k); c.tb = (c.tb || 0) + ((tgt.tb || 0) - (c.tb || 0)) * k;
      arm.hand.position.copy(c.w).add(c.hs);
      hands.localToWorld(_w0.set(0, 0, 0)); hands.localToWorld(_w2.copy(c.n));
      arm.hand.up.copy(_w2.sub(_w0)).normalize();
      hands.localToWorld(_w1.copy(c.w).add(c.f)); arm.hand.lookAt(_w1);
      c.sp = (c.sp ?? 1) + ((tgt.sp ?? 1) - (c.sp ?? 1)) * k; c.ts = (c.ts || 0) + ((tgt.ts || 0) - (c.ts || 0)) * k;
      for (const g of arm.fingers) { g.rotation.set(-c.c * 0.55, g.userData.spread * c.sp * (1 - 0.6 * Math.min(1, c.c)), 0); g.userData.j.rotation.x = -c.c * 0.85; }
      // 大拇指：平常往外張；墊球時併排放在手背上、跟手指同方向（tb 0→1 漸變）
      // 墊球：兩根大拇指貼在一起，放在疊好的手上面、朝前（照手掌本地 x 軸實際朝向，往兩手中間那一側放）
      const tb = c.tb || 0, inX = _w2.set(1, 0, 0).applyQuaternion(arm.hand.quaternion).x, toC = (arm.side < 0 ? 1 : -1) * (inX >= 0 ? 1 : -1);
      const tx0 = -arm.side * 0.04, tx1 = toC * 0.006, ty1 = arm.side < 0 ? 0.046 : 0.025;   // 下面那隻手（左手）的拇指要高過上面那隻手
      arm.th.position.set(tx0 + (tx1 - tx0) * tb, 0.004 + (ty1 - 0.004) * tb, 0.026 + 0.012 * tb); arm.th.rotation.set(-c.c * 0.6 * (1 - tb) + 0.1 * tb - 0.35 * c.ts, -arm.side * (0.85 + 0.75 * c.ts) * (1 - tb), 0); arm.th.userData.j.rotation.x = -c.c * 0.5 * (1 - tb) - 0.25 * c.ts;
    }
    if (flip) { hands.scale.x = -1; hands.updateMatrixWorld(true); }
  }
  const skill = { mode: null, h: 0, v: 0, n: 0, best: 0, since: 9, kick: 0, dip: 0 };
  const SKDIR = { set: [0, 0.75, -0.66, 0.5], bump: [0, 0.8, -0.6, 0.45] };
  function grabBall() { if (typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE) { toast('大廳只能走走逛逛、坐沙發、喝水；打球請開始配對或進練習模式', 1800); return; } if (walk.hold) return; if (VM.on && !VM.grabOK) { toast('比賽中不能拿球（輪到你發球時球會自動給你）', 1800); return; } walk.hold = newBallMesh(); walk.hold.userData.noPick = true; camera.add(walk.hold); pose = 'hold'; hands.visible = true; applyPose(0, true); placeHeld(); }
  const HELD_A = new THREE.Vector3(), HELD_B = new THREE.Vector3();
  function avHeldBall(av, out) {
    const B = av.real && av.real.B;
    if (B && B.hand_l && B.middle_01_l) {
      B.hand_l.getWorldPosition(HELD_A); B.middle_01_l.getWorldPosition(HELD_B); out.addVectors(HELD_A, HELD_B);
      B.hand_r.getWorldPosition(HELD_A); B.middle_01_r.getWorldPosition(HELD_B); out.add(HELD_A).add(HELD_B);
      return out.multiplyScalar(0.25);
    }
    av.g.updateMatrixWorld(true); av.hands[0].localToWorld(HELD_A.set(0, -0.06, 0)); av.hands[1].localToWorld(HELD_B.set(0, -0.06, 0));
    return out.addVectors(HELD_A, HELD_B).multiplyScalar(0.5);
  }
  function placeHeld() {
    const m = walk.hold; if (!m) return;
    if (skill.mode) {
      const c = POSE[skill.mode].ball, d = SKDIR[skill.mode], h = skill.h * d[3];
      m.position.set(c[0] + d[0] * h, c[1] + d[1] * h, c[2] + d[2] * h);
    } else { const c = POSE.hold.ball; m.position.set(c[0], c[1], c[2]); m.material = ballMat; }
  }
  function courtAt(x, z, far) {
    let best = null;
    for (const c of state.items) {
      if (CAT[c.type].court !== 'vb' || c.mode === 'lines') continue;
      const [lx, lz] = toLocalOf(c, x, z);
      // 先看你在不在這面場的範圍裡（場外多遠），一樣才比離網子多近；隔壁場就不會被挑到
      if (Math.abs(lx) < (far ? 15 : 4) && Math.abs(lz) < (far ? 8 : 4.6)) { const d = (Math.max(0, Math.abs(lx) - 9) + Math.max(0, Math.abs(lz) - 4.5)) * 100 + Math.abs(lx); if (!best || d < best.d) best = { c, lx, lz, d }; }
    }
    return best;
  }
  function solveShot(p0, tx, tz, court, sg, Tmin) {
    for (let T = Tmin; T < 2.6; T += 0.03) {
      const v = new THREE.Vector3((tx - p0.x) / T, (BALL_R - p0.y) / T + 4.9 * T, (tz - p0.z) / T);
      if (!court) return v;
      const [l0] = toLocalOf(court, p0.x, p0.z), [l1] = toLocalOf(court, tx, tz);
      if (Math.sign(l0) === Math.sign(l1) || l0 === l1) return v;
      const f = l0 / (l0 - l1), t = f * T, y = p0.y + v.y * t - 4.9 * t * t;
      if (y >= 2.6) return v;
    }
    return new THREE.Vector3((tx - p0.x) / 2.6, (BALL_R - p0.y) / 2.6 + 4.9 * 2.6, (tz - p0.z) / 2.6);
  }
  let reachState = null;
  const OFF_L = { e: [-0.3, -0.9, 0.05], w: [-0.25, -0.95, -0.1], f: [0, 0, -1], n: [0, 1, 0], c: 0.5 };
  const OFF_R = { e: [0.3, -0.9, 0.05], w: [0.25, -0.95, -0.1], f: [0, 0, -1], n: [0, 1, 0], c: 0.5 };
  function reach(worldPoint, fn, opt = {}) {
    if (reachState || walk.hold) { fn(); return; }
    camera.updateMatrixWorld(true);
    const local = hands.worldToLocal(worldPoint.clone());
    const armFor = (sx) => {
      const sh = new THREE.Vector3(0.2 * sx, -0.3, 0.05), dir = local.clone().add(new THREE.Vector3(0.05 * sx * (opt.both ? 1 : 0), 0, 0)).sub(sh);
      const L = Math.min(dir.length(), 0.6); dir.normalize();
      const w = sh.clone().addScaledVector(dir, L), e = sh.clone().addScaledVector(dir, L * 0.42).add(new THREE.Vector3(0.07 * sx, -0.06, 0));
      return { e: e.toArray(), w: w.toArray(), f: dir.clone().add(new THREE.Vector3(0, -0.15, 0)).toArray(), n: opt.wash ? [0, 1, 0] : [-sx, 0.2, 0], c: opt.prop ? 0.9 : 0.35 };
    };
    POSE.reach = { L: opt.both ? armFor(-1) : OFF_L, R: armFor(1), ball: [0, 0, 0] };
    POSE.rest = { L: OFF_L, R: OFF_R, ball: [0, 0, 0] };
    pose = 'rest'; applyPose(0, true); hands.visible = true; pose = 'reach';
    if (opt.prop) { opt.prop.position.set(0, 0.05, 0.12); armR.hand.add(opt.prop); }
    reachState = { t: 0, fn, fired: false, opt };
  }
  function updateWind(...a) { return S.updateWind ? S.updateWind(...a) : undefined; }
  function vbServeAim() {
    let court = null, sg = 1, lx = 0, lz = 0;
    for (const c of vbNetCourts()) { const [x, z] = toLocalOf(c, walk.x, walk.z); if (Math.abs(x) > 14 || Math.abs(z) > 7) continue; court = c; sg = Math.sign(x) || 1; lx = x; lz = z; break; }
    if (!court) return null;
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), [ax, az] = toLocalOf(court, walk.x + fx, walk.z + fz), dlx = ax - lx, dlz = az - lz;
    if (dlx * -sg < 0.05) return null;   // 沒有面向對面
    // 深淺：電腦用滑鼠滾輪（每格 25 cm）、手機按住「扣」上下拖，離網 2.5～8.7 m（SRV_D）
    const depth = VB.aimDepth ?? 6, k = (-sg * depth - lx) / dlx, tlz = lz + dlz * k, [tx, tz] = toWorldOf(court, -sg * depth, tlz);
    // 球要從兩根標誌桿中間過網：直線路徑在網子那裡的位置超過 ±4.5 m＝從標誌桿外過網（犯規）
    const kz = (0 - lx) / (-sg * depth - lx), netZ = lz + (tlz - lz) * kz, ant = Math.abs(netZ) > 4.5 - BALL_R;
    return { court, sg, tx, tz, depth, tlz, ant, inside: depth <= 9 && Math.abs(tlz) <= 4.5 && !ant };
  }
  function vbTiltToCam(o, x, z, r, y0, flat = 0) {
    const dx = camera.position.x - x, dz = camera.position.z - z, a = Math.max(0, 0.35 - Math.atan2(camera.position.y - y0, Math.hypot(dx, dz)));
    o.rotation.order = 'YXZ'; o.rotation.set(flat + a, Math.atan2(dx, dz), 0); o.position.y = y0 + r * Math.sin(a);
  }
  function serveVel(p, tx, tz, spd, g, court, sg, margin = 0.12) {
    const V = (T) => new THREE.Vector3((tx - p.x) / T, (BALL_R - p.y) / T + 0.5 * g * T, (tz - p.z) / T);
    // 球速最慢的那條拋物線（Tmin）；要求的球速比它快，就在 Tmin 左邊（比較平、比較快）找剛好的
    let a = 0.12, c = 4; for (let i = 0; i < 40; i++) { const m1 = a + (c - a) / 3, m2 = c - (c - a) / 3; if (V(m1).length() < V(m2).length()) c = m2; else a = m1; }
    const Tmin = (a + c) / 2; let T = Tmin;
    if (V(Tmin).length() < spd) { let lo = 0.08, hi = Tmin; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (V(m).length() > spd) lo = m; else hi = m; } T = hi; }
    const clear = (v) => { if (!court) return true; const [l0] = toLocalOf(court, p.x, p.z), [l1] = toLocalOf(court, tx, tz); if (Math.sign(l0) === Math.sign(l1)) return true; const t = (l0 / (l0 - l1)) * T; return p.y + v.y * t - 0.5 * g * t * t > NETS[state.net].h + BALL_R + margin; };
    let v = V(T); for (let i = 0; i < 40 && !clear(v); i++) { T += 0.03; v = V(T); }
    return v;
  }
  const JS_REL = 0.42;
  function tossCarry(out, p0, p1, v0, u, T) {
    u = clamp(u, 0, 1); const u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = 3 * u2 - 2 * u3, c = (u3 - u2) * T;
    return out.set(p0.x * a + p1.x * b + v0.x * c, p0.y * a + p1.y * b + v0.y * c, p0.z * a + p1.z * b + v0.z * c);
  }
  function ballShadowSync(...a) { return S.ballShadowSync ? S.ballShadowSync(...a) : undefined; }
  function vbNetCourtsFull() { return state.items.filter((c) => CAT[c.type].court === 'vb' && c.mode !== 'lines' && !c.use); }
    function vbNetCourts() { const F = FAST_NETS, items = state.items; if (F.items !== items || F.n !== items.length) { F.v = vbNetCourtsFull(); F.items = items; F.n = items.length; } return F.v; }
  function vbAntenna(b, c, from, lx, yc, lz) {
    const r = (c.rot * Math.PI) / 180, nx = Math.cos(r), nz = -Math.sin(r), vn = b.v.x * nx + b.v.z * nz, p = b.m.position;
    b.v.x -= 1.5 * vn * nx; b.v.z -= 1.5 * vn * nz; b.v.multiplyScalar(0.55); const back = Math.sign(from) * (BALL_R + 0.03) - lx; p.x += nx * back; p.z += nz * back;
    netBallSound(b, 'antenna', Math.min(1, b.v.length() / 8 + 0.4), p);
    if (VM.on && VM.host && VM.phase === 'rally' && b === VM.ball && c.id === VM.c.id) { const team = VM.ext ? VM.ext.team : vmSide(0) === Math.sign(from) ? 0 : 1; vmPoint(1 - team, '球打到標誌桿', 'cross'); }
  }
  function vmCrossCheck(b, c, from, yc, lz, top, bot) {
    if (!VM.on || !VM.host || VM.phase !== 'rally' || b !== VM.ball || c.id !== VM.c.id) return;
    const team = vmSide(0) === Math.sign(from) ? 0 : 1, outside = Math.abs(lz) > 4.5 + BALL_R && (yc > 0.3 || !!VM.ext);
    const r = judgeCross(VM, { from: team, under: yc <= bot - BALL_R && Math.abs(lz) < 5.3, out: outside ? Math.sign(lz) : 0, canSave: VM.team[team].length > 1 });
    if (r.fault) {
      /* 1/1 落地會等晚到的救球，過網犯規以前當場就判：網前快過線時救到的球一律來不及算 → 附近有送球那隊的真人，先等 0.2 秒（vmWireClaim 收到就取消）；沒有就照舊當場判 */
      if (VM.foul) return; const [fx, fz] = [b.m.position.x, b.m.position.z];
      if (NET.on && r.fault !== 'extBack' && VM.team[team].some((id) => { const q = id && id !== vmMe() && !VM.ai.has(id) && NET.peers.get(id); return q && Math.hypot(q.x - fx, q.z - fz) < 2.5; })) { VM.foul = { at: performance.now(), loser: r.loser, why: CROSS_TEXT[r.fault] }; return; }
      vmPoint(1 - r.loser, CROSS_TEXT[r.fault], 'cross'); return;
    }
    if (r.ext) vmExtSay(VM.ext);
    if (r.ext || r.back) { if (VM.wire) VM.wire.dirty = true; if (NET.on) NET.forceSt = true; }
  }
  const CROSS_TEXT = { under: '球從網子下面過去', outside: '球從標誌桿外面過網', extBack: '救球犯規（要從同一側的標誌桿外面回來）' };
  function vmExtSay(e) {
    const t = vmTeamOf(vmMe());
    vmSay(t === e.team ? '還能救：從標誌桿外打回' : t >= 0 ? '對方救球中：別碰球' : '標誌桿外救球', t === e.team ? 'gold' : 'warn', 2200);
  }
  function vmExtSync(x) {
    const was = VM.ext; VM.ext = Array.isArray(x) ? { team: x[0], out: x[1] } : null;
    if (VM.ext && !was) vmExtSay(VM.ext);
  }
  const BALL_WORLD = { R: BALL_R, H: 9, segs: [], nets: [], toLocal: toLocalOf, netTop: 2.43, netRoll: k => vbNetRoll(k), now: () => performance.now(), midpoint: false, sand: false };
  function ballSandLand(b, hit, d) { b.fallV = hit; b.fallD = d || null; b.sink = 0; b.m.position.y = BALL_R - sandSink(b, hit, d ? Math.hypot(d[0], d[1]) : 0); b.v.set(0, 0, 0); b.acc = null; b.float = null; }
  const BALL_HOOKS = {
    floorWait(b, p) {   /* WEB-023：別人負責的球先落地，停住等回報 */
      if (!(NET.on && b.room && !NET.ownBall && !b.floorReport && !b.waitFloor && b.v.y < 0)) return false;
      p.y = BALL_R; b.waitFloor = { t: performance.now(), v: b.v.clone() }; b.v.set(0, 0, 0); b.err = null; b.acc = null; b.float = null; return true;
    },
    floorLand(b, p) {
      if (b.spike) { const [lx, lz] = toLocalOf(b.spike.c, p.x, p.z), inside = Math.sign(lx) === -b.spike.sg && Math.abs(lx) <= 9 && Math.abs(lz) <= 4.5; toast(b.serve ? (inside ? '發球進了！Ace' : '發球出界（或沒過網）') : (inside ? '漂亮！扣球得分' : '可惜，出界了')); b.spike = null; }
      if (b.v.y < -2.5 && performance.now() - SFX.floorT > 120) { SFX.floorT = performance.now(); netBallSound(b, 'floor', Math.min(1, -b.v.y / 9), p); }
      if (b.v.y < -2.5 && BALL_OPEN.sand) { b.fallV = -b.v.y; b.fallD = [b.v.x, b.v.z]; }   /* 沙灘：落地那一刻的速度，噴沙和沙堆用 */
      if (b.v.y < -2.5 && typeof vbFloorImpact === 'function') vbFloorImpact(b, p, -b.v.y);
    },
    floorEvent(b) { netFloorHit(b); },
    wall(b, vn, p) { if (vn < -2.5 && performance.now() - SFX.floorT > 120) { SFX.floorT = performance.now(); netBallSound(b, 'wall', Math.min(1, -vn / 9), p); } },
    antenna(b, c, from, lx, yc, lz) { vbAntenna(b, c, from, lx, yc, lz); },
    netRemote(b) { return b.room && !NET.ownBall; },   /* 遠端網面與網帶由球權端決定，攔網仍在迴圈外執行。 */
    netTouch(b, c, lz, dir, spd, tape, p) {
      if (tape) { netFxHit(c, lz, dir, Math.min(1, spd / 12) * 0.6, true); netBallSound(b, 'tape', Math.min(1, spd / 14), p); }
      else { netFxHit(c, lz, dir, Math.min(1, spd / 10), false); netBallSound(b, 'net', Math.min(1, spd / 14), p); }
      if (b.spike) { toast('掛網了！'); b.spike = null; }
      if (tape && VM.ext && Math.sign(toLocalOf(c, p.x, p.z)[0]) === dir) vmCrossCheck(b, c, -dir, NETS[state.net].h, lz, NETS[state.net].h, NETS[state.net].h - 1);   /* 救球時擦白帶滾回來：不算從標誌桿外側回來 */
    },
    cross(b, c, from, yc, lz, top, bot) { vmCrossCheck(b, c, from, yc, lz, top, bot); },
    after(b, h) { vbBlockTest(b, h); vmBlockTest(b, h); },
  };
  function updateBalls(dt) {
    if (VM.on && VM.host && VM.wire) VM.wire.tickAt = vmWireNow();   /* 這一格算到什麼時候（vmWireClaim 補時間用） */
    updateTweens(dt); updateDoors(dt); updateWind(dt); netFxStep(dt); mapStep(dt);
    ballShadowSync();
    if (!balls.length || !dt) return;
    const H = BALL_OPEN.on ? 200 : state.building.H, segs = BALL_OPEN.on ? [] : blockers().concat(solidSegs(true)), netCourts = vbNetCourts();   /* 沙灘：沒有牆、沒有屋頂（03-z-map-scene.js BALL_OPEN） */
    for (const b of balls) {
      if (b.fsq) { const F = b.fsq; F.t += dt; const e = F.t / F.dur; if (e >= 1.6) { b.fsq = null; b.m.userData.wsq = null; } else { const s2 = e < 1 ? Math.sin(e * Math.PI) * F.amt : -Math.sin((e - 1) / 0.6 * Math.PI) * F.amt * 0.25; b.m.userData.wsq = [1 + s2 * 0.6, 1 - s2]; } }   /* 落地：先壓扁、再微微拉長彈回 */
      if (VM.on && VM.wire && b.room && !b.langzi) {
        if (!VM.host && !b.wireLocal) { b.frT = null; vmWireRemoteStep(b, dt); if (!b.wireLocal) continue; b.wireCatchup -= dt; /* 12-26 剛交給本機：這一格就補到現在（補的時間已經含這一格） */ }   /* 加入者：落地前照主機的球路；落地後（wireLocal）自己算彈跳滾動 */
      }
      if (b.watchOnly) { vmWatchBallFrame(b); continue; }
      if (b.snap) { const s2 = b.snap; s2.t += dt; const k = Math.min(1, s2.t / s2.dur), e = 1 - (1 - k) * (1 - k); b.m.position.lerpVectors(s2.from, s2.to, e); if (k >= 1) { b.snap = null; vbImpact(b, s2.kind, s2.q); } continue; }
      if (b.rest > 2) continue;
      if (b.waitFloor && ballWaitFloor(b)) continue;   /* WEB-023：別人負責的球先落地，停住等回報 */
      // 每一小步最多走 4 cm：快的扣球也不會一步跨過網子或牆
      const catchup = Math.min(b.wireCatchup || 0, .35); b.wireCatchup = 0;
      let own = dt; if (VM.on && VM.wire && !VM.host && b.wireLocal) { const t = vmWireNow(); if (b.frT && t > b.frT) own = Math.min(.05, (t - b.frT) / 1000); b.frT = t; }   /* 12-26 落地後本機算彈跳：跟落地前一樣照螢幕換張的時間走，每格才一樣遠 */
      const flightDt = Math.max(0, own + catchup);
      const steps = ballSubsteps(b.v.length(), flightDt * VB.ts, catchup ? 512 : 96), h = (flightDt * VB.ts) / steps;
      BALL_WORLD.H = H; BALL_WORLD.segs = BALL_OPEN.on && !BALL_OPEN.sand && b.m.position.y < 1.1 ? ARENA_SEGS : segs;   /* 大型體育館：場邊擋板只有 1 m 高，高的球飛進觀眾席 */ BALL_WORLD.nets = netCourts; BALL_WORLD.netTop = NETS[state.net].h;
      BALL_WORLD.wet = BALL_OPEN.wet; BALL_WORLD.sand = BALL_OPEN.sand && !BALL_OPEN.wet;   /* 沙灘：落地陷進沙裡不彈（engine/ball.js） */
      BALL_WORLD.midpoint = VM.on && VM.wire && b === VM.ball;
      for (let k = 0; k < steps; k++) if (!ballSubstep(b, b.m.position, h, BALL_WORLD, BALL_HOOKS)) break;   /* B1：球的物理在 engine/ball.js（伺服器共用） */
      if (b.floorHeld && b.wireLocal) vmWireLand(b, dt);
      if (b.err) netSmoothBall(b, dt, netCourts);
      const sp = Math.hypot(b.v.x, b.v.z);
      if (b.netEv && VM.on && VM.wire) { b.netEv = false; VM.wire.dirty = true; }
      if (b.netEv) { b.netEv = false; if (NET.on && NET.ownBall && b.room) { const m = netBallMsg(b); m.n = 1; NET.tx.publish('ball', m); NET.lastBall = performance.now(); } }   // 碰網：負責這顆球的人馬上把結果送出去
      const sr = ballSpinRate(b);
      if (sr > 0) b.m.rotateOnWorldAxis(SPIN_AX.copy(b.spinW).normalize(), Math.min(sr * flightDt, BALL_SPIN_STEP));   // 空中：照擊球時的旋轉（每格最多轉 BALL_SPIN_STEP）
      else if (b.m.position.y <= BALL_R + 0.03) { if (sp > 0.01) (b.spinW ||= new THREE.Vector3()).set(b.v.z / BALL_R, 0, -b.v.x / BALL_R).clampLength(0, 180); /* 轉速上限（重扣落地會超過 200，連線收的一方會把整格丟掉） */ else b.spinW = null; /* 12-06：碰地時把轉向換成滾動方向，彈起來在空中照慣性繼續轉（以前直接歸零，彈起來就不轉） */ if (sp > 0.01) {   /* 地上才滾；空中沒有旋轉的球（飄球、好的舉球）不轉 */ b.m.rotation.x += (b.v.z / BALL_R) * dt; b.m.rotation.z -= (b.v.x / BALL_R) * dt; } }   // 新同步空中零旋轉／飄球不能套用地面滾動。
      b.rest = sp < 0.05 && b.m.position.y <= BALL_R + 0.01 ? b.rest + dt : 0;
      if (b.squash > 0) { b.squash -= dt; const sq = Math.sin((Math.max(0, b.squash) / 0.12) * Math.PI) * 0.22; b.m.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5); if (b.squash <= 0) b.m.scale.set(1, 1, 1); }
    }
  }
  let ROOM = null;
  let ROOM_UI = null, roomLaunched = -1, roomPlaced = -1, roomOpened = -1, roomAskT = -1e9;
  let rankedPlacedOnCourt = false;
  function roomSideOf(id) {
    const p = id === vmMe() ? walk : NET.peers.get(id); if (!p) return null;
    const ct = courtAt(p.x, p.z, true); return ct && Math.abs(ct.lx) >= 0.3 && Math.abs(ct.lx) <= 12 && Math.abs(ct.lz) <= 7 ? (ct.lx < 0 ? 0 : 1) : null;
  }
  function rankedPlacementPlan() {
    try { const saved = JSON.parse(sessionStorage.getItem('vb.ranked')); return saved?.room === NET.room && saved?.me === NET.me ? saved.plan : null; }
    catch (_) { return null; }
  }
  function rankedPlaceOnCourt(court, plan = rankedPlacementPlan()) {
    if (rankedPlacedOnCourt) return true;
    if (!court || !plan || !Array.isArray(plan.picks)) return false;
    const slot = plan.picks.indexOf(NET.me), n = plan.count;
    if (slot < 0) return false;
    const team = Math.floor(slot / n), k = slot % n, sd = team === 0 ? -1 : 1;
    const [depth, left] = n === 6 ? V6_BASE[k] : n === 2 ? [6, k === 0 ? 2.1 : -2.1] : CourtFormations.home(n, k);
    [walk.x, walk.z] = toWorldOf(court, sd * depth, sd * left); walk.vel = [0, 0]; walk.keys.clear();
    const [nx, nz] = toWorldOf(court, 0, sd * left); walk.yaw = Math.atan2(walk.x - nx, walk.z - nz);
    rankedPlacedOnCourt = true; window.wakeRender?.(1000); return true;
  }
  function roomRulesChanged(rules) {
    VB.ts = 0.7; renderRoomRules();   /* 12-16 全部模式統一 70%（12-16 晚使用者「固定都70%就好」）（房主不能再選球速） */ ROOM_UI?.render(); peerTagsAll();
    mapRoomRule(rules);   /* 12-12 自訂房間房主選的場地（室內／沙灘）：準備、選位時就換好；自己在比賽中不換（mapRoomRule 看 VM.on），比賽中才進來的觀眾也會換對 */
    const f = rules.flow;
    if (f.phase === 'waiting' && netRanked() && VM.on && VM.hostId === 'srv' && VM.phase !== 'over') return;   /* 12-10：積分賽連回比賽時房間只剩自己（狀態是等待）：伺服器那場還在打，不要停 */
    if (f.phase === 'waiting') { if (rules.isHost && roomLaunched >= 0 && NET.tx) NET.tx.publish('srv-stop', {}); if (VM.on) vmStop(true); roomLaunched = -1; roomPlaced = -1; rankedPlacedOnCourt = false; mapRoomRule(rules); return; }   /* 結束比賽：也叫伺服器停掉那一場（不然它還在送資料，大家又自動跟上） */
    if (f.phase === 'pick') roomOpened = rules.isHost ? f.round : -1;
    if (f.phase === 'pick' || f.phase === 'playing') vbWarmSeats(f.phase === 'pick' && f.ready.length >= rules.count * 2 ? f.ready : f.picks, rules.count);   // 12-12 開局卡頓：選位時就先準備電腦球員
    if (netRanked() && f.phase === 'pick') {
      const c = state.items.find(i => i.id === f.court) || state.items.find(i => i.type === 'vb');
      if (rankedPlaceOnCourt(c)) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }
      return;
    }
    if (f.phase !== 'playing') return;
    if (netRanked() && VM.srvDone) return;   /* 12-26 積分賽已經收到結算：對手先離開、我變成房主時，不要再請伺服器開賽（電腦代打中打完的人 VM.on 是關的，以前會一直請、冒出「連線中斷」）。積分賽每一場都重新開網頁，不會擋到下一場 */
    srvWaitSay(f.round);
    if (!rules.isHost && !VM.on && NET.tx) NET.tx.publish('room-match-sync', {});
    const c = state.items.find(i => i.id === f.court) || state.items.find(i => i.type === 'vb'); if (!c) return;   /* 12-16 錯誤紀錄：球場代號每支手機載入時各自產生，選位是別人開的（代開、或我晚到接房主）就找不到 → 以前直接停在這裡，不上場也不請伺服器開賽＝比賽永遠不開 */
    // Place each participant once, before the engine distributes service positions.
    const slot = f.picks.indexOf(vmMe());
    if (slot >= 0 && roomPlaced !== f.round) {
      roomPlaced = f.round;
      if (netRanked()) {
        rankedPlacedOnCourt = false;
        if (rankedPlaceOnCourt(c, { picks: f.picks, count: rules.count })) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }
      } else {
        const team = Math.floor(slot / rules.count), k = slot % rules.count, sd = team === 0 ? -1 : 1;
        const [depth,left] = rules.count === 6 ? V6_BASE[k] : rules.count === 2 ? [6,k === 0 ? 2.1 : -2.1] : CourtFormations.home(rules.count,k);
        [walk.x,walk.z] = toWorldOf(c,sd*depth,sd*left); walk.vel = [0,0]; walk.keys.clear();
        const [nx,nz] = toWorldOf(c,0,sd*left); walk.yaw = Math.atan2(walk.x-nx,walk.z-nz);
      }
    }
    if (rules.isHost && roomLaunched !== f.round && VM.on && VM.hostId === 'srv') { roomLaunched = f.round; return; }   /* 12-09：原房主斷線、我接房主時比賽已經在伺服器打了，不要再叫它開一場 */
    /* 12-24 使用者「不是只有我 是所有人」：這場不是我開的（我接了房主、或重開網頁回來）而我還沒收到比賽 → 台北可能正在打，先問，不能叫它重開（比分會歸零） */
    if (rules.isHost && !netRanked() && roomLaunched !== f.round && roomOpened !== f.round && !VM.on && srvRoom() && NET.srvDown !== f.round) { srvAskFirst(f.round); return; }
    if (rules.isHost && roomLaunched !== f.round && typeof SRV_MODE !== 'undefined' && SRV_MODE && NET.srvDown !== f.round && NET.tx && /^cf/.test(NET.tx.kind || '')) {   /* B5：請伺服器開賽 */
      roomLaunched = f.round; NET.srvFailed = false; const round = f.round, line = NET.tx.line?.(), began = performance.now(); let none = 0, ask = null;
      const over = () => VM.on || (netRanked() && VM.srvDone) || NET.srvFailed || !ROOM?.isHost || roomLaunched !== round || ROOM.snapshot?.flow?.phase !== 'playing' || ROOM.snapshot.flow.round !== round;
      setTimeout(async function waitForJudge() {   /* 積分賽持續等伺服器；一般房間才允許本機接手 */
        if (over()) return;
        if (netRanked()) { srvJudgeStalled('等待伺服器開賽'); setTimeout(waitForJudge, 1500); return; }
        /* 12-24 我自己的連線不通（或中間斷過）：不是伺服器沒回應 → 不接手，連回來先問台北有沒有開 */
        NET.tx?.publish('room-match-sync', {});   /* 已經開打的話，台北會再送一次開賽資料（不會重開） */
        if (NET.tx?.alive) { const ok = await NET.tx.alive(1500) && NET.tx?.line?.() === line; if (over()) return; if (!ok) { netStatus('連線不穩：等伺服器回應中', 'warn'); roomLaunched = -1; roomOpened = -1; srvAskFirst(round); return; } }
        /* 12-25 使用者「時間拉長一點 再換房主」：4 秒 → 15 秒。中間再請台北開一次，只在確定它沒開的時候：同一條連線照順序處理，問了三次、每次問一聲都有回，卻沒送開賽資料＝沒有這場（已經開打的不能重送，台北會從 0:0 重來） */
        if (performance.now() - began < 15000) { if (++none === 3) NET.tx?.publish('srv-start', ask); setTimeout(waitForJudge, 500); return; }
        NET.srvDown = round; roomLaunched = -1; NET.tx?.publish('srv-stop', {}); netStatus('伺服器沒回應：這場改由房主電腦裁判', 'warn'); roomRulesChanged(ROOM.snapshot);   /* 只有這一場；下一場還是先請伺服器 */
      }, 4000);
      const seats = [f.picks.slice(0, rules.count), f.picks.slice(rules.count)].map(t => t.map(id => id || null));
      const names = {}; for (const id of seats.flat()) if (id) names[id] = id === vmMe() ? NET.name : NET.peers.get(id)?.n || '';   /* 伺服器不知道暱稱：開賽時一起給（播報、結算才不會寫「球友」） */
      ask = { c: { id: c.id, x: c.x, z: c.z, rot: c.rot }, sg: -1, six: rules.count !== 2, count: rules.count, seats, names, frameAck: 1, rules: { ...JSON.parse(JSON.stringify(rules)), map: MAPX.kind || '' } }; NET.tx.publish('srv-start', ask);   /* 沙灘地圖：伺服器裁判也不算牆、天花板 */
      netStatus('比賽由台北伺服器裁判', 'ok');
      return;
    }
    if (rules.isHost && roomLaunched !== f.round) {
      if (netRanked()) { srvJudgeStalled('這場需要伺服器裁判'); return; }
      roomLaunched = f.round;
      const seats = [f.picks.slice(0,rules.count),f.picks.slice(rules.count)];
      // Existing host-side assistance expects the host's team at engine index 0.
      // Flip only internal team indices/sign; the selected physical left/right stays unchanged.
      const right = seats[1].includes(vmMe()), sg = right ? 1 : -1;
      if (right) seats.reverse();
      vmApplyRoomRules(rules);   // 房主設定（企聯等 AI 強度、每局分數、局數）
      if (rules.count !== 2) vm6Start(c,sg,{},seats); else vmStart(c,sg,null,[],seats);
    }
  }
  function srvRoom() { return typeof SRV_MODE !== 'undefined' && SRV_MODE && !!NET.tx && /^cf/.test(NET.tx.kind || ''); }
  function srvWaitSay(round) {
    const key = NET.room + ':' + round;   // 一場只看一次：打完、結算時房間還是「比賽中」，不能又冒出來
    if (netRanked() || GUEST_SEAT || !srvRoom() || NET.waitKey === key || !ROOM?.snapshot?.flow.picks.includes(vmMe())) return; NET.waitKey = key;
    const began = performance.now();
    (function look() {
      if (NET.waitKey !== key) return;
      const f = ROOM?.snapshot?.flow, stay = !VM.on && !NET.srvFailed && f?.phase === 'playing' && f.round === round, show = stay && performance.now() - began > 2000 ? round : null;
      if ((window.__srvWait ?? null) !== show) { window.__srvWait = show; ROOM_UI?.render(); }
      if (stay) setTimeout(look, 300);
    })();
  }
  function srvAskFirst(round) {
    const now = performance.now(); if (now - roomAskT < 4000) return; roomAskT = now;
    let left = 3;
    const same = () => ROOM?.isHost && !VM.on && ROOM.snapshot?.flow?.phase === 'playing' && ROOM.snapshot.flow.round === round && roomOpened !== round;
    (async function ask() {
      if (!same()) return; roomAskT = performance.now();
      NET.tx?.publish('room-match-sync', {});
      const ok = NET.tx?.alive ? await NET.tx.alive(1500) : true;
      if (!same()) return;
      if (ok && --left <= 0) { roomAskT = -1e9; roomOpened = round; roomRulesChanged(ROOM.snapshot); return; }
      setTimeout(ask, ok ? 100 : 1500);
    })();
  }
  function netRanked() { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('ranked') === '1'; }
  function srvJudgeStalled(why) {
    if (NET.rkGone) return;   // 12-26 這場被主辦停掉了：畫面已經寫原因，不用再說連線不穩
    if (!NET.srvStalled) NET.goneN = 0;
    NET.srvStalled = true;
    const now = performance.now();
    if (now - (NET.stallAsk || 0) > 1500) { NET.stallAsk = now; const w = VM.wire; NET.tx?.publish('room-match-sync', { stalled: true, session: w?.session, frame: w?.order.frame, received: w?.received, rejected: w?.rejected, rxAge: w?.rxAt == null ? null : Math.round(now - w.rxAt) }); if (VM.on && w) srvGoneCheck(w); }
    if (now - (NET.stallSay || 0) > 4000) { NET.stallSay = now; netStatus(netRanked() ? '連線中斷：等伺服器回應中' : '連線不穩：等伺服器回應中', 'warn'); vmSay('連線不穩：等伺服器回應中', 'warn', 3000); console.warn('[伺服器裁判]', why); }
  }
  function srvGoneCheck(w) {
    if (!NET.tx?.alive) return;
    NET.tx.alive(1400).then(ok => {
      if (!NET.srvStalled || VM.wire !== w || !VM.on || VM.host) return;
      NET.goneN = ok ? (NET.goneN || 0) + 1 : 0; if (NET.goneN < (NET.peers.size && !netRanked() ? 20 : 6)) return;
      if (netRanked()) { if (!NET.goneUp && !NET.rkGone) { NET.goneUp = 1; globalThis.errReport?.note('game', '積分賽：連線正常但伺服器上沒有這場', { sc: String(VM.sc) }); cwGone('這場已經中斷', cwGoneOff); } return; }   // 27-01-02 以前只有一般房間會收，積分賽永遠停著、還一直換線 → 給他「回大廳」；比賽又送來了就自己收掉（vmWireReceive）
      NET.goneN = 0; NET.srvStalled = false; console.warn('[伺服器裁判] 這場已經不在伺服器上');
      globalThis.errReport?.note('game', '一般房間：連線正常但伺服器上沒有這場，收回等待', { sc: String(VM.sc) });
      netStatus('這場已經中斷，請重新準備', 'warn'); toast('這場已經中斷，請重新準備', 5000);
      vmStop(true); if (ROOM?.isHost && ROOM.snapshot?.flow?.phase === 'playing') ROOM.end();
    });
  }
  function srvJudgeFailed(why) {
    if (GUEST_SEAT) { guestJudgeFailed(why); return; }   // 12-24 訪客房：等一下，真的回不來就改跟電腦打（13-z-guest-room.js）
    if (/超過 3 秒/.test(why)) { srvJudgeStalled(why); return; }   // 只是收不到：等，不停、不接手
    if (netRanked()) {   // 積分賽：伺服器真的出錯（開賽失敗、比賽途中出錯）就這場不算，回大廳；不在本機重開
      NET.srvFailed = true;
      if (VM.on && !VM.host && VM.hostId === 'srv') vmStop(true);
      netStatus('伺服器出錯：這場不計分，請回大廳重新配對', 'warn'); toast('伺服器出錯：這場不計分，請回大廳重新配對', 6000); console.warn('[伺服器裁判]', why); globalThis.errReport?.note('game', '伺服器裁判出錯，積分賽不計分', { why: String(why).slice(0, 200) }); return;
    }
    if (VM.on && !VM.host && VM.hostId === 'srv') vmStop(true);
    const f = ROOM?.snapshot?.flow;
    if (ROOM?.isHost && f?.phase === 'playing' && NET.srvDown !== f.round) { NET.srvDown = f.round; roomLaunched = -1; NET.tx?.publish('srv-stop', {}); netStatus('伺服器裁判出問題：這場改由房主電腦裁判', 'warn'); roomRulesChanged(ROOM.snapshot); }
    console.warn('[伺服器裁判]', why);
  }
  function roomSpectator() { return VM.on && vmTeamOf(vmMe()) < 0; }
  function renderRoomRules(...a) { return S.renderRoomRules ? S.renderRoomRules(...a) : undefined; }
  const SRV_MODE = new URLSearchParams(location.search).get('srv') !== '0';
  const NET = { on: false, room: '', me: '', name: '', tx: null, peers: new Map(), lastSt: 0, lastBall: 0, hitN: 0, hitBy: '', ownBall: false, lastSent: null, lat: new Map(), pingT: 0 };
  const netLat = (id) => clamp(((NET.lat.get(id) ?? 100) + 16) / 1000, 0.02, 0.35);
  const NETQ = { ts: [], slow: 1, warned: false, sent: 0 };
  const NETSTAT = { inN: 0, starve: 0, in0: 0, out0: 0, starve0: 0 };
  function netFast() { return !!(NET.tx && /^cf/.test(NET.tx.kind || '')); }
  function netStatus(msg, kind) { const el = $('room-status'); if (el) { el.textContent = msg; el.dataset.kind = kind || ''; } }
  function renderMpList(...a) { return S.renderMpList ? S.renderMpList(...a) : undefined; }
  const myChar = () => (readLook() ? myLookCode() : normalizeLook(readLook()));
  function myLeft(...a) { return S.myLeft ? S.myLeft(...a) : undefined; }
  const tjOk = (j) => (typeof j === 'string' ? (decodeJersey(j) ? { design: j } : null) : j && typeof j === 'object' && Number.isInteger(j.tee) && j.tee >= 0 && j.tee < 5 ? { tee: j.tee } /* 12-07 限量黑 T；4＝盃賽獎品 2027 */ : j && typeof j === 'object' && /^#[0-9a-fA-F]{6}$/.test(j.body || '') ? { name: String(j.name || '').slice(0, 12), body: j.body, trim: j.trim, num: j.num } : null);
  function myWornForNet(now) {
    if (!NET.worn || now - NET.worn.at > 1000) { const w = readWornJersey(); NET.worn = { at: now, v: w ? (w.design || w) : 0 }; }
    return NET.worn.v;
  }
  function makeAvatar(...a) { return S.makeAvatar ? S.makeAvatar(...a) : ({ g: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()], phase: 0, fall: null }); }
  const RB_P = new THREE.Vector3();
  const AIM_WIN = 80;
  function aimClock() { return stepT; }
  function aimVel(U, p) {
    const T = aimClock(), H = U.ha || (U.ha = []), k = VB.ts || 1, G = 9.8 * k * k, L = H[H.length - 1];
    if (L && T - L.t < 0.5) return;
    if (L && T - L.t > 250) { H.length = 0; U.av = null; }
    if (H.length) {
      const d = (T - L.t) / 1000, vx = (p.x - L.x) / d, vy = (p.y - L.y) / d - G * d / 2, vz = (p.z - L.z) / d, v = U.av;
      if (v && H.length > 1 && Math.hypot(vx - v.x, vy - (v.y - G * d), vz - v.z) > 2.5 + 0.2 * v.length()) { H.splice(0, H.length - 1); U.turn = (U.turn || 0) + 1; }   // 被打到、落地、碰網：只看轉向之後的
    }
    H.push({ t: T, x: p.x, y: p.y, z: p.z }); while (H.length > 2 && T - H[1].t >= AIM_WIN) H.shift();
    if (H.length < 2) return; const a = H[0], D = (T - a.t) / 1000; (U.av || (U.av = new THREE.Vector3())).set((p.x - a.x) / D, (p.y - a.y) / D - G * D / 2, (p.z - a.z) / D);
  }
  function realBumpSlide(av, p) {
    const B = av.real && av.real.B, out = new THREE.Vector3(); if (!B || !B.lowerarm_l) return out;
    const E = B.lowerarm_l.getWorldPosition(new THREE.Vector3()).add(B.lowerarm_r.getWorldPosition(RB_P)).multiplyScalar(0.5), H = B.hand_l.getWorldPosition(new THREE.Vector3()).add(B.hand_r.getWorldPosition(RB_P)).multiplyScalar(0.5);
    const u = H.sub(E), len = u.length(); if (len < 0.05) return out; u.divideScalar(len);
    const t = p.clone().sub(E).dot(u) / len, tt = clamp(t, 0.45, 0.85);
    //   12-29 樣板一球：判定常比球真的落到前臂早一格（球一格飛 15 公分），球在離手 7 公分的地方就彈走 → 差的那一點也補上，最多 11 公分，之後跟舉球一樣照球的時間慢慢接回去
    if (typeof VBSettings !== 'undefined' && VBSettings.sample) { const N = E.clone().addScaledVector(u, tt * len), q = p.clone().addScaledVector(u, clamp((tt - t) * len, -0.16, 0.16)), d = q.clone().sub(N), l = d.length(); if (l > 0.02) return out.copy(q).addScaledVector(d, clamp(BALL_R * BALL_VIS + 0.035 - l, -0.11, 0.03) / l).sub(p); }
    if (Math.abs(tt - t) < 0.01) return out;
    return out.copy(u).multiplyScalar(clamp((tt - t) * len, -0.16, 0.16));
  }
  function diveBallOff(av, p, outOnly = false) {   // outOnly＝只往外推，不拉近（還沒碰到、或已經飛走的時候）
    const B = av.real && av.real.B, q = p.clone(), out = new THREE.Vector3(); if (!B || !B.lowerarm_l) return out;
    const need = BALL_R * BALL_VIS + 0.04, A = ['l', 'r'].map((s) => { const e = B['lowerarm_' + s].getWorldPosition(new THREE.Vector3()), h = B['hand_' + s].getWorldPosition(new THREE.Vector3()), u = h.clone().sub(e), l = u.length() || 1e-3; return { e, u: u.divideScalar(l), l: l + 0.12 }; });
    const gap = (a) => RB_P.copy(q).sub(a.e).addScaledVector(a.u, -clamp(RB_P.dot(a.u), 0, a.l)).length();   // RB_P＝手上最近的點指向球心
    let g = Infinity; for (const a of A) { const d = gap(a); if (d < g) { g = d; out.copy(RB_P); } }
    if (!outOnly && g > need && g < 1) q.addScaledVector(out, -Math.min(0.11, g - need) / g);
    for (let i = 0; i < 4; i++) for (const a of A) { const d = gap(a); if (d < need - 1e-3 && d > 1e-3) q.addScaledVector(RB_P, (need - d) / d); }
    return out.copy(q).sub(p).clampLength(0, 0.18);
  }
  function refreshPeerAppearance(...a) { return S.refreshPeerAppearance ? S.refreshPeerAppearance(...a) : undefined; }
  const AVP = {
    idle: { sh: [[-0.08, 0.1], [-0.08, 0.1]], el: [0.3, 0.3], hip: [0.02, 0.02], kn: [0.06, 0.06], sp: 0.04, tw: 0 },
    ready: { sh: [[-0.62, 0.22], [-0.62, 0.22]], el: [0.95, 0.95], hip: [0.85, 0.85], kn: [1.3, 1.3], hab: [0.2, 0.2], sp: 0.58, tw: 0, arm: 0.15, gait: 0.6 },
    crouch: { sh: [[-0.75, 0.2], [-0.75, 0.2]], el: [0.7, 0.7], hip: [1.25, 1.25], kn: [1.95, 1.95], hab: [0.28, 0.28], sp: 0.72, tw: 0, arm: 0.1, gait: 0.45 },   // 按住 Ctrl 蹲低：膝蓋彎更多、重心更低   // 接球準備：腳比肩寬、膝蓋彎、重心往前、雙手在腰前
    bump: { sh: [[-0.98, -0.14], [-0.98, -0.14]], el: [0.02, 0.02], hip: [1.35, 1.35], kn: [2.08, 2.08], hab: [0.2, 0.2], sp: 0.65,   /* 12-10 使用者「蹲接應該更低」：髖 82→56 cm（比蹲低 62 還低） */ tw: 0, arm: 0, gait: 0.5 },   // 墊球：手臂打直併攏成平台、壓低
    bumpStand: { sh: [[-0.98, -0.14], [-0.98, -0.14]], el: [0.02, 0.02], hip: [0.75, 0.75], kn: [1.1, 1.1], hab: [0.18, 0.18], sp: 0.45,   /* 12-10 使用者「單純按 V 高一點點」：髖 104→91 cm（站著 109） */ tw: 0, arm: 0, gait: 0.5 },   // 站著墊球（沒按 Ctrl）：膝蓋微彎，重心比蹲接高
    bumpHit: { sh: [[-1.12, -0.14], [-1.12, -0.14]], el: [0, 0], hip: [0.55, 0.55], kn: [0.8, 0.8], hab: [0.16, 0.16], sp: 0.36, tw: 0, arm: 0, gait: 0.4 },   // 墊到球：腿往上送、平台抬到胸前（手不甩）
    setReady: { sh: [[-2.6, 0.7], [-2.6, 0.7]], el: [1.5, 1.5], shr: [1.5, 1.5], /* 2026-12-01：量新角色的骨頭調的，兩手腕隔約 34 公分（以前 60 公分，像舉雙手投降）、手肘往外 */ hip: [0.38, 0.3], kn: [0.68, 0.55], hab: [0.08, 0.08], sp: -0.04, tw: 0, arm: 0, gait: 0.6 },   // 舉球準備：雙手在額頭前上方（手肘張開成窗戶）
    setPush: { sh: [[-2.98, 0.16], [-2.98, 0.16]], el: [0.18, 0.18], hip: [0.1, 0.06], kn: [0.14, 0.1], hab: [0.06, 0.06], sp: -0.14, tw: 0, arm: 0, gait: 0.4 },   // 舉出去：腿、手一起伸直往上推
    // 背舉準備、碰球（2026-12-01 使用者照片）：手肘往外打開、雙手在頭頂上方包住球、上身後仰、抬頭看球。shr＝上臂繞自己轉（手肘往外、前臂才能往內收）
    setBackReady: { sh: [[-2.9, 0.6], [-2.9, 0.6]], el: [1.4, 1.4], shr: [1.35, 1.35], hip: [0.12, 0.05], kn: [0.35, 0.3], hab: [0.1, 0.1], sp: -0.38, head: [-0.95, 0], tw: 0, arm: 0, gait: 0.5 },
    setBack: { sh: [[-3.2, 0.12], [-3.2, 0.12]], el: [0.12, 0.12], hip: [-0.05, -0.05], kn: [0.12, 0.12], sp: -0.48, head: [-0.9, 0], tw: 0, arm: 0, gait: 0.4 },   // 背舉：上身往後仰
    hold: { sh: [[-0.85, -0.1], [-0.85, -0.1]], el: [1.0, 1.0], hip: [0.03, 0.03], kn: [0.08, 0.08], sp: 0.04, tw: 0, arm: 0 },
    approach: { sh: [[1.0, 0.18], [1.0, 0.18]],   /* 12-14 使用者「擺臂手臂折太多」：手往後抬到大約水平（加上身前傾約 93°）；以前 1.7 會抬到肩膀上面 */ el: [0.12, 0.12], hip: [0.8, 0.45], kn: [1.3, 0.95], hab: [0.1, 0.1], sp: 0.62, tw: 0, arm: 0, gait: 0.8 },   // 助跑最後一步：雙手甩到後面、蹲低
    takeoff: { sh: [[-2.75, 0.22], [-2.75, 0.22]], el: [0.18, 0.18], hip: [0.12, 0.08], kn: [0.22, 0.18], sp: 0.02, tw: 0, arm: 0, gait: 0, shy: [0.07, 0.07] },   // 起跳：雙手從後面往上甩（帶著身體往上）、腿蹬直
    // 12-14 使用者「修攻擊擺臂到躬身制空」：雙手由後 → 經過身體兩側往前 → 往上甩（avAirPose 照時間接），拉弓時肚子往前頂、大腿往後、小腿勾起來，在空中慢慢拉得更開
    swBack: { sh: [[0.95, 0.16], [0.95, 0.16]], el: [0.05, 0.05], hip: [0.5, 0.25], kn: [0.8, 0.6], hab: [0.06, 0.06], sp: 0.42, tw: 0, head: [-0.15, 0], arm: 0, gait: 0 },
    swLow: { sh: [[-0.35, 0.1], [-0.35, 0.1]], el: [0.1, 0.1], hip: [0.14, 0.04], kn: [0.28, 0.2], hab: [0.04, 0.04], sp: 0.16, tw: 0, head: [-0.2, 0], arm: 0, gait: 0 },
    bowOpen: { sh: [[-1.6, 0.45], [-2.0, 0.45]], el: [1.6, 0.12], hip: [-0.17, -0.17], kn: [0.75, 0.75], hab: [0.05, 0.05], bow: 0.75, sp: -0.22, tw: -0.8, head: [-0.25, 0.55], arm: 0, gait: 0 },
    airHang: { sh: [[-2.0, 0.12], [-2.2, 1.2]], el: [1.5, 0.08], hip: [-0.52, -0.52], kn: [1.6, 1.6], hab: [0.07, 0.07], bow: 0.65, sp: -0.58, tw: -1.4, head: [-0.1, 1.22], arm: 0, gait: 0 },
    airUp: { sh: [[-2.0, 0.2], [-2.2, 1.2]], el: [1.45, 0.1],   /* 12-14 使用者：輔助手（沒扣球那隻）伸向身體中間正前方，以前往外歪 40 公分；左撇子照鏡像 */   /* 2026-11-25 使用者：右手別拉到頭後面，在右耳旁稍微後方一點 */ hip: [-0.37, -0.37], kn: [1.25, 1.25], hab: [0.06, 0.06], bow: 1, sp: -0.45, tw: -1.35, head: [-0.12, 1.2], arm: 0, gait: 0 },   /* 頭轉回來看前方的球（上身側身、臉朝網子） */   /* 2026-11-25 照預覽頁與使用者給的參考照：上身側身約 80°（右肩往後）、左手往斜上指著球、右手肘抬到肩膀高、前臂直立、手在頭後上方（不貼頭） */
    spikeElbow: { sh: [[-2.75, 0.55], [-1.2, 0.6]], el: [2.05, 0.9], hip: [-0.35, -0.15], kn: [1.4, 1.1], hab: [0.06, 0.05], sp: -0.2, tw: -0.55, head: [-0.1, 0.55], arm: 0, gait: 0 },   // 揮臂第一段：上身轉回一半、手肘先往前上帶、前臂和手還留在頭後（蓄力），碰到球才甩出去   // 空中拉弓：身體往後彎成弓、右手肘拉高到耳後、左手指球、小腿往後收
    spikeHit: { sh: [[-3.0, 0.1], [-0.85, 0.3]], el: [0.05, 1.3], hip: [0.5, 0.32], kn: [0.8, 0.6], sp: 0.34, tw: 0.25, head: [0, -0.25],   /* 上身從側身一路轉回來再過頭一點＝甩出去；頭看前方 */ arm: 0, gait: 0, shy: [0.1, 0] },   // 擊球：收腹把弓放掉，右手在最高點往前下壓、左手收到腰
    tipHold: { sh: [[-2.75, 0.05], [-0.7, 0.3]], el: [0.35, 1.2], hip: [0.35, 0.25], kn: [0.7, 0.55], sp: 0.2, tw: 0.15, head: [0, -0.15], arm: 0, gait: 0 },   // 吊球：手停在高處，不往下揮
    spikeFollow: { sh: [[-0.4, -0.38], [-0.3, 0.28]], el: [0.4, 1.1], hip: [0.7, 0.5], kn: [1.0, 0.8], sp: 0.55, tw: 0.5, head: [0, -0.45], arm: 0, gait: 0.3 },   /* 2026-11-25 上身繼續往前轉（右肩往前） */   // 收手：手揮到身體另一側
    // 跳發拋球（2026-11-25 照預覽頁）：左手把球帶到身體中線胸前 → 從中線往正上方伸直高拋、抬頭看球；右手放鬆垂在身側
    jsPrep: { sh: [[0.15, 0.15], [-0.95, -0.32]], el: [0.35, 0.75], hip: [0.12, 0.3], kn: [0.25, 0.35], sp: 0.12, tw: 0, head: [0.05, 0], arm: 0, gait: 0 },
    jsToss: { sh: [[0.3, 0.18], [-2.95, -0.14]], el: [0.3, 0.06], hip: [0.02, 0.2], kn: [0.06, 0.2], sp: -0.12, tw: 0, head: [-0.7, 0], arm: 0, gait: 0, shy: [0, 0.08] },
    jsWatch: { sh: [[0.25, 0.15], [-0.55, 0.05]], el: [0.3, 0.4], hip: [0.1, 0.2], kn: [0.2, 0.3], sp: 0.08, tw: 0, head: [-0.6, 0], arm: 0, gait: 0.6 },
    // 跳發的腳步（右撇子；腳 0＝右、1＝左）：拋完看球小碎步 → 左大步 → 右大步（雙手往後擺）→ 左腳併上
    jsShufR: { sh: [[0.25, 0.15], [-0.4, 0.1]], el: [0.3, 0.45], hip: [0.38, -0.08], kn: [0.6, 0.3], hab: [0.06, 0.06], sp: 0.16, tw: 0, head: [-0.6, 0], arm: 0, gait: 0 },
    jsShufL: { sh: [[0.25, 0.15], [-0.4, 0.1]], el: [0.3, 0.45], hip: [-0.08, 0.38], kn: [0.3, 0.6], hab: [0.06, 0.06], sp: 0.16, tw: 0, head: [-0.6, 0], arm: 0, gait: 0 },
    jsStepL: { sh: [[-0.45, 0.15], [-0.45, 0.15]], el: [0.3, 0.3], hip: [-0.4, 0.75], kn: [0.4, 0.55], hab: [0.08, 0.08], sp: 0.35, tw: 0, head: [-0.5, 0], arm: 0, gait: 0 },
    jsStepR: { sh: [[1.4, 0.18], [1.4, 0.18]], el: [0.12, 0.12], hip: [0.85, -0.45], kn: [0.75, 0.45], hab: [0.1, 0.1], sp: 0.55, tw: 0, head: [-0.5, 0], arm: 0, gait: 0 },
    // 2026-12-14 使用者「第三人稱沒有手做拋球的細節」：飄球＝雙手在腰前捧球、屈膝 → 兩手一起往上送到臉前、掌心朝上張開；跳發＝左手托球沉到腰前、右手放開往後 → 左手打直往上送（前面的 jsToss）
    tossDip: { sh: [[0.35, 0.2], [-0.62, -0.22]], el: [0.4, 0.95], hip: [0.35, 0.5], kn: [0.6, 0.7], sp: 0.22, tw: 0.12, head: [0.1, 0], arm: 0, gait: 0 },
    toss2Dip: { sh: [[-0.6, -0.08], [-0.6, -0.08]], el: [1.0, 1.0], hip: [0.45, 0.45], kn: [0.75, 0.75], sp: 0.24, tw: 0, head: [0.05, 0], arm: 0, gait: 0 },
    toss2Up: { sh: [[-2.3, 0.02], [-2.3, 0.02]], el: [0.35, 0.35], hip: [0.02, 0.1], kn: [0.05, 0.12], sp: -0.08, tw: 0, head: [-0.5, 0], arm: 0, gait: 0.4, shy: [0.05, 0.05] },
    serveToss: { sh: [[-2.4, 0.6], [-2.9, 0.1]], el: [1.9, 0.1], hip: [0.05, 0.25], kn: [0.12, 0.3], sp: -0.12, tw: 0.35, arm: 0 },
    blockReady: { sh: [[-2.15, 0.28], [-2.15, 0.28]], el: [1.7, 1.7], hip: [0.35, 0.35], kn: [0.7, 0.7], sp: 0.08, tw: 0, arm: 0 },
    block: { sh: [[-2.78, 0.08], [-2.78, 0.08]], el: [0.05, 0.05], hip: [0.12, 0.12], kn: [0.3, 0.3], sp: 0.08, tw: 0, arm: 0, gait: 0, shy: [0.08, 0.08], bk: 1 },   // 攔網：雙手伸直往網子對面上方壓（bk：照時間排的攔網，blkPose）
    // 12-26 攔網一整套（blkPose）：起跳手從臉前往上推（以前從身體兩側一格甩到頭上）→ 封網 → 往下掉時手收到臉前 → 落地屈膝
    blkDip: { sh: [[-1.5, 0.3], [-1.5, 0.3]], el: [1.75, 1.75], hip: [0.85, 0.85], kn: [1.5, 1.5], sp: 0.26, tw: 0, arm: 0 },   // 起跳前蹲最低：手跟著沉到胸前
    blkRise: { sh: [[-2.0, 0.2], [-2.0, 0.2]], el: [1.85, 1.85], hip: [0.06, 0.06], kn: [0.1, 0.1], sp: 0.03, tw: 0, arm: 0, gait: 0 },
    blkDown: { sh: [[-1.85, 0.2], [-1.85, 0.2]], el: [1.5, 1.5], hip: [0.3, 0.3], kn: [0.45, 0.45], sp: 0.12, tw: 0, arm: 0, gait: 0 },
    blkLand: { sh: [[-1.0, 0.24], [-1.0, 0.24]], el: [1.6, 1.6], hip: [0.62, 0.62], kn: [1.05, 1.05], hab: [0.1, 0.1], sp: 0.28, tw: 0, arm: 0, gait: 0.5 },
    land: { sh: [[-0.55, 0.35], [-0.55, 0.35]], el: [0.75, 0.75], hip: [0.58, 0.58], kn: [1, 1], hab: [0.16, 0.16], sp: 0.45, tw: 0, arm: 0, gait: 0.5 },   // 落地：雙腳張開彎膝緩衝
    dive: { sh: [[-3.05, 0.22], [-3.05, 0.22]], el: [0.05, 0.05], hip: [-0.12, 0.05], kn: [0.25, 0.75], sp: -0.2, tw: 0, arm: 0, gait: 0 },   // 往前撲（魚躍）：雙手往前伸、抬頭挺胸、腳往後伸
    sideDive: { sh: [[-3.0, 0.35], [-1.1, -0.25]], el: [0.05, 1.5], hip: [0.3, 0.8], kn: [0.45, 1.25], hab: [0.05, 0.2], sp: 0.12, tw: 0.25, arm: 0, gait: 0 },   // 往右邊撲（側倒）：右手往球的方向伸長、左手收在胸前、腿彎著側躺；往左撲＝左右對調
    down: { sh: [[-1.55, 0.55], [-1.55, 0.55]], el: [1.45, 1.45], hip: [0.05, 0.15], kn: [0.25, 0.55], sp: 0, tw: 0, arm: 0, gait: 0 },   // 撲完趴在地上：雙手撐地準備起來
    downSide: { sh: [[-2.3, 0.55], [-1.25, 0.65]], el: [0.5, 1.25], hip: [0.65, 0.95], kn: [1.05, 1.45], hab: [0.05, 0.15], sp: 0.25, tw: 0.2, arm: 0, gait: 0 },   // 側倒在地上：手撐著、腿收起來準備翻身站起
    // 魚躍（參考實際動作）：飛出去身體接近水平、雙手往前伸、抬頭挺胸、腿往後伸直 → 手先撐地、手肘彎緩衝、小腿開始往上翹 → 胸口貼地往前滑、小腿翹高（蠍子）
    diveFly: { sh: [[-3.05, 0.15], [-3.05, 0.15]], el: [0.05, 0.05], hip: [-0.18, -0.08], kn: [0.12, 0.3], hab: [0.04, 0.04], sp: -0.32, tw: 0, arm: 0, gait: 0 },
    diveCatch: { sh: [[-2.15, 0.45], [-2.15, 0.45]], el: [0.75, 0.75], hip: [-0.12, -0.12], kn: [0.95, 1.15], hab: [0.06, 0.06], sp: -0.5, tw: 0, arm: 0, gait: 0 },
    diveSlide: { sh: [[-2.65, 0.45], [-2.0, 0.6]], el: [0.35, 0.95], hip: [-0.06, 0.08], kn: [1.75, 1.95], hab: [0.08, 0.1], sp: -0.58, tw: 0, arm: 0, gait: 0 },
    // 魚躍（2026-11-19 使用者給的分解圖）：蹬地飛撲、單手往球伸 → 雙前臂和手肘先著地、抬頭 → 胸口著地、手肘貼地往前滑、雙腿懸空 → 腹部貼地、腿還抬著 → 大腿貼地順勢滑 → 雙手推地起身
    diveReach: { sh: [[-3.0, 0.05], [-2.3, 0.35]], el: [0.05, 0.45], hip: [-0.15, -0.05], kn: [0.25, 0.5], hab: [0.05, 0.08], sp: -0.25, tw: 0.1, arm: 0, gait: 0, head: [-0.35, 0] },
    diveForearm: { sh: [[-1.85, 0.32], [-1.85, 0.32]], el: [1.45, 1.45], hip: [-0.5, -0.45], kn: [0.45, 0.6], hab: [0.06, 0.06], sp: -0.45, tw: 0, arm: 0, gait: 0, head: [-0.75, 0] },
    diveChest: { sh: [[-1.85, 0.34], [-1.85, 0.34]], el: [1.5, 1.5], hip: [-0.55, -0.5], kn: [0.55, 0.7], hab: [0.06, 0.06], sp: -0.5, tw: 0, arm: 0, gait: 0, head: [-0.8, 0] },
    diveBelly: { sh: [[-1.8, 0.34], [-1.8, 0.34]], el: [1.5, 1.5], hip: [-0.38, -0.34], kn: [0.75, 0.9], hab: [0.06, 0.06], sp: -0.38, tw: 0, arm: 0, gait: 0, head: [-0.7, 0] },
    diveThigh: { sh: [[-1.75, 0.34], [-1.75, 0.34]], el: [1.45, 1.45], hip: [-0.08, -0.06], kn: [0.95, 1.1], hab: [0.06, 0.06], sp: -0.22, tw: 0, arm: 0, gait: 0, head: [-0.55, 0] },
    // 側接（往右；往左＝鏡像）：右腳往旁邊大跨一步蹲很低、左腳往旁邊伸直，上身往球那邊壓低、雙手併攏往下伸 → 坐到右邊屁股上、右手往球伸長 → 往後滾成仰躺、腳翹起來
    sideLunge: { sh: [[-1.05, -0.1], [-1.05, -0.32]], el: [0.02, 0.02], hip: [1.05, 0.15], kn: [1.85, 0.05], hab: [0.75, 0.65], sp: 0.72, tw: -0.85, arm: 0, gait: 0 },
    sideFall: { sh: [[-3.0, 0.35], [-0.9, 0.65]], el: [0.05, 1.2], hip: [1.05, 0.65], kn: [1.45, 1.05], hab: [0.3, 0.3], sp: 0.22, tw: 0.3, arm: 0, gait: 0 },
    sideRoll: { sh: [[-2.4, 0.95], [-1.6, 0.95]], el: [0.3, 0.6], hip: [1.75, 1.55], kn: [1.0, 1.35], hab: [0.1, 0.25], sp: -0.1, tw: 0.1, arm: 0, gait: 0 },
    // 照影片補的：魚躍起步的低弓箭步（右腳在前蹲很低、左腳往後伸直、右手往球伸低）；滾翻的側躺（球那側的手沿著地板往頭上伸）、腳翻過肩膀時縮成一團、最後跪著雙手撐地
    diveLunge: { sh: [[-1.45, 0.08], [-0.85, 0.22]], el: [0.05, 0.35], hip: [1.25, -0.25], kn: [1.75, 0.18], hab: [0.06, 0.06], sp: 0.55, tw: 0, arm: 0, gait: 0 },
    sideFlat: { sh: [[-3.05, 0.25], [-0.55, 0.55]], el: [0.05, 0.5], hip: [0.35, 0.2], kn: [0.35, 0.45], hab: [0.1, 0.15], sp: 0.1, tw: 0.2, arm: 0, gait: 0 },
    sideTuck: { sh: [[-2.1, 0.55], [-1.7, 0.75]], el: [1.0, 1.2], hip: [2.0, 2.0], kn: [2.1, 2.1], hab: [0.12, 0.12], sp: 0.55, tw: 0, arm: 0, gait: 0 },
    sit: { sh: [[-0.3, 0.14], [-0.3, 0.14]], el: [0.7, 0.7], hip: [1.5, 1.5], kn: [1.45, 1.45], hab: [0.1, 0.1], sp: 0.08, tw: 0, arm: 0, gait: 0 },   // 坐著（椅子、沙發、裁判椅）
    kneel: { sh: [[-1.25, 0.22], [-1.25, 0.22]], el: [0.15, 0.15], hip: [1.45, 1.45], kn: [2.3, 2.3], hab: [0.14, 0.14], sp: 0.45, tw: 0, arm: 0, gait: 0 },
    // 撲救起身（2026-12-06）：身體前傾約 55 度、雙手撐地，右腳收到胸口下面（左腳還在後面跪著）→ 單膝跪的弓箭步：右腳踩在前面、左膝跪地、上身直起來（腳 0＝右、1＝左）
    getKnee: { sh: [[-0.95, 0.15], [-0.95, 0.15]], el: [0.1, 0.1], hip: [1.55, 0.95], kn: [2.05, 1.6], hab: [0.14, 0.12], sp: 0.1, tw: 0, arm: 0, gait: 0, head: [-0.5, 0] },
    getLunge: { sh: [[-0.45, 0.2], [-0.45, 0.2]], el: [0.85, 0.85], hip: [1.6, 0.25], kn: [1.5, 1.5], hab: [0.12, 0.1], sp: 0.15, tw: 0, arm: 0, gait: 0, head: [-0.2, 0] },
    // 互動：擊掌（舉手等、拍下去）、嘲諷（挺胸、雙手掌心朝上比「來啊」）
    hi5Up: { sh: [[-2.95, 0.3], [-2.95, 0.3]], el: [0.15, 0.15], hip: [0.05, 0.05], kn: [0.1, 0.1], sp: -0.06, tw: 0, arm: 0, gait: 1, palm: 1 },   // 雙手舉高等隊友
    hi5Two: { sh: [[-2.9, 0.2], [-2.9, 0.2]], el: [0.75, 0.75], hip: [0.08, 0.08], kn: [0.18, 0.18], sp: 0.0, tw: 0, arm: 0, gait: 1, palm: 1 },   // 雙手舉到面前上方、靠過去
    hi5Hit: { sh: [[-2.62, 0.12], [-2.62, 0.12]], el: [0.15, 0.15], hip: [0.14, 0.14], kn: [0.26, 0.26], sp: 0.16, tw: 0, arm: 0, gait: 1, palm: 1 },   // 雙手往前推、身體往前靠：掌心拍在一起
    // 12-26 使用者「拍手 比讚的動作都不對」「他們做的都是擊掌的動作」：以前借用 hi5Up（雙手舉高）。手確實的位置、手指在 js/avatar-real.js gesOnHand
    thumb: { sh: [[-1.55, 0.5], [0.02, 0.12]], el: [0.9, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.06, 0.06], sp: -0.04, tw: 0, arm: 0, gait: 1 },
    clap: { sh: [[-0.95, 0.25], [-0.95, 0.25]], el: [1.5, 1.5], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.06, 0.06], sp: 0.03, tw: 0, arm: 0, gait: 1 },
    wall: { sh: [[-1.9, 0.35], [0.35, 0.75]], el: [2.2, 1.5], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.1, 0.1], sp: -0.04, tw: 0, arm: 0, gait: 1 },   // 掛電話（12-27 使用者，以前叫推牆）
    taunt: { sh: [[-0.8, 0.2], [-1.6, 0]], el: [1.6, 2.2], hip: [0.12, 0.12], kn: [0.25, 0.25], hab: [0.12, 0.12], sp: 0, tw: 0, arm: 0, gait: 0.5 },   // 12-27 使用者：一手遮鼻子嘴巴、一手在胸前左右搧、身體左右搖、腳左右踩
    // 12-30 使用者挑的：搖手指、噓、拍灰塵、指隊友、抱歉、撞胸（等人回）。手確實的位置在 js/avatar-emotes.js
    nono: { sh: [[-0.9, 0.3], [0.35, 0.75]], el: [2.0, 1.5], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.1, 0.1], sp: -0.03, tw: 0, arm: 0, gait: 1 },
    shh: { sh: [[-1.2, 0.1], [0.02, 0.12]], el: [2.2, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.08, 0.08], sp: 0.06, tw: 0, arm: 0, gait: 1 },
    dust: { sh: [[-1.1, -0.3], [0.02, 0.15]], el: [2.0, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.08, 0.08], sp: -0.03, tw: 0, arm: 0, gait: 1 },
    point: { sh: [[-1.4, 0.2], [0.02, 0.12]], el: [0.4, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.08, 0.08], sp: 0, tw: 0, arm: 0, gait: 1 },
    sorry: { sh: [[-0.95, 0.25], [-0.95, 0.25]], el: [1.9, 1.9], hip: [0.05, 0.05], kn: [0.1, 0.1], hab: [0.03, 0.03], sp: 0.05, tw: 0, arm: 0, gait: 1 },
    chest: { sh: [[-0.3, 0.7], [-0.3, 0.7]], el: [0.7, 0.7], hip: [0.08, 0.08], kn: [0.18, 0.18], hab: [0.1, 0.1], sp: -0.04, tw: 0, arm: 0, gait: 1 },
    wipe: { sh: [[-1.3, 0.1], [-0.9, 0.3]], el: [0.4, 0.8], hip: [1.6, 1.6], kn: [2.2, 2.2], hab: [0.3, 0.3], sp: 0.7, tw: 0, arm: 0, gait: 0, head: [0.05, 0] },   // 擦地板：蹲到底、膝蓋打開、上身往前壓
    star: { sh: [[-0.05, 1.45], [-0.05, 1.45]], el: [0.12, 0.12], hip: [0.02, 0.02], kn: [0.06, 0.06], hab: [0.42, 0.42], sp: 0, tw: 0, arm: 0, gait: 0, head: [0.05, 0] },   // 躺平：大字
    star2: { sh: [[-0.05, 1.45], [-0.05, 1.5]], el: [0.12, 0.2], hip: [0.02, 0.02], kn: [0.06, 0.1], hab: [0.42, 0.45], sp: 0, tw: 0, arm: 0, gait: 0, head: [0.02, 0.4] },
    // 球拍：準備（拍頭在前上方）、上手（拉拍→擊球→收拍）、側身抽球
    rkReady: { sh: [[-1.2, 0.6], [-0.8, 0.25]], el: [1.5, 0.9], hip: [0.55, 0.55], kn: [0.95, 0.95], sp: 0.35, tw: 0, arm: 0 },
    rkOverCock: { sh: [[-2.6, 0.75], [-2.7, 0.1]], el: [2.1, 0.2], hip: [0.2, 0.4], kn: [0.3, 0.6], sp: -0.25, tw: 0.5, arm: 0 },
    rkOverHit: { sh: [[-3.05, 0.1], [-1.2, 0.2]], el: [0.05, 1.0], hip: [0.2, 0.3], kn: [0.3, 0.5], sp: 0.05, tw: -0.1, arm: 0 },
    rkOverFollow: { sh: [[-0.7, -0.5], [-0.5, 0.2]], el: [0.4, 1.1], hip: [0.4, 0.3], kn: [0.6, 0.5], sp: 0.4, tw: -0.5, arm: 0 },
    rkSideBack: { sh: [[-1.2, 1.3], [-0.9, 0.2]], el: [0.9, 0.8], hip: [0.6, 0.4], kn: [1.0, 0.7], sp: 0.3, tw: 0.7, arm: 0 },
    rkSideFollow: { sh: [[-1.5, -0.6], [-0.6, 0.3]], el: [0.6, 0.9], hip: [0.5, 0.5], kn: [0.9, 0.9], sp: 0.3, tw: -0.6, arm: 0 },
  };
  function avMix(a, b, t) {
    t = clamp(t, 0, 1); const L = (x, y) => x + (y - x) * t, ha = a.hab || [0, 0], hb = b.hab || [0, 0];
    return { sh: [0, 1].map((i) => [L(a.sh[i][0], b.sh[i][0]), L(a.sh[i][1], b.sh[i][1])]), el: [0, 1].map((i) => L(a.el[i], b.el[i])), hip: [0, 1].map((i) => L(a.hip[i], b.hip[i])), kn: [0, 1].map((i) => L(a.kn[i], b.kn[i])), hab: [0, 1].map((i) => L(ha[i], hb[i])), shr: [0, 1].map((i) => L(a.shr?.[i] || 0, b.shr?.[i] || 0)), ankle: [0, 1].map(i => L(a.ankle?.[i] || 0, b.ankle?.[i] || 0)), head: [0, 1].map(i => L(a.head?.[i] || 0, b.head?.[i] || 0)), lean: L(a.lean || 0, b.lean || 0), bow: L(a.bow || 0, b.bow || 0), sp: L(a.sp, b.sp), tw: L(a.tw || 0, b.tw || 0), arm: L(a.arm ?? 1, b.arm ?? 1), gait: L(a.gait ?? 1, b.gait ?? 1), shy: [0, 1].map((i) => L((a.shy || [0, 0])[i], (b.shy || [0, 0])[i])), touch: t < 0.5 ? a.touch || b.touch : b.touch || a.touch, palm: (t < 0.5 ? a : b).palm, hd: a.hd || b.hd };
  }
  const AIR_K = [[0, 'swLow'], [0.05, 'swUp'], [0.1, 'bowOpen'], [0.17, 'airUp'], [0.45, 'airHang']];
  function avAirPose(t) {
    let i = 0; while (i < AIR_K.length - 2 && t >= AIR_K[i + 1][0]) i++;
    const [ta, a] = AIR_K[i], [tb, b] = AIR_K[i + 1], u = clamp((t - ta) / (tb - ta), 0, 1), P = avMix(AVP[a], AVP[b], i === 0 || i === AIR_K.length - 2 ? u * (2 - u) : u);
    P.kf = 1; return P;
  }
  function avTossPose(t, rel, two) {
    const A = two ? AVP.toss2Dip : AVP.tossDip, B = two ? AVP.toss2Up : AVP.jsToss, C = two ? AVP.idle : AVP.jsWatch, s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    if (t < rel * 0.45) return avMix(AVP.hold, A, s(t / (rel * 0.45)));
    if (t < rel + 0.14) return avMix(A, B, s((t - rel * 0.45) / (rel * 0.5)));   // 離手後手還留在上面 0.14 秒（送球的餘勢）
    return avMix(B, C, s((t - rel - 0.14) / 0.3));
  }
  function avTossHand(...a) { return S.avTossHand ? S.avTossHand(...a) : undefined; }
  const DIVE_D = [0, -Math.PI / 2, Math.PI / 2];
  const RECV_FOOT = 1;
  function avRecvPose(P, t) {
    if (!t || !P || !P.sh) return P; const k = clamp(t / 0.8, -1, 1);
    //   上身側倒約 24 度（一邊肩膀壓低）：肩膀往一邊、手臂往另一邊，剛好抵消，手還在中間；頭扶正看前面
    // 12-23 使用者「平台斜的時候前後腳，微微的前後」「身體朝接向的方向打開」：滑鼠往左（t＜0，球往右飛）＝左腳在前、身體微微朝右開；滑鼠往右反過來。要整個反過來只改 RECV_FOOT 的正負
    //   骨盆和腳由 js/avatar-real.js footStep 照 stg 轉開；上身跟著開一點，手臂平台由 recvCenter 拉回身體正前方
    const o = k * RECV_FOOT; return { ...P, shy: [0.06 * k, -0.06 * k], lean: (P.lean || 0) - k * 0.42, tw: (P.tw || 0) + o * 0.09, stg: o };
  }
  function avBlockPose(s) { if (!s) return AVP.block; const k = s * 1.1; return { ...AVP.block, sh: [[-2.78, 0.08 + k], [-2.78, 0.08 - k]], tw: -k * 0.3 }; }
  function avDrive(...a) { return S.avDrive ? S.avDrive(...a) : undefined; }
  function avKick(av, kind, speed, now) { if (!av || !['spike', 'bump', 'set', 'block'].includes(kind)) return; av._kick = { kind, t0: now, amp: clamp(speed / 18, 0.35, 1), arms: (TCH_CFG[kind] && tchArms(av, kind)) || [0, 1] }; }
  const TCH = { S: new THREE.Vector3(), M: new THREE.Vector3(), E: new THREE.Vector3(), H: new THREE.Vector3(), F: new THREE.Vector3(), T: new THREE.Vector3(), B: new THREE.Vector3(), Bb: new THREE.Vector3(), n: new THREE.Vector3(), r: new THREE.Vector3(), g: new THREE.Vector3(), P: new THREE.Vector3(), V: new THREE.Vector3(), q: new THREE.Quaternion(), qw: new THREE.Quaternion(), qp: new THREE.Quaternion(), UP: new THREE.Vector3(0, 1, 0) };
  const TCH_CFG = { spike: { arms: [0], band: 0.45, bend: true, maxBend: 0.45 }, set: { arms: [0, 1], band: 0.7, bend: true }, bump: { arms: [0, 1], band: 0.7, bend: false }, block: { arms: [0, 1], band: 0.5, bend: false }, reach: { arms: null, band: 0.4, bend: true, maxBend: 0.6 } };
  const TCH_LEFT = [1], tchArms = (av, kind) => (kind === 'spike' && av.left ? TCH_LEFT : TCH_CFG[kind].arms);
  const HIT_LOCK = { spike: [0.22, 0], block: [0.18, 0], set: [0.2, 0], bump: [0.2, 0], reach: [0.18, 0] };
  function ballShown(m) { for (let o = m; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; } return false; }
  function avTouchEnd(av, i, kind, out) { av.elbows[i].getWorldPosition(TCH.E); av.hands[i].getWorldPosition(TCH.H); return kind === 'bump' ? out.lerpVectors(TCH.E, TCH.H, 0.6) : out.copy(TCH.H).sub(TCH.E).normalize().multiplyScalar(0.05 * (av.g.scale.x || 1)).add(TCH.H); }
  function avShoulders(av) { av.arms[0].getWorldPosition(TCH.S); av.arms[1].getWorldPosition(TCH.M); TCH.M.add(TCH.S).multiplyScalar(0.5); av.elbows[0].getWorldPosition(TCH.E); av.hands[0].getWorldPosition(TCH.H); return TCH.S.distanceTo(TCH.E) + TCH.E.distanceTo(TCH.H) + 0.05 * (av.g.scale.x || 1); }
  function avReachTo(av, kind, B, w) {
    const C = TCH_CFG[kind], Rv = BALL_R * BALL_VIS, sc = av.g.scale.x || 1;
    avShoulders(av);
    TCH.r.setFromMatrixColumn(av.g.matrixWorld, 0).normalize().negate();   // 人物的右手邊（arms[0] 在 -x 那側）
    TCH.n.copy(B).sub(TCH.M).normalize();
    let arms = tchArms(av, kind);
    if (!arms) { av.arms[0].getWorldPosition(TCH.S); const d0 = TCH.S.distanceTo(B); av.arms[1].getWorldPosition(TCH.S); arms = [d0 <= TCH.S.distanceTo(B) ? 0 : 1]; }
    TCH.P.set(0, 0, 0);
    for (const i of arms) {
      const sd = i === 0 ? 1 : -1, arm = av.arms[i], el = av.elbows[i];
      arm.getWorldPosition(TCH.S);
      const T = TCH.T.copy(B);
      if (kind === 'spike' || kind === 'reach') T.addScaledVector(TCH.g.copy(B).sub(TCH.S).normalize(), -(Rv + 0.015));
      else if (kind === 'set') T.addScaledVector(TCH.n, -Rv * 0.5).addScaledVector(TCH.UP, -Rv * 0.4).addScaledVector(TCH.r, sd * Rv * 0.78);
      else if (kind === 'block') T.addScaledVector(TCH.n, -Rv * 0.8).addScaledVector(TCH.r, sd * Rv * 0.55);
      else T.addScaledVector(TCH.UP, -(Rv + 0.04 * sc)).addScaledVector(TCH.r, sd * 0.045 * sc);
      // 手肘：兩節手臂照目標距離算要彎多少（接球、攔網手臂打直；扣球幾乎打直）
      avTouchEnd(av, i, kind, TCH.F); el.getWorldPosition(TCH.E);
      const a = TCH.S.distanceTo(TCH.E), c = TCH.E.distanceTo(TCH.F), dT = clamp(TCH.S.distanceTo(T), Math.abs(a - c) + 1e-3, a + c - 1e-3);
      const bend = C.bend ? clamp(Math.PI - Math.acos(clamp((a * a + c * c - dT * dT) / (2 * a * c), -1, 1)), 0, C.maxBend || 2.4) : 0;
      el.rotation.x += (-bend - el.rotation.x) * w; arm.updateMatrixWorld(true);
      // 整隻手臂轉過去，讓碰球的點對準目標
      avTouchEnd(av, i, kind, TCH.F);
      TCH.g.copy(TCH.F).sub(TCH.S).normalize(); TCH.V.copy(T).sub(TCH.S).normalize();
      TCH.q.setFromUnitVectors(TCH.g, TCH.V); TCH.qw.identity().slerp(TCH.q, w);
      arm.getWorldQuaternion(TCH.qp); TCH.qw.multiply(TCH.qp); arm.parent.getWorldQuaternion(TCH.qp).invert();
      arm.quaternion.copy(TCH.qp.multiply(TCH.qw)); arm.updateMatrixWorld(true);
      avTouchEnd(av, i, kind, TCH.F); TCH.P.add(TCH.F.sub(T));
    }
    TCH.P.multiplyScalar(1 / arms.length); return TCH.P.length();
  }
  const TOUCH_LOG = [];
  function touchLog(L, src) { if (!window.__gym) return; const kd = L.ev ? L.kind : L.av._tk || L.kind, g = avReachTo(L.av, kd, L.C, 1), r3 = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)]; L.av.g.getWorldPosition(TCH.F); TOUCH_LOG.push({ src, kind: kd, gap: +g.toFixed(3), tk: L.av._tk, C: r3(L.C), M: r3(TCH.M), at: r3(TCH.F), off: r3(TCH.P), br: L.av._br ? [+L.av._br.x.toFixed(2), +L.av._br.z.toFixed(2), +L.av._br.dip.toFixed(2), +(L.av._br.up || 0).toFixed(2)] : null, keep: !!L.av._bodyKeep }); if (TOUCH_LOG.length > 400) TOUCH_LOG.shift(); }
  const TCH_KIND = { spike: 'spike', hit: 'spike', tip: 'spike', serve: 'spike', set: 'set', bump: 'bump', block: 'block' };
  function touchEvent(m, kind) { if (m && m.userData) m.userData.tev = { t: performance.now(), kind: TCH_KIND[kind] || 'reach' }; }
  function touchPass() {
    const now = performance.now(); if (now - (touchPass.t || 0) < 4) return; touchPass.prev = touchPass.t || 0; touchPass.t = now; const clk = vmWireNow();   /* clk＝球畫在哪裡照的時間：球速＝位移 ÷ 它的差 */
    for (const m of LIVE_BALLS) {
      const U = m.userData;
      if (!m.parent || !ballShown(m) || U.held) { U.hp = null; U.hv = U.av = null; U.ha = null; U.lock = null; continue; }   // 拿在手上的球（第三人稱、別人手上）跟著手動，不算擊球
      const p = TCH.B.setFromMatrixPosition(m.matrixWorld), dtm = U.hp ? (clk - U.ht) / 1000 : 0; aimVel(U, p);
      if (U.tev) {   // A1：遊戲剛擊球——擊球點＝上一格畫面上的球，找離它最近、正在做那個動作的人
        const E = U.tev; U.tev = null;
        if (now - E.t < 150 && U.hp && !window.__tchEvOff) {
          let who = null, wd = Infinity;
          for (const av of LIVE_AVS) {
            if (now - av._drv > 150 || !av.g.parent || !ballShown(av.g)) continue;
            const reach = avShoulders(av), d = TCH.M.distanceTo(U.hp) - reach - BALL_R * BALL_VIS, sc = d - (av._tk === E.kind ? 0.4 : av._tk || (av._fa || 0) > 0.5 ? 0.2 : 0);
            if (d < 1.6 && sc < wd) { wd = sc; who = av; }
          }
          if (who) { U.lock = { av: who, t0: now, C: U.hp.clone(), kind: (who._fa || 0) > 0.5 ? 'reach' : E.kind, ev: true }; touchLog(U.lock, 'event'); avKick(who, U.lock.kind, U.hv ? U.hv.length() : 8, now); }
        }
      }
      if (U.hp && dtm > 0.004 && dtm < 0.25) {
        const v = TCH.Bb.copy(p).sub(U.hp).divideScalar(dtm);
        if (v.lengthSq() > 45 * 45) { U.hv = U.av = null; U.ha = null; U.hp.copy(p); U.ht = clk; U.lock = null; continue; }   // 球被瞬間移走（重新發球、換場）不算擊球
        if (U.hv && U.hv.lengthSq() > 4 && v.lengthSq() > 4 && U.hv.angleTo(v) > 0.45 && U.hp.y > 0.4 && p.y > 0.4 && !(U.lock && now - U.lock.t0 < 120)) {
          const Rv = BALL_R * BALL_VIS, sp = v.length(); let who = null, wd = Infinity;
          for (const av of LIVE_AVS) {
            if (now - av._drv > 150 || !av.g.parent || !ballShown(av.g)) { if (now - av._drv > 3000) LIVE_AVS.delete(av); continue; }
            const reach = avShoulders(av), d = TCH.M.distanceTo(U.hp) - reach - Rv, lim = av._tk ? 1.4 : 0.6, sc = d - (av._tk ? 0.3 : 0);
            if (d < lim && sc < wd) { wd = sc; who = av; }
          }
          if (who) { avShoulders(who); const dy = U.hp.y - TCH.M.y; U.lock = { av: who, t0: now, C: U.hp.clone(), kind: dy > 0.25 ? (sp > 12 ? 'spike' : 'set') : dy < -0.15 ? 'bump' : 'reach' }; touchLog(U.lock, 'detect'); avKick(who, who._tk || U.lock.kind, U.hv.length(), now); }
        }
        U.hv = (U.hv || new THREE.Vector3()).copy(v);
      }
      U.hp = (U.hp || new THREE.Vector3()).copy(p); U.ht = clk;
      // 12-30 撲救：碰到的前後一兩格，球也不能陷進手和前臂裡（判定常比手晚一格，球一格飛 15～30 公分）→ 陷進去多少就往外推多少
      let dvA = null; for (const av of LIVE_AVS) if ((av._fa || 0) > 0.1 && av.fall && av.real && now - av._drv < 150 && av.g.parent && ballShown(av.g) && Math.hypot(av.g.position.x - p.x, av.g.position.z - p.z) < 1.9) { dvA = av; break; }
      const keep = (o) => { if (!dvA) return o; const e = diveBallOff(dvA, TCH.Bb.copy(p).add(o), true); return o.add(e); };
      const L = U.lock; if (!L) { if (dvA) { const o = keep(TCH.V.set(0, 0, 0)); if (o.lengthSq() > 1e-5) U.pull = { x: o.x, y: o.y, z: o.z, w: 1, t: now }; } continue; }
      const kd = L.ev ? L.kind : L.av._tk || L.kind, LK = HIT_LOCK[kd] || HIT_LOCK.reach, u = (now - L.t0) / 1000 / LK[0];
      // 2026-11-20 使用者：球路會飄、不像正常拋物線。原因是下面「畫面上的球接回真正位置」用頭尾平滑（smoothstep）在 0.2 秒內縮完，
      //   等於在球上多加一段很大的加速度（差 0.5 m 時約 ±25 m/s²），球看起來在空中轉彎。
      //   改成照「球的時間」等速縮小：差距對時間是直線，二次微分＝0，畫面上的球加速度跟真正的重力完全一樣（只是從手上出發），
      //   縮完的時間 tau＝球落地前的 8 成（0.15～1.0 球秒）：舉球、接球約 1 秒，扣球約 0.25 秒；差距 0.5 m 時速度只差 0.5～2 m/s，看不出轉折。
      if (L.tau == null) { const bo = m.userData.ball, v = bo && bo.v, g = 9.8 - (bo && bo.acc ? bo.acc.y : 0); let tf = 0.6; if (v && g > 0) { const y = Math.max(0, p.y - BALL_R); tf = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * g * y))) / g; } L.tau = clamp(tf * 0.8, 0.15, 1.0); }
      const ub = (now - L.t0) / 1000 * (VB.ts || 1) / L.tau;   // 球的時間（房間球速放慢時球的時間也慢）
      if ((u >= 1 && ub >= 1) || !LIVE_AVS.has(L.av)) { U.lock = null; continue; }
      const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
      if (u < 1 && !(kd === 'block' && TCH_CFG.block.still)) avReachTo(L.av, kd, L.C, 1 - sm(((now - L.t0) / 1000 / 0.1 - 0.55) / 0.45));   // 手只在擊球點停 0.1 秒（跟以前一樣），之後交給跟隨動作（avKick）
      // 球心：先在「剛好貼著手」的位置（擊球點＋手還差的距離），再照球的時間等速接回真正的位置
      const rb = L.av.real && (kd === 'bump' || (kd === 'reach' && (L.av._fa || 0) > 0.1));   // 12-30 撲救也照真人模型的前臂貼（以前用看不見的舊公仔的手算，球剛碰到那一格被拉進手臂裡 10～16 公分）
      if (!L.off) { L.off = kd === 'block' && TCH_CFG.block.still ? new THREE.Vector3() : rb ? ((L.av._fa || 0) > 0.1 ? diveBallOff : realBumpSlide)(L.av, p) : TCH.V.copy(L.C).add(TCH.P).sub(p).clone(); if (L.off.length() > 0.08 && !rb) L.off.setLength(0.08); }   /* 12-10：真人模型墊球是手平台去貼球（bumpOnBall），球只沿著前臂挪到中段（快球一格飛 20 cm，碰到時可能已經滑到手肘） */   // 2026-11-23：畫面上最多把球挪 8 cm 貼到手上，不會看到球被硬拉過去
      const hold = keep(TCH.V.copy(L.off).multiplyScalar(Math.max(0, 1 - ub))); U.pull = { x: hold.x, y: hold.y, z: hold.z, w: 1, t: now };
    }
  }
  function avPoseOf(...a) { return S.avPoseOf ? S.avPoseOf(...a) : undefined; }
  function setTagText(el, text) {   /* 2026-12-06 使用者：名條固定長度；放不下的（以前取的 9～12 字暱稱）把字壓窄塞進去，不截字 */
    el.replaceChildren(); const s = document.createElement('span'); s.textContent = text; el.append(s);
    const c = setTagText.c || (setTagText.c = document.createElement('canvas').getContext('2d')); c.font = "12px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
    const w = c.measureText(text).width * 1.04 / 12, room = 9.8;   /* 都用「幾個字寬」算：名條 10.8 個字、扣左右留白各半個（style.css .mp-tag） */
    if (w > room) { s.style.cssText = `display:inline-block;width:${w}em;transform:scaleX(${room / w});transform-origin:left center`; el.style.textOverflow = 'clip'; } else el.style.textOverflow = '';
  }
  function peerTag(p2) { const tag = VM.on && VM.six && VM.role && VM.role[p2.id] ? `${V6_TAG[VM.role[p2.id]]}・${p2.n}` : p2.n; return tag + (ROOM?.snapshot.flow.ready.includes(p2.id) && ROOM.snapshot.flow.phase !== 'playing' ? uiT(' · 準備') : ''); }
  function peerTagsAll(...a) { return S.peerTagsAll ? S.peerTagsAll(...a) : undefined; }
  function netColor(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#3E63DD'; }
  function netNick(n, fb = '球友') { const t = [...String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '')].slice(0, 24).join('').trim(); return t || fb; }
  const netSubbed = (id) => VM.on && VM.ai.has(id);
  function netPeer(id, d, quiet) {
    let p2 = NET.peers.get(id);
    if (!p2) {
      const av = makeAvatar(netColor(d.c), undefined, -1, null, true);
      const el = document.createElement('div'); el.className = 'mp-tag'; setTagText(el, netNick(d.n));
      const tag = new CSS2DObject(el); tag.position.set(0, 2.05, 0); av.g.add(tag);
      scene.add(av.g);
      p2 = { id, n: netNick(d.n), c: netColor(d.c), av, tag, x: 0, z: 0, y: 0, yaw: 0, pose: 0, ball: null, buf: [], vx: 0, vz: 0 };
      NET.peers.set(id, p2); if (ROOM) ROOM.join(id);
      NET.tjAt = -Infinity;   // 12-25 有人進來：下一筆就帶球衣，不用等 4 秒
      if (NET.on && !quiet) toast(`${p2.n} 進來了`);
    } else { p2.n = netNick(d.n, p2.n); setTagText(p2.tag.element, peerTag(p2)); }
    if (d && ['phone', 'tablet', 'pc'].includes(d.dv)) p2.dv = d.dv;
    return p2;
  }
  function netDropPeer(id) {
    const p2 = NET.peers.get(id); if (!p2) return;
    scene.remove(p2.av.g); p2.tag.element.remove(); if (p2.ball) scene.remove(p2.ball); rkPeerAi(p2, null);
    NET.peers.delete(id); if (ROOM) ROOM.leave(id); toast(`${p2.n} 離開了`);
  }
  const EMO = { menu: null, hi5: new Map(), WIN: 2500, R: 3.5, GAP: 1.02, RING: 1.2 };
  const langziArmsDown = { sh: [[Math.PI / 2, Math.PI / 2], [Math.PI / 2, Math.PI / 2]], el: [Math.PI / 2, Math.PI / 2] };
  const EMO_KEYS = {
    langzi: [
      { dt: 0, pose: 'idle', move: [0, 0] },
      { dt: 0.22, pose: { ...AVP.idle, hip: [0.12, 0.12], kn: [0.23, 0.23], sp: 0.12, tw: -Math.PI / 12 }, move: [0, 0] },
      { dt: 0.36, pose: { ...langziArmsDown, hip: [0.26, 0.26], kn: [0.52, 0.52], sp: 0.26, tw: -Math.PI / 12 }, move: [0, 0] },
      { dt: 0.12, pose: { ...langziArmsDown, hip: [0.1, 0.35], kn: [0.8, 0.6], sp: 0, tw: -0.3, lean: 0, head: [0.3, -0.65], ankle: [-0.65, 0] }, move: [0, 0] },
      { dt: 0.09, pose: { ...langziArmsDown, hip: [-0.35, 0.35], kn: [1.55, 0.65], hab: [0.32, 0.05], sp: 0, tw: -0.4, lean: 0, head: [0.35, -0.85], ankle: [-0.85, 0] }, ease: 'out', kick: 0, move: [0, 0] },
      { dt: 0.58, pose: { ...langziArmsDown, hip: [-0.35, 0.35], kn: [1.55, 0.65], hab: [0.32, 0.05], sp: 0, tw: -0.4, lean: 0, head: [0.35, -0.85], ankle: [-0.85, 0] }, move: [0, 0] },
      { dt: 0.18, pose: { sh: [[0.4, 0.3], [0.4, 0.3]], el: [0.36, 0.36], hip: [-0.42, 0.3], kn: [1.65, 0.7], sp: 0.12, tw: 0.2, lean: 0.12, head: [0.2, 0.6], ankle: [-0.7, 0] }, move: [0, 0] },
      { dt: 0.09, pose: { sh: [[-1.65, 1.25], [-1.65, 1.25]], el: [1.5, 1.5], hip: [0.9, 0.3], kn: [0.2, 0.5], hab: [-0.65, 0.06], sp: 0.1, tw: 0.35, lean: 0.16, head: [0.3, 0.8], ankle: [-0.75, 0] }, ease: 'out', kick: 0, move: [0, 0] },
      { dt: 0.18, pose: { sh: [[-1.65, 1.25], [-1.65, 1.25]], el: [1.5, 1.5], hip: [0.9, 0.3], kn: [0.2, 0.5], hab: [-0.65, 0.06], sp: 0.1, tw: 0.35, lean: 0.16, head: [0.3, 0.8], ankle: [-0.75, 0] }, move: [0, 0] },
      { dt: 0.37, pose: 'idle', move: [0, 0] },
    ],
    gouxiong: [   /* 狗熊哆嗦毛（照示範影片，第 6 版：加快、一次跳兩遍）：整體蹲低、踩步時一腳前一腳後、上身前彎側倒扭轉跟著手；手連續畫圈（垂下→張平→V→頭頂合→臉前交叉→張開）兩圈；節拍 0.099 秒、動作之間連續不停頓（spline），甩手和拍手用力甩過頭再彈回；只在 13 個踩步移動，繞小圈（半徑約 0.35 m）回到原點 */
      { dt: 0, pose: 'idle', move: [0, 0] },
      { dt: 1.1, pose: 'idle', ease: 'linear', move: [0, 0] },   /* 2026-12-06 使用者：先喊「狗熊哆嗦毛」，音樂「隆冬鏘」（音檔 1.26 秒）進來才開始跳；這 1.1 秒站著喊，接下來 0.2 秒蹲下剛好接上第一拍 */
      { dt: 0.198, pose: { sh: [[-0.35, 0.15], [-0.35, 0.15]], el: [0.45, 0.45], hip: [0.4, 0.4], kn: [0.75, 0.75], hab: [0.15, 0.15], sp: 0.18 }, ease: 'spline', move: [0, 0] },
      { dt: 0.099, pose: { sh: [[-0.55, -0.35], [-0.35, 0.55]], el: [0.4, 0.5], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.35, lean: -0.38, tw: 0.32, head: [0.25, -0.2] }, ease: 'spline', move: [0.163, 0.032] },
      { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'out', move: [0.288, 0.121] },
      { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'spline', move: [0.288, 0.121] },
      { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.12, lean: -0.1, tw: 0.05, head: [-0.15, 0] }, ease: 'spline', move: [0.288, 0.121] },
      { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'out', move: [0.288, 0.121] },
      { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'spline', move: [0.288, 0.121] },
      { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.45, 0.05], kn: [0.95, 0.85], hab: [0.45, 0.4], sp: 0.35, lean: 0.05, tw: -0.12 }, ease: 'spline', move: [0.288, 0.121] },
      { dt: 0.099, pose: { sh: [[-1.05, 0.7], [-1.05, 0.7]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.28, lean: 0.1, tw: -0.08 }, ease: 'spline', move: [0.288, 0.121] },
      { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.2, lean: 0.25, tw: -0.28 }, ease: 'spline', move: [0.347, 0.246] },
      { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'out', move: [0.347, 0.246] },
      { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'spline', move: [0.347, 0.246] },
      { dt: 0.063, pose: { sh: [[-0.7, 1.6], [-0.45, 1.62]], el: [0.05, 0.05], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'out', move: [0.327, 0.379] },
      { dt: 0.0495, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [0.327, 0.379] },
      { dt: 0.0594, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [0.327, 0.379] },
      { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.18, lean: 0.15, tw: 0.2 }, ease: 'spline', move: [0.232, 0.49] },
      { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'out', move: [0.084, 0.552] },
      { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'spline', move: [0.084, 0.552] },
      { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.05, 0.45], kn: [0.85, 0.95], hab: [0.4, 0.45], sp: 0.35, lean: -0.05, tw: 0.12 }, ease: 'spline', move: [0.084, 0.552] },
      { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'out', move: [0.084, 0.552] },
      { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [0.084, 0.552] },
      { dt: 0.0792, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [0.084, 0.552] },
      { dt: 0.099, pose: { sh: [[-0.55, -0.35], [-0.35, 0.55]], el: [0.4, 0.5], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.35, lean: -0.38, tw: 0.32, head: [0.25, -0.2] }, ease: 'spline', move: [-0.084, 0.552] },
      { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'out', move: [-0.232, 0.49] },
      { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'spline', move: [-0.232, 0.49] },
      { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.12, lean: -0.1, tw: 0.05, head: [-0.15, 0] }, ease: 'spline', move: [-0.232, 0.49] },
      { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'out', move: [-0.232, 0.49] },
      { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'spline', move: [-0.232, 0.49] },
      { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.45, 0.05], kn: [0.95, 0.85], hab: [0.45, 0.4], sp: 0.35, lean: 0.05, tw: -0.12 }, ease: 'spline', move: [-0.232, 0.49] },
      { dt: 0.099, pose: { sh: [[-1.05, 0.7], [-1.05, 0.7]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.28, lean: 0.1, tw: -0.08 }, ease: 'spline', move: [-0.232, 0.49] },
      { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.2, lean: 0.25, tw: -0.28 }, ease: 'spline', move: [-0.327, 0.379] },
      { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'out', move: [-0.327, 0.379] },
      { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'spline', move: [-0.327, 0.379] },
      { dt: 0.063, pose: { sh: [[-0.7, 1.6], [-0.45, 1.62]], el: [0.05, 0.05], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'out', move: [-0.347, 0.246] },
      { dt: 0.0495, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [-0.347, 0.246] },
      { dt: 0.0594, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [-0.347, 0.246] },
      { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.18, lean: 0.15, tw: 0.2 }, ease: 'spline', move: [-0.288, 0.121] },
      { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'out', move: [-0.163, 0.032] },
      { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'spline', move: [-0.163, 0.032] },
      { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.05, 0.45], kn: [0.85, 0.95], hab: [0.4, 0.45], sp: 0.35, lean: -0.05, tw: 0.12 }, ease: 'spline', move: [-0.163, 0.032] },
      { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'out', move: [-0.163, 0.032] },
      { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [-0.163, 0.032] },
      { dt: 0.0792, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [-0.163, 0.032] },
      { dt: 0.27, pose: 'idle', ease: 'smooth', move: [0, 0] },
    ],
    yaotou: [   /* 搖頭晃腦（第 3 版，照使用者觀察）：馬步、左右腳輪流原地踏步；固定的手前臂橫放在胸口稍下，會動的手一直高過肩膀；頭不規則亂晃；右手快速甩出 → 在外面停久一點（附點的長）→ 很快甩回來（短）跟橫在胸前的左手擊掌，重複 4 次 */
      { dt: 0, pose: 'idle', move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.08, head: [0.05, 0.45], lean: 0.113 }, ease: 'spline', move: [0, 0] },
      { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [-0.08, -0.3], lean: -0.075, tw: -0.12 }, ease: 'out', move: [0, 0] },
      { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [0.1, 0.12], lean: 0.03, tw: -0.1 }, ease: 'spline', move: [0, 0] },
      { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [0, -0.55], lean: -0.138, tw: 0.1 }, ease: 'out', move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [0.06, 0.35], lean: 0.087, tw: 0.05 }, ease: 'spline', move: [0, 0] },
      { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [-0.05, -0.15], lean: -0.037, tw: -0.12 }, ease: 'out', move: [0, 0] },
      { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [0.08, 0.5], lean: 0.125, tw: -0.1 }, ease: 'spline', move: [0, 0] },
      { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [-0.06, -0.4], lean: -0.1, tw: 0.1 }, ease: 'out', move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [0.02, 0.2], lean: 0.05, tw: 0.05 }, ease: 'spline', move: [0, 0] },
      { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [0.07, -0.5], lean: -0.125, tw: -0.12 }, ease: 'out', move: [0, 0] },
      { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [-0.04, 0.4], lean: 0.1, tw: -0.1 }, ease: 'spline', move: [0, 0] },
      { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [0.05, -0.05], lean: -0.013, tw: 0.1 }, ease: 'out', move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [-0.08, 0.55], lean: 0.138, tw: 0.05 }, ease: 'spline', move: [0, 0] },
      { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [0.04, -0.35], lean: -0.087, tw: -0.12 }, ease: 'out', move: [0, 0] },
      { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [0.06, 0.25], lean: 0.063, tw: -0.1 }, ease: 'spline', move: [0, 0] },
      { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [-0.02, -0.45], lean: -0.113, tw: 0.1 }, ease: 'out', move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [0.05, 0.1], lean: 0.025, tw: 0.05 }, ease: 'spline', move: [0, 0] },
      { dt: 0.3, pose: 'idle', ease: 'smooth', move: [0, 0] },
    ],
    shanshen: [
      { dt: 0, pose: 'idle', move: [0, 0] },
      { dt: 0.15, pose: { sh: [[0, 0.12], [0, 0.12]], el: [0.12, 0.12] }, ease: 'smooth', move: [0, 0] },
      { dt: 0.25, pose: { sh: [[-0.35, -0.5], [-0.1, 0.5]], el: [0.65, 0.2], tw: 0.2 }, ease: 'smooth', move: [0, 0] },
      { dt: 0.05, pose: { sh: [[-0.15, 0.9], [-0.3, -0.9]], el: [0.12, 0.2], hip: [0.08, -0.18], kn: [0.2, 0.12], hab: [-0.25, -0.18], tw: -0.08 }, ease: 'linear', move: [0.28, 0] },
      { dt: 0.07, pose: { sh: [[-0.1, 1.5], [-0.28, -1.4]], el: [0.12, 0.18], hip: [0.25, -0.25], kn: [0.48, 0.08], hab: [0.48, 0.65], tw: -0.12 }, ease: 'out', move: [0.7, 0] },
      { dt: 0.15, pose: { sh: [[-0.1, 1.5], [-0.28, -1.4]], el: [0.12, 0.18], hip: [0.25, -0.25], kn: [0.48, 0.08], hab: [0.48, 0.65], tw: -0.12 }, ease: 'linear', move: [0.7, 0] },
      { dt: 0.3, pose: 'idle', ease: 'smooth', move: [0.7, 0] },
    ],
    /* 12-30 使用者「可以從口袋掏出毛巾，然後再放回去」：站著掏 → 蹲下擦三趟 → 站起來塞回去；手和毛巾在 js/avatar-emotes.js（TOWEL 的秒數要跟這裡一樣） */
    towel: [
      { dt: 0, pose: 'idle', move: [0, 0] },
      { dt: 0.34, pose: { hip: [0.06, 0.06], kn: [0.14, 0.14], sp: 0.1, tw: -0.1 }, move: [0, 0] },
      { dt: 0.4, pose: { hip: [0.2, 0.2], kn: [0.4, 0.4], sp: 0.12 }, move: [0, 0] },
      { dt: 0.34, pose: 'wipe', move: [0, 0] },
      { dt: 1.34, pose: 'wipe', move: [0, 0] },
      { dt: 0.36, pose: { hip: [0.06, 0.06], kn: [0.14, 0.14], sp: 0.1, tw: -0.1 }, move: [0, 0] },
      { dt: 0.2, pose: { hip: [0.05, 0.05], kn: [0.12, 0.12], sp: 0.1, tw: -0.1 }, move: [0, 0] },
      { dt: 0.32, pose: 'idle', move: [0, 0] },
    ],
    /* 12-30 躺平：直直往後倒成大字 → 躺一下 → 捲起上身、手撐地坐起來 → 兩腳輪流踩回屁股前面 → 身體往前、屁股離地（重心到腳上）→ 蹲著站直（12-31 使用者「應該先坐起來再站起來」）。lie＝[髖往前移多少, 髖多高, 身體往前倒幾弧度, 哪裡貼地（1 最低點、2 軀幹、3 不調：髖和腳的位置已經算好，腳踩在原地）]，跟撲救的關鍵格一樣用（avDrive）；腳一直在原地 */
    lie: [
      { dt: 0, pose: 'idle', lie: [0, 0.98, 0, 1], move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-0.25, 1.1], [-0.25, 1.1]], el: [0.2, 0.2], hip: [0, 0], kn: [0.06, 0.06], sp: -0.06, head: [-0.1, 0] }, lie: [-0.09, 0.97, -0.09, 1], move: [0, 0] },
      { dt: 0.2, pose: { sh: [[-0.35, 1.35], [-0.35, 1.35]], el: [0.15, 0.15], hip: [0.02, 0.02], kn: [0.08, 0.08], hab: [0.1, 0.1], sp: -0.04, head: [0.15, 0] }, ease: 'linear', lie: [-0.24, 0.88, -0.45, 1], move: [0, 0] },
      { dt: 0.17, pose: { sh: [[-0.2, 1.45], [-0.2, 1.45]], el: [0.15, 0.15], hip: [0.05, 0.05], kn: [0.08, 0.08], hab: [0.25, 0.25], sp: 0, head: [0.3, 0] }, ease: 'linear', lie: [-0.38, 0.13, -1.5, 2], move: [0, 0] },
      { dt: 0.1, pose: { sh: [[-0.45, 1.4], [-0.45, 1.4]], el: [0.3, 0.3], hip: [0.3, 0.22], kn: [0.25, 0.2], hab: [0.3, 0.3], sp: 0.05, head: [0.2, 0] }, ease: 'out', lie: [-0.38, 0.17, -1.46, 2], move: [0, 0] },
      { dt: 0.14, pose: 'star', lie: [-0.38, 0.12, -1.5, 2], move: [0, 0] },
      { dt: 0.8, pose: 'star2', lie: [-0.38, 0.12, -1.5, 2], move: [0, 0] },
      { dt: 0.17, pose: { sh: [[0.6, 0.75], [0.6, 0.75]], el: [0.8, 0.8], hip: [0.49, 0.49], kn: [0.36, 0.36], hab: [0.3, 0.3], ankle: [0.18, 0.18], sp: 0.35, head: [0.3, 0] }, ease: 'linear', lie: [-0.38, 0.09, -1.2, 3], move: [0, 0] },
      { dt: 0.17, pose: { sh: [[1, 0.5], [1, 0.5]], el: [0.55, 0.55], hip: [1.07, 1.07], kn: [0.71, 0.71], hab: [0.24, 0.24], ankle: [0.52, 0.52], sp: 0.4, head: [0.15, 0] }, ease: 'linear', lie: [-0.375, 0.08, -0.8, 3], move: [0, 0] },
      { dt: 0.16, pose: { sh: [[0.82, 0.35], [0.82, 0.35]], el: [0.12, 0.12], hip: [1.87, 1.58], kn: [1.44, 1.01], hab: [0.2, 0.2], ankle: [0.74, 0.51], sp: 0.27, head: [0.05, 0] }, ease: 'linear', lie: [-0.36, 0.075, -0.45, 3], move: [0, 0] },
      { dt: 0.15, pose: { sh: [[0.62, 0.32], [0.62, 0.32]], el: [0.1, 0.1], hip: [2.12, 2.09], kn: [1.84, 1.55], hab: [0.2, 0.2], ankle: [0.31, 0.58], sp: 0.32, head: [0, 0] }, ease: 'linear', lie: [-0.34, 0.075, -0.28, 3], move: [0, 0] },
      { dt: 0.15, pose: { sh: [[0.15, 0.3], [0.15, 0.3]], el: [0.1, 0.1], hip: [2.5, 2.5], kn: [1.96, 1.96], hab: [0.2, 0.2], ankle: [-0.05, -0.05], sp: 0.38, head: [-0.1, 0] }, ease: 'linear', lie: [-0.31, 0.09, 0.1, 3], move: [0, 0] },
      { dt: 0.14, pose: { sh: [[-0.35, 0.25], [-0.35, 0.25]], el: [0.2, 0.2], hip: [2.65, 2.65], kn: [2.23, 2.23], hab: [0.18, 0.18], ankle: [-0.46, -0.46], sp: 0.36, head: [-0.35, 0] }, ease: 'linear', lie: [-0.22, 0.17, 0.5, 3], move: [0, 0] },
      { dt: 0.14, pose: { sh: [[-1, 0.18], [-1, 0.18]], el: [0.5, 0.5], hip: [2.29, 2.29], kn: [2.15, 2.15], hab: [0.16, 0.16], ankle: [-0.67, -0.67], sp: 0.26, head: [-0.45, 0] }, ease: 'linear', lie: [-0.15, 0.28, 0.68, 3], move: [0, 0] },
      { dt: 0.16, pose: { sh: [[-0.7, 0.15], [-0.7, 0.15]], el: [0.5, 0.5], hip: [1.46, 1.46], kn: [1.66, 1.66], hab: [0.12, 0.12], ankle: [-0.48, -0.48], sp: 0.18, head: [-0.3, 0] }, ease: 'linear', lie: [-0.08, 0.43, 0.46, 3], move: [0, 0] },
      { dt: 0.16, pose: { sh: [[-0.25, 0.12], [-0.25, 0.12]], el: [0.35, 0.35], hip: [0.69, 0.69], kn: [0.93, 0.93], hab: [0.06, 0.06], ankle: [-0.2, -0.2], sp: 0.08, head: [-0.1, 0] }, ease: 'linear', lie: [-0.03, 0.56, 0.18, 3], move: [0, 0] },
      { dt: 0.18, pose: 'idle', lie: [0, 0.62, 0, 1], move: [0, 0] },
    ],
  };
  function emoKeyDuration(key) { return EMO_KEYS[key].reduce((sum, frame) => sum + frame.dt, 0); }
  const emoServer = () => (VM.host ? vmServer() : VM.srvId);
  function emoTossed() {   // 這一球已經拋出去（同一球記住，拋完到打出去之間不會又變回可以做）
    if (!VM.on || VM.phase !== 'serve') { EMO.tossLock = null; return !!VM.on && VM.phase === 'rally'; }
    const server = emoServer(), L = EMO.tossLock; if (L && L.server === server && L.seq === VM.srvSeq) return true;
    if (!(server === vmMe() ? walk.serve || walk.jserve : vmTossOut(server) != null)) return false;   // 自己發球：開始拋的動作就算（手要拿來拋球）
    EMO.tossLock = { server, seq: VM.srvSeq }; return true;
  }
  function emoActing() { return !!(walk.air || walk.dive || walk.down > 0 || walk.recv || walk.swing || walk.setQ || walk.setAim || walk.ohQ || walk.jumpPrep || walk.spike || walk.charge || walk.serve || walk.jserve || walk.hold); }
  function emoMineOn() {
    const me = vmMe(), e = walk.emote; if (e && (e.keyframes || performance.now() < e.until)) return true;
    if (BONK.on.has(me)) return true;
    for (const H of EMO.hi5.values()) if (H.stage !== 'off' && H.members.has(me)) return true;
    return false;
  }
  function emoLater(go) { if (!emoMineOn()) return false; EMO.later = { go, t: performance.now() }; return true; }
  function emoServeFree() {
    EMO.later = null; bonkEnd(vmMe()); for (const H of EMO.hi5.values()) emoHi5Leave(H, vmMe());
    walk.emote = null; EMO.mine = null;
  }
  function langziReceive(...a) { return S.langziReceive ? S.langziReceive(...a) : undefined; }
  const emoTeam = (id) => (VM.on ? vmTeamOf(id) : 'all');
  const emoName = (id) => (VM.names && VM.names[id]) || (NET.peers.get(id) || {}).n || '隊友';
  const emoD = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  function emoHi5Join(sid, id, team, c = 0) {
    if (VM.on && VM.phase === 'serve' && id === emoServer()) return;   /* 要發球的人不參加 */
    const now = performance.now(); let H = EMO.hi5.get(sid);
    if (H && H.stage !== 'wait') { if (now < H.end + 600 || H.stage !== 'off') return; H = null; }
    if (!H) { H = { sid, by: sid, team, c: c ? 1 : 0, t0: now, members: new Set(), plan: [], stage: 'wait', end: 0, last: now }; EMO.hi5.set(sid, H); if (VM.on && VM.host) emoAiPlan(H); }
    if (H.members.has(id)) return;
    if (id !== sid && !VM.ai.has(id)) { const p = emoPos(id), q = emoPos(sid); if (!p || !q || emoD(p, q) > EMO.R + 0.6 || emoNet(p, q)) return; }   // 離太遠的不算（電腦隊友會自己跑過來）
    if (id !== sid) { const own = EMO.hi5.get(id); if (own && own.stage === 'wait') { emoHi5Off(own, now); EMO.hi5.delete(id); } }   // 自己原本也在等人：改加入別人那一組
    H.members.add(id); H.last = now; const left = H.t0 + EMO.WIN - now;
    if (id === vmMe()) { walk.emote = { k: H.c ? 'cbw' : 'up', t0: now, until: now + left }; toast(H.c ? (id === sid ? '等旁邊的隊友一起撞胸…' : '一起撞胸！') : id === sid ? '舉手等旁邊的隊友按 T 回擊掌…' : '回擊掌！', 1400); return; }
    const a = VM.ai.get(id); if (a) { a.pose = 14; a.swingT = left / 1000 + 0.1; }
    emoBubble(id, H.c ? 'chest' : 'hi5');
    if (id === sid && !a && H.c && emoTeam(vmMe()) === team) { const mp = emoPos(vmMe()), q = emoPos(id); if (!(mp && q && emoNet(mp, q))) toast(`${emoName(id)} 想撞胸：走到他旁邊選撞胸或擊掌`, 1800); }
    else if (id === sid && !a && emoTeam(vmMe()) === team) { const mp = emoPos(vmMe()), q = emoPos(id); if (!(mp && q && emoNet(mp, q))) toast(mp && q && emoD(mp, q) <= EMO.R ? `${emoName(id)} 想擊掌：按住 T 往左回擊掌` : `${emoName(id)} 想擊掌：走到他旁邊按 T`, 1600); }
  }
  function emoHi5Ok() { return !VM.on || VM.phase === 'dead' || VM.phase === 'over' || (VM.phase === 'serve' && !emoTossed()); }
  function emoAiPlan(H) {
    if (H.team === 'all' || !emoHi5Ok()) return;
    /* 12-17 正式站錯誤紀錄「VM.team[H.team] is not iterable」（自訂房 4v4）：不在場上的人（隊伍 -1）或舊版沒帶隊伍的擊掌 → 沒有電腦隊友要過來，直接略過 */
    const T = VM.team[H.team]; if (!Array.isArray(T)) return;
    const c = emoPos(H.by); if (!c) return;
    for (const id of T) { if (!VM.ai.has(id) || id === H.by || (VM.phase === 'serve' && id === vmServer())) continue; /* 吹哨後只有旁邊的人回，不要從遠的地方跑來、來不及接發球 */ const p = emoPos(id); if (p && !emoNet(p, c) && emoD(p, c) <= (VM.phase === 'serve' && performance.now() >= VM.whT ? EMO.R : 9) && fxRandom() < 0.92) H.plan.push({ id, at: H.t0 + 60 + fxRandom() * 190 }); }
    if (H.c && H.plan.length > 1) { const d = (q) => emoD(emoPos(q.id), c); H.plan = [H.plan.reduce((m, q) => (d(q) < d(m) ? q : m))]; }   // 撞胸只要一個人過來
  }
  function emoPos(id) {
    if (id === vmMe()) return new THREE.Vector3(walk.x, 2.1, walk.z);
    // 12-25 使用者「已經貼在 AI 臉上打了也沒成功，但有時候卻又成功」：連線時電腦由伺服器動，這台的 a.x、a.z 停在開場那一點 → 揮拳、擊掌都找錯地方（連線只中 2%）。改看畫面上的人站哪
    const a = VM.ai.get(id); if (a) { if (!VM.host && a.av) return new THREE.Vector3(a.av.g.position.x, 2.1 + a.y, a.av.g.position.z); const [x, z] = vmW(a.x, a.z); return new THREE.Vector3(x, 2.1 + a.y, z); }
    const p2 = NET.peers.get(id); return p2 ? Number.isFinite(p2.x) ? new THREE.Vector3(p2.x, 2.1, p2.z) : new THREE.Vector3(p2.av.g.position.x, 2.1, p2.av.g.position.z) : null;
  }
  function emoSet(id, k, sec) { const now = performance.now(); if (id === vmMe()) walk.emote = { k, t0: now, until: now + sec * 1000 }; else { const a = VM.ai.get(id); if (a) { a.pose = k === 'slap' ? 15 : 17; a.swingT = sec; } } }
  const EMO_NET = 0.35;
  function emoSide(s, x, z) { const dx = s[2] - s[0], dz = s[3] - s[1], L = Math.hypot(dx, dz) || 1; return { d: ((x - s[0]) * dz - (z - s[1]) * dx) / L, t: ((x - s[0]) * dx + (z - s[1]) * dz) / L, L, nx: dz / L, nz: -dx / L }; }
  const emoSegs = () => (VM.on && VM.c ? [[...toWorldOf(VM.c, 0, -5.5), ...toWorldOf(VM.c, 0, 5.5)]] : solidSegs(false));
  function emoNet(p, q, segs = emoSegs()) {   // 兩個點中間有沒有網子
    return segs.some((s) => { const a = emoSide(s, p.x, p.z), b = emoSide(s, q.x, q.z); if (a.d * b.d >= 0) return false; const t = a.t + (b.t - a.t) * a.d / (a.d - b.d); return t > -0.1 && t < a.L + 0.1; });
  }
  function emoKeep(p, q, pad = EMO_NET) {   // 從 p 走到 q：會跨過網子或太貼網，就停在自己這一邊
    let { x, z } = q;
    for (const s of emoSegs()) {
      const a = emoSide(s, p.x, p.z), b = emoSide(s, x, z), sg = a.d < 0 ? -1 : 1; if (b.d * sg >= pad) continue;
      if (!(b.t > -pad && b.t < b.L + pad) && !emoNet(p, { x, z }, [s])) continue;
      x += b.nx * (sg * pad - b.d); z += b.nz * (sg * pad - b.d);
    }
    return { x, z };
  }
  function emoMove(id, q, C, sec) {
    if (id === vmMe()) q = emoKeep(walk, q);
    if (id === vmMe()) { const k = Math.min(1, EMO.dt / Math.max(EMO.dt, sec)); walk.x += (q.x - walk.x) * k; walk.z += (q.z - walk.z) * k; let d = Math.atan2(-(C.x - walk.x), -(C.z - walk.z)) - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.yaw += d * Math.min(1, EMO.dt * 14); return; }
    const a = VM.ai.get(id); if (!a) return; a.faceW = { x: C.x, z: C.z }; if (!VM.host) return; emoAiTo(a, q);
    if (sec < 0.4) { const k = Math.min(1, EMO.dt / Math.max(EMO.dt, sec)), g = a.hi5To; a.x += (g.x - a.x) * k; a.z += (g.z - a.z) * k; if (sec <= 0) a.vx = a.vz = 0; }   // 最後 0.4 秒對準站位，拍的時候已經站好
  }
  function emoAiTo(a, q) { const [ax, az] = vmW(a.x, a.z), k = emoKeep({ x: ax, z: az }, q), [x, z] = vmL(k.x, k.z); a.hi5To = { x, z }; }
  function emoHi5Humans(H) { const c = emoPos(H.by); for (const p2 of NET.peers.values()) { if (H.members.has(p2.id) || emoTeam(p2.id) !== H.team) continue; const p = emoPos(p2.id); if (c && p && emoD(p, c) <= EMO.R + 0.6 && !emoNet(p, c)) return true; } return false; }
  function emoHi5Go(H, ids) {
    if (VM.on && VM.phase === 'serve') ids = ids.filter((id) => id !== emoServer());
    const now = performance.now(), ps = ids.map((id) => [id, emoPos(id)]).filter((q) => q[1]), n = ps.length, C = new THREE.Vector3(); if (n < 2) return;
    for (const i of ids) H.members.add(i);
    for (const [, p] of ps) C.add(p); C.divideScalar(n);
    const r = (n === 2 ? EMO.GAP : EMO.RING) / (2 * Math.sin(Math.PI / n)); Object.assign(C, emoKeep(C, C, r + EMO_NET));   // 太靠網：整圈往自己這邊挪，才不會有人站到網子上
    const an = ps.map(([id, p], i) => ({ id, p, t: emoD(p, C) < 1e-3 ? i : Math.atan2(p.z - C.z, p.x - C.x) })).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    let sx = 0, sz = 0; an.forEach((o, i) => { const t = o.t - i * 2 * Math.PI / n; sx += Math.cos(t); sz += Math.sin(t); }); const base = Math.atan2(sz, sx);   // 平均分開站，轉到大家走最少的角度
    H.C = C; H.to = new Map(); H.ring = an.map((o) => o.id); let far = 0;
    an.forEach((o, i) => { const t = base + i * 2 * Math.PI / n, q = { x: C.x + Math.cos(t) * r, z: C.z + Math.sin(t) * r }; H.to.set(o.id, q); far = Math.max(far, emoD(o.p, q)); });
    H.stage = 'gather'; H.t1 = now; H.tS = now + clamp(far / 5 + 0.3, 0.5, 1.0) * 1000;   // 先走到定位站好再拍（12-23 使用者「前搖有點太長」：以前 0.85～1.8 秒，改成小跑過去 0.5～1 秒）
    for (const id of H.ring) emoSet(id, H.c && id === vmMe() ? 'cbw' : 'gather', (H.tS - now) / 1000 + 0.2);
  }
  function emoAvOf(...a) { return S.emoAvOf ? S.emoAvOf(...a) : undefined; }
  function emoHi5Hands(...a) { return S.emoHi5Hands ? S.emoHi5Hands(...a) : undefined; }
  function emoHi5Off(H, now) {
    H.stage = 'off'; H.end = now;
    for (const id of H.members) { const a = VM.ai.get(id), av = emoAvOf(id); if (a) { a.faceW = null; a.hi5To = null; } if (av) av._hi5 = av._hi5sh = null; }
    if (H.members.has(vmMe())) { EMO.mine = null; if (walk.emote && ['up', 'gather', 'slap', 'cbw'].includes(walk.emote.k) && H.ring) walk.emote = null; }
  }
  function emoHi5Leave(H, id) {
    if (H.stage === 'off' || !H.members.has(id)) return;
    const now = performance.now(), a = VM.ai.get(id), av = emoAvOf(id), early = H.stage === 'wait' || H.stage === 'gather';
    if (H.by === id || !early || H.members.size < (H.stage === 'wait' ? 2 : 3)) emoHi5Off(H, now);
    H.members.delete(id); if (a) { a.faceW = null; a.hi5To = null; emoAiDrop(a); } if (av) av._hi5 = av._hi5sh = null;
    if (H.stage === 'gather') { if (!H.c) emoHi5Go(H, [...H.members]); else if (H.ring && H.ring.includes(id)) emoHi5Off(H, now); }   // 撞胸就兩個人：走掉一個就散；走掉的是沒輪到的第三個人，那兩個照撞
  }
  function emoAiDrop(a) { if (VM.host && (a.pose === 14 || a.pose === 15 || a.pose === 17)) { a.pose = 0; a.swingT = 0; } }
  function emoStopAll(now) {
    for (const H of EMO.hi5.values()) if (H.stage !== 'off') { emoBusyMark(H.members, now); emoHi5Off(H, now); for (const id of H.members) { const a = VM.ai.get(id); if (a) emoAiDrop(a); } }
    for (const [by, K] of [...BONK.on]) { if (K.live) continue; if (now - K.t0 < K.at + BONK.TAIL) emoBusyMark([by], now); bonkEnd(by); }
    if (walk.emote && !walk.emote.live && emoTeam(vmMe()) !== -1) walk.emote = null;
  }
  function emoBusyMark(ids, now = performance.now()) { const M = EMO.busyT || (EMO.busyT = new Map()); for (const id of ids) M.set(id, now); }
  function emoBusy(id) {
    const now = performance.now(), e = NET.peers.get(id)?.keyEmote;
    if (id === vmMe() && emoMineOn()) return true;
    if (e && now - e.t0 < emoKeyDuration(e.k) * 1000 + 600) return true;
    for (const H of EMO.hi5.values()) if (H.members.has(id) && (H.stage !== 'off' || now - H.end < 1200)) return true;
    const K = BONK.on.get(id); if (K && now - K.t0 < K.at + BONK.TAIL + 600) return true;   // 伺服器不畫巴頭，記錄會留著 → 看時間
    return now - (EMO.busyT?.get(id) ?? -1e9) < 1200;
  }
  function emoStep(dt) {
    EMO.dt = dt || 1 / 60;
    const now = performance.now(), tossed = emoTossed();
    if (VM.on && VM.phase === 'serve' && !tossed) { const srv = emoServer(); for (const H of EMO.hi5.values()) emoHi5Leave(H, srv); if (srv !== vmMe()) bonkEnd(srv); }
    if (tossed) emoStopAll(now);
    if (walk.emote?.live && emoActing()) walk.emote = null;   // 回合中：一打球就把手放下來
    if (EMO.later && (!VM.on || VM.phase === 'rally' || VM.phase === 'over' || now - EMO.later.t > 12000)) EMO.later = null;   // 加入的人「去站位」可能比「換發球」早到一點，所以不看是不是發球階段
    if (EMO.later && !emoMineOn()) { const L = EMO.later; EMO.later = null; L.go(); }
    for (const [sid, H] of EMO.hi5) {
      const mine = H.members.has(vmMe()), chest = H.c && typeof chestHands === 'function';
      if (H.stage === 'wait') {
        if (chest) chestHands(H, now);
        for (const p of H.plan) if (!p.done && now >= p.at) { p.done = true; if (!emoHi5Ok() || [...EMO.hi5.values()].some((q) => q !== H && q.stage !== 'off' && q.members.has(p.id))) continue; emoHi5Join(sid, p.id, H.team); if (NET.on) NET.tx.publish('emo', H.c ? { e: 'hi5', s: sid, id: p.id, tm: H.team, c: 1 } : { e: 'hi5', s: sid, id: p.id, tm: H.team }); }
        const c = emoPos(H.by);
        if (c) for (const id of H.members) { const a = VM.ai.get(id), p = a && emoPos(id), d = p ? emoD(p, c) : 0; if (a && id !== H.by && d > 0.01) { a.faceW = { x: c.x, z: c.z }; if (VM.host) emoAiTo(a, d > 1.1 ? { x: c.x + (p.x - c.x) / d, z: c.z + (p.z - c.z) / d } : p); } }
        // 舉手的那個人決定什麼時候拍（連線時通知大家同一組人一起拍）：完全沒人回才等滿 2.5 秒
        //   12-23 使用者「前搖有點太長」：有人回了 0.25 秒內沒有新的人加入就走（以前 0.45）；電腦還在跑過來最多等到 0.6 秒；旁邊還有真人沒回最多等到 1.5 秒（以前都等滿 2.5 秒）
        const lead = H.by === vmMe(), near = () => [...H.members].every((id) => { if (!VM.ai.has(id)) return true; const p = emoPos(id); return p && c && emoD(p, c) < 1.8; });
        if (lead && H.members.size > 1 && now - H.last > 250 && (now - H.t0 > 600 || near()) && (now - H.t0 > 1500 || !emoHi5Humans(H))) { const m = chest ? chestPair(H, [...H.members]) : [...H.members]; if (NET.on) NET.tx.publish('emo', { e: 'hi5go', s: sid, id: sid, m }); emoHi5Go(H, m); continue; }
        if (now < H.t0 + EMO.WIN + (lead ? 0 : 400)) continue;
        if (H.members.size < 2) { if (mine) { walk.emote = null; toast(H.c ? '旁邊沒人一起撞胸' : '旁邊沒人回擊掌', 1500); } emoHi5Off(H, now); continue; }
        { const m = chest ? chestPair(H, [...H.members]) : [...H.members]; if (lead && NET.on) NET.tx.publish('emo', { e: 'hi5go', s: sid, id: sid, m }); emoHi5Go(H, m); }
      } else if (H.stage === 'gather' || H.stage === 'slap') {
        for (const [id, q] of H.to) emoMove(id, q, H.C, (H.tS - 220 - now) / 1000);
        if (chest) chestHands(H, now); else emoHi5Hands(H, now);
        if (H.stage === 'gather' && now >= H.tS) {   // 手掌拍在一起
          H.stage = 'slap'; for (const id of H.ring) emoSet(id, H.c && id === vmMe() ? 'cbw' : 'slap', 0.65);
          if (chest) { chestHit(H); continue; }
          for (const p of H.pts || []) vbBurst(p, '#F2B705', H.ring.length > 2 ? 12 : 14, 2.4);
          sfx('five', H.ring.length, new THREE.Vector3(H.C.x, 1.75, H.C.z));
          if (H.ring.includes(vmMe())) toast(`擊掌 ×${H.ring.length}`, 1500);
        }
        if (H.stage === 'slap' && now > H.tS + 680) emoHi5Off(H, now);
      } else if (now > H.end + 3000) EMO.hi5.delete(sid);
    }
    if (typeof chestTick === 'function') chestTick(); emoHi5Fp(); bonkStep();   // bonkStep 在 emoHi5Fp 之後：第一人稱巴頭的手蓋過去
  }
  function emoHi5Fp(...a) { return S.emoHi5Fp ? S.emoHi5Fp(...a) : undefined; }
  function emoBubble(...a) { return S.emoBubble ? S.emoBubble(...a) : undefined; }
  function emoHi5Net(d, from) {
    if (from && d.id !== from && !VM.ai.has(d.id)) return;
    if (d.e === 'hi5') {
      emoHi5Join(d.s || d.id, d.id, d.tm, d.c === 1 ? 1 : 0);
      const me = vmMe(), own = EMO.hi5.get(me), H2 = EMO.hi5.get(d.id);   // 兩個人幾乎同時舉手：代號小的當發起人，另一個自動加入
      if (d.s === d.id && d.id < me && own && own.stage === 'wait' && H2 && H2.stage === 'wait' && H2.team === own.team && H2.c === own.c && ![...own.members].some((id) => id !== me && !VM.ai.has(id))) { emoHi5Join(d.id, me, own.team, own.c); if (H2.members.has(me)) NET.tx.publish('emo', own.c ? { e: 'hi5', s: d.id, id: me, tm: own.team, c: 1 } : { e: 'hi5', s: d.id, id: me, tm: own.team }); }
      return;
    }
    const H = EMO.hi5.get(d.s); if (!H || H.stage !== 'wait' || d.id !== H.by || !Array.isArray(d.m)) return;
    emoHi5Go(H, [...new Set(d.m)].filter((id) => typeof id === 'string' && emoTeam(id) === H.team && emoPos(id)).slice(0, 12));
  }
  function emoOnNet(...a) { return S.emoOnNet ? S.emoOnNet(...a) : undefined; }
  const SET_CODE = new Set([2, 20, 22, 23]);
  function setLowK() { return walk.air || walk.dive || walk.down > 0 ? 0 : clamp((walk.low || 0) / 0.45, 0, 1); }
  function avSetLow(P, k, push) { k = clamp(k || 0, 0, 1) * (push ? 0.75 : 1); const C = AVP.crouch; return k < 0.02 ? P : { ...avMix(P, { ...P, hip: C.hip, kn: C.kn, hab: C.hab, sp: P.sp + 0.25, gait: C.gait }, k), low: k }; }
  const avSetPose = (code, t, low) => { const P = avPoseOf(code, t); return P && low > 0 && SET_CODE.has(code) ? avSetLow(P, low, P === AVP.setPush || P === AVP.setBack) : P; };
  function myPoseCode(...a) { return S.myPoseCode ? S.myPoseCode(...a) : 0; }
  function netSmoothBall(b, dt, courts) {
    const p = b.m.position, before = p.clone();
    const dx = p.x - walk.x, dz = p.z - walk.z;
    const speed2 = b.v.x * b.v.x + b.v.z * b.v.z;
    const ahead = clamp(-(dx * b.v.x + dz * b.v.z) / Math.max(speed2, 0.001), 0, 0.4 * VB.ts);
    const coming = dx * b.v.x + dz * b.v.z < 0 || speed2 < 1;   /* WEB-023：球往我這邊來（或幾乎不動）才算近身；隊友在旁邊把球打走時照樣柔和修正，不會瞬移 */
    const near = (Math.hypot(dx, dz) <= 3 && coming) || Math.hypot(dx + b.v.x * ahead, dz + b.v.z * ahead) <= 3;
    const age = b.errTime || 0, next = Math.min(0.25, age + dt);
    const remaining = t => 1 - 3 * (t / 0.25) ** 2 + 2 * (t / 0.25) ** 3;
    const k = near ? Math.min(1, dt * 10) : 1 - remaining(next) / Math.max(1e-9, remaining(age));
    b.errTime = near ? 0 : next;
    p.addScaledVector(b.err, k); b.err.multiplyScalar(1 - k);
    for (const c of courts) {
      if (b.room && !NET.ownBall) continue; /* 遠端路線以 n 事件確認碰網，不以顯示修正線段判斷。 */
      const [a0, z0] = toLocalOf(c, before.x, before.z), [a1, z1] = toLocalOf(c, p.x, p.z);
      if (a0 * a1 >= 0) continue;
      const f = a0 / (a0 - a1), y = before.y + (p.y - before.y) * f, z = z0 + (z1 - z0) * f;
      if (Math.abs(z) < 5.3 && y < NETS[state.net].h + BALL_R) { p.add(b.err); b.err = null; break; }
    }
    if (b.err && b.err.lengthSq() < 1e-5) b.err = null;
  }
  function netPeerSnapshot(p2, d, now) {
    const stamp = Number.isFinite(d.tm) ? d.tm * 1000 : null;
    /* 12-11 使用者：手機閃退連回來，接球一直被判失誤 → 紀錄：伺服器記的他離球 6～9 m（他畫面上球在手上）。
       tm 是對方網頁開了幾秒：重新整理會從 0 算、手機切背景時鐘會停 → 新位置全被當成「比上一筆舊」丟掉，位置一直卡在斷線前。
       晚超過 3 秒＝對方換了一頁或時鐘停過：重新對時，不是封包順序亂 */
    if (stamp != null && p2.netStamp != null && p2.netOffset != null && now - (stamp + p2.netOffset) > 3000) { p2.netStamp = null; p2.netOffset = null; p2.netNeed = null; p2.netLate = null; p2.keyStateAfter = null; p2.buf = []; }
    if (p2.keyStateAfter != null && (stamp == null ? now : stamp + (p2.netOffset ?? now - stamp)) < p2.keyStateAfter) return false;
    p2.keyStateAfter = null;
    if (stamp != null && p2.netStamp != null && stamp <= p2.netStamp) return false;
    const hadState = !!p2.last, buf = p2.buf || (p2.buf = []);
    if (stamp != null && p2.netOffset == null) p2.netOffset = now - stamp;
    /* 12-06 使用者：看朋友會瞬移、朋友看我不會＝對方上傳忽快忽慢（無線網路、手機），偶爾晚到 100 ms 以上，緩衝見底只能停住再追。
       比預期早到就把基準往前移 */
    let late = 0;
    if (stamp != null) {
      late = now - (stamp + p2.netOffset);
      /* 對時基準移動：已經收到的位置、播放時間一起移，畫面上的人不動（以前只移新的 → 前後幾筆擠在一起播完，人衝一下）；
         最近 60 筆都晚到＝對方時鐘比較慢或換了路線，把基準往後移（以前打越久積越多，落後越多） */
      const L = p2.netLate || (p2.netLate = []); let mv = late < 0 ? late : 0; L.push(late);
      if (!mv && L.length >= 60) { const lo = Math.min(...L); if (lo > 4) mv = lo; else L.length = 0; }
      if (mv) { late -= mv; p2.netOffset += mv; for (const q of buf) q.t += mv; if (p2.netTime != null) p2.netTime += mv; if (p2.jump && p2.jump.from != null) p2.jump.from += mv; if (p2.dvR) p2.dvR.t0 += mv; if (p2.netNeed) p2.netNeed = p2.netNeed.map((v) => Math.max(0, v - mv)); if (mv > 0) L.length = 0; else for (let i = 0; i < L.length; i++) L[i] -= mv; }
    }
    const t = Math.max((buf[buf.length - 1]?.t ?? -Infinity) + 0.001, stamp == null ? now : stamp + p2.netOffset);
    if (stamp != null) p2.netStamp = stamp;
    const row = { t, x: d.x, z: d.z, y: d.y || 0, yaw: d.yaw, vx: d.vx || 0, vz: d.vz || 0 };
    const prev = buf[buf.length - 1], before = p2.netTime != null && prev ? netPeerSample(buf, p2.netTime) : null;
    if (prev && stamp != null && t - prev.t < 450 && Math.hypot(row.x - prev.x, row.z - prev.z) > 0.03) {   /* 他在動：要留多少緩衝，這筆才趕得上（晚到多少＋離上一筆多久），記最近 40 筆 */
      const N = p2.netNeed || (p2.netNeed = []); N.push(late + t - prev.t); if (N.length > 40) N.shift();
      if (N.length >= 4) p2.netWant = N.slice().sort((a, b) => a - b)[Math.floor((N.length - 1) * 0.9)];
    }
    buf.push(p2.netLanded && p2.land && row.y > 0 ? { ...row, x: p2.land[0], z: p2.land[1], vx: 0, vz: 0 } : row);   /* 畫面上已經落地，才收到他還在空中時送的位置：比較舊，不要把人往後拉 */
    while (buf.length > 2 && (buf[1].t < t - 1000 || buf.length > 30)) buf.shift();
    p2.last = { ...row, t: now };
    if (before && !p2.jump) {   /* 這筆讓「現在該畫在哪」變了多少（剛剛是推算的、或他被移到別的地方）：記成差距，慢慢修，不跳過去 */
      const L = buf[buf.length - 1], hop = Math.hypot(L.x - prev.x, L.z - prev.z) > Math.max(0.6, (L.t - prev.t) * 0.012);   // 這一筆裡就移動了每秒 12 m 以上＝換位置，不是跑過去的
      if (hop) buf.splice(0, buf.length, { ...L, t: Math.min(L.t - 0.001, p2.netTime), vx: 0, vz: 0 }, L);
      const after = netPeerSample(buf, p2.netTime); p2.netEx = (p2.netEx || 0) + before.x - after.x; p2.netEz = (p2.netEz || 0) + before.z - after.z;
    }
    if (d.jp && d.jp.s !== p2.jpS && d.jp.y0 != null && p2.jump && p2.jump.vy != null) {   // 對方放開空白鍵提早落下：從他現在的高度接著算
      p2.jpS = d.jp.s; const L = p2.jump.sv != null ? clamp((late - p2.jump.sv) / 1000, 0, 0.35) : Math.min(0.35, netLat(p2.id) + late / 1000), g = d.jp.g || JUMP_G;
      Object.assign(p2.jump, { g, vy: d.jp.vy - g * L, y: d.jp.y0 + d.jp.vy * L - 0.5 * g * L * L });
    }
    if (d.jp && d.jp.s !== p2.jpS) {
      const first = p2.jpS == null; p2.jpS = d.jp.s;
      if (!first || hadState || row.y > 0) {
        const sv = p2.tossP && !p2.tossP.end && !VM.host ? p2.tossP.lag : null;   /* 12-29 發球的跳躍：照消息到的時間跳，不往前補延遲——跟拋球、揮手、真的球同一個時間（13-match-6v6.js peerTossTime） */
        const L = sv != null ? clamp((late - sv) / 1000, 0, 0.35) : Math.min(0.35, netLat(p2.id) + late / 1000), g = d.jp.g || JUMP_G;   /* 這筆晚到多少也要算：不然畫面上比本人晚落地 */
        p2.jump = d.jp.vy ? { g, vy: d.jp.vy - g * L, y: d.jp.vy * L - 0.5 * g * L * L } : { h: d.jp.h, T: d.jp.T, t: L };
        if (sv != null) p2.jump.sv = sv;
        p2.netLanded = false; netJumpAnchor(p2, row, late, true);
      }
    } else if (p2.jump) netJumpAnchor(p2, row, late, false);
    if (!p2.jump && row.y === 0) p2.netLanded = false;
    return true;
  }
  const NET_SM = { lo: 80, hi: 260, pad: 10, tau: 0.22, fix: 3, snap: 3 };
  function netPeerSample(buf, time) {   // 某個時間點他在哪；超過最新一筆就照最後的速度往前推，慢慢收住
    let l = buf[0], r = l, i = 0;
    for (let q = 0; q < buf.length; q++) { const row = buf[q]; if (row.t <= time) { l = row; i = q; } r = row; if (row.t >= time) break; }
    if (r.t > l.t) {
      const f = clamp((time - l.t) / (r.t - l.t), 0, 1);
      return { x: l.x + (r.x - l.x) * f, z: l.z + (r.z - l.z) * f, yaw: l.yaw + Math.atan2(Math.sin(r.yaw - l.yaw), Math.cos(r.yaw - l.yaw)) * f, starve: 0 };
    }
    let x = l.x, z = l.z, starve = 0;
    if (time > l.t) {
      const p = buf[i - 1], gap = p ? l.t - p.t : 0; let vx = l.vx, vz = l.vz;
      if (gap > 20 && gap < 200) { vx = (l.x - p.x) * 1000 / gap; vz = (l.z - p.z) * 1000 / gap; }   // 送來的速度是平滑過的（停下來還會剩一截）：有前一筆就用實際走的距離算
      const sp = Math.hypot(vx, vz), k = Math.min(1, 7 / Math.max(sp, 0.001)) * NET_SM.tau * (1 - Math.exp(-(time - l.t) / 1000 / NET_SM.tau));
      x += vx * k; z += vz * k; starve = sp > 0.3 ? 1 : 0;
    }
    return { x, z, yaw: l.yaw, starve };
  }
  function netJumpAnchor(...a) { return S.netJumpAnchor ? S.netJumpAnchor(...a) : undefined; }
  function netPeerPlayback(...a) { return S.netPeerPlayback ? S.netPeerPlayback(...a) : (a[0] && a[0].last ? [a[0].last.x, a[0].last.z, a[0].last.yaw, a[0].last.y || 0] : [0, 0, 0, 0]); }
  function vmWireInit(host, data = VM.startData) {
    const session = host ? `${NET.me}:${Date.now()}:${gameRandom().toString(36).slice(2)}` : data.session;
    VM.wire = { session, order: host ? new VBMatchSync.Authority(session) : new VBMatchSync.Receiver(session), frame: 0, sent: -Infinity, dirty: true, history: [], seen: new Map(), offset: null, pending: null, event: null, eventSeen: '', serial: Math.floor(Math.random() * 1e6) * 1000 /* 12-11：閃退重開的網頁從 1 重算會撞到伺服器記著的舊編號（拿到舊的結果、新的擊球沒算）→ 每頁從隨機大數開始 */ };
    if (host) Object.assign(data, { wire: 2, session });
    NET.ownBall = host; NET.hitBy = host ? NET.me : VM.hostId;
  }
  function vmWireSpin(w) { if (!w) return undefined; const m = Math.max(Math.abs(w.x), Math.abs(w.y), Math.abs(w.z)); const k = m > 190 ? 190 / m : 1; return [w.x * k, w.y * k, w.z * k]; }
  function vmWireBall(b) {
    return { p: b.m.position.toArray(), v: b.v.toArray(), q: b.m.quaternion.toArray(), s: vmWireSpin(b.spinW), a: b.acc?.toArray(), f: b.float ? [b.float.t, b.float.w, b.float.ph, b.float.a] : undefined, floor: b.floorHit?.slice(), sf: b.setFault, j: b.jump0, hh: b.hh ?? undefined };   /* hh：扣球手的高度（12-17 排行榜打點，11-volley-control vbHandH） */
  }
  function vmWireApply(b, data) {
    b.m.position.set(...data.p); b.v.set(...data.v); b.m.quaternion.set(...(data.q || [0, 0, 0, 1]));
    b.spinW = data.s ? new THREE.Vector3(...data.s) : null; b.acc = data.a ? new THREE.Vector3(...data.a) : null;
    b.float = data.f ? { t: data.f[0], w: data.f[1], ph: data.f[2], a: data.f[3] } : null;
    b.floorHit = data.floor || null; b.floorReport = !!data.floor; b.floorT = performance.now();
    b.err = null; b.snap = null; b.waitFloor = null; b.floorEv = false; b.rest = 0; b.wireLocal = false; if (!data.floor) { b.floorHeld = null; b.floorEase = null; b.floorLow = null; }   /* 新的球路來了：切回照主機的球 */
    b.jump0 = data.j || null; b.setFault = data.sf || null; b.room = true;
  }
  function vmWireGetBall() {
    let b = VM.ball && balls.includes(VM.ball) ? VM.ball : balls.find(q => q.room && !q.langzi);
    if (!b) { const m = newBallMesh(); b = { m, v: new THREE.Vector3(), rest: 0, room: true }; m.userData.ball = b; ballsGroup.add(m); balls.push(b); }
    VM.ball = b; return b;
  }
  function vmWireClaim(d, from) {
    const w = VM.wire, now = performance.now();
    if (!VM.host || !d || d.session !== w.session || vmTeamOf(from) < 0 || !Number.isInteger(d.id)) return;
    const key = `${from}:${d.id}`;
    if (w.seen.has(key)) { NET.tx.publish('match-ack', { session: w.session, to: from, id: d.id, accepted: w.seen.get(key) }); w.dirty = true; return; }
    /* 審核放寬（2026-11-16 玩家回報擊球常被判不成立）：時間差 150 ms 內、離裁判那邊的球 1.3 m 內、人離球 4.5 m 內都算；網路慢到 0.9 秒內的請求也收 */
    /* 1/1 發球給 2.8 秒：發球階段只有他能打，晚到也不會搶到別人的球（以前網路停 0.9 秒就整個重發）。只給新網頁（lw）：舊網頁等 1 秒就把球還給他了，再收下會冒出兩顆 */
    let valid = VBMatchSync.validBall(d.ball) && Number.isFinite(d.at) && d.at <= now + 150 && d.at >= now - (d.kind === 'serve' && d.lw ? 2800 : 900);
    if (valid && VM.phase === 'serve') valid = d.kind === 'serve' && from === vmServer();
    else if (valid && VM.phase === 'rally' && d.kind !== 'serve') {
      const at = clamp(d.at, now - 900, now);
      const history = w.history.filter(h => h.seq === d.base && Math.abs(h.at - at) < 150 && !h.floor);
      /* 道具模式的磁鐵（07-z-fun-items2）：剛送過 fun-item mag 的人，請求帶 mag＝球被吸之前的位置 → 球路照那個位置對、人離那顆球 9.5 m 內、吸到手上的位置離人 2.5 m 內；一次用掉 */
      const mg = Array.isArray(d.mag) && d.mag.length === 3 && d.mag.every(Number.isFinite) && d.kind === 'bump' && VM.magAt && VM.magAt.get(from) > now - 1500 ? d.mag : null;
      const bp = mg || d.ball.p;
      valid = history.some(h => Math.hypot(...h.p.map((n, i) => n - bp[i])) < 1.3);
      const peer = NET.peers.get(from)?.last;
      valid = valid && !!peer && (mg ? Math.hypot(peer.x - mg[0], peer.z - mg[2]) < 9.5 && Math.hypot(peer.x - d.ball.p[0], peer.z - d.ball.p[2]) < 2.5 : Math.hypot(peer.x - d.ball.p[0], peer.z - d.ball.p[2]) < 4.5);
      if (valid && mg) { VM.magAt.delete(from); VM.magClaim = true; }
      /* 1/1 使用者「球已經落地了又跑起來繼續打」：落地前就碰到、只是消息晚到的才算；落地後才碰的不算（25 毫秒＝一格多一點、兩台時間差的誤差）。過網犯規待判中也一樣，而且只收送球那一隊的 */
      if (valid && VM.ball?.floorHit && d.at > VM.ball.floorT + 25) valid = false;
      if (valid && VM.foul && (d.at > VM.foul.at || vmTeamOf(from) !== VM.foul.loser)) valid = false;
    } else valid = false;
    const accepted = !!(valid && w.order.claim(d)), magTouch = !!VM.magClaim; VM.magClaim = false;   /* 磁鐵吸到手上那一下：vmOnTouch 不算隊友一起碰（12-match vmSimMate） */
    w.seen.set(key, accepted); if (w.seen.size > 128) w.seen.delete(w.seen.keys().next().value);
    NET.tx.publish('match-ack', { session: w.session, to: from, id: d.id, accepted });
    if (!accepted) { w.dirty = true; return; }
    VM.foul = null; const b = vmWireGetBall(); vmWireApply(b, d.ball); b.hh = Number.isFinite(d.ball.hh) ? d.ball.hh : null; b.mine = false; b.lk = d.kind; b.setTo = d.kind === 'set' && typeof d.to === 'string' && d.to.length <= 64 ? d.to : null;
    NET.hitN = w.order.seq; NET.hitBy = NET.me; NET.ownBall = true;
    w.event = { seq: w.order.seq, actor: from, kind: d.kind, quality: clamp(Number(d.quality) || 1, 0, 1.5), p: d.ball.p, id: d.id };
    VM.magNoSim = magTouch; try { vmOnTouch(b, from, d.kind); } finally { VM.magNoSim = false; } w.hitAt = d.at; vbImpact(b, d.kind, w.event.quality);
    // Advance only the accepted outgoing flight, using elapsed host time.
    if (VM.phase === 'rally') {
      const age = clamp((now - d.at) / 1000, 0, .35);
      // Let normal swept collision steps handle the network catch-up, not a position teleport.
      b.wireCatchup = age - clamp((now - (w.tickAt ?? now)) / 1000, 0, .05);   /* 1/1 下一格會從上一格算起、整格都走：上一格到現在這一小段別算兩次（扣球每次往前多頂 10～20 公分） */
    }
    w.dirty = true;
  }
  function vmWirePong(w, rtt, o, now) {
    const P = (w.pings ||= []); w.offsetN = (w.offsetN || 0) + 1; P.push({ t: now, rtt, o }); while (P.length > 1 && (now - P[0].t > 60000 || P.length > 16)) P.shift();
    const best = P.reduce((a, q) => (q.rtt <= a.rtt ? q : a)).o; w.offset = w.offset == null || w.offsetN <= 4 ? best : w.offset + (best - w.offset) * .5;
  }
  function vmWireClock(w, at, now, from) {
    const o = at - now, q = w.clk || (w.clk = { max: o, prev: -Infinity, t: now, last: now });
    if (now - q.t > 2000) { q.prev = q.max; q.max = o; q.t = now; } else if (o > q.max) q.max = o;
    const fast = Math.max(q.max, q.prev), aim = fast + (typeof CUP_WATCH !== 'undefined' && CUP_WATCH ? 0 : netLat(from) * 1000);
    if (w.offset == null || fast - w.offset > 100 || w.offset - fast > 600) { w.offset = w.offsetN ? fast : aim; w.pings = null; }   /* 12-11：手機切背景回來時鐘會差好幾秒 → 重新對時。12-26 量過延遲的只對到最快那筆：這時量到的延遲可能剛被一次晚到的回應拉高，加上去時間會超前，伺服器會退掉擊球；下一次量延遲再補準 */
    else if (!w.offsetN) w.offset = Math.max(aim, w.offset - 0.01 * (now - q.last));
    else if (fast > w.offset) w.offset = fast;
    q.last = now;
  }
  const WIRE_MAX = 1.2, WIRE_PULL = 8.4, WIRE_FAR = 9;
  function vmWireAge(ms) { return VM.netPaused ? 0 : clamp(ms / 1000, 0, WIRE_MAX); }
  function vmWireFlight(ball, age) {
    if (ball.dn != null && !(BALL_OPEN.sand && !BALL_OPEN.wet)) { const L = VBMatchSync.sample(ball, age * VB.ts, BALL_R, 0, WIRE_MAX); return { p: [L.p[0], BALL_R + vmWireLow(L.p[1] - BALL_R), L.p[2]], v: [0, 0, 0], down: ball.dn + age }; }   // 裁判說碰地了、還沒判分
    const F = VBMatchSync.sample(ball, age * VB.ts, BALL_R, 0, WIRE_MAX); if (!ball.floor && !BALL_OPEN.sand && F.p[1] <= BALL_R + 1e-5) return vmWireSkid(ball, age * VB.ts, F); if (age <= 0.35 || ball.floor || !VM.c || typeof toLocalOf !== 'function') return F;
    const E = VBMatchSync.sample(ball, 0.35 * VB.ts, BALL_R, 0), [x0, z0] = toLocalOf(VM.c, E.p[0], E.p[2]), [x1, z1] = toLocalOf(VM.c, F.p[0], F.p[2]); if (x0 * x1 >= 0) return F;
    const s = Math.sign(x0), k = clamp((Math.abs(x0) - BALL_R) / Math.abs(x0 - x1), 0, 1), N = VBMatchSync.sample(ball, (0.35 + (age - 0.35) * k) * VB.ts, BALL_R, 0, WIRE_MAX), H = NETS[state.net].h;
    if (Math.abs(z0 + (z1 - z0) * k) > 5 || N.p[1] > H + BALL_R || N.p[1] < H - 1 - BALL_R) return F;
    const g = 9.8 - (ball.a ? ball.a[1] : 0), t = (age - 0.35) * (1 - k) * VB.ts; return { ...N, p: [N.p[0], Math.max(BALL_R, N.p[1] - g * t * t / 2), N.p[2]], v: [0, -g * t, 0] };
  }
  const vmWireLow = (h) => 0.25 * (1 - Math.exp(-Math.max(0, h) * 0.35 / 0.25));
  function vmWireSkid(ball, t, F) {
    let D = ball.skid; if (!D) { let a = 0, b = Math.max(t, 0.001); for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (VBMatchSync.sample(ball, m, BALL_R, 0, WIRE_MAX).p[1] > BALL_R + 1e-5) a = m; else b = m; } const v = VBMatchSync.sample(ball, a, BALL_R, 0, WIRE_MAX).v; D = { t: b, v: v[1] < 0 ? v : ball.v }; Object.defineProperty(ball, 'skid', { value: D }); }
    const u = clamp(t - D.t, 0, 0.45), y = -D.v[1] * 0.62 * u - 4.9 * u * u;
    return { p: [F.p[0] + D.v[0] * 0.88 * u, BALL_R + vmWireLow(y), F.p[2] + D.v[2] * 0.88 * u], v: [0, 0, 0], down: (t - D.t) / VB.ts };
  }
  function vmWireKey(d) { return `${d.round}:${d.seq}:${d.event?.seq}:${d.event?.n || 0}`; }
  function vmWireAt(b, now) {
    const L = b.wirePath; if (!L || VM.netPaused) return b.m.position.clone();
    const p = new THREE.Vector3(...vmWireFlight(L.ball, vmWireAge(now - L.t0)).p);
    if (L.ball.floor) p.y = b.m.position.y;   /* 落地後等裁判：畫面上是低低彈，高度照畫面的 */
    return p;
  }
  function vmWireT0(w, d) {
    if (!Number.isFinite(d.time)) return d.at - w.offset;
    const k = d.at - d.time * 1000; w.simK = w.simK == null || Math.abs(k - w.simK) > 30 ? k : w.simK + (k - w.simK) * .05;
    return d.time * 1000 + w.simK - w.offset;
  }
  function vmWireNow() { const t = performance.now(); return typeof frameT === 'number' && Math.abs(t - frameT) < 100 ? frameT : t; }
  function vmWireShown(b, p) {
    if (!(VM.on && VM.wire && !VM.host && b === VM.ball)) return p;
    if (b.floorLow) { if (b.v.y > b.floorLow.v + 0.3) b.floorLow = null; else { b.floorLow.v = b.v.y; p.y = BALL_R + vmWireLow(p.y - BALL_R); } }   /* 球再碰地（或有人踢它）就照真的高度：第二彈本來就只有第一彈的四成高，剛好接得上 */
    if (b.floorEase) { const k = Math.exp(-(performance.now() - b.floorEase.t0) / 80); return k < 0.02 ? p : p.addScaledVector(b.floorEase.e, k); }
    return b.wireVisualError ? p.add(b.wireVisualError) : p;
  }
  function vmWireLanded(d) {   // fl：落點（落地的波紋、水花收到就放，不等判分）
    if (d?.dn == null || !d.floor || !Array.isArray(d.lv) || d.lv.length !== 3 || !d.lv.every(Number.isFinite)) return d;
    return { ...d, ...(BALL_OPEN.sand && !BALL_OPEN.wet ? { p: [d.floor[0], BALL_R, d.floor[1]], v: d.lv } : {}), a: undefined, f: undefined, floor: undefined, fl: d.floor };
  }
  function vmWireReceive(d, from) {
    const w = VM.wire, previousRound = w.order.round;
    if (VM.host || from !== VM.hostId) return;
    w.received = (w.received || 0) + 1;
    if (!w.order.accept(d)) { w.rejected = (w.rejected || 0) + 1; return; }
    if (d.ball) d.ball = vmWireLanded(d.ball);
    { const t = performance.now(); if (w.rxAt && VM.phase === 'rally' && d.phase === 'rally' && t - w.rxAt < 3000) globalThis.NETLAG?.add(globalThis.NETLAG.gap, t - w.rxAt); if (t - w.rxAt > 1500) w.late = t; w.rxAt = t; }   /* 看門狗：最後一次收到房主（伺服器）的比賽畫格（打球中兩格的間隔也記下來） */
    /* 27-01-02 late＝剛卡過：先補到的都是舊畫格，伺服器不算回報；照舊隔 0.8 秒才回下一次，常常剛好超過 5 秒被電腦代打 → 這時回快一點 */
    if (from === 'srv' && (w.ackAt == null || w.rxAt - w.ackAt >= (w.rxAt - w.late < 1500 ? 150 : 800))) { w.ackAt = w.rxAt; NET.tx?.publish('match-frame-ack', { session: d.session, frame: d.frame }); }
    if (!!d.paused !== !!VM.netPaused) { VM.netPaused = !!d.paused; if (!VM.netPaused && VM.ball) VM.ball.wirePath = null;   /* 12-26 恢復的第一格：停住時的舊球路不能照暫停的時間往前推，球會跳一下再滑回來 */ netStatus(VM.netPaused ? '比賽已暫停：等待玩家恢復連線' : '連線已恢復：比賽繼續', VM.netPaused ? 'warn' : 'ok'); }
    if (VM.netPaused && w.rxAt - (w.pauseSay || 0) > 2500) { w.pauseSay = w.rxAt; vmSay('比賽已暫停：等待連線恢復', 'warn', 3000); }
    if (VM.hostId === 'srv' && NET.srvStalled) { NET.srvStalled = false; if (NET.goneUp) cwGoneOff(); netStatus(VM.netPaused ? '比賽已暫停：等待玩家恢復連線' : '已恢復連線：比賽由伺服器裁判', VM.netPaused ? 'warn' : 'ok'); }
    if (d.round !== previousRound && d.server !== NET.me) vmDropHeld();
    const now = performance.now();
    vmWireClock(w, d.at, now, from); d.t0 = vmWireT0(w, d);   /* t0：這條球路在自己時間的起點；對時改了，下一筆才跟著改（差的那段慢慢收，不會跳） */
    if (Number.isFinite(d.time)) for (const row of d.ai || []) {
      const ai = VM.ai.get(row[0]); if (!ai) continue;
      ai.netOffset = d.at - d.time * 1000 - w.offset;
      vmAiSnapshot(ai, row, now);
    }
    const old = !w.latest && d.event?.actor === NET.me;   // 27-01-02 剛換回本人、重新整理進來的第一格：帶著的是之前那一下（電腦替我打的），不能再記成我打的
    w.latest = d; VM.sc = vmNums2(d.sc) || VM.sc; VM.phase = d.phase; VM.srvId = d.server; VM.tc = d.tc; VM.rp = d.rp; if (d.x || VM.ext) vmExtSync(d.x);
    NET.hitN = d.seq; NET.hitBy = from; NET.ownBall = false;
    if (w.pending && (d.round !== w.pending.request.round || d.seq > w.pending.request.base)) { globalThis.NETLAG?.add(globalThis.NETLAG.ack, performance.now() - w.pending.since); w.pending = null; }
    if (d.round !== previousRound) w.mySrv = null;
    vmNoBallWatch(w, d, now);
    if (!d.ball) { if (!w.pending) { const lost = !!w.mySrv && balls.includes(w.mySrv); w.mySrv = null; vmClearBalls(); VM.ball = null; if (lost) vmSrvLost(d); } return; }
    w.mySrv = null;   /* 伺服器那邊有球了＝發球算數 */
    const b = vmWireGetBall(), hadFrame = !!b.wireFrame;
    const own = d.event?.actor === NET.me && !VM.subMe;   // 27-01-02 電腦代打中的「我」碰球：跟別人碰的一樣畫、一樣出聲
    const seen = !hadFrame && d.event && d.event.kind === 'serve' && !own ? tossHandoff(d.event.actor) : null;   /* 12-14：發球的第一格，從拋起來的球接過去 */
    const flown = !seen && !!b.wirePath, before = seen ? seen.clone() : vmWireAt(b, now); if (b.wireVisualError) before.add(b.wireVisualError);
    if (b.dvHold && (d.ball.floor || d.ball.fl || (b.wirePath && b.wirePath.k !== b.dvHold.k) || now - b.dvHold.t > b.dvHold.ms + 60)) b.dvHold = null;   /* 1/1 沒撲到、球落地了：不要再把球拉回他手邊 */
    if (flown && b.dvHold) { before.copy(b.dvHold.p); if (d.event && d.event.actor === b.dvHold.id) b.dvHold = null; }   /* 12-30 電腦撲救：球貼在他手上等消息，消息到了就從手上飛走（07-z-dive-lead.js） */
    b.wireRemote = true;
    if (!w.pending && !(d.ball.floor && b.wireLocal)) {   /* 已經落地、本機在算彈跳：同一個落地的球路不要再把球拉回落點 */
      b.wirePrediction = null; vmWireApply(b, d.ball);
      const flight = vmWireFlight(d.ball, vmWireAge(now - d.t0)); if (d.ball.floor && d.phase === 'rally' && !BALL_OPEN.sand) flight.p[1] = BALL_R + Math.max(0, flight.p[1] - BALL_R) * 0.35;   /* 等判分時畫的是低低彈（vmWireRemoteStep），差距要跟它比 */
     
      const error = before.sub(new THREE.Vector3(...flight.p));
      b.wirePath = { ball: d.ball, t0: d.t0, k: vmWireKey(d) };   /* 1/1 收到就換成新的球路：網路恢復時一次補到好幾筆，以前下一筆還拿舊的球路比，同一段差距加兩三次，球先往反方向跳再衝回來 */
      b.m.position.set(...flight.p); b.v.set(...flight.v);   /* 球的轉向在本機自己轉（vmWireRemoteStep），不用伺服器的：伺服器那邊球不會轉 */
      if (seen) b.srvEase = true; else if (!d.event || d.event.kind !== 'serve') b.srvEase = false;   /* 發球從拋球接過去的那一段：慢一點滑到位（0.13 秒），網路差也不要中途跳掉 */
      b.wireVisualError = (hadFrame || seen || flown) && error.length() < (b.srvEase ? 14 : WIRE_FAR) ? error : null;   /* 12-14：2→4 m，網路晚到時重扣的球差 2～3 m，用滑的、不要一格跳過去 */
    }
    b.wireFrame = d;
    const event = d.event, eventKey = `${d.round}:${event?.seq}:${event?.n || 0}`;
    if (event && w.eventSeen !== eventKey) {
      w.eventSeen = eventKey; b.lk = event.kind; b.mine = own; if (event.kind === 'block' && !b.mine) b.blkEase = now;   /* 別人攔到：畫面上的球已經多飛過網一點，快快彈回去，不要慢慢滑、從網子中間穿過 */
      if (event.kind === 'set') vbMarkSet(b);
      if (!old && typeof hlTouch === 'function') hlTouch(event.actor, event.kind, d.ball && Array.isArray(d.ball.v) ? Math.hypot(...d.ball.v) : 0);   /* 加入者也記碰球（精華剪輯用） */
      if (!own) {
        b.setTo = null;   // 我上一次舉快攻指定的人：別人碰過就不算了
        sfx(event.kind, event.quality, new THREE.Vector3(...event.p));
        if (typeof moveFxHit === 'function') moveFxHit(event.kind, event.quality ?? 1, new THREE.Vector3(...event.p), b.v, b);   /* 12-14 連線時別人、電腦碰球也有自己的特效 */
        if (typeof vbFxTrack === 'function' && Array.isArray(event.p)) vbFxTrack(b, event.kind, event.p[0], event.p[2], event.p[1]);   /* 別人／電腦碰球也記位置：關燈模式攔回去才亮禁止通行（自己碰的在 vbImpact 已經記了） */
        if (typeof vbTrailStart === 'function') vbTrailStart(b, event.quality ?? 1, event.kind);   /* 12-25 使用者「觀眾觀賽的時候球跟軌跡都沒有正常的畫」：以前連線只有自己碰的那一下有光帶，別人、電腦碰球沿用舊的那條（觀眾整場都沒有） */
      }
    }
  }
  function vmNoBallWatch(w, d, now) {
    w.curR = d.round; { const gap = now - (w.seenF ?? now); w.seenF = now; if (VM.netPaused && w.seenAt) w.seenAt += gap; }   // 暫停的時間不算進「早就過了該吹哨的時間」，不然一恢復就自己先吹
    if (d.phase !== 'serve' || d.server !== NET.me || d.ball || VM.netPaused || VM.subMe) { w.noBallAt = null; return; }
    vmMyServe(w, d.round, now); vmWhistleLost(w, now);
    if (walk.hold || walk.jserve || walk.serve || walk.tossChg || w.pending || balls.length) { w.noBallAt = null; return; }
    if (w.noBallAt == null) { w.noBallAt = now; return; }
    if (now - w.noBallAt < 1500) return;
    w.noBallAt = null;
    const info = { got: VM.srvGot === d.round ? 1 : 0, drop: VM.dropAt ? Math.round((now - VM.dropAt) / 100) / 10 : -1, rp: typeof RP !== 'undefined' && RP.on ? 1 : 0, hl: typeof RP !== 'undefined' && RP.hl ? 1 : 0, pz: walk.paused ? 1 : 0, emo: walk.emote?.k || '', sit: walk.sit ? 1 : 0, dv: walk.dive || walk.down > 0 ? 1 : 0, hid: typeof document !== 'undefined' && document.hidden ? 1 : 0, tc: typeof coarse === 'function' && coarse() ? 1 : 0, sk: skill.mode || '' };
    try { NET.tx?.publish('vm', { e: 'noBall', id: NET.me, round: d.round, info }); } catch (e) { /* 回報失敗不影響拿球 */ }
    globalThis.errReport?.note('game', '輪到自己發球卻沒有球（已自動補球）', { ...info, sc: VM.sc.join(':') });
    const heard = Number.isFinite(VM.whT) && VM.whT <= now;   // 已經聽到哨音：從現在開始顯示 8 秒；還沒吹哨就等哨音
    vmPrepServe(VM.srvSide ?? VM.sg);
    if (heard) { VM.whT = now; VM.srvDl = now + 8000; VM.cdN = null; }
  }
  function vmMyServe(w, r, now) { if (w.seenR !== r) { w.seenR = r; w.seenAt = now; w.srvNo = null; } }
  function vmWhistleLost(w, now) {
    if (!walk.hold || VM.phase !== 'serve' || Number.isFinite(VM.whT) || now - w.seenAt < (VM.sc[0] + VM.sc[1] ? 2500 : 10500) + 700) return;
    vmWhistle(); globalThis.errReport?.note('game', '發球沒聽到哨音（已自動補上）', { s: Math.round((now - w.seenAt) / 100) / 10, no: vmSrvNoText(w) });
  }
  function vmSrvNoText(w) { return Object.entries(w.srvNo || {}).map(([k, n]) => k + n).join(' '); }
  function vmSrvLate(why) {
    const w = VM.wire; if (!w || VM.host || w.seenR == null || w.seenR < (w.curR ?? 0) || !/發球超過 8 秒/.test(why || '')) return;
    globalThis.errReport?.note('game', '自己發球被判超過 8 秒', { no: vmSrvNoText(w), ball: walk.hold ? 1 : 0, wh: Number.isFinite(VM.whT) ? 1 : 0, pz: walk.paused ? 1 : 0, rp: typeof RP !== 'undefined' && RP.on ? 1 : 0, emo: walk.emote?.k || '', hid: typeof document !== 'undefined' && document.hidden ? 1 : 0, sc: VM.sc.join(':') });
  }
  function vmSrvLost(d) {
    if (walk.jserve?.hit) walk.jserve = null; if (walk.serve?.hit) walk.serve = null;   /* 已經打出去那一下的收尾動作不用等了 */
    if (d.phase === 'serve' && d.server === NET.me && !walk.hold && !walk.jserve && !walk.serve) { VM.grabOK = true; grabBall(); VM.grabOK = false; VM.srvDl = Math.max(VM.srvDl || 0, performance.now() + 4000); toast('發球沒傳到裁判，再發一次', 2200); }
    else toast('發球沒傳到裁判', 1800);
  }
  function vmWireRemoteStep(b, dt) {
    const w = VM.wire, now = vmWireNow(), prediction = w.pending && b.wirePrediction;
    const frame = b.wireFrame || w.latest;
    if (!prediction && !frame?.ball) return;
    const ball = prediction ? prediction.ball : frame.ball;
    const t0 = prediction ? prediction.at : frame.t0 ?? frame.at - (w.offset || 0), age = vmWireAge(now - t0);
    b.wirePath = { ball, t0, k: prediction ? 'p' + w.pending.request.id : vmWireKey(frame) };   /* k：這條球路是哪一下碰球打出來的（認碰網用，03-venue-net-sway.js） */
    const flight = vmWireFlight(ball, age);
    if (!ball.floor) b.wireDown = flight.down > 0 || (BALL_OPEN.sand && flight.p[1] <= BALL_R + 1e-5) ? b.wireDown ?? now - (flight.down || 0) * 1000 : null;   /* 自己畫面上球已經落地：從這一刻起不能再打（11-volley-control.js vbRecvStep） */
    if (b.wireDown && !prediction && now - b.wireDown > 30 && w.downK !== b.wirePath.k && VM.hostId === 'srv' && vmTeamOf(vmMe()) >= 0) {   /* 1/1 我這邊球落地了、我沒碰到 → 跟裁判說一聲。同一條連線照順序到，裁判收到這句時，我之前的碰球一定已經到了，不用再傻等 0.6 秒 */
      w.downK = b.wirePath.k; NET.tx?.publish('match-frame-ack', { session: w.session, frame: frame.frame, down: w.downK });
    }
    b.m.position.set(...flight.p); b.v.set(...flight.v); if (b.float && ball.f) b.float.t = ball.f[0] + age * VB.ts;   /* 飄球飄到哪一拍：落點圈要用 */
    if (b.wireVisualError) {   /* 1/1 拉回的速度每秒最多 WIRE_PULL 公尺：以前不管差多遠都用 0.08 秒拉回，差 3 公尺就比扣球還快，看起來就是球亂飛。攔網彈回照舊快快收（不然會從網子中間穿過） */
      const e = b.wireVisualError, l = e.length(), blk = now - (b.blkEase || 0) < 300, d = Math.min(dt, (b.wireDt = b.wireDt ? b.wireDt + (dt - b.wireDt) * 0.1 : dt)) /* 偶爾一格特別長：那一格照平常的長度收，不要一次拉一大段 */, k = Math.exp(-dt / (b.srvEase ? .13 : blk ? .035 : .08)); e.multiplyScalar(blk || l < 1e-4 ? k : Math.max(k, 1 - Math.max(WIRE_PULL, b.srvEase ? l / 0.4 : 0) * d / l));
    }
    if (BALL_OPEN.sand && !BALL_OPEN.wet) {   /* 沙灘：落地就陷進沙裡停在落點，不彈也不滾（伺服器那邊有沒有更新都一樣）；救球被收下時新的球路來了照常飛起來 */
      if (!ball.floor && b.v.y < -0.5) { b.fallV = -b.v.y; b.fallD = [b.v.x, b.v.z]; } else if (b.v.y > 0 && !ball.floor) b.fallV = 0;
      if (ball.floor) b.m.position.set(ball.floor[0], BALL_R, ball.floor[1]);
      if (ball.floor || b.m.position.y <= BALL_R + 1e-5) {
        ballSandLand(b, b.fallV || 6, b.fallV ? b.fallD : null); b.wirePath = null; b.floorHeld = null; b.floorEase = null;
        if (b.wireVisualError) { b.wireVisualError.y = Math.max(0, b.wireVisualError.y); if (b.wireVisualError.length() < 0.02) b.wireVisualError = null; }   /* 1/2 落點跟畫面上的球差很遠（網路慢，別人先碰到、球落在別的地方）：滑過去，以前直接丟掉差距＝球一格瞬移 */
        vmWireFloorFx(b, ball, prediction);
        if (ball.floor && !prediction) {
          const fk = ball.floor.join(',');
          if (b.fxFloorK !== fk) { b.fxFloorK = fk; vbFloorImpact(b, new THREE.Vector3(ball.floor[0], BALL_R, ball.floor[1]), b.fallV || 6); }
          if (VM.phase !== 'rally') { b.floorHit = ball.floor.slice(); b.floorReport = true; b.waitFloor = null; b.wireCatchup = 0; b.wireLocal = !b.wireVisualError; }   /* 判分了：交給本機（有人走過去可以再踢、再撿） */
        }
        return;
      }
    }
    vmWireFloorFx(b, ball, prediction);
    {   /* 旋轉：照主機給的轉速在本機轉（以前每次收到都把轉向拉回伺服器的值，扣球看起來不會轉） */
      const s0 = !ball.f && !ball.floor && ball.s, w = s0 ? Math.hypot(s0[0], s0[1], s0[2]) : 0;
      if (w > 0.01 && b.m.position.y > BALL_R + 0.03) { const r = w >= 28 ? clamp(Math.hypot(...flight.v) * 0.9, 10, 26) : Math.min(w, 26); b.m.rotateOnWorldAxis(SPIN_AX.set(s0[0] / w, s0[1] / w, s0[2] / w), Math.min(r * dt, BALL_SPIN_STEP)); }
    }
    { const h = typeof dvlHeld === 'function' && !prediction && !ball.floor ? dvlHeld(b) : null; if (h) (b.wireVisualError ||= new THREE.Vector3()).copy(h).sub(b.m.position); }
    /* 12-11 使用者：「看到已經落地了，下一秒球還繼續打」→ 裁判看到球落地後，附近有真人會先等 0.6 秒（他的救球可能還在路上，12-match vmJudge），
       以前加入者一收到落地就放落地波紋、球照彈起來，接著救球被裁判收下、球又飛起來。現在裁判還沒判分（還在 rally）時，球先停在落點、不放落地效果，
       判分了（或等超過 0.8 秒）才照常彈跳；救球被收下＝球從地板邊被撈起來 */
    if (ball.floor && !prediction && VM.phase === 'rally') {
      const fk = ball.floor.join(','), now2 = performance.now();
      if (b.floorHoldK !== fk) { b.floorHoldK = fk; b.floorHoldAt = now2; }
      if (now2 - b.floorHoldAt < 800) {
        /* 12-12 使用者：「球落地都會頓一下」（四個真人，伺服器裁判幾乎每球都等 0.6 秒）→ 不再把球釘在落點不動：
           照伺服器那顆球的彈跳往前走，但高度只畫 35%（落地後低低彈、滾），救球被收下時一樣是從地板附近撈起來；落地白圈、壓扁在落地當下就放 */
        const P = b.m.position; P.y = BALL_R + Math.max(0, P.y - BALL_R) * 0.35; b.v.set(0, 0, 0); b.acc = null; b.float = null;
        if (b.wireVisualError) b.wireVisualError.y = Math.max(b.wireVisualError.y, BALL_R - P.y);   /* 1/1 高度的差也慢慢收（以前直接歸零，貼在電腦手上等的球會一格掉到地上），只是不能畫到地板下面。12-26 球先到地板、等裁判說落地才往前：左右的差距慢慢收掉，不要一下跳過去（高度照低彈） */
        if (b.fxFloorK !== fk && typeof vbFloorImpact === 'function') { b.fxFloorK = fk; vbFloorImpact(b, new THREE.Vector3(ball.floor[0], BALL_R, ball.floor[1]), (BALL_OPEN.wet ? wetImpact(Math.abs(ball.v[1])) : Math.abs(ball.v[1]) / 0.62)); }
        b.floorHeld = vmWireShown(b, P.clone()); return;
      }
    }
    if (ball.floor && !prediction) {   /* 落地後：直接用房主回報的位置和速度（已經彈起來了），交給本機物理接著彈跳滾動，不再釘在落點 */
      b.m.position.set(ball.p[0], Math.max(BALL_R, ball.p[1]), ball.p[2]); b.v.set(...ball.v); b.acc = null; b.float = null;
      const fk = ball.floor.join(','); if (!b.wireLocal && (b.wireDown || (b.floorHeld && b.fxFloorK === fk))) b.floorLow = { v: b.v.y };   /* 1/1 等判分時畫的是低低彈：判完這一彈繼續畫低（vmWireShown），以前一判分就換回真的高度，球突然往上竄半公尺 */
        /* 主機會重送同一個落地：同一個落地只放一次落地效果（以前每收到一次就再閃一次） */
      if (!b.wireLocal && b.fxFloorK !== fk && typeof vbFloorImpact === 'function') { b.fxFloorK = fk; vbFloorImpact(b, ball.floor.length >= 2 ? new THREE.Vector3(ball.floor[0], BALL_R, ball.floor[1]) : b.m.position, (BALL_OPEN.wet ? wetImpact(Math.abs(b.v.y)) : Math.abs(b.v.y) / 0.62)); }   /* 落地效果放在真正的落點（ball.floor＝[x, z]）：收到時球已經彈起來往前跑了，以前用現在位置＝波紋偏掉（2026-12-11 使用者：波紋位置錯） */ b.floorHit = ball.floor.slice(); b.floorReport = true; b.waitFloor = null; b.wireLocal = true; b.wireCatchup = Math.min(age, .35); b.wirePath = null;
      if (!b.floorHeld && b.wireVisualError) { b.floorHeld = new THREE.Vector3(...flight.p).add(b.wireVisualError); b.floorHeld.x -= b.v.x * dt * VB.ts; b.floorHeld.z -= b.v.z * dt * VB.ts; }   /* 減掉這一格走的：vmWireLand 會再加（它當成上一格的位置） */   /* 12-26 落地和判分同時收到：一樣用滑的接上。1/1 差距是跟「走到現在」的球比的（flight），不是收到的那一刻（ball.p），不然球會往回跳一下 */
      b.wireVisualError = null;
    }
    if (!VM.netPaused && !prediction && !ball.floor && vmTeamOf(vmMe()) >= 0) vmWireBlock(b, ball, t0, now, dt);
  }
  function vmWireFloorFx(b, ball, prediction) {
    if (!ball.fl || prediction || typeof vbFloorImpact !== 'function') return;
    const k = ball.fl.join(','); if (b.fxFloorK === k) return;
    b.fxFloorK = k; vbFloorImpact(b, new THREE.Vector3(ball.fl[0], BALL_R, ball.fl[1]), Math.abs(ball.lv[1]));
  }
  function vmWireBlock(b, ball, t0, now, dt) {
    const A = walk.air && walk.air.block ? walk.air : null, k = b.wirePath && b.wirePath.k, L = b.blkPath, last = L && L.k === k ? L.t : t0, ct = A && vbCourt(); b.blkPath = { k, t: now };
    if (!A) { b.blkHands = null; return; }
    if (!ct || funPanK() > 1) return vbBlockTest(b, dt * VB.ts);   // 道具模式的平底鍋：照舊
    const H = b.blkHands && b.blkHands.A === A ? b.blkHands : (b.blkHands = { A, q: [] }), q = H.q; q.push([now, camera.position.y, walk.blkShift || 0]); if (q.length > 40) q.shift();
    const from = Math.max(last, t0, q[0][0] - 20, now - 250), sg = Math.sign(ct.lx) || 1, X = (t) => { const F = vmWireFlight(ball, vmWireAge(t - t0)); return toLocalOf(ct.c, F.p[0], F.p[2])[0] * sg - 0.12; };   // 0.12＝手離網多遠（vbBlockTest）
    if (from >= now || X(from) > 0 || X(now) < 0) return;
    let lo = from, hi = now; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (X(m) < 0) lo = m; else hi = m; }
    const i = q.findIndex((e) => e[0] >= hi), e1 = q[i < 0 ? q.length - 1 : i], e0 = i > 0 ? q[i - 1] : e1, f = e1[0] > e0[0] ? clamp((hi - e0[0]) / (e1[0] - e0[0]), 0, 1) : 1;
    const was = vmWireShown(b, b.m.position.clone()), P0 = b.m.position.clone(), V0 = b.v.clone(), cy = camera.position.y, sh = walk.blkShift, hit = VM.wire.pending, F = vmWireFlight(ball, vmWireAge(hi - t0));
    b.m.position.set(...F.p); b.v.set(...F.v); camera.position.y = e0[1] + (e1[1] - e0[1]) * f; walk.blkShift = e0[2] + (e1[2] - e0[2]) * f; VM.wire.back = now - hi;
    try { vbBlockTest(b, 0.02); } finally { VM.wire.back = 0; camera.position.y = cy; walk.blkShift = sh; }
    if (VM.wire.pending === hit) { b.m.position.copy(P0); b.v.copy(V0); return; }
    const at = vmWireAt(b, now), e = was.sub(at); b.blkEase = now; b.m.position.copy(at); b.wireVisualError = e.length() < WIRE_FAR ? e : null;   // 畫面上的球從現在的地方很快滑到攔下來的球路
  }
  function vmWireLand(b, dt) {
    const e = b.floorHeld.clone().sub(b.m.position); if (b.floorLow) e.y = b.floorHeld.y - BALL_R - vmWireLow(b.m.position.y - BALL_R); e.x += b.v.x * dt * VB.ts; e.z += b.v.z * dt * VB.ts; b.floorHeld = null;   /* floorHeld 是上一格的位置：加上這一格走的，不然球會頓一格 */
    if (e.length() < 4) b.floorEase = { e, t0: performance.now() };
  }
  function vmWireBallOut(b, now) {
    const d = vmWireBall(b); if (!b.floorHit || VM.phase !== 'rally' || !b.floorV) return d;
    return { ...d, dn: +Math.max(0, (now - b.floorT) / 1000).toFixed(3), lv: b.floorV.map((n) => +n.toFixed(3)) };
  }
  function vmRecvWho() {
    if (VM.phase !== 'rally') return; const T = VM.touch, t = [0, 1].find((t) => VM.poss[t]?.stage === 0 && (T.team !== t || T.blk)); return t == null ? null : VM.poss[t].passer;
  }
  function vmWireTick() {
    if (!VM.on || !VM.wire || !NET.on) return;
    const w = VM.wire, now = performance.now();
    if (!VM.host) {
      if (VM.hostId === 'srv' && !VM.srvDone && VM.phase !== 'over' && now - (w.rxAt || w.startAt || (w.startAt = now)) > 3000) { srvJudgeFailed('超過 3 秒沒收到伺服器的比賽資料'); return; }   /* 2026-11-20：打完以後伺服器本來就不再送，不能當成斷線（以前會在背景自動開一局） */
      const p = w.pending;
      if (p && now - p.since > (p.request.kind === 'serve' ? 3000 : 1000)) { if (globalThis.NETLAG) globalThis.NETLAG.abandon++; vmWireDropPred(w); }
      else if (p && now - p.sent > 200) { p.sent = now; NET.tx.publish('match-claim', p.request); }
      return;
    }
    const b = VM.ball && balls.includes(VM.ball) ? VM.ball : null;
    if (b) w.history.push({ at: now, seq: w.order.seq, p: b.m.position.toArray(), floor: !!b.floorHit });
    while (w.history.length && w.history[0].at < now - 1100) w.history.shift();   /* 要涵蓋審核時往回找的 0.9 秒 */
    if (!w.dirty && now - w.sent < (VM.phase === 'rally' ? (typeof netFast === 'function' && netFast() ? 66 : 100) : (typeof netFast === 'function' && netFast() ? 200 : 400))) return;
    w.sent = now; w.dirty = false;
    NET.tx.publish('match-frame', { session: w.session, frame: ++w.frame, round: w.order.round, seq: w.order.seq, at: now, time: VM.t, ai: vmStatePayload().ai, ball: b ? vmWireBallOut(b, now) : null, event: w.event, sc: VM.sc, phase: VM.phase, server: vmServer(), tc: VM.phase === 'rally' && VM.touch.team >= 0 && !VM.touch.serve ? [VM.touch.team, VM.touch.n, VM.touch.last, VM.touch.blk ? 1 : 0] : null, rp: vmRecvWho(), x: VM.ext ? [VM.ext.team, VM.ext.out] : undefined });
  }
  function vmJudgePenetration() {
    if (!VM.host || VM.phase !== 'rally') return;
    for (const team of [0, 1]) for (const id of VM.team[team]) {
      const ai = VM.ai.get(id), peer = NET.peers.get(id)?.last;
      const p = ai ? { x: ai.x, z: ai.z, y: ai.y } : id === vmMe() ? { x: vmL(walk.x, walk.z)[0], z: vmL(walk.x, walk.z)[1], y: walk.air?.y || 0 } : peer ? { x: vmL(peer.x, peer.z)[0], z: vmL(peer.x, peer.z)[1], y: peer.y || 0 } : null;
      // Approximate the sole as 20 cm: touching the centre line is still permitted.
      if (p && p.y < .08 && Math.abs(p.z) < 4.5 && p.x * vmSide(team) < -.2 && Math.abs(p.x) < 9) { vmPoint(1 - team, `越過中線犯規（${vmName(id)}的腳完全進入對方球場）`, undefined, id); return; }
    }
  }
  function vmWireDropPred(w) {
    const b = VM.ball, d = b && b.wireFrame, now = performance.now(), was = b && b.wirePrediction && d?.ball && b.wirePath ? vmWireAt(b, now) : null;
    w.pending = null; if (b) b.wirePrediction = null; if (!was || d.t0 == null) return;
    if (b.wireVisualError) was.add(b.wireVisualError); b.wirePath = { ball: d.ball, t0: d.t0, k: vmWireKey(d) };
    const at = vmWireAt(b, now), e = was.sub(at); b.m.position.copy(at); /* 1/2 位置也要換到新球路：差距是跟它比的，不換的話這一格差距算兩次，球閃到兩倍高 */ b.wireVisualError = e.length() < WIRE_FAR ? e : null;
  }
  function vmWireRefused(w) {
    const { request, seen } = w.pending; globalThis.vbKeyStat?.('r_' + request.kind, true); vmWireDropPred(w);
    setTimeout(() => {
      if (!VM.on || VM.wire !== w) return;
      const d = w.latest, who = d?.event?.actor;
      if (d?.round === request.round && w.eventSeen !== seen && who !== NET.me && vmTeamOf(who) === vmTeamOf(vmMe())) return;
      toast(`這一下${{ serve: '發球', bump: '接球', set: '舉球', spike: '扣球', hit: '擊球', tip: '吊球', block: '攔網' }[request.kind] || '擊球'}裁判沒算到（球照裁判那邊的走）`, 1600);
    }, 300);
  }
  function netOnMessage(t, d, from) {
    if (from === NET.me) return;
    if (typeof NETSTAT === 'object') NETSTAT.inN++;   /* 連線量測：每秒收到幾筆 */
    if (VM.on && VM.wire) {
      if (t === 'match-claim') { vmWireClaim(d, from); return; }
      if (t === 'match-frame') { vmWireReceive(d, from); return; }
      if (t === 'match-ack') {
        if (from === VM.hostId && d.session === VM.wire.session && d.to === NET.me && d.id === VM.wire.pending?.request.id && !d.accepted) vmWireRefused(VM.wire);   /* 以前被拒絕沒有任何提示，球會突然甩到別的方向 */
        return;
      }
      if (t === 'ball' && d.w !== 'kick') return;
    }
    if (t === 'hl-skip') { if (VM.on && VM.host) vmHlSkip(from); hlSkipSeen(from); return; }   /* 12-16 精華跳過（09-replay.js、12-match-2v2.js） */
    if (t === 'chat') { RoomChat.receive(d, from); return; }
    if (t === 'room-settings') { if (ROOM) ROOM.receive(d, from); return; }
    if (t === 'ranked-result') { if (from === 'srv' && d && d.list) import('./js/match-result.js').then(mr => mr.setRankedResult?.(d.list[NET.me], d)).catch(() => {});
      if (from === 'srv' && Array.isArray(d?.cup?.podium)) {   /* 12-20 使用者「打完全確定名次的是不是要有頒獎畫面」：決賽打完，房間裡的人（選手、觀眾）蓋一層頒獎畫面 */
        let mine; try { const sv = JSON.parse(sessionStorage.getItem('vb.ranked') || 'null'), pl = sv?.plan, k = pl?.picks?.indexOf(NET.me) ?? -1; if (pl?.cup && k >= 0) mine = pl.cup.teams?.[k < pl.count ? 0 : 1]; } catch (_) { /* 觀眾沒有自己的隊 */ }
        setTimeout(() => import('./js/cup-podium.js').then(m => m.showPodium(d.cup, mine)).catch(() => {}), 1200);
      } return; }   /* WEB-030 積分賽加減分 */
    if (t === 'like-ok') { if (from === 'srv' && d) import('./js/match-result.js').then(mr => mr.setLiked?.(d)).catch(() => {}); return; }   /* 12-16 誰幫誰點了讚 */
    if (t === 'team-again' || t === 'team-again-go') { if (from === 'srv' && d) import('./js/match-result.js').then(mr => t === 'team-again' ? mr.setAgainVotes?.(d.votes) : mr.againGo?.(d)).catch(() => {}); return; }   /* 12-09 積分賽打完：跟隊友繼續／離開隊伍 */
    if (t === 'match-reward') { if (from === 'srv') srvRewardGot(d); return; }   /* 12-05：伺服器替我記好的戰績 */
    if (t === 'srv-fail') { if (from === 'srv') srvJudgeFailed(d?.why || '伺服器裁判出錯'); return; }   /* B5：伺服器開賽失敗／比賽途中出錯 */
    if (t === 'srv-maint') { if (from === 'srv') { NET.srvFailed = true; const why = String(d?.why || '伺服器準備維修，暫時不開新的一場').slice(0, 120); netStatus(why, 'warn'); toast(why, 6000); if (ROOM?.isHost && ROOM.snapshot?.flow?.phase === 'playing') ROOM.end(); } return; }   /* 12-18 維修前打不完：伺服器不開這一場，退回等待（不改由房主電腦裁判，維修重開一樣會斷） */
    if (t === 'cup-go') { if (from === 'srv') cupGoMsg(d); return; }   // 12-21 盃賽主辦按了「不等了，直接開打」的回覆（07-z-cup-go.js）
    if (t === 'cup-in' || t === 'cup-bench' || t === 'cup-bl') { if (from === 'srv' && typeof cupSeatMsg === 'function') cupSeatMsg(t, d); return; }   /* 12-22 盃賽替補（07-z-cup-watch.js） */
    if (t === 'rk-over') { if (from === 'srv' && VM.on && !VM.srvDone && VM.phase !== 'over') netOnMessage('rk-cancel', { why: '這場已經打完了，帶你回大廳' }, 'srv'); return; }   // 12-26 盃賽斷線很久才連回來，那場已經打完收掉了
    if (t === 'rk-cancel') { if (from === 'srv') { NET.srvFailed = true; clearInterval(NET.rankedTimer); const why = String(d?.why || '這場取消（不計分）').slice(0, 80); if (NET.rkGone) return; NET.rkGone = 1; try { localStorage.setItem('vb.cup.over', String(NET.room || '')); } catch (_) { /* 存不了：大廳會再說一次 */ } netStatus(why, 'warn'); cwGone(why); setTimeout(() => { try { localStorage.setItem('po.lobby.page', 'home'); sessionStorage.removeItem('vb.ranked'); } catch (_) {} window.__leavingOk = true; VBExit(window.VBLobby?.home() || 'index.html#lobby'); }, 4000); } return; }   /* 12-26 打到一半被主辦判定：原因用畫面中間的大字（以前是一行小字，手機看不清楚）。12-18 再一起打一場：有一邊的人都沒進來，伺服器取消這場（server.mjs rk.rematch），回大廳 */
    if (t === 'room-match-sync') { if (ROOM?.isHost && VM.on && VM.host && VM.startData) { NET.tx.publish('vm', VM.startData); vmBroadcast(true); } return; }
    if (t === 'ping') { NET.tx.publish('pong', { to: from, t: d.t, hostTime: performance.now() }); return; }   // 量延遲
    if (t === 'pong') { if (d.to === NET.me) { const half = (performance.now() - d.t) / 2, o = NET.lat.get(from); NET.lat.set(from, o == null ? half : o * 0.7 + half * 0.3); if (VM.wire && !VM.host && from === VM.hostId && Number.isFinite(d.hostTime)) { vmWirePong(VM.wire, half * 2, d.hostTime + half - performance.now(), performance.now()); } } return; }
    if (t === 'st') {
      if (from === 'srv' && d.vm && VM.on && !VM.host && from === VM.hostId) {   /* B5：伺服器不是球員，只拿它的比賽狀態 */
        vmOnNet({ e: 'st', ...d.vm }, from);
        if (d.vm.phase === 'over' && ROOM?.isHost && ROOM.snapshot?.flow?.phase === 'playing') ROOM.end();   /* 伺服器打完，房主把房間流程收回等待 */
        return;
      }
      if (from === 'srv') return;   /* 伺服器不是球員：其他時候送來的狀態不要當成一個人（以前會多一個看不到的「伺服器裁判」，斷糧也被它灌高） */
      if (netSubbed(from)) return;
      const p2 = NET.peers.get(from) || netPeer(from, { n: d.n, c: d.c });
      // 位置與朝向依個別真人時間軸播放，動作保留最新狀態。
      if (!netPeerSnapshot(p2, d, performance.now())) return;
      if (d.vm && !VM.on && (!ROOM || from === ROOM.host || (from === 'srv' && ROOM.snapshot?.flow?.phase === 'playing')) && performance.now() - (NET.matchSyncAt || -Infinity) > 1000) {   /* 伺服器的比賽：房間在比賽中才跟上 */
        NET.matchSyncAt = performance.now();
        NET.tx.publish('room-match-sync', {});
      }
      if (d.vm && VM.on && !VM.host && from === VM.hostId) vmOnNet({ e: 'st', ...d.vm }, from);
      const dch = normalizeLook(d.ch);
      if ('tj' in d) p2.tj = d.tj || null;   // WEB-010 球隊球衣／J4 個人球衣：只有換衣服或每 4 秒才帶，沒帶就照舊（先存再換外觀，馬上穿上）
      p2.ch = dch; refreshPeerAppearance(p2);
      if ((d.tt || '') !== (p2.tt || '')) { p2.tt = String(d.tt || '').slice(0, 12); setTagText(p2.tag.element, peerTag(p2)); }   // WEB-010 稱號
      if (d.n && p2.n !== netNick(d.n)) { p2.n = netNick(d.n); setTagText(p2.tag.element, peerTag(p2)); renderMpList(); }
      p2.pose = d.p; p2.rk = d.rk || null; rkPeerAi(p2, d.ai); p2.sta = d.sta ?? null;
      p2.tossing = !!d.ts; if (p2.tossing) p2.tossAt = performance.now(); p2.hasBall = !!d.b;   /* 手上有球／正在拋（裁判拿到球才開始算 8 秒，vmServeClock） */ p2.bs = d.bs || 0; p2.rt = d.rt || 0;   /* 接球平台的角度 */ p2.qb = !!d.qb; p2.qw = d.qw === 'A' || d.qw === 'B' || d.qw === 'C' ? d.qw : '';   /* 舉球員選了哪一種快攻（A、B、C＝背後；電腦隊友要先跑過去）。qb＝只有 B 快，舊版台北只認得這個 */   // 攔網雙手往哪邊移
      peerTossSync(p2, d, from);
      if (d.b) { if (!p2.ball) { p2.ball = newBallMesh(); scene.add(p2.ball); } if (d.ts && !p2.ball.visible) p2.ball.position.set(...d.b); p2.ballT = d.b; p2.ball.visible = !(d.ts && VM.on && !VM.host && VM.phase === 'rally'); /* 已經發出去了、他的狀態晚到：不要又多一顆 */ }
      else if (p2.ball && !(p2.tossP && p2.tossP.end)) p2.ball.visible = false;   // 拋球剛結束：先留著，真的球出現才換（peerTossDraw）
      // 12-10 使用者「看隊友拋球沒看到完整從手上離開到發出去」：拋球的位置約 0.07 秒才收到一次，以前慢慢靠過去（拖在後面、飄）。
      //   收到兩個位置就照拋物線算出球速（不多傳東西），中間每一格照重力往前推（畫在 2142 行附近 peerTossPos）
      if (d.b && d.ts) { const now = performance.now(), q = new THREE.Vector3(...d.b), S = p2.tsS; let v = null;
        if (S && now - S.t < 300 && now - S.t > 15) { const h = (now - S.t) / 1000; v = q.clone().sub(S.p).divideScalar(h); v.y -= 4.9 * h; if (S.v) v.lerp(S.v.clone().setY(S.v.y - 9.8 * h), 0.4); }
        p2.tsS = { p: q, v, t: now }; } else p2.tsS = null;
    } else if (t === 'ball') {
      if (d.w === 'kick') { langziReceive(d, from); return; }
      if (d.w !== 'serve' && balls.some(q => q.langzi && q.kickSource?.room && q.kickSource.h === d.h && q.kickSource.by === d.by)) return;
      if (VM.on && vmTeamOf(from) < 0 && from !== VM.hostId) return;
      // 擊球序號：比我新的＝別人打到了；一樣的序號而且是現在負責的人＝一般位置更新；一樣的序號但不同人＝同時打到，代號大的算
      if (VM.on && d.w === 'throw') return;   // 比賽中有人把手上的球丟出來：不理，不會取代比賽球
      // 比賽中輪到的人發出去的那一下：不管序號一定收（序號剛好被別的事件超過時，主機會整個忽略發球＝球不見、不判分）
      const srvHit = VM.on && d.w === 'serve' && VM.phase === 'serve' && d.by === (VM.host ? vmServer() : VM.srvId);
      if (d.g && (d.h !== NET.hitN || d.by !== NET.hitBy || from !== d.by)) return;
      const newer = d.h > NET.hitN || srvHit, sameOwner = d.h === NET.hitN && d.by === NET.hitBy, tie = d.h === NET.hitN && d.by !== NET.hitBy && d.by > NET.hitBy;
      if (!newer && !sameOwner && !tie) { if (d.w && VM.on) console.warn('[連線] 忽略一下擊球', d.w, d.by, d.h, NET.hitN, NET.hitBy); return; }
      if (newer || tie) { NET.hitN = Math.max(NET.hitN, d.h); NET.hitBy = d.by; NET.ownBall = false; }
      if (VM.on && !VM.host && roomSpectator() && VM.watchFrames) {
        if ((newer || tie) && ['serve', 'hit', 'spike', 'tip', 'bump', 'set', 'block'].includes(d.w)) {
          sfx(d.w, d.q ?? 1, new THREE.Vector3(...d.p));
        }
        return;
      }
      let b = balls.find((q) => q.room);
      if (b && sameOwner && b.floorReport) return; /* 落地後舊校正不能覆蓋落點。 */
      const P = new THREE.Vector3(d.p[0], d.p[1], d.p[2]);
      if (!b) { const m = newBallMesh(); ballsGroup.add(m); b = { m, v: new THREE.Vector3(), rest: 0, room: true }; m.userData.ball = b; balls.push(b); b.m.position.copy(P); }
      if (VM.on && !VM.host) VM.ball = b;
      // 訊息裡的球是對方「送出那一刻」的位置；傳到我這裡已經過了一小段時間（約 0.1 秒），不能照舊位置把球拉回去（會閃）
      //   新的擊球：沿著新的路線往前補上延遲那一段，再在約 0.25 秒內平滑靠過去
      //   一般校正：在對方的路線上找離我這顆球最近的一點；差不到 35 cm 就不動，差多了才慢慢拉過去
      const V = new THREE.Vector3(d.v[0], d.v[1], d.v[2]), A = d.a ? new THREE.Vector3(d.a[0], d.a[1], d.a[2]) : new THREE.Vector3(), gy = -9.8 + A.y;
      const at = (tau) => [new THREE.Vector3(P.x + V.x * tau + 0.5 * A.x * tau * tau, Math.max(BALL_R, P.y + V.y * tau + 0.5 * gy * tau * tau), P.z + V.z * tau + 0.5 * A.z * tau * tau), new THREE.Vector3(V.x + A.x * tau, V.y + gy * tau, V.z + A.z * tau)];
      const cur = b.m.position; let tgt = null, vel = null;
      if (newer || tie) [tgt, vel] = at(netLat(from) * VB.ts);   // 照這個人實際的延遲往前補
      else { let best = 1e9; for (let tau = 0; tau <= 0.6 * VB.ts; tau += 0.01) { const [q, w] = at(tau), dd = q.distanceTo(cur); if (dd < best) { best = dd; tgt = q; vel = w; } } if (best < 0.35) tgt = null; }
      if (tgt) { b.err = tgt.clone().sub(cur); b.errTime = 0; b.v.copy(vel); }
      b.acc = d.a ? A.clone() : null; if (newer || tie || !b.float) b.float = d.f ? { t: d.f[0], w: d.f[1], ph: d.f[2], a: d.f[3] } : null; if (newer || tie) { b.floorHit = null; b.floorReport = null; b.floorEv = false; b.waitFloor = null; }
      b.rest = 0; b.spike = d.k ? { c: state.items.find((c) => c.id === d.k.c) || null, sg: d.k.sg } : null; if (b.spike && !b.spike.c) b.spike = null;
      if (newer) recHit({ x: P.x, y: P.y, z: P.z, v: b.v.length(), by: d.by, kind: d.w || 'hit' });
      if (newer || tie) { b.mine = false; if (d.w === 'set') vbMarkSet(b); }
      if ((newer || tie) && d.w) {
        b.lk = d.w;
        if (d.w !== 'set') { b.setT = null; if (VB.setSpot?.b === b) VB.setSpot = null; }
        if (['serve', 'hit', 'spike', 'tip', 'bump', 'set', 'block'].includes(d.w)) vbImpact(b, d.w, d.q ?? 1);
      }
      if (newer || tie) b.spinW = d.s ? new THREE.Vector3(d.s[0], d.s[1], d.s[2]) : null;
      if (d.n && sameOwner) { const [q2, w2] = at(0.05 * VB.ts); cur.copy(q2); b.v.copy(w2); b.err = null; b.floorHit = null; }   // 碰網：照負責的人那邊的結果直接對齊（不會在你這邊過網、他那邊掛網）
      if (d.g && sameOwner && Array.isArray(d.g) && d.g.length === 2 && d.g.every(Number.isFinite)) {
        const wf = b.waitFloor; b.floorHit = d.g.slice(); b.floorReport = true; b.floorT = performance.now(); b.waitFloor = null;
        if (BALL_OPEN.sand && !BALL_OPEN.wet) { const fv = wf ? wf.v : b.v, hit = Math.abs(fv.y) || 6; cur.set(d.g[0], BALL_R, d.g[1]); ballSandLand(b, hit, [fv.x, fv.z]); vbFloorImpact(b, cur, hit); } else { cur.set(d.g[0], BALL_R, d.g[1]); b.v.copy(V); } b.err = null; b.snap = null; b.acc = null; b.float = null;
      }
      if (newer) { b.jump0 = d.j || null; b.setFault = d.sf || null; b.hh = Number.isFinite(d.hh) ? d.hh : null; vmOnTouch(b, d.by, d.w); }
      for (const q of balls.filter((q2) => q2 !== b && q2.room)) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
    } else if (t === 'ball-sound') {
      if (from !== NET.hitBy || !['floor', 'wall', 'net', 'tape', 'antenna'].includes(d.kind)) return;
      if (!Array.isArray(d.p) || d.p.length !== 3 || !d.p.every(Number.isFinite) || !Number.isFinite(d.seq)) return;
      const peer = NET.peers.get(from); if (!peer || d.seq <= (peer.soundSeq || 0)) return;
      peer.soundSeq = d.seq;
      sfx(d.kind, clamp(Number(d.q) || 1, 0, 1.5), new THREE.Vector3(...d.p));
    } else if (t === 'emo') { if (d.e === 'hi5' || d.e === 'hi5go') emoHi5Net(d, from); else emoOnNet(d, from);
    } else if (t === 'spray') { sprayOnNet(d, from);
    } else if (t === 'vm') { vmOnNet(d, from);
    } else if (t === 'rk') { rkOnNet(d, from);
    } else if (t === 'grab') {
      if (VM.on) return;   // 比賽中不能拿球：別人拿球的訊息不理（不然比賽球會被收走）
      if (d.h < NET.hitN || (d.h === NET.hitN && d.by <= NET.hitBy)) return;
      NET.hitN = d.h; NET.hitBy = d.by; NET.ownBall = false;
      for (const q of balls.filter((q2) => q2.room)) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
    }
  }
  function netFloorHit(b) {
    if (!NET.on || !b.room || !NET.ownBall || b.floorReport) return;
    b.floorReport = true;
    if (VM.on && VM.wire) { VM.wire.dirty = true; return; }
    const m = netBallMsg(b); m.g = b.floorHit.slice();
    NET.tx.publish('ball', m); /* 每段球權第一次落地才送，不更動一般校正節奏。 */
  }
  function netBallHit(...a) { return S.netBallHit ? S.netBallHit(...a) : undefined; }
  function recHit(...a) { return S.recHit ? S.recHit(...a) : undefined; }
  function netBallMsg(b, kind) {
    const m = { h: NET.hitN, by: NET.me, p: b.m.position.toArray().map((v) => +v.toFixed(3)), v: b.v.toArray().map((v) => +v.toFixed(3)) };
    if (kind) m.w = kind;
    if (b.spike && b.spike.c) m.k = { c: b.spike.c.id, sg: b.spike.sg };
    if (b.acc) m.a = b.acc.toArray().map((q) => +q.toFixed(2));
    if (b.spinW) m.s = b.spinW.toArray().map((q) => +q.toFixed(1));
    if (b.setFault) m.sf = b.setFault;
    if (kind === 'spike' && Number.isFinite(b.hh)) m.hh = b.hh;   /* 扣球手的高度（排行榜打點） */
    if (b.float) m.f = [+b.float.t.toFixed(3), +b.float.w.toFixed(3), +b.float.ph.toFixed(3), +b.float.a.toFixed(2)];
    if ((kind === 'spike' || kind === 'tip' || kind === 'hit') && walk.air && walk.air.x0 != null) m.j = [+walk.air.x0.toFixed(2), +walk.air.z0.toFixed(2)];   // 起跳點：開局的人照這個判後排攻擊（不用猜你在哪起跳）
    return m;
  }
  function peerBlkReady(p2, x, z, y) {
    if (p2.pose || p2.keyPose || y > 0.02 || !VM.on || VM.phase !== 'rally' || !VM.ball || !balls.includes(VM.ball)) return false;
    const [lx] = vmL(x, z), b = VM.ball.m.position; return Math.abs(lx) < 1.3 && vmL(b.x, b.z)[0] * lx < 0;
  }
  function netPeerTick(p2, dt, now, k) {
    refreshPeerAppearance(p2);
    const Ls = p2.last; if (!Ls) return;
    const ox = p2.x, oz = p2.z;
    p2.keyPose = null;
    const [x, z, yaw, y] = netPeerPlayback(p2, dt, now);
    p2.vx = (x - ox) / Math.max(dt, 1e-3); p2.vz = (z - oz) / Math.max(dt, 1e-3);
    const sp = Math.hypot(p2.vx, p2.vz);
    p2.x = x; p2.z = z; p2.y = y; p2.yaw = yaw; p2.posAt = now;   // posAt：這一格的位置算好了（netPeerFail 用）
    sqFromMotion(p2, x, z, y, dt);   /* WEB-023：別的真人的腳步聲 */
    // 12-26 起跳的訊息到的時候他已經跳起來了（連線時間）：以前畫面上第一格就從地上變高快 50 公分 → 差的那段分 0.08～0.2 秒補完。只改畫面（seeY），判定用的 p2.y 不變
    if (p2.jump && p2.eaS !== p2.jpS) { p2.eaS = p2.jpS; const o = p2.seeY == null ? 0 : y - p2.seeY - Math.max(0, p2.jump.vy || 0) * dt; if (Math.abs(o) > 0.03) { p2.eaO = clamp(o, -1.5, 1.5); p2.eaT = p2.eaL = clamp(Math.abs(o) / 4, 0.08, 0.2); } }
    if (!p2.jump) p2.eaT = 0; else if (p2.eaT > 0) p2.eaT -= dt;
    const sy = p2.seeY = Math.max(0, p2.eaT > 0 ? y - p2.eaO * p2.eaT / p2.eaL : y);
    const av = p2.av; av.g.position.set(x, 0, z); av.g.rotation.y = yaw + Math.PI; av.body.position.y = sy;
    // 走路：速度越快腿擺越大；空中時兩腳收起
    av.phase += dt * Math.min(12, sp * 5.5);
    // 手臂：0 一般（跟著走路擺）、1 拿球、2 舉球（兩手高舉）、3 墊球（兩手併攏往前下）、4 攻擊（右手高舉）、5 跳
    if (p2.rk && p2.racketK !== p2.rk) { if (p2.racket) av.hands[0].remove(p2.racket); p2.racket = makeRacket(p2.rk); av.hands[0].add(p2.racket); p2.racketK = p2.rk; }
    else if (!p2.rk && p2.racket) { av.hands[0].remove(p2.racket); p2.racket = null; p2.racketK = null; }
    // 姿勢代碼換了就從頭做一次那個動作（扣球揮臂、舉球推出去…）
    if (p2.pose !== p2.poseC) { p2.poseC = p2.pose; p2.poseT = p2.dvR ? Math.min(0.2, p2.dvR.ph) : 0; } p2.poseT = (p2.poseT || 0) + dt;
    av.fall = p2.pose >= 10 && p2.pose <= 12 ? { a: 1, d: DIVE_D[p2.pose - 10], t: p2.poseT } : p2.pose === 24 ? { a: 1, d: 0, fish: 'slip', t: p2.poseT } : null;   // 撲救：整個人往撲的方向倒
    avDrive(av, p2.keyPose || (peerBlkReady(p2, x, z, y) ? AVP.blockReady : p2.pose === 9 ? avBlockPose(p2.bs) : p2.rt && [3, 18, 19, 21].includes(p2.pose) ? avRecvPose(avPoseOf(p2.pose, p2.poseT / 0.45), p2.rt) : avSetPose(p2.pose, p2.poseT / 0.45, p2.rt)), p2.keyPose ? 1 : Math.min(1, k * 1.3), p2.keyPose ? 0 : sp, y > 0.08);   /* 攔網偏移與關鍵影格姿勢 */
    av._held = p2.ball && p2.ballT && p2.pose === 1 && av.hands ? p2.ball : null; if (p2.ball) p2.ball.userData.held = !!av._held; if (p2.ball && p2.ballT) { const S = p2.tsS; if (av._held) avHeldBall(av, p2.ball.position); else if (peerTossDraw(p2, av, dt)) { /* 照拋物線畫好了 */ } else if (p2.tossing && S && S.v) { const h = Math.min(0.25, (performance.now() - S.t) / 1000); p2.ball.position.lerp(S.p.clone().addScaledVector(S.v, h).add(new THREE.Vector3(0, -4.9 * h * h, 0)), 0.6); } else p2.ball.position.lerp(new THREE.Vector3(...p2.ballT), k); }   // 別人拿著球：畫在他兩手中間
    if (p2.aiAv && p2.aiT) { const A = p2.aiAv, T = p2.aiT; A.g.position.lerp(new THREE.Vector3(T[0], 0, T[1]), k); A.g.rotation.y = T[2]; avDrive(A, avPoseOf(T[3], 0.5), k, 0); }
  }
  function netPeerFail(p2, now, e) {
    const L = p2.last; if (p2.posAt !== now && L && Number.isFinite(L.x) && Number.isFinite(L.z)) { p2.x = L.x; p2.z = L.z; p2.y = Number.isFinite(L.y) ? L.y : 0; }
    NET.softErr('peer', e);
  }
  function netTickFull(dt, now) {
    if (!NET.on) return;
    /* 比賽每 5 秒量一次延遲；剛開賽的加入者先密集量 4 次（每 0.5 秒）校正跟房主的時鐘。房主是伺服器（srv）時它不算玩家，也要量（B5） */
    const srvHost = VM.on && !VM.host && VM.hostId === 'srv', calibrating = VM.on && !VM.host && VM.wire && (VM.wire.offsetN || 0) < 4;
    if ((NET.peers.size || srvHost) && now - NET.pingT > (calibrating ? 500 : VM.on ? 5000 : 3000)) { NET.pingT = now; NET.tx.publish('ping', { t: performance.now() }); }   /* 量延遲要用真的現在；now 是螢幕換這一張的時間，會早幾毫秒 */
    // 我的狀態：移動中每秒 3 次、站著每 2 秒 1 次；帶上移動速度，別人用速度往前推算，畫面不用等下一筆
    const kv = 1 - Math.exp(-dt * 10); NET.vx = (NET.vx || 0) + (((walk.x - (NET.px ?? walk.x)) / Math.max(dt, 1e-3)) - (NET.vx || 0)) * kv; NET.vz = (NET.vz || 0) + (((walk.z - (NET.pz ?? walk.z)) / Math.max(dt, 1e-3)) - (NET.vz || 0)) * kv; NET.px = walk.x; NET.pz = walk.z;
    const toss = walk.jserve && !walk.jserve.hit ? walk.jserve.ball : walk.serve && !walk.serve.hit ? walk.serve.ball : null;   // 正在拋球發球
    let bp = null; if (walk.hold || toss) { const v = new THREE.Vector3(); (toss || walk.hold).getWorldPosition(v); bp = v.toArray().map((q) => +q.toFixed(2)); }
    const st = { tm: +(now / 1000).toFixed(3), sta: staGame() ? +STA.v.toFixed(2) : undefined, x: +walk.x.toFixed(2), z: +walk.z.toFixed(2), y: +(window.__rkOn ? RK.P[RK.my].jy || 0 : walkUpY()).toFixed(2), yaw: +((walk.bodyYaw ?? walk.yaw) + ((walk.dive || walk.down > 0) && walk.diveFish ? walk.diveDir || 0 : 0)).toFixed(3), /* 撲救倒地時送鎖住的身體方向；斜前方魚躍＝轉向撲的方向（別人那邊魚躍一律往正前） */ p: myPoseCode(), n: NET.name, tt: myTitle() || undefined, c: NET.color, ch: myChar() || 'none', b: bp, bs: walk.air && walk.air.block && walk.blkShift ? +walk.blkShift.toFixed(2) : undefined, rt: walk.recv && walk.recv.hold && walk.recvTilt ? +walk.recvTilt.toFixed(2) : walk.low > 0.03 && SET_CODE.has(myPoseCode()) ? +setLowK().toFixed(2) : undefined, rk: window.__rkOn ? RK.k : undefined, ai: window.__rkOn ? rkAiState() : undefined, vx: +NET.vx.toFixed(2), vz: +NET.vz.toFixed(2), jp: NET.jp || undefined, qb: walk.setAim?.qb || walk.setQ?.manual?.qb ? 1 : undefined, qw: walk.setAim?.qw || walk.setQ?.manual?.qw || undefined };
    // 2 對 2 的主機：比分、階段、AI 位置一起放在自己的狀態裡送（不另外送）；有事（得分、換發球、觸球數變了）馬上送
    if (VM.on && VM.host) { st.vm = vmStatePayload(); if (NET.vmPend) { Object.assign(st.vm, NET.vmPend); NET.vmPend = null; } }
    /* 12-16 省流量（使用者「更即時更順暢」）：有比賽畫格（match-frame）時，AI 位置畫格裡每 0.07～0.1 秒就有一份，狀態（st）又帶一份＝重複送
       （6 對 6 伺服器每人每秒 18.5 KB，一半是這個）→ 狀態裡的 AI 每 2 秒才帶完整一次（中途加入、補資料用），其他時候送空的（舊網頁照樣讀得懂） */
    if (st.vm && VM.wire && Array.isArray(st.vm.ai)) { if (now - (NET.aiFullAt || 0) > 2000) NET.aiFullAt = now; else st.vm.ai = []; }
    const L = NET.lastSent, poseChanged = !L || st.p !== L.p, moved = !L || JSON.stringify(st.ai) !== JSON.stringify(L.ai) || Math.hypot(st.x - L.x, st.z - L.z) > 0.05 || Math.hypot(st.vx - L.vx, st.vz - L.vz) > 0.4 || Math.abs(st.yaw - L.yaw) > 0.07 || Math.abs((st.rt || 0) - (L.rt || 0)) > 0.1 || Math.abs(st.y - L.y) > 0.05 || !!st.b !== !!L.b || (VM.on && VM.host);
    // 球衣：換了衣服、或每 4 秒才帶一次（新進來的人也拿得到），平常不帶，訊息比較小（12-07 起比賽中也帶：自己的球衣比賽也穿）
    { const wv = myWornForNet(now), wk = JSON.stringify(wv); if (wk !== NET.tjKey || now - (NET.tjAt || 0) > 4000) st.tj = wv; }
    /* 12-14 使用者「看別人發球，球有點瞬移」：拋球一開始就把出手點、初速、已經拋了幾秒送出去（只帶前 0.5 秒），對方照同一條拋物線自己畫，不用一筆一筆追位置 */
    { const js = walk.jserve; if (js && js.free && !js.hit && js.t < JS_REL + 0.1) st.tp = [js.from.x, js.from.y, js.from.z, js.v0.x, js.v0.y, js.v0.z, js.t, js.spin ? 1 : 0].map((q) => +q.toFixed(2)); }
    if (toss || (walk.tossChg && walk.hold)) st.ts = 1;   // 拋球中（12-09 起按住蓄力也算）：主機知道你正在發，不會在拋球途中判 8 秒（以前蓄力拖過時限，手上的球會突然被收走）
    const rally = VM.on && VM.phase === 'rally';
    const fast = netFast();
    const gap = fast ? (toss ? 66 : document.hidden ? 10000 : rally ? (moved ? 66 : 300) : moved ? 100 : 1000) : toss ? 80 : VM.on && VM.host ? (document.hidden ? 10000 : rally ? 150 : 400) * NETQ.slow :(document.hidden ? 10000 : rally ? (moved ? 150 : 600) : moved ? 330 : 2000) * NETQ.slow;
    if (NET.forceSt || (poseChanged && now - NET.lastSt > (fast ? 60 : 120)) || !!st.ts !== !!(L && L.ts) || !!st.qb !== !!(L && L.qb) || st.qw !== (L ? L.qw : undefined) || now - NET.lastSt > gap) {   /* 開始／結束發球：馬上送 */ NET.forceSt = false; NET.lastSt = now; NET.lastSent = st; NET.tx.publish('st', st); if ('tj' in st) { NET.tjKey = JSON.stringify(st.tj); NET.tjAt = now; } }
    // 我負責的球：擊球那一下已經送了（位置＋速度，大家各自算物理）；飛行中每秒校正 1 次就好
    const rb = !VM.wire && NET.ownBall && balls.find((q) => q.room);
    if (rb && rb.rest < 0.5 && now - NET.lastBall > (VM.on && VM.phase === 'rally' ? 400 : 1000) * NETQ.slow) { NET.lastBall = now; NET.tx.publish('ball', netBallMsg(rb)); }
    // 對方的人形：緩衝位置與朝向；起跳、動作維持現在時間。
    const k = 1 - Math.exp(-dt * 14);
    for (const p2 of NET.peers.values()) {   // 12-26 NET.softErr：只有伺服器主持比賽時才有（server/match/host.mjs）——一個人的畫面出錯只略過他、寫紀錄，不停整場；網頁沒有設，照樣丟出來
      if (!NET.softErr) { netPeerTick(p2, dt, now, k); continue; }
      try { netPeerTick(p2, dt, now, k); } catch (e) { netPeerFail(p2, now, e); }
    }
  }
    function netTick(dt, now) {
      if (!NET.on) return;
      const L = NET.lastSent, host = VM.on && VM.host && VM.wire;
      if (!host || !L || NET.forceSt || walk.hold || walk.serve || walk.jserve || walk.tossChg || walk.setAim || walk.setQ || document.hidden || !netFast() || L.p !== myPoseCode() || L.ts || L.qb || L.qw !== undefined || now - NET.lastSt > (VM.phase === 'rally' ? 66 : 100) || (NET.peers.size && now - NET.pingT > 5000)) {
        FAST_ST.skip = !!host && !(now - (NET.aiFullAt || 0) > 2000);   // 這次狀態不帶電腦位置（組了也會被清掉）
        try { netTickFull(dt, now); } finally { FAST_ST.skip = false; }
        return;
      }
      const kv = 1 - Math.exp(-dt * 10); NET.vx = (NET.vx || 0) + (((walk.x - (NET.px ?? walk.x)) / Math.max(dt, 1e-3)) - (NET.vx || 0)) * kv; NET.vz = (NET.vz || 0) + (((walk.z - (NET.pz ?? walk.z)) / Math.max(dt, 1e-3)) - (NET.vz || 0)) * kv; NET.px = walk.x; NET.pz = walk.z;
      NET.vmPend = null; if (now - (NET.aiFullAt || 0) > 2000) NET.aiFullAt = now;
      const k = 1 - Math.exp(-dt * 14);
      for (const p2 of NET.peers.values()) {
        if (!NET.softErr) { netPeerTick(p2, dt, now, k); continue; }
        try { netPeerTick(p2, dt, now, k); } catch (e) { netPeerFail(p2, now, e); }
      }
    }
  const AIS = { hold: 70, cu: 260, lead: 1.3, full: 0.55, up: 800, dip: 0.03 };
  function ailSetHold(b, kind, x, z) {
    if (!b || !b.m || !VM.on || RP.on || reduceMotion) return;
    HSTOP.list = HSTOP.list.filter((h) => h.b !== b || !h.soft);   // 球又被碰到：上一次的停頓馬上結束
    if (kind !== 'set' || HSTOP.ft > 40) return;   // 每秒不到 25 張就不停
    const [lx, lz] = vmL(x, z); let who = null, bd = 1.4;
    for (const id of [...VM.team[0], ...VM.team[1]]) { const q = id && vmPosNow(id); if (!q) continue; const d = Math.hypot(q.x - lx, q.z - lz); if (d < bd) { bd = d; who = id; } }
    if (who && VM.ai.has(who) && VM.ai.get(who).av) HSTOP.list.push({ b, p: b.m.position.clone(), t0: performance.now(), hold: AIS.hold, cu: AIS.cu, soft: true }), VM.ai.get(who).av._sh = HSTOP.list[HSTOP.list.length - 1];
  }
  function vmAwayLeft(...a) { return S.vmAwayLeft ? S.vmAwayLeft(...a) : undefined; }
  function vmAwayNote(...a) { return S.vmAwayNote ? S.vmAwayNote(...a) : undefined; }
  const BONK = { on: new Map(), cast: new Map(), R: 2.5, UP: 210, UP2: 370, DN: 100, STOP: 45, TAIL: 520, OUCH: 480, GAP: 0.7, RL: 1.2, CD: 3000, SEE: 4.5, W: 0.5 };
  const bonkAv = (id) => BONK.cast.get(id) || emoAvOf(id);
  function bonkEnd(by) {
    const K = BONK.on.get(by); if (!K) return; BONK.on.delete(by);
    const a = emoAvOf(by), v = bonkAv(K.t), ai = VM.ai.get(K.t); if (a) a._bonk = null; if (ai && K.hold) ai.hi5To = null; if (v && ![...BONK.on.values()].some((q) => q.t === K.t)) v._bonkd = null;
    if (by === vmMe() && EMO.bonk) { EMO.bonk = 0; EMO.mine = null; }
  }
  function bonkStep(...a) { return S.bonkStep ? S.bonkStep(...a) : undefined; }
  function chestHands(...a) { return S.chestHands ? S.chestHands(...a) : undefined; }
  function chestHit(...a) { return S.chestHit ? S.chestHit(...a) : undefined; }
  function chestTick(...a) { return S.chestTick ? S.chestTick(...a) : undefined; }
  function chestPair(H, ids) { const c = emoPos(H.by); if (!H.c || ids.length < 3 || !c) return ids; const d = (id) => { const p = emoPos(id); return p ? emoD(p, c) : 99; }; return [H.by, ids.filter((id) => id !== H.by).sort((x, y) => d(x) - d(y) || (x < y ? -1 : 1))[0]]; }
  function cupGoMsg(...a) { return S.cupGoMsg ? S.cupGoMsg(...a) : undefined; }
  const CUP_WATCH = typeof location !== 'undefined' && (() => { try { const q = new URLSearchParams(location.search); return q.get('watch') === '1' && q.get('ranked') === '1' && /^wch[A-Za-z0-9_-]{4,30}$/.test(q.get('me') || ''); } catch (e) { return false; } })();
  function cwGoneOff() { NET.goneUp = NET.goneN = 0; document.getElementById('cw-gone')?.remove(); document.body.classList.remove('cw-gone'); window.__leavingOk = false; }
  function cwGone(code, again) {
    if (document.getElementById('cw-gone')) return;
    window.__leavingOk = true; document.body.classList.add('cw-gone');   // 後面的「連線不穩」大字不用再跳
    const el = document.createElement('div'); el.id = 'cw-gone'; el.setAttribute('role', 'alertdialog');
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(10,16,28,.72);color:#FFF4DF;font:900 22px system-ui,sans-serif;text-align:center';
    el.innerHTML = `<p style="margin:0;padding:0 24px">${typeof code === 'string' ? '' : code === 4029 ? '觀眾席坐滿了' : code === 4004 ? '這場比賽結束了' : '這場比賽已經結束'}</p><button type="button" style="min-height:46px;padding:0 28px;border:2px solid #101723;border-radius:8px;background:#FFB81C;color:#101723;font:900 17px system-ui,sans-serif;cursor:pointer">回大廳</button>`;
    if (typeof code === 'string') { const p = el.querySelector('p'); p.textContent = code; p.style.fontSize = 'clamp(30px, 4.4vw, 60px)'; try { document.exitPointerLock?.(); } catch (e) { /* 沒鎖 */ } }   // 裡面有隊名：當文字放
    el.querySelector('button').addEventListener('click', () => { try { sessionStorage.removeItem('vb.ranked'); } catch (e) { /* 不能存 */ } VBExit(window.VBLobby?.home() || 'index.html#lobby'); });
    if (again) { const b = el.querySelector('button'), n = b.cloneNode(); n.textContent = '再試一次'; n.onclick = again; b.before(n); }
    for (const t of ['pointerdown', 'mousedown', 'keydown', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation());
    document.body.append(el); el.querySelector('button').focus();
  }
  function cupSeatMsg(...a) { return S.cupSeatMsg ? S.cupSeatMsg(...a) : undefined; }
  function dvlHeld(b) {
    const H = b.dvHold; if (!H) return null; if (VM.host || performance.now() - H.t > H.ms || (b.wirePath && b.wirePath.k !== H.k) || VM.phase !== 'rally') { b.dvHold = null; return null; } return H.p;
  }
  const IT = { slip: new Map(), aiLast: new Map(), have: [], touch: 0, setKey: null, hold: null, shield: 0, pan: 0, wetT: 0, seq: 0, f: -1, t: 0, sig: '', el: null,
    last: new Map(), ai: new Map(), fly: new Map(), bananas: new Map(), shields: new Map(), pans: new Map(), vis: new Map(), fx: [] };
  function funPanK() { return FUN.mode === 'items' && IT.pan > performance.now() ? 3.2 : 1; }
  const FUN = { mode: 'none', save: null, light: null, at: new THREE.Vector3(0, 2, 0) };
  const RIPPLE = { set: new Set(), last: [], geo: new THREE.PlaneGeometry(2, 2), col: new THREE.Color('#C8FF2E'), gain: 34 };
  let NOENTRY_TEX = null;
  function funNoEntryTex() {
    if (NOENTRY_TEX) return NOENTRY_TEX;
    const N = 26, C = 10, src = document.createElement('canvas'); src.width = src.height = N; const s = src.getContext('2d');
    s.fillStyle = '#FF2B2B'; s.beginPath(); s.arc(N / 2, N / 2, N / 2 - 0.6, 0, Math.PI * 2); s.fill();
    s.fillStyle = '#FFFFFF'; s.fillRect(4, 10.5, N - 8, 5);
    const px = s.getImageData(0, 0, N, N).data, c = document.createElement('canvas'); c.width = c.height = N * C; const x = c.getContext('2d');
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4; if (px[k + 3] < 90) continue;
      x.fillStyle = `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.38, 0, Math.PI * 2); x.fill();
    }
    NOENTRY_TEX = new THREE.CanvasTexture(c); NOENTRY_TEX.colorSpace = THREE.SRGBColorSpace; return NOENTRY_TEX;
  }
  function funNoEntry(p, dx, dz) {
    if (FUN.mode !== 'dark') return;
    const life = 2000, D = 2.2, n = Math.hypot(dx, dz) || 1, back = 1.25;   // 往攔網這邊退 1.25 m：整個圖案在攔網的人腳下這半場，不壓到網子另一邊
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: funNoEntryTex() }, a: { value: 0 }, rev: { value: 0 }, g: { value: RIPPLE.gain * 0.42 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float a, rev, g; varying vec2 vUv; void main(){ if (length(vUv - 0.5) * 2.0 > rev) discard; vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * t.a * a * g, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...FLOOR_PO,
    });
    const m = new THREE.Mesh(RIPPLE.geo, mat); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(dx, dz), 0); m.scale.set(D / 2, D / 2, 1);
    m.position.set(p.x + dx / n * back, 0.018, p.z + dz / n * back); m.renderOrder = 3; scene.add(m); RIPPLE.set.add(m); if (window.wakeRender) window.wakeRender(life + 100);
    const t0 = performance.now();
    (function anim() {
      const t = performance.now() - t0, e = t / life;
      if (e >= 1 || !m.parent) { if (m.parent) m.parent.remove(m); mat.dispose(); RIPPLE.set.delete(m); return; }
      const blink = t > 220 && t < 560 && Math.floor((t - 220) / 85) % 2 === 0 ? 0.25 : 1;   // 亮完閃兩下
      mat.uniforms.rev.value = Math.min(1.01, t / 200); mat.uniforms.a.value = blink * (e > 0.72 ? 1 - (e - 0.72) / 0.28 : 1); requestAnimationFrame(anim);
    })();
  }
  function funTouchFx(b, kind, prev, cur, y) {
    if (FUN.mode !== 'dark') return;
    if (kind === 'set') funSetPath(b); else funSetPathEnd();
    if ((kind === 'bump' || kind === 'overhead') && prev && SHIELD.atk.has(prev.k)) funShield(cur, prev);
    if (kind === 'spike') funHammer(b, cur.x, cur.z);
  }
  const SETP = { mesh: null, cur: null, w: 0.5 };
  function funSetPath(b) { SETP.cur = { b, wait: 2, pts: null, t0: 0, k: 0, end: 0 }; }
  function funSetPathEnd(now) {
    const S = SETP.cur; if (!S) return;
    if (now === true || !S.pts) { SETP.cur = null; if (SETP.mesh) SETP.mesh.visible = false; return; }   // 關掉模式／還沒畫出來：直接收
    if (!S.end) S.end = performance.now();
  }
  const SHIELD = { set: new Set(), atk: new Set(['spike', 'hit', 'tip', 'block']), tex: {}, geo: null, pend: [] };
  const ICON_FS = 'uniform sampler2D map; uniform float e; uniform vec3 col; varying vec2 vUv;' +
    'void main(){ float a = texture2D(map, vUv).a, flash = max(0.0, 1.0 - e * 6.0);' +
    ' gl_FragColor = vec4(col * a * (pow(1.0 - e, 1.5) + flash * 1.3), 1.0); }';
  function funLedTex(W, H, draw) {   // 小畫布畫形狀 → 每一格放一顆 LED 點
    const C = 8, s = document.createElement('canvas'); s.width = W; s.height = H; const a = s.getContext('2d'); a.fillStyle = '#fff'; a.strokeStyle = '#fff'; draw(a);
    const px = a.getImageData(0, 0, W, H).data, c = document.createElement('canvas'); c.width = W * C; c.height = H * C; const x = c.getContext('2d'); x.fillStyle = '#fff';
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (px[(j * W + i) * 4 + 3] < 110) continue; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.36, 0, Math.PI * 2); x.fill(); }
    return new THREE.CanvasTexture(c);
  }
  function funIconTex(k) {
    if (SHIELD.tex[k]) return SHIELD.tex[k];
    const shield = (a, i) => { a.beginPath(); a.moveTo(1 + i, 1 + i); a.lineTo(21 - i, 1 + i); a.lineTo(21 - i, 11); a.quadraticCurveTo(21 - i, 20 - i * 0.4, 11, 25.5 - i * 1.1); a.quadraticCurveTo(1 + i, 20 - i * 0.4, 1 + i, 11); a.closePath(); a.fill(); };
    return (SHIELD.tex[k] = k === 'shield' ? funLedTex(22, 27, (a) => {   // 盾牌：外框＋中間實心，十字分成四格（頭在上＝朝攻過來的那邊）
      shield(a, 0); a.globalCompositeOperation = 'destination-out'; shield(a, 2.2); a.globalCompositeOperation = 'source-over'; shield(a, 3.6);
      a.globalCompositeOperation = 'destination-out'; a.fillRect(10, 3, 2, 22); a.fillRect(3, 10, 16, 2);
    }) : funLedTex(22, 34, (a) => {   // 槌子：上面槌頭、下面握把（頭在上＝扣出去的方向）
      a.fillRect(1, 2, 20, 8); a.fillRect(2, 1, 18, 10); a.fillRect(9, 10, 4, 23); a.fillRect(7.5, 28, 7, 5);
      a.globalCompositeOperation = 'destination-out'; a.fillRect(4, 4, 14, 1.2);   // 槌頭上一條反光縫
    }));
  }
  function funFloorIcon(k, x, z, hx, hz, w, l, col, gain, life, slam) {
    const L = Math.hypot(hx, hz); if (L < 1e-3) return;
    if (!SHIELD.geo) { SHIELD.geo = new THREE.PlaneGeometry(1, 1); SHIELD.geo.rotateX(-Math.PI / 2); }   // 平放：貼圖上方＝局部 -z
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: funIconTex(k) }, e: { value: 0 }, col: { value: new THREE.Color(col).multiplyScalar(gain) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: ICON_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...FLOOR_PO,
    });
    const m = new THREE.Mesh(SHIELD.geo, mat); m.rotation.y = Math.atan2(-hx / L, -hz / L); m.position.set(x, 0.022, z); m.scale.set(w, 1, l); m.renderOrder = 2;
    scene.add(m); SHIELD.set.add(m); if (window.wakeRender) window.wakeRender(life + 100);
    const t0 = performance.now();
    (function anim() {
      const e = (performance.now() - t0) / life;
      if (e >= 1 || !m.parent) { if (m.parent) m.parent.remove(m); mat.dispose(); SHIELD.set.delete(m); return; }
      const s = slam ? 1 + 0.45 * Math.max(0, 1 - (e * life) / 100) : 0.8 + 0.2 * Math.min(1, (e * life) / 120);   // 槌子：大→砸下去；盾牌：小→撐開
      mat.uniforms.e.value = e; m.scale.set(w * s, 1, l * s); requestAnimationFrame(anim);
    })();
  }
  function funShield(cur, prev) {
    let dx = prev.x - cur.x, dz = prev.z - cur.z; const L = Math.hypot(dx, dz); if (L < 0.3) return; dx /= L; dz /= L;   // (dx, dz)＝朝攻過來的那邊
    funFloorIcon('shield', cur.x + dx * 0.7, cur.z + dz * 0.7, dx, dz, 1.5, 1.8, '#4FB4FF', 16, 1100, false);
  }
  function funHammer(b, x, z) { SHIELD.pend.push({ b, x, z, wait: 2 }); }
  function moveFxHit(...a) { return S.moveFxHit ? S.moveFxHit(...a) : undefined; }
  const SPRAY = { list: new Map(), tex: new Map(), geo: null, last: 0, rx: new Map(), ray: new THREE.Raycaster(),
    LIFE: 15000, FADE: 1500, CD: 8000, RANGE: 9, MAX: 14, FLOOR: 1.1, WALL: 0.9 };
  const _spV = new THREE.Vector3(), _spN = new THREE.Vector3();
  function sprayTex(id) {
    let t = SPRAY.tex.get(id);
    if (!t) { t = new THREE.CanvasTexture(drawSpray(id, 256)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; SPRAY.tex.set(id, t); }
    return t;
  }
  function sprayPlace(owner, id, p, n, yaw) {
    sprayRemove(owner);
    if (SPRAY.list.size >= SPRAY.MAX) { let old = null; for (const s of SPRAY.list.values()) if (!old || s.t0 < old.t0) old = s; if (old) sprayRemove(old.owner); }
    if (!SPRAY.geo) SPRAY.geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: sprayTex(id), transparent: true, roughness: 0.92, metalness: 0, depthWrite: false, ...FLOOR_PO });   // 跟其他地上的圈圈一樣往前推（以前 -4，比別的少）
    mat.color.setScalar(0.72);   // 球館燈很亮：原色會被泛光吃掉變白，壓暗一點才像漆
    const m = new THREE.Mesh(SPRAY.geo, mat), floor = n.y > 0.9;
    m.renderOrder = -1; m.userData.noInk = true; m.raycast = () => {};   /* 12-07：比半透明的網子、玻璃先畫，網子才會蓋在噴漆上面（以前 3＝後畫，噴漆把網子蓋掉） */
    if (floor && mapSoft()) m.geometry = sprayDrape(p.x, p.z, yaw + Math.PI);
    else if (floor) {
      m.scale.setScalar(SPRAY.FLOOR);
      m.rotation.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ');   // 平放；上方朝噴的人前面
      m.position.set(p.x, 0.012, p.z);
    } else {
      m.scale.setScalar(SPRAY.WALL);
      _spN.copy(n); _spN.y = 0; _spN.normalize();
      m.quaternion.setFromUnitVectors(_spV.set(0, 0, 1), _spN);
      m.position.copy(p).addScaledVector(_spN, 0.02);
    }
    scene.add(m);
    SPRAY.list.set(owner, { owner, m, t0: performance.now() });
    sprayHiss(m.position);
  }
  function sprayDrape(x, z, yaw) {
    const N = 14, g = new THREE.PlaneGeometry(SPRAY.FLOOR, SPRAY.FLOOR, N, N), P = g.attributes.position, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = -P.getY(i), wx = x + a * c + b * s, wz = z - a * s + b * c; P.setXYZ(i, wx, mapMeshY(wx, wz) + 0.012, wz); }
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
  function sprayHiss(at) {
    try {
      if (!SFX.on) return;
      if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const ac = SFX.ctx, bus = sfxBus(ac), t = ac.currentTime, vol = clamp(1.2 - at.distanceTo(camera.position) / 20, 0.08, 1);
      const src = ac.createBufferSource(); src.buffer = bus.noise;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.9;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * vol, t + 0.04); g.gain.setValueAtTime(0.22 * vol, t + 0.32); g.gain.linearRampToValueAtTime(0, t + 0.5);
      src.connect(bp).connect(g).connect(bus.master); src.start(t); src.stop(t + 0.55);
    } catch (_) { /* 不支援就安靜 */ }
  }
  function sprayRemove(owner) { const s = SPRAY.list.get(owner); if (!s) return; scene.remove(s.m); s.m.material.dispose(); if (s.m.geometry !== SPRAY.geo) s.m.geometry.dispose(); SPRAY.list.delete(owner); }
  function sprayOnNet(d, from) {
    if (!from || !d || !SPRAYS[d.k]) return;
    const ok = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    if (!ok(d.p, 3) || !ok(d.n, 3) || !Number.isFinite(d.y)) return;
    if (Math.abs(d.p[0]) > 80 || Math.abs(d.p[2]) > 80 || d.p[1] < -1 || d.p[1] > 6) return;
    const now = performance.now(); if (now - (SPRAY.rx.get(from) || -1e9) < SPRAY.CD * 0.6) return;   // 別人洗版：太快的不理
    SPRAY.rx.set(from, now);
    const n = new THREE.Vector3(...d.n); if (n.lengthSq() < 0.5) return; n.normalize();
    sprayPlace(from, d.k, new THREE.Vector3(...d.p), n, d.y);
  }
  const RP = { on: false, t: 0, playing: true, speed: 1, view: 'cam', A: null, g: null, actors: new Map(), ballsM: new Map(), trails: new Map(), marks: [], hud: null, hudT: 0, recorder: null, chunks: [] };
  function walkUpY() { return RP.on ? 0 : Math.max(0, camera.position.y - EYE); }
  function rpDispose(root) {
    if (!root) return;
    const own = new Set(), tex = new Set(), seen = new Set(), texOf = (m, f) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) f(v); } };
    const mats = (o, f) => { const m = o.material; if (Array.isArray(m)) m.forEach(f); else if (m) f(m); };
    root.traverse((o) => { if (o.skeleton) own.add(o.skeleton); if (o.geometry) own.add(o.geometry); mats(o, (m) => { if (!own.has(m)) { own.add(m); texOf(m, (x) => tex.add(x)); } }); });
    scene.traverse((o) => { own.delete(o.skeleton); own.delete(o.geometry); mats(o, (m) => { if (seen.has(m)) return; seen.add(m); own.delete(m); if (tex.size) texOf(m, (x) => tex.delete(x)); }); });
    for (const x of tex) x.dispose(); for (const x of own) x.dispose();
  }
  function fxDrop(g) { if (g.parent) g.parent.remove(g); rpDispose(g); }
  const HL = { snd: [], buf: [], old: [], oldP: [], oldAt: 0, el: 0, ids: new Map(), nid: 0, last: 0, mine: [], wasOn: false, pendT: 0, btn: null, tag: null, tr: null, css: false, after: null, pt: null };
  function hlTouch(id, k, spd) {
    if (!VM.on || RP.on || !id) return;
    const sub = id === vmMe() && !!VM.subMe;   // 27-01-02 電腦替我打的：不算我的
    const L = HL.touch || (HL.touch = []); L.push({ t: performance.now() / 1000, id, k, team: vmTeamOf(id), spd: +spd || 0, sub });
    if (L.length > 60) L.splice(0, L.length - 60);
    if (!sub && typeof shareNote === 'function') shareNote(id, k, spd);   /* 12-16 分享成績圖：自己碰球的那一瞬間（09-z-share.js） */
  }
  function hlReset(...a) { return S.hlReset ? S.hlReset(...a) : undefined; }
  function hlOnPoint(...a) { return S.hlOnPoint ? S.hlOnPoint(...a) : undefined; }
  function hlSkipSeen(...a) { return S.hlSkipSeen ? S.hlSkipSeen(...a) : undefined; }
  function hlPanelBtn(...a) { return S.hlPanelBtn ? S.hlPanelBtn(...a) : undefined; }
  const zoneDoors = [], mainDoors = [];
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  const locked = () => document.pointerLockElement === renderer.domElement;
  function unlockMouse(...a) { return S.unlockMouse ? S.unlockMouse(...a) : undefined; }
  function shareNote(...a) { return S.shareNote ? S.shareNote(...a) : undefined; }
  const RK = { on: false, opt: { lv: 2, to: 11, assist: null, hint: true }, ask: null, peerAsk: null, P: {}, acc: 0 };
  const rkGauss = () => (gameRandom() + gameRandom() + gameRandom() - 1.5) * 1.15;
  function makeRacket(...a) { return S.makeRacket ? S.makeRacket(...a) : undefined; }
  function rkOnNet(...a) { return S.rkOnNet ? S.rkOnNet(...a) : undefined; }
  const STA = { v: 1, lock: false, useT: 0, warnT: 0, g: 1, last: 1, n: 0 };
  const JUMP_G = 8.4;
  const STA_DEF = { sprint: 21, jump: 15.5, jserve: 15.5, block: 11.5, spike: 8, hit: 4, serve: 4, tip: 2.6, set: 2.6, bump: 2, dive: 39, spec: 30, regMove: 6, regStill: 10, regDead: 12 };
  const STA_OLD = { sprint: 21, jump: 15.5, jserve: 15.5, block: 11.5, spike: 8, hit: 4, serve: 4, tip: 2.6, set: 2.6, bump: 2, dive: 39, spec: 30, regMove: 5, regStill: 8, regDead: 10 };
  let STA_CFG = staCfgLoad();
  function staCfgLoad() {
    const c = { ...STA_DEF };
    try {
      const v3 = localStorage.getItem('vb.stacfg3'), o = JSON.parse(v3 || localStorage.getItem('vb.stacfg2') || '{}');
      for (const k of Object.keys(STA_DEF)) if (Number.isFinite(o[k]) && (v3 || o[k] !== STA_OLD[k])) c[k] = o[k];
    } catch (e) { /* 存檔壞掉就用預設 */ }
    return c;
  }
  const STA_SPEC = { S: ['set', 'tip'], OH: ['spike', 'jump', 'bump', 'dive'], OPP: ['spike', 'jump', 'block'], MB: ['block', 'jump', 'spike'] };
  function staCfg() { return VM.on && !VM.host && VM.stacfg ? VM.stacfg : STA_CFG; }
  function staCost(kind, id) { if (kind === 'overhead') kind = 'bump'; const c = staCfg(), r = VM.on && VM.six && VM.role ? VM.role[id] : null, base = (+c[kind] || 0) / 100 * (VM.on ? 0.7 : 1); return r && (STA_SPEC[r] || []).includes(kind) ? base * (1 - clamp(+c.spec || 0, 0, 90) / 100) : base; }
  function staGame() { return !!(vmIsPractice() || window.__rkOn || VM.on || VB.npc); }
  function staFree() { return (vmIsPractice() || !!VS_AI) && !(window.VBTutorial?.active && !(typeof TUT_COACH === 'object' && TUT_COACH.drill)); }
  const staKind = (v) => v < 0.3 ? 'low' : v <= 0.5 ? 'mid' : '';
  function staTick(dt) {
      if (!(staGame() && !RP.on && !staFree())) { STA.v = 1; STA.lock = false; return; }
      if (performance.now() - STA.useT > 800) {
        const live = window.__rkOn ? RK.phase === 'rally' : VM.on ? VM.phase === 'rally' : true, still = Math.hypot(...(walk.vel || [0, 0])) < 0.5;
        const c = staCfg(), recovery = live ? (still ? c.regStill : c.regMove) : c.regDead;
        STA.v = Math.min(1, STA.v + recovery / 100 * dt * (vmIsPractice() ? 5 : 1));
      }
      if (STA.lock && STA.v >= 0.25) STA.lock = false;
    }
  const VB = { assist: true, assistM: 5, rcv: null, target: null, setSpot: null, npc: null, ringLand: null, ringSet: null, ts: 0.7 };
  function vbCourt() { const ct = courtAt(walk.x, walk.z, true); return ct && !ct.c.use ? ct : null; }
  function vbPredict(p, v, y, ball = null) {
    if (ball && ball.next) return ball.next(y);   // 教學：教練拋起來還沒扣，已經知道會扣到哪（13-match-6v6.js）
    if (ball && (ball.acc || ball.float)) return vbPredictFx(p, v, y, ball);
    const a = -4.9, b = v.y, c = p.y - y, d = b * b - 4 * a * c; if (d < 0) return null;
    const t = (-b - Math.sqrt(d)) / (2 * a); return t > 0 ? { t: t / VB.ts, x: p.x + v.x * t, z: p.z + v.z * t } : null;
  }
  function vbFloatStep(S, b, h) {
    const A = b.acc || { x: 0, y: 0, z: 0 }, F = b.float, T = (S.T += h), w = F.w, ph = F.ph, hv = Math.hypot(S.vx, S.vz) || 1;
    const side = Math.sin(T * w + ph) + 0.7 * Math.sin(T * w * 2.37 + ph * 3.1) + 0.45 * Math.sin(T * w * 0.61 + ph * 5.3), up = 0.5 * Math.sin(T * w * 1.3 + ph) + 0.4 * Math.sin(T * w * 3.1 + ph * 2.2);
    const ax = A.x + S.vz / hv * side * F.a, az = A.z - S.vx / hv * side * F.a, ay = A.y - 9.8 + up * F.a * 0.15;
    S.x += S.vx * h + 0.5 * ax * h * h; S.y += S.vy * h + 0.5 * ay * h * h; S.z += S.vz * h + 0.5 * az * h * h; S.vx += ax * h; S.vy += ay * h; S.vz += az * h;
  }
  function vbPredictFx(p, v, y, b) {
    if (!b.float) { const A = b.acc, a = 0.5 * (A.y - 9.8), d = v.y * v.y - 4 * a * (p.y - y); if (d < 0 || a >= 0) return null; const t = (-v.y - Math.sqrt(d)) / (2 * a); return t > 0 ? { t: t / VB.ts, x: p.x + v.x * t + 0.5 * A.x * t * t, z: p.z + v.z * t + 0.5 * A.z * t * t } : null; }
    /* 1/2 連線剛收到新的一筆：球的位置已經往前推了，飄到哪一拍還停在送出那一刻，這一張算出來的落點就差 10～20 公分，圈和自動帶你跑的目標都會抖一下 → 先補到同一刻 */
    const L = b.wirePath, w = L && L.ball && L.ball.f && b.float.t === L.ball.f[0] && VM.wire; if (w && w.rxAt) b.float.t += vmWireAge(w.rxAt - L.t0) * VB.ts;
    const S = { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, T: b.float.t }, h = 1 / 120;
    for (let i = 0; i < 480; i++) {
      const x0 = S.x, y0 = S.y, z0 = S.z; vbFloatStep(S, b, h); if (S.y > y || S.y >= y0) continue;
      if (y0 < y) return null; const k = (y0 - y) / (y0 - S.y); return { t: (i + k) * h / VB.ts, x: x0 + (S.x - x0) * k, z: z0 + (S.z - z0) * k };
    }
    return null;
  }
  function vbMine(b) { b.mine = true; b.mineT = performance.now(); walk.contactUntil = b.mineT + 900; walk.turn = null; }
  const SPIN_AX = new THREE.Vector3();
  function vbLaunch(b, cp, v, kind, q = 1, localReturn = false, touchBy = null) {
    const from = b.m.position.clone(); b.acc = null; b.float = null;   // 被碰到：上旋、飄的效果就沒了
    if (from.distanceTo(cp) > 0.06) cp = from.clone().add(cp.clone().sub(from).setLength(0.06));   // 2026-11-23 使用者：球不要被拉過去——碰到球時球最多只挪 6 cm（以前 20 cm）
    for (const c of vbNetCourts()) { const [a0, z0] = toLocalOf(c, from.x, from.z), [a1] = toLocalOf(c, cp.x, cp.z); if (Math.sign(a0) !== Math.sign(a1) && Math.abs(z0) < 5.3) cp = from.clone(); }
    b.thirdReturn = !!(localReturn && vmThird() && (kind === 'bump' || kind === 'set') && vbCourt());
    if (b.thirdReturn) v = vbThirdOverVel(cp, vbCourt(), q);
    if (typeof vmSimMate === 'function' && typeof VM !== 'undefined' && VM.on && VM.phase === 'rally' && (kind === 'bump' || kind === 'set')) {   /* 測試只抽出這個函式時沒有 vmSimMate */   // 隊友同時碰到（vmSimMate）：接噴；碰球的人＝自己，或（房主／伺服器跑的 AI）離球最近的人
      let by = touchBy || (localReturn || !VM.host ? vmMe() : null);   // 加入別人的比賽：這台打出去的只有自己
      if (!by) { const [lx, lz] = vmL(cp.x, cp.z); let bd = 1.6; for (const id of [...VM.team[0], ...VM.team[1]]) { if (!VM.ai.has(id) && id !== vmMe()) continue; const q2 = vmPos(id);   /* 這台電腦會打出去的：自己（Q／E 手動舉球沒標 localReturn）、房主跑的 AI */ const d = q2 ? Math.hypot(q2.x - lx, q2.z - lz) : 9; if (d < bd) { bd = d; by = id; } } }
      const tcx = VM.host ? (VM.touch && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc, third = b.thirdReturn || (by && tcx && tcx[0] === vmTeamOf(by) && tcx[1] >= 2);   /* 2026-12-17 使用者「第三顆只要有碰到一定可以撈回場上對面」：第三下兩人同時碰也不噴 */
      if (by && !third && vmSimMate(by, kind, cp)) { v = vbShankVel(v); q = Math.min(q, 0.2); b.thirdReturn = false; }
    }
    /* 12-27 使用者「第三下只要碰到 只能用v吧 除非有時間用q」：第三下用接（V）或舉（Q），過不去的球路改成過得去的；扣、吊、攔不保證，撲救、背舉照舊。thirdOver＝出手的動作自己標的 */
    if (b.thirdOver) { b.thirdOver = false; if (typeof vbThirdSafe === 'function') v = vbThirdSafe(cp, v); }
    b.m.position.copy(cp); b.v.copy(v); b.rest = 0; b.serve = false; b.err = null; b.lk = kind; b.lkNpc = false;
    if (kind !== 'set') { b.setFault = null; b.setTo = null; }
    b.spinW = vbSpinFor(b, v, kind, q);
    if (NET.on) netBallHit(b, kind, q);   // 別人收到的是「碰到的位置＋出去的速度」
    b.snap = null;
    vbImpact(b, kind, q); if (typeof touchEvent === 'function') touchEvent(b.m, kind);   // A1（測試只抽出這個函式時沒有 touchEvent）：告訴動畫這一下是誰、什麼動作（下一格鎖定）
  }
  function vbSpinFor(b, v, kind, q) {
    const h = Math.hypot(v.x, v.z) || 1, top = new THREE.Vector3(v.z / h, 0, -v.x / h);   // 水平、跟飛行方向垂直的轉軸：正轉＝上旋
    const rnd = () => new THREE.Vector3(rkGauss(), rkGauss() * 0.5, rkGauss()).normalize();
    if (kind === 'spike') return top.multiplyScalar(40 + 30 * q);   /* 扣球：強上旋，每秒約 6～11 圈（比賽同步後不再自動滾動，轉速要夠才看得出來） */
    if (kind === 'set') { const r = b.setFault === 'double' ? 16 + gameRandom() * 6 : q >= 0.85 ? 0 : (0.85 - q) * 22; return r ? top.multiplyScalar(0.5).add(rnd()).normalize().multiplyScalar(r) : null; }
    if (kind === 'tip') return top.multiplyScalar(-3);
    return top.multiplyScalar(12 + 6 * (1 - q)).add(rnd().multiplyScalar(4 + 6 * (1 - q)));   /* 接球、墊球：每秒約 2～3 圈，接得越差越亂 */
  }
  function vbNetRoll(k) { if (!NET.on) return gameRandom(); const x = Math.sin(NET.hitN * 12.9898 + k * 78.233 + (NET.hitBy || '').length * 3.7) * 43758.5453; return x - Math.floor(x); }
  function vbFxTrack(b, kind, x, z, y) {
    if (typeof ailSetHold === 'function') ailSetHold(b, kind, x, z);   /* 12-25 電腦舉球：球在手上停一下（07-z-ai-look.js） */
    b.fxPrev = b.fxCur; b.fxCur = { k: kind, x, z };
    if (typeof funTouchFx === 'function') funTouchFx(b, kind, b.fxPrev, b.fxCur, y);   /* 關燈模式：舉球路線點陣、防守護盾（07-z-fun-mode.js） */
    if (kind === 'block' && b.fxPrev && typeof funNoEntry === 'function') { const ix = b.fxCur.x - b.fxPrev.x, iz = b.fxCur.z - b.fxPrev.z; if (ix * b.v.x + iz * b.v.z < 0) funNoEntry(b.fxCur, ix, iz); }
  }
  function vbImpact(...a) { return S.vbImpact ? S.vbImpact(...a) : undefined; }
  const HSTOP = { lv: 0, list: [], saved: null, ft: 0, lastT: 0, el: null };
  function vbHitStop(...a) { return S.vbHitStop ? S.vbHitStop(...a) : undefined; }
  const TRAIL = { list: [], max: 160, step: 0.12, tex: null, halo: null, haloR: BALL_R * BALL_VIS * 1.45, hold: 1000 /* 落地後軌跡停多久（毫秒） */ };
  function vbXrayDrop(obj) { const g = obj && obj.userData.xray; if (g) { g.material.dispose(); obj.userData.xray = null; } }
  function vbTrailStart(...a) { return S.vbTrailStart ? S.vbTrailStart(...a) : undefined; }
  function vbTrailDrop(T) {
    for (const m of [T.glow, T.core]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); vbXrayDrop(m); }
    scene.remove(T.halo); T.halo.material.dispose(); vbXrayDrop(T.halo);
    const i = TRAIL.list.indexOf(T); if (i >= 0) TRAIL.list.splice(i, 1);
  }
  function vbTrailClear() { while (TRAIL.list.length) vbTrailDrop(TRAIL.list[0]); }
  function vbFloorImpact(...a) { return S.vbFloorImpact ? S.vbFloorImpact(...a) : undefined; }
  function vbBurst(...a) { return S.vbBurst ? S.vbBurst(...a) : undefined; }
  function vbWarmTake(...a) { return S.vbWarmTake ? S.vbWarmTake(...a) : undefined; }
  function vbWarmSeats(...a) { return S.vbWarmSeats ? S.vbWarmSeats(...a) : undefined; }
  const SFX = { on: true, ctx: null, floorT: 0, bus: null, noise: null };
  function sfxIR(ac, rt) {
    const sr = ac.sampleRate, len = Math.floor(sr * rt), b = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let y = 0;
      for (let i = 0; i < len; i++) { const t = i / sr, a = 0.85 - 0.72 * Math.min(1, t / rt); y += a * ((fxRandom() * 2 - 1) - y); d[i] = y * Math.pow(10, (-3 * t) / rt) * (t < 0.012 ? t / 0.012 : 1); }
      for (const [ms, g] of [[11, 0.5], [19, 0.35], [27, 0.3], [38, 0.22], [52, 0.18]]) { const k = Math.floor((ms + ch * 3) * sr / 1000); if (k < len) d[k] += g * (ch ? -1 : 1); }
    }
    return b;
  }
  function sfxOutGain() { const p = VBSettings.values; return p.mute ? 0 : .9 * p.volume / 100 * (Number.isFinite(p.sfx) ? p.sfx : 100) / 100; }
  function sfxBus(ac) {
    if (SFX.bus && SFX.bus.ac === ac) return SFX.bus;
    const master = ac.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 4; master.attack.value = 0.002; master.release.value = 0.15;
    const out = ac.createGain(); out.gain.value = sfxOutGain();
    // 防爆音（2026-12-14 扣球加重後會超過上限）：小聲的照原樣，只把最尖的地方磨圓。波形表涵蓋 ±4 倍，所以先除以 4；mix 接到喇叭，精華下載也從這裡錄
    const pre = ac.createGain(), mix = ac.createWaveShaper(), curve = new Float32Array(8193), knee = 0.667, top = 1.067; pre.gain.value = 0.25;
    for (let i = 0; i < curve.length; i++) { const v = (i / 4096 - 1) * 4, a = Math.abs(v); curve[i] = a <= knee ? v : Math.sign(v) * (knee + (top - knee) * Math.tanh((a - knee) / (top - knee))); }
    mix.curve = curve; master.connect(pre).connect(mix).connect(out).connect(ac.destination);
    const conv = ac.createConvolver(); conv.buffer = sfxIR(ac, 2.1); const wet = ac.createGain(); wet.gain.value = 0.42; conv.connect(wet).connect(master);
    const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = fxRandom() * 2 - 1;
    return (SFX.bus = { ac, master, mix, conv, noise, out });
  }
  function netBallSound(...a) { return S.netBallSound ? S.netBallSound(...a) : undefined; }
  function sfx(...a) { return S.sfx ? S.sfx(...a) : undefined; }
  const ROLE_SUPER = { OH: { lo: 0.78, hi: 0.86, pw: 1.3, sta: 1.9 }, OPP: { lo: 0.78, hi: 0.86, pw: 1.15, sta: 1.7 } };
  function vbSpikeCamOffset(a, off) {
    const base = walk.pitch - (a.camOff || 0);
    walk.pitch = clamp(base + off, -1.2, 1.1);
    a.camOff = walk.pitch - base;   /* 記錄實際套用量，碰到視角上限也不殘留偏移 */
  }
  function vbClearAir() {
    if (walk.air) vbSpikeCamOffset(walk.air, 0);
    walk.air = null;
  }
  function vbShotVel(p, tx, tz, spd) {
    const V = (T) => new THREE.Vector3((tx - p.x) / T, (BALL_R - p.y) / T + 4.9 * T, (tz - p.z) / T);
    let a = 0.12, b = 4; for (let i = 0; i < 40; i++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (V(m1).length() < V(m2).length()) b = m2; else a = m1; }
    const Tmin = (a + b) / 2; if (V(Tmin).length() >= spd) return V(Tmin);
    let lo = 0.08, hi = Tmin; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (V(m).length() > spd) lo = m; else hi = m; }
    return V(hi);
  }
  const SPK_KMH = { lo: 60, span: 79, max: 139 };
  function vbPop(...a) { return S.vbPop ? S.vbPop(...a) : undefined; }
  const VB_BLOCK_WORD = { stuff: 'Monster Block', out: 'Touch Out', through: '打穿' };
  const RECV_CROUCH = { stand: 1.45, crouch: 0.3, crouchMag: 0.5, crouchDy: -0.5, crouchDT: 0.15 };
  function vbHardDefl(vin, q, absorb, vzIn, skill = 1, crouch = null) {
    const ex = clamp((vin - 13) / 14, 0, 1), cm = crouch === true ? RECV_CROUCH.crouch : crouch === false ? RECV_CROUCH.stand : 1;
    if (!ex || gameRandom() > ex * (0.35 + 0.65 * (1 - q)) * (absorb ? 0.65 : 1) * skill * cm) return null;
    const m = (0.6 + 1.4 * ex) * (0.6 + gameRandom() * 0.8) * (crouch === true ? RECV_CROUCH.crouchMag : 1), r = gameRandom();
    if (crouch === true) return r < 0.6 ? { kind: 'side', dx: rkGauss() * 0.3, dz: (Math.sign(vzIn) || (gameRandom() < 0.5 ? -1 : 1)) * m, dy: 0, dT: 0 } : { kind: 'high', dx: m * 0.5, dz: rkGauss() * 0.4, dy: 0.6, dT: 0.2 };   // 蹲著接：偏一點也留在自己場上
    if (r < 0.5) return { kind: 'long', dx: -m * 1.1, dz: rkGauss() * 0.5, dy: -0.3, dT: -0.15 };
    if (r < 0.8) return { kind: 'side', dx: rkGauss() * 0.5, dz: (Math.sign(vzIn) || (gameRandom() < 0.5 ? -1 : 1)) * m * 1.3, dy: 0, dT: 0 };
    return { kind: 'high', dx: m * 0.7, dz: rkGauss() * 0.6, dy: 1.2 + gameRandom() * 0.8, dT: 0.35 };
  }
  function vmThird() { if (!VM.on || VM.phase !== 'rally') return false; const tc = VM.host ? (VM.touch && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc; return !!tc && tc[0] === vmTeamOf(vmMe()) && tc[1] >= 2; }
  const OVER_TOP = 4.8;
  function vbNetArc(lx, y0, dep, clear, Tmin) {
    const x = Math.max(0.03, lx), low = Math.min(clear, NETS[state.net].h + BALL_R + 0.25), end = x < dep ? Math.min(dep, Math.max(0.8, x)) : Math.max(dep, Math.min(8, x)); let d, T;   // 網子兩邊差不多遠時最低：貼網往近處落，從很後面救就往深處落
    for (let k = 0; k <= 20; k++) {
      d = dep + (end - dep) * k / 20; const f = x / (x + d), y = clear + (low - clear) * k / 20;
      T = Math.max(Tmin, Math.sqrt(Math.max(0, y - y0 - (BALL_R - y0) * f) / (4.9 * f * (1 - f))));
      if (y0 + Math.max(0, (BALL_R - y0) / T + 4.9 * T) ** 2 / 19.6 <= OVER_TOP) break;
    }
    return { dep: d, T };
  }
  function vbThirdOverVel(cp, ct, q) {
    const sg = vmSide(vmTeamOf(vmMe())), [lx] = toLocalOf(ct.c, cp.x, cp.z), poor = q < 0.32;
    const { dep, T } = vbNetArc(Math.abs(lx), cp.y, clamp(6.5 + rkGauss() * (1 - q), 4, 8.4), NETS[state.net].h + BALL_R + 0.6, 1.55);
    const z = clamp((gameRandom() - 0.5) * 5 + rkGauss() * (1 - q) * (poor ? 3 : 1), -4.1, 4.1);   /* 2026-12-17 使用者「第三顆只要有碰到一定可以撈回場上對面」：沒接好也落在對面場內（以前沒接好可能出邊線） */
    const [tx, tz] = toWorldOf(ct.c, -sg * dep, z);
    return new THREE.Vector3((tx - cp.x) / T, (BALL_R - cp.y) / T + 4.9 * T, (tz - cp.z) / T);
  }
  function vbThirdCross(p, v, sg) {
    const [x0, z0] = vmL(p.x, p.z), [x1, z1] = vmL(p.x + v.x, p.z + v.z), lx = x0 * sg, vx = (x1 - x0) * sg, vz = z1 - z0;
    const T = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 19.6 * (p.y - BALL_R)))) / 9.8, dep = -(lx + vx * T), z = z0 + vz * T, H = BALL_OPEN.on ? 200 : state.building.H;
    let ok = dep > 0.2 && dep <= 11.5 && Math.abs(z) <= 7 && p.y + Math.max(0, v.y) ** 2 / 19.6 < H - BALL_R;
    if (ok && lx > 0) { const t = lx / -vx; ok = p.y + v.y * t - 4.9 * t * t > NETS[state.net].h + BALL_R + 0.05 && Math.abs(z0 + vz * t) < 4.5 - BALL_R - 0.05; }
    return { ok, lx, lz: z0, vx, dep, z, H };
  }
  function vbThirdSafe(p, v) {
    if (!vmThird() || !VM.c || VM.ext) return v;
    const sg = vmSide(vmTeamOf(vmMe())), C = vbThirdCross(p, v, sg); if (C.ok) return v;
    const aimed = C.vx < -0.3 && C.dep > 0, lx = Math.max(0.03, C.lx);
    const dep = aimed ? clamp(C.dep, 4, 8.2) : 5 + gameRandom() * 3, z = aimed ? clamp(C.z, -4, 4) : (gameRandom() - 0.5) * 5;
    let best = null;
    for (const up of [0.6, 0.2]) for (const d0 of [dep, 6.5, 5, 3.5, 2.5, 1.5, 1]) {   // 離網太近、在標誌桿外側時要換近一點的落點才過得去
      const { dep: d, T } = vbNetArc(lx, p.y, d0, NETS[state.net].h + BALL_R + up, 1.55), f = lx / (lx + d), tz = clamp(C.lz + (clamp(C.lz + (z - C.lz) * f, -4.2, 4.2) - C.lz) / f, -4, 4), side = Math.abs(C.lz + (tz - C.lz) * f), [wx, wz] = vmW(-sg * d, tz);
      const vy = (BALL_R - p.y) / T + 4.9 * T;
      const bad = Math.max(0, side - 4.3) * 10 + Math.max(0, p.y + Math.max(0, vy) ** 2 / 19.6 - (C.H - BALL_R - 0.1));
      if (!best || bad < best.bad - 1e-6) best = { bad, v: new THREE.Vector3((wx - p.x) / T, vy, (wz - p.z) / T) };
      if (bad <= 0) return best.v;
    }
    return best.v;
  }
  function setMenuClose(...a) { return S.setMenuClose ? S.setMenuClose(...a) : undefined; }
  function vbManualSetCancel(...a) { return S.vbManualSetCancel ? S.vbManualSetCancel(...a) : undefined; }
  function vbManualSetNeed(d, h, angle) {
    const c = Math.cos(angle), k = d * Math.tan(angle) - h;
    if (d < 0.3 || k <= 0.02) return null;
    const speed = Math.sqrt((4.9 * d * d) / (c * c * k)), T = d / (speed * c);
    return { speed, T, rising: speed * Math.sin(angle) - 9.8 * T > 0 };
  }
  function vbSpot(ct, n, fromLx, fromLz, v = null) {
    const sg = Math.sign(ct.lx) || 1, sp = n === 2 && v === 'high3' ? { lx: sg * 1.0, lz: 0, y: 2.95 } : n === 2 ? { lx: sg * 0.7, lz: 0, y: 3.05 } : n === 1 ? { lx: sg * 1.0, lz: sg * 3.3, y: 2.95 } : n === 4 ? { lx: sg * 3.6, lz: 0, y: 3.0 } : n === 5 ? { lx: sg * 3.6, lz: -sg * 3.0, y: 3.0 } : n === 7 ? { lx: sg * 3.6, lz: sg * 3.0, y: 3.0 } : { lx: sg * 1.0, lz: -sg * 3.3, y: 2.95 };   // 7＝後排 5 號位（左邊後排，按 6）   // 5＝老3：右邊後排攻擊
    if(v === 'line3')sp.lx=sg*3;
    const d = Math.hypot(sp.lx - fromLx, sp.lz - fromLz);
    sp.T = n === 2 && v !== 'high3' ? clamp(0.22 + d * 0.05, 0.24, 0.4) : v === 'flat' ? clamp(0.58 + d * 0.05, 0.7, 0.95) : clamp(0.75 + d * 0.09, 0.95, 1.3);   // 快攻又低又快；平球（長攻、背）又平又快；高球最高點約 4～4.5 m
    sp.T *= sp.T < 0.45 ? 1.25 : sp.T < 0.98 ? 1.2 : sp.T < 1.4 ? 1.22 : 1.05;   // 舉球弧線拉高（跟 engine/ai.js 的 setArcT 同一組數字）：落點、高度不變，只拉長飛行時間
    return sp;
  }
  function vbSendSet(b, tx, tz, ty, T, n, who, cp, q = 0.9) {
    const p = cp || b.m.position.clone();
    b.spike = null;
    VB.setSpot = { x: tx, z: tz, until: performance.now() + (T / VB.ts) * 1000 + 1500, b }; b.setT = performance.now();
    b.thirdOver = true; vbLaunch(b, p, new THREE.Vector3((tx - p.x) / T, (ty - p.y) / T + 4.9 * T, (tz - p.z) / T), 'set', q, true);
    recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'set' });
    toast(b.thirdReturn ? '第三下：自動送回對面' : `${who}${['', '舉到 4 號位', '快攻（中間）', '舉到 2 號位', '舉到後排中間', '老3（右邊後排）', '3 號位高球', '後排 5 號位（左邊後排）'][n] || ''}：跑到黃圈、起跳、按左鍵`, 1800);
  }
  function vbMarkSet(b) {
    /* 1/2 第一下用上手接，連線送來的也叫「舉」（自己這台有分，只有第二下才標）：不是要扣的，不標攻擊點，照一般傳球畫落點圈。只清自己隊的：對面第一下就舉快攻要留著，不然「接」會提早亮（vbSentNow）。
       我碰的：第一下是別人＝我這是第二下、裁判還沒回，照標；第一下是我＝裁判回覆了（看是誰碰的，不看過了多久：網路快的 10 毫秒就回） */
    const T = VM.on && !VM.host && b.wireRemote && VM.tc; if (T && T[1] === 1 && T[0] === vmTeamOf(vmMe()) && !(b.mine && T[2] !== vmMe())) { b.setT = null; VB.setSpot = null; return; }
    b.setT = performance.now(); const pr = vbPredict(b.m.position, b.v, 2.9);
    if (VM.on && vbSentOver(b, pr)) { b.sentT = b.setT; VB.setSpot = null; return; }   // 送過網的球不是舉給人扣的：不標攻擊點，當成要接的球
    if (VM.on && pr) { const s = vmSide(vmTeamOf(vmMe())), [x, z] = vmL(pr.x, pr.z), f = vbPredict(b.m.position, b.v, BALL_R); if (x * s < 0 && vbSetSide(b) === s && f && vmL(f.x, f.z)[0] * s > -2.5) [pr.x, pr.z] = vmW(s * 0.3, z); }   // 自己隊舉得貼網、飄過網一點（落在對面 2.5 公尺內，不是送過去的）還能扣：攻擊點放在網子這一邊，圈、提示、手機「扣」才會有
    if (pr) VB.setSpot = { x: pr.x, z: pr.z, until: performance.now() + pr.t * 1000 + 1500, b }; else if (VM.on) VB.setSpot = null;   // 太平、到不了扣球高度：上一次舉球的攻擊點也不能留著
  }
  function vbSetSide(b) {
    /* 這顆是哪一邊舉的 */
    const e = !VM.host && b.wireRemote && b.wireFrame ? b.wireFrame.event : null, t = vmTeamOf(b.mine ? vmMe() : e && e.kind === 'set' ? e.actor : null), p = b.m.position; return t >= 0 ? vmSide(t) : Math.sign(vmL(p.x, p.z)[0]) || 1;
  }
  function vbSentOver(b, pr) {
    const p = b.m.position, s = vbSetSide(b), over = (q) => (q ? -s * vmL(q.x, q.z)[0] : -9);   // 過網幾公尺
    return s === vmSide(vmTeamOf(vmMe())) ? over(pr) > 1.2 : over(pr) > 0 || over(vbPredict(p, b.v, BALL_R)) > 1.5;
  }
  const BLK_HW = 0.55, BLK_UP = 0.1;
  function vbBlockTest(b, h) {
    const BLOCK_HALF = funPanK() > 1 ? 0.45 * funPanK() : BLK_HW;   /* 道具模式平底鍋：攔網變寬 */   // 攔網雙手中心往左右各算多寬（2026-11-19 使用者：寬一點點，0.62 → 0.72）
    if (b.langzi && VM.on) return; /* WEB-022 裝飾球不觸發攔網。 */
    if (!walk.air || !walk.air.block || (b.mine && performance.now() - b.mineT < 300)) return;
    const ct = vbCourt(); if (!ct || Math.abs(ct.lx) > (funPanK() > 1 ? 2 : 1.3)) return;   /* 平底鍋：離網 2 m 內都擋得到（12-10 使用者：遮的面積不夠大） */
    const sg = Math.sign(ct.lx) || 1, p = b.m.position, [lx, lz] = toLocalOf(ct.c, p.x, p.z), [l0] = toLocalOf(ct.c, p.x - b.v.x * h, p.z - b.v.z * h), plane = sg * (funPanK() > 1 ? Math.max(0.12, Math.abs(ct.lx) - 0.45) : 0.12);   /* 平底鍋離網遠：在鍋子的位置（人前面 0.45 m）擋，球不會在網子那邊憑空彈回 */
    if (!((l0 - plane) * (lx - plane) <= 0 && (lx - l0) * sg > 0)) return;
    const sh = walk.blkShift || 0, [, hz] = toLocalOf(ct.c, walk.x + Math.cos(walk.yaw) * sh, walk.z - Math.sin(walk.yaw) * sh), off = Math.abs(lz - hz), cy = camera.position.y;   // 雙手的中心：跟著滑鼠往左右移
    const top = cy + 0.95 + BLK_UP, netH = NETS[state.net].h;
    if (off > BLOCK_HALF + BALL_R || p.y > top + BALL_R || p.y < Math.min(cy + 0.2, netH - 0.05)) return;   // 從手上面過去＝被打過手（攻擊手跳得比你高、或你跳早跳晚了）；2026-12-01：以前低於眼睛上方 20 cm（跳最高時約 2.85 m）就不算，AI 的扣球多半在 2.7～2.9 m 過網，會直接穿過手臂 → 跟 AI 攔網一樣，網子上緣以上碰到手臂就算
    const vinK = Math.round(b.v.length() * 3.6), r = (ct.c.rot * Math.PI) / 180, pow = clamp((b.v.length() - 8) / 18, 0, 1), low = clamp((top - p.y) / Math.max(0.3, top - netH), 0, 1);
    let kind = vbBlockOutcome(off * 0.75 / BLOCK_HALF, low, pow, 0.8); if (typeof blktKind === 'function') kind = blktKind(b, kind);   // 你的手寬 BLOCK_HALF：換算成 0.75 m 的比例
    const word = vbBlockApply(b, kind, lx, lz, hz, plane, sg, Math.sin(r), Math.cos(r), Math.cos(r), -Math.sin(r), pow, funPanK() > 1); if (word === PAN_WORD) kind = 'pan';   /* 平底鍋：球彈回去、不穿過鍋子 */
    tutEv('block', { kind, aim: walk.blkAim || 0 }, b);
    vbImpact(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7)); if (kind === 'stuff') vbHitStop(b, 1);   /* 12-11 擊中停頓：自己攔死才停 */ vbBlockFx(p.clone(), word === '碰手了！' ? 'touch' : BLK_FX[kind], true);
    if (kind !== 'soft') toast({ stuff: '攔網成功！', through: '被打穿了', top: '球擦過指尖彈大了', pan: PAN_WORD }[kind] || (word === '打手出界！' ? '被打手出界了' : '碰到手了（球留在你這邊）'), 1500);
    b.spike = null; vbMine(b); b.blkT = performance.now();
    /* 12-17 使用者：攔死「Monster Block !」、第二行擋下的球速；12-23：碰到＝One Touch !、打手出界＝Touch Out、被打穿＝打穿（後兩種沒擋下來，只寫球速）；使用者「不要驚嘆號」 */
    if (kind !== 'pan' && typeof vbPop === 'function') { const w = VB_BLOCK_WORD[word === '碰手了！' ? 'touch' : kind]; vbPop(w || 'One Touch', `${!w || kind === 'stuff' ? '擋下 ' : ''}<b class="sp-k">${vinK}</b><small>km/h</small>`, p.clone(), vinK); }
    if (NET.on) netBallHit(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7));
    vmOnTouch(b, vmMe(), 'block');
    recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'block' });
  }
  function sqFromMotion(...a) { return S.sqFromMotion ? S.sqFromMotion(...a) : undefined; }
  function ballWaitFloor(b) {
    if (b.floorReport || !b.room || NET.ownBall || performance.now() - b.waitFloor.t > 500) {
      if (BALL_OPEN.sand && !BALL_OPEN.wet) { if (!b.sink) ballSandLand(b, Math.abs(b.waitFloor.v.y), [b.waitFloor.v.x, b.waitFloor.v.z]); }
      else if (!b.floorReport && b.room && !NET.ownBall) { const v0 = b.waitFloor.v; if (BALL_OPEN.wet) b.v.set(v0.x * 0.25, wetBounce(-v0.y), v0.z * 0.25); else b.v.set(v0.x * 0.88, Math.max(0, -v0.y * 0.62), v0.z * 0.88); if (b.v.y < 0.5) b.v.y = 0; }
      b.waitFloor = null; return false;
    }
    return true;
  }
  function vbNpcToggle(...a) { return S.vbNpcToggle ? S.vbNpcToggle(...a) : undefined; }
  const MREC = { id: '', t0: 0, pf: {}, blkR: {}, last: null, cbF: [false, false], cb: [0, 0], local: { p: 0, sets: {} } };
  function mrecReset(id) { Object.assign(MREC, { id: id || '', t0: Date.now(), pf: {}, roleTime: {}, roleSnapshot: {}, roleAt: null, tp: [0, 0], blkR: {}, last: null, save: null, cbF: [false, false], cb: [0, 0], local: { p: 0, sets: {} }, spk: { k: 0, h: 0 } }); if (typeof hlReset === 'function') hlReset(); }
  function mrecRoles() {
    if (!MREC.id || !VM.host || !VM.six || VM.team?.[0]?.length !== 6) return;
    const now = performance.now();
    if (MREC.roleAt !== null) for (const [id, role] of Object.entries(MREC.roleSnapshot)) {
      if (!['OH', 'S', 'MB', 'OPP'].includes(role)) continue;
      const times = MREC.roleTime[id] || (MREC.roleTime[id] = {});
      times[role] = (times[role] || 0) + Math.max(0, now - MREC.roleAt);
    }
    MREC.roleSnapshot = { ...VM.role }; MREC.roleAt = now;
  }
  function mrecLongestRoles() {
    mrecRoles();
    const roles = {};
    for (const [id, times] of Object.entries(MREC.roleTime)) {
      roles[id] = Object.keys(times).reduce((best, role) => times[role] > times[best] ? role : best);
    }
    return roles;
  }
  const mrecPf = (id) => MREC.pf[id] || (MREC.pf[id] = { k: 0, kc: 0, b: 0, a: 0, e: 0, kl: 0, ks: 0, fs: 0, md: 0, qk: 0, ss: 0, as: 0, t: 0, sp: 0, sv: 0, rc: 0, st: 0, bt: 0, eb: 0, es: 0, sn: 0, sg: 0, sf: 0, sb: 0, eh: 0, ra: 0, rb: 0, av: 0, op: 0, bx: 0, kb: 0, ek: 0, et: 0, em: 0, ef: 0, km: 0, hh: 0, wall: false });
  function vmSetGood(team, id, b, poor) {
    if (!b || !VM.c || b.setFault) return 0;
    let best = 0;
    const B = vmBallL(b), sd = vmSide(team), lo = NETS[state.net].h + 0.15, hi = 3.45, nice = poor ? 3.5 : 2.2, hv = Math.hypot(B.vx, B.vz);
    const inAir = (x) => { const a = VM.ai.get(x); return a ? !a.blk && (a.y > 0.02 || a.vy > 0) : x === vmMe() ? !!walk.air : (NET.peers.get(x)?.y || 0) > 0.3; };
    const mates = VM.team[team].filter((x) => x && x !== id).map((x) => ({ q: vmPos(x), back: VM.six && !vm6Front(x), air: inAir(x) })).filter((m) => m.q);
    for (let t = 0.1; t < 3; t += 0.02) {
      const y = B.y + B.vy * t - 4.9 * t * t, x = (B.x + B.vx * t) * sd, z = B.z + B.vz * t;
      if (x < 0.15 || (y < lo && B.vy - 9.8 * t < 0)) return best;   // 過網了、或已經掉到打不到的高度
      if (y < lo || y > hi || Math.abs(z) > 4.6 || (t > 0.5 && hv > 10)) continue;
      const real = t / VB.ts, up = B.vy - 9.8 * t > 0;   // real＝球速倍率換成真實時間；球還在往上：只有快攻（隊友已經跳起來、就在旁邊）才打得到，不然球從旁邊經過也會被算成好球
      for (const m of mates) if (x <= (m.back ? 5 : 4) && (!m.back || x >= 2.4) && Math.hypot(m.q.x * sd - x, m.q.z - z) <= (up ? (m.air ? 1.2 : 0) : 1 + 4.8 * Math.max(0, real - 0.15))) { if (m.back || (x >= 0.3 && x <= nice)) return 2; best = 1; }
    }
    return best;
  }
  function vmPerfReach(team, id, b) {
    if (!b || !VM.c || !b.m && b.vx === undefined) return null;
    const B = vmBallL(b), sd = vmSide(team); let best = null, slack = 0;
    const mates = VM.team[team].filter((x) => x && x !== id).map((x) => ({ id: x, q: vmPos(x) })).filter((m) => m.q);
    for (let t = 0.3; t < 4; t += 0.05) {
      const y = B.y + B.vy * t - 4.9 * t * t, x = B.x + B.vx * t, z = B.z + B.vz * t;
      if (y < 0.3 || x * sd < 0.1) break;   // 落地、過網
      if (y > 2.4) continue;
      for (const m of mates) { const s = 0.8 + 3.8 * Math.max(0, t / VB.ts - 0.45) - Math.hypot(m.q.x - x, m.q.z - z); if (s > slack) { slack = s; best = m.id; } }
    }
    return best;
  }
  function vbHandH(b, kind) {
    const y = b.m.position.y, h = b.hh; b.hh = null;
    return kind === 'spike' && Number.isFinite(h) && h > 1 && Math.abs(h - y) < 0.9 ? h : Math.min(y, 3.85);
  }
  function vmPerfTouch(id, kind, b) {   // 房主：每次有效觸球
    VM.hlLast = { id, kind, team: vmTeamOf(id) };   // 得分精華：誰最後碰球（練習也要記，所以放在戰績判斷前面）
    const handH = b && b.m ? vbHandH(b, kind) : 0;   /* 先拿走球上記的手高（不管記不記戰績都清掉，免得下一個人碰球用到） */
    if (VM.noScore || !MREC.id && !vmIsPractice()) return;   /* 教的球：隊伍分數不算，個人數據也不記（12-28 使用者「分數跟記分板不合理」） */   // 12-07 練習也記（TAB 戰績板要看）；練習不送戰績（vmSendResult 擋掉）
    const prev = MREC.last, team = vmTeamOf(id), P = mrecPf(id);
    P.t++; if (['spike', 'tip', 'hit'].includes(kind)) P.sp++; else if (kind === 'serve') P.sv++; else if (kind === 'bump') P.rc++; else if (kind === 'set') P.st++; else if (kind === 'block') P.bt++;
    if (MREC.save && MREC.save.id !== id) mrecPf(MREC.save.id).fs++;   // 救起來的球有人再碰到＝救球成功
    MREC.save = null;
    MREC.last = { id, kind, team, role: VM.six ? VM.role?.[id] : null, t: performance.now() };
    // 對手的攻擊：攔網碰到、或第一下去接的人碰到後就死球＝打手出界、接飛，得分要算給攻擊手（vmPerfPoint 用）
    if (!['spike', 'tip', 'hit'].includes(kind) && prev) { const A = ['spike', 'tip', 'hit'].includes(prev.kind) ? prev : prev.kind === 'block' && prev.team === team ? prev.atk : null; if (A && A.team !== team) MREC.last.atk = A; }
    if (prev && prev.kind === 'serve' && prev.team !== team) MREC.last.srv = prev;
    if (kind !== 'block' && kind !== 'serve' && VM.touch) {
      const T = VM.touch, same = T.team === team; MREC.last.n = same ? T.n + 1 : 1;   // 這隊的第幾下（這時規則還沒判這一下）
      if ((kind === 'set' || kind === 'bump') && MREC.last.n === 2 && (T.last !== id || T.blk)) {   // 第二下＝舉球（追不到用下手舉也算）
        const g = VM.poss?.[team]?.grade, poor = g === 'B' || g === 'C', q = vmSetGood(team, id, b, poor), good = q === 2;
        P.sn++; if (good) { P.sg++; if (poor) P.sf++; } else if (poor) P.sb++;
        MREC.last.hit = q > 0; MREC.last.poor = poor;
      }
      // 隊友前一下就壞了：第一下接到 C、或舉到沒人打得到的地方 → 後面的人硬追去救沒救成，算前面那個人的
      if (prev && prev.team === team && prev.id !== id && same && !T.blk) {
        if (MREC.last.n === 2 && VM.poss?.[team]?.grade === 'C' && !MREC.last.hit) MREC.last.cul = { id: prev.id, k: 'eb' };
        else if (MREC.last.n === 3 && prev.n === 2 && prev.hit === false) MREC.last.cul = prev.cul || { id: prev.id, k: 'et' };
      }
      if (kind === 'bump' || kind === 'set') MREC.last.mate = vmPerfReach(team, id, b);
    }
    if (kind === 'spike' && prev && prev.kind === 'set' && prev.team === team && MREC.last.t - prev.t < 700) MREC.last.quick = true;
    if ((kind === 'spike' || kind === 'tip') && prev && prev.kind === 'set' && prev.team === team && prev.id !== id) MREC.last.setBy = prev.id;   // 這球是誰舉的（請享用吧！）   // 快攻：舉球到扣球不到 0.7 秒
    if (kind === 'tip' && VM.touch && VM.touch.team === team && VM.touch.n === 1) MREC.last.dump = true;   // 第二下就吊過去＝二次進攻
    if (kind === 'spike' && VM.touch && VM.touch.team === team && VM.touch.n === 1) MREC.last.self = true;   // 第二下就自己扣＝我自己來好了
    // 救回場外球：球在場外 2 m 以外，而且是被打飛出去的（前一下是自己隊碰的，或攔網碰出來的 touch out）
    if (b && VM.c && ['bump', 'set', 'hit'].includes(kind) && prev && (prev.team === team || prev.kind === 'block')) { const B = vmBallL(b); if (Math.abs(B.x) > 11 || Math.abs(B.z) > 6.5) MREC.save = { id, team }; }
    if (kind === 'spike') { const q = vmPos(id); MREC.last.az = q ? q.z : null; }   // 扣球時攻擊手站的左右位置（判斷直線）
    if (kind === 'spike' && b && b.v && b.m) { P.km = Math.max(P.km | 0, Math.min(SPK_KMH.max, Math.round(b.v.length() * 3.6))); const hh = Math.round(handH * 100); if (hh <= 450) P.hh = Math.max(P.hh | 0, hh); }   /* 12-16 週榜：這場最快扣球（km/h，上限 139）、最高打點（球心高度 cm）；伺服器照收下的擊球算，結算 d.perf 帶出去 */
    if (kind === 'block') { MREC.blkR[id] = (MREC.blkR[id] || 0) + 1; if (MREC.blkR[id] >= 10) mrecPf(id).wall = true;   /* 禁止通行：同一球內攔網碰到 10 次 */ }
  }
  function vmPerfPoint(win, how, who) {   // 房主：得分歸給誰（最後碰球的人）；順便記絕處逢生
    const L = MREC.last; MREC.blkR = {}; MREC.last = null;
    if (MREC.save) { if (win === MREC.save.team) mrecPf(MREC.save.id).fs++; MREC.save = null; }   // 救起來後直接得分也算；救起來直接失分不算
    if (MREC.id) {   // 絕處逢生：對方到局末點（例：24）、我方還在 to−5 以下（例：20），最後這局是我方拿下
      const sc = [VM.sc[0] + (win === 0 ? 1 : 0), VM.sc[1] + (win === 1 ? 1 : 0)], deciding = VM.bestOf > 1 && (VM.sets?.[0] || 0) + (VM.sets?.[1] || 0) === VM.bestOf - 1, to = deciding ? (VM.six ? 15 : Math.min(15, VM.to)) : VM.to;
      for (const t of [0, 1]) for (const now of [VM.sc, sc]) if (now[1 - t] >= to - 1 && now[t] <= to - 5) MREC.cbF[t] = true;   /* 得分前、後的比分都看（例：20:24 這一刻） */
      if (Math.max(...sc) >= to && Math.abs(sc[0] - sc[1]) >= 2) { const w = sc[0] > sc[1] ? 0 : 1; if (MREC.cbF[w]) MREC.cb[w]++; MREC.cbF = [false, false]; }
    }
    if (MREC.id) MREC.tp[win] = (MREC.tp[win] || 0) + 1;
    if (!MREC.id && !vmIsPractice()) return;
    if (who !== undefined) { if (who) { const P = mrecPf(who); P.e++; if (L ? L.kind === 'serve' && L.id === who : true) P.es++; else P.ef++; } return; }
    if (!L || L.team < 0) return;
    if (L.team === win) {
      if (L.kind === 'serve') mrecPf(L.id).a++; else if (L.kind === 'block') mrecPf(L.id).b++; else if (['spike', 'tip', 'hit'].includes(L.kind)) mrecPf(L.id).k++;
      else if (how === 'land') mrecPf(L.id).op++;   // 接球、舉球直接過網落地
      if (L.kind === 'block' && L.atk && L.atk.team !== win) mrecPf(L.atk.id).kb++;
      if (L.kind === 'spike' && !L.quick && !L.self && L.role === 'OH') mrecPf(L.id).kc++;
      if (L.dump) mrecPf(L.id).md++;   // 二次進攻吊球得分
      if (L.quick) mrecPf(L.id).qk++;
      if (L.self) mrecPf(L.id).ss++;
      if (L.setBy) mrecPf(L.setBy).as++;   // 舉球助攻：攻擊手得分，舉球員記一顆   // 快攻直接落地得分（最後一下就是扣球，中間沒被攔網碰到）
      if (L.kind === 'spike' && VM.ball && VM.c) {   // 落點（球場座標）：直線＝攻擊手靠邊線、球沿同一條邊線下去；三米內＝落在對方三米線以內
        const B = vmBallL(VM.ball); if (L.az != null && Math.abs(L.az) > 2.2 && Math.abs(B.z - L.az) < 1.0 && Math.sign(B.z) === Math.sign(L.az)) mrecPf(L.id).kl++;
        if (Math.abs(B.x) < 3) mrecPf(L.id).ks++;
      }
    }
    else {
      // 球舉到打得到的地方、或第一下接到位（A），球卻沒人碰就落地：不是他的失誤
      const okPass = L.n === 1 && (L.kind === 'bump' || L.kind === 'set') && VM.grade?.team === L.team && VM.grade.g === 'A';
      const atk = ['spike', 'tip', 'hit'].includes(L.kind), err = (id, k) => { const P = mrecPf(id); P.e++; P[k]++; return P; };
      if (how && L.kind === 'block') mrecPf(L.id).bx++;   // 攔網碰到後落地、出界：對手打手得分，不是攔網的人失誤（以前 2 對 2 有三成的分數這樣算錯）
      else if (how === 'land' && L.n < 3 && (L.hit || okPass || L.mate)) { if (L.mate) err(L.mate, 'em'); }   // 隊友來得及卻沒碰：隊友漏接；沒人來得及就誰都不算
      else if (how && L.cul && !atk) err(L.cul.id, L.cul.k);
      else {
        const P = err(L.id, !how && L.kind !== 'serve' ? 'ef' : L.kind === 'serve' ? 'es' : atk ? 'ek' : L.n === 2 ? 'et' : 'eb');
        if (how && (L.poor || L.cul)) P.eh++;
      }
      const V = L.n === 1 && how && !okPass && L.srv; if (V && V.team === win) mrecPf(V.id).av++;   // 發球逼對手接飛
      // 對手接飛、打手出界：攻擊手得分、舉球手助攻（「影子排球員」、直線、三米內要直接落地，不在這裡算）
      const A = L.atk;
      if (how && A && A.team === win && !okPass) {
        const P = mrecPf(A.id); P.k++;
        if (A.kind === 'spike' && !A.quick && !A.self && A.role === 'OH') P.kc++;
        if (A.dump) P.md++;
        if (A.self) P.ss++;
        if (A.setBy) mrecPf(A.setBy).as++;
      }
    }
  }
  const PF_PTS = { k: 1, b: 1, a: 1, av: 0.8, op: 0.7, as: 0.5, fs: 0.8, ra: 0.25, rb: 0.12, sg: 0.1, sf: 0.3, bt: 0.1, sv: 0.04, ek: -0.6, es: -0.5, eb: -0.5, et: -0.5, em: -0.4, ef: -0.6, bx: -0.15, kb: -0.35 };
  function vmPerfPts(P) {   // 依結算畫面的格子分組（攻擊、攔網、發球、助攻、接球、救球、好舉球、救球舉球、失誤）
    const v = (...ks) => ks.reduce((s, k) => s + (P[k] || 0) * PF_PTS[k], 0);
    return { k: v('k', 'op', 'kb'), b: v('b', 'bx') + Math.max(0, (P.bt || 0) - (P.b || 0) - (P.bx || 0)) * PF_PTS.bt, a: v('a', 'av') + Math.max(0, (P.sv || 0) - (P.es || 0)) * PF_PTS.sv,
      as: v('as'), rc: v('ra', 'rb'), fs: v('fs'), sg: v('sg'), sf: v('sf'), e: v('ek', 'es', 'eb', 'et', 'em', 'ef') + (P.eh || 0) * 0.25 };   // eh＝隊友先接壞、舉壞才失誤：少扣一半
  }
  function vmRateMatch() {
    const cl = (v) => Math.max(0, Math.min(100, v)), out = {};
    const score = VM.six || VM.bestOf > 1 ? VM.sets : VM.sc, total = (MREC.tp?.[0] || 0) + (MREC.tp?.[1] || 0);
    if (!Array.isArray(score) || score.length !== 2 || !score.every(Number.isFinite) || score.some((v) => v < 0) || score[0] + score[1] <= 0 || total <= 0) return { rate: out, mvp: null, bestLoser: null };
    const winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
    const average = total / Math.max(1, VM.team.reduce((sum, ids) => sum + ids.filter(Boolean).length, 0));
    for (const t of [0, 1]) {
      const ids = (VM.team[t] || []).filter(Boolean), n = Math.max(1, ids.length), share = (MREC.tp[t] || 0) / total;
      const setBonus = winner >= 0 && t !== winner && score === VM.sets && score[winner] > 1 ? 24 * Math.min(score[t], score[winner] - 1) / (score[winner] - 1) : 0;   // 多局輸了但有贏局：補一點（三戰兩勝輸 1:2 補 24、五戰三勝輸 1:3 補 12、2:3 補 24），還是比贏的一隊低
      const result = winner < 0 ? 50 : t === winner ? Math.max(65, Math.min(100, 65 + (share - 0.5) * 140)) : Math.min(60, Math.max(0, Math.min(45, 45 - (0.5 - share) * 150)) + setBonus);
      const touches = ids.reduce((sum, id) => sum + (mrecPf(id).t || 0), 0) || 1;
      for (const id of ids) {
        const P = mrecPf(id), pl = vmPerfPts(P), net = Object.values(pl).reduce((s, v) => s + v, 0);
        const contrib = cl(40 + (net / average) * 18);   /* 所有動作加減完：0＝40 分，失誤多會更低（12-22 倍率 24→18：以前大多頂到 100） */
        const err = P.e - 0.5 * (P.eh || 0);   // 隊友接不到位、硬追去舉的失誤只扣一半
        const eff = P.t ? cl(100 * (1 - (2.5 * err) / P.t)) : 0;   /* 失誤直接送對手一分 */
        const part = cl(75 + ((P.t / (touches / n)) - 1) * 50);   // 碰球次數跟隊上平均一樣＝75（12-22 以前＝50：大家都一樣、白白壓低總分）
        const main = [['st', P.st], ['rc', P.rc], ['sp', P.sp], ['bt', P.bt]].sort((x, y) => y[1] - x[1])[0];   // 這場主要在做什麼
        // 舉球：品質 70%（好舉球的比例；隊友接不到位而沒舉好的只算半球）＋助攻 30%（一半變助攻＝滿分）
        const setQ = P.sn ? cl((100 * P.sg) / (P.sn - 0.5 * P.sb)) : 0, setR = !P.st ? 0 : P.sn ? 0.7 * setQ + 0.3 * cl((P.as / P.st) * 200) : cl((P.as / P.st) * 200);
        const RS = [[P.st, setR], [P.rc, P.rc ? cl((150 * ((P.ra || 0) + 0.5 * (P.rb || 0) - (P.eb || 0))) / P.rc) : 0], [P.sp, P.sp ? cl((P.k / P.sp) * 190) : 0], [P.bt, P.bt ? cl((P.b / P.bt) * 200) : 0]], rn = RS.reduce((s, x) => s + (x[0] || 0), 0);
        const role = !rn ? 50 : RS.reduce((s, x) => s + (x[0] || 0) * x[1], 0) / rn;   // 12-22 每種動作照做的次數加權（接球看 A／B 到位、扣球看得分率）
        const rt = Math.round(0.40 * contrib + 0.10 * eff + 0.15 * part + 0.25 * role + 0.10 * result);
        // 戰力六角圖：攻擊、攔網、發球、接球、舉球、穩定（各 0～100）
        const hx = [P.sp ? cl((P.k / P.sp) * 110 + Math.min(P.k, 12) * 3.5) : 0, cl(P.b * 22 + P.bt * 4), P.sv ? cl((1 - P.es / P.sv) * 65 + P.a * 15) : 0,
          P.rc ? cl((1 - P.eb / P.rc) * 65 + Math.min(P.rc, 20) * 1.75 + P.fs * 8) : 0, P.st ? cl((P.sn ? setR * 0.65 : (P.as / P.st) * 130) + Math.min(P.st, 25) * 1.4) : 0, P.t ? Math.round(cl(100 * (1 - (1.5 * err) / P.t))) : 0].map((v) => Math.round(v));
        out[id] = { rt, gr: rt >= 90 ? 'S' : rt >= 75 ? 'A' : rt >= 60 ? 'B' : rt >= 40 ? 'C' : 'D', c: Math.round(contrib), f: Math.round(eff), p: Math.round(part), r: Math.round(role), w: Math.round(result), m: main[1] ? main[0] : '', hx, g: Object.fromEntries(Object.entries(pl).map(([k, v]) => [k, Math.round((v / average * 9.6 - (k === 'e' ? (100 - eff) * 0.1 : 0)) * 10) / 10])) };   // g＝每種動作讓總分加減幾分（結算畫面用）
      }
    }
    const best = (t) => (VM.team[t] || []).filter((id) => out[id]).reduce((id, next) => !id || out[next].rt > out[id].rt ? next : id, null);
    return { rate: out, mvp: winner < 0 ? null : best(winner), bestLoser: winner < 0 ? null : best(1 - winner) };
  }
  function vmSendResult() {   // 房主：比賽結束，把結果送給大家（也給自己）
    if ((NET.me !== 'srv' && !TRIAL && !VS_AI && (!ROOM || !ROOM.isHost)) || vmIsPractice() || !MREC.id) return;   /* B5：伺服器當房主時由伺服器送 */
    const RT = vmRateMatch();
    if (!Object.keys(RT.rate).length) return;
    const d = { e: 'result', roles: mrecLongestRoles(), rate: RT.rate, mvp: RT.mvp, bestLoser: RT.bestLoser, id: MREC.id, six: !!VM.six, bo: VM.bestOf || 1, sets: VM.sets ? [...VM.sets] : null, setLog: Array.isArray(VM.setLog) ? VM.setLog.map((x) => [...x]) : null, sc: [...VM.sc], team: VM.team, perf: MREC.pf, cb: [...MREC.cb], lv: VM_OPT.lv, human: VM.ai.size === 0, pts: VM.to, sec: Math.round((Date.now() - MREC.t0) / 1000) };
    if (VM.wire) d.session = VM.wire.session;
    if (NET.on) NET.tx.publish('vm', d);
    vmGotResult(d); MREC.id = '';
  }
  async function vmGotResult(d) {
    if (!d || typeof d.id !== 'string' || vmIsPractice()) return;
    const me = vmMe(), team = Array.isArray(d.team) ? d.team.findIndex((t) => Array.isArray(t) && t.includes(me)) : -1; if (team < 0) return;   // 觀眾不記
    const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;   // 有局數（6 對 6、2 對 2 多局）看局數
    if (!Array.isArray(A) || A.length !== 2 || !A.every(Number.isFinite) || A.some((v) => v < 0) || A[0] + A[1] <= 0) return;
    const won = A[team] > A[1 - team], sets = multi ? Math.max(1, d.sets[0] + d.sets[1]) : 1;
    const hp = (d.perf && d.perf[me]) || {}, clean = Object.values(MREC.local.sets).some((x) => x.n >= 10 && !x.f);
    const my = (d.rate && d.rate[me]) || null, mvp = d.mvp === me;
    const perf = { rt: my ? Math.max(0, Math.min(100, my.rt | 0)) : undefined, mvp, k: hp.k | 0, kc: hp.kc | 0, b: hp.b | 0, a: hp.a | 0, e: hp.e | 0, kl: hp.kl | 0, ks: hp.ks | 0, fs: hp.fs | 0, md: hp.md | 0, qk: hp.qk | 0, ss: hp.ss | 0, as: hp.as | 0, wall: !!hp.wall, p: MREC.local.p, clean, cb: Array.isArray(d.cb) ? d.cb[team] | 0 : 0 };
    if (MREC.local.lk > 0) perf.lk = MREC.local.lk;
    if (d.six && d.team.every(ids => ids.length === 6) && ['OH', 'S', 'MB', 'OPP'].includes(d.roles?.[me])) perf.role = d.roles[me];
    MREC.local = { p: 0, sets: {} };
    const spk = MREC.spk && MREC.spk.k > 0 ? { ...MREC.spk } : null; MREC.spk = { k: 0, h: 0 };   // 12-16 這場自己最快的扣球、最高打點（結算畫面）
    // 12-11 使用者「隊友突然不見、沒任何提示、卡在場上」：有人按回大廳＝棄權，伺服器送的結果沒有評分（rate 空的）→ 以前不開結算面板、積分賽也不會自動回大廳
    //   棄權、積分賽一律開面板（沒評分就空白），寫清楚誰離開
    const ff = d.forfeit && typeof d.forfeit === 'object' && d.forfeit.id !== me ? d.forfeit : null, ffWho = ff ? String(ff.name || vmName(ff.id) || '').slice(0, 24) : '';
    const MR = my || ff || netRanked() ? await import('./js/match-result.js').catch(() => null) : null;   // 結算面板（等級、六角圖、長條圖、解說、排名）
    if (MR) { try { MR.showMatchResult({ won, final: multi ? `局數 ${d.sets[0]}：${d.sets[1]}${Array.isArray(d.setLog) && d.setLog.length > 1 ? `（${d.setLog.filter((x) => Array.isArray(x) && x.length === 2).map((x) => x.join(':')).join('、')}）` : ''}` : `${d.sc[0]}：${d.sc[1]}`, scoreLabel: ff ? `${ff.team === team ? '隊友' : '對手'}${ffWho}離開比賽（棄權）・比分` : netRanked() ? '最終比分（伺服器裁判）' : '最終比分', my, isMvp: mvp, rate: d.rate, perf: d.perf, mvp: d.mvp, bestLoser: d.bestLoser, teams: d.team, myTeam: team, me, nameOf: vmName, teamLabel: vmTeamLabel, spk, st: { k: hp.k | 0, b: hp.b | 0, a: hp.a | 0, as: hp.as | 0, rc: hp.rc | 0, fs: hp.fs | 0, t: hp.t | 0, e: hp.e | 0, sp: hp.sp | 0, bt: hp.bt | 0, sv: hp.sv | 0, es: hp.es | 0, eb: hp.eb | 0, st: hp.st | 0, sn: hp.sn | 0, sg: hp.sg | 0, sf: hp.sf | 0, av: hp.av | 0, op: hp.op | 0, kb: hp.kb | 0, bx: hp.bx | 0, ek: hp.ek | 0, et: hp.et | 0, em: hp.em | 0, ef: hp.ef | 0 } }); unlockMouse(); vmResultHlBtn(); } catch (x) { console.warn('結算面板', x); } }
    if (VS_AI) { if (MR) MR.setTrialEnd({ home: trialHome, again: vsAiAgain }); else trialHome(); return; }   // 12-26 練習的「跟電腦打」：不算戰績、經驗、金幣、任務（使用者選的）
    if (GUEST) { if (MR) MR.setTrialEnd({ home: trialHome, again: trialAgain, login: () => guestLogin('record'), tip: LOGIN_TIP, spike: TRIAL && !spikedYet() && (() => { window.__leavingOk = true; VBExit('gym.html?site=bs-shenjing&practice=1&tutorial=atk'); }) }); else trialHome(); return; }   // 12-24 訪客（跟電腦打、訪客之間配對都是）：不記戰績、經驗、金幣，按鈕是「再打一場」「回大廳」
    // 12-24 使用者選「照算」：代打到打完＝中途離開，贏了不加分、也不給經驗。伺服器不會送戰績來，不要等 20 秒再寫「記錄失敗」
    if (d.subEnd) { MR?.setMatchRewardError(won && !/[?&](cup=\d+|mode=4v4)/.test(location.search) ? '電腦代打到打完，這場不加分也不給經驗' : '電腦代打到打完，這場不給經驗'); return; }
    try {
      const { recordMatch, recordMatchExtra, ACHIEVEMENTS, cachedProgress, EXP_PER_LEVEL } = await import('./js/progress.js');
      // 12-05 資安：伺服器裁判的比賽由伺服器記（經驗、金幣），這裡只等結果；只有自己電腦知道的完美接球、setter、浪子另外補（不給經驗金幣）
      const r = d.rec === 'srv' ? await srvRewardWait(d.id).then(async (x) => { if (!x.ok) throw new Error(x.why === 'daily' ? '今天記錄的場數到上限了' : '戰績記錄失敗（伺服器）'); const ex = x.r && !x.r.dup ? await recordMatchExtra(d.id, { p: perf.p, clean: perf.clean, lk: perf.lk }).catch(() => null) : null; return x.r && ex?.new?.length ? { ...x.r, new: [...(x.r.new || []), ...ex.new] } : x.r; }) : await recordMatch({ id: d.id, level: [3, 4, 5].includes(d.lv) ? d.lv : 3, human: !!d.human, won, sets, points: [15, 20, 25].includes(d.pts) ? d.pts : 25, seconds: clamp(d.sec | 0, 60, 4 * 3600), perf });
      if (MR) { if (!r) MR.setMatchReward(null); else if (r.dup) MR.setMatchRewardError('這場已經記過了'); else MR.setMatchReward(r, cachedProgress(), EXP_PER_LEVEL); }
      if (!r || r.dup) return;
      if (!MR) toast(`${won ? '贏了！' : '比賽結束'}${my ? `　評分 ${my.gr}・${my.rt}` : ''}${mvp ? '　MVP' : ''}　+${r.exp} 經驗　+${r.coins} 金幣${r.levelUp ? `　升到 Lv${r.level}！` : ''}`, 5200);
      (r.new || []).forEach((k, i) => setTimeout(() => toast(`解鎖成就「${ACHIEVEMENTS[k]?.name || k}」・可以套用稱號「${ACHIEVEMENTS[k]?.title || ''}」`, 3600), 4400 + i * 3800));
    } catch (e) { if (MR) MR.setMatchRewardError((e && e.message) || '戰績記錄失敗'); toast((e && e.message) || '戰績記錄失敗', 2600); }
  }
  function srvRewardWait(id) {
    const m = srvRewardWait.m ||= new Map(), got = m.get(id);
    if (got && got.d) { m.delete(id); return Promise.resolve(got.d); }
    return new Promise((res) => { const t = setTimeout(() => { m.delete(id); res({ ok: false, why: 'timeout' }); }, 20000); m.set(id, { res: (d) => { clearTimeout(t); m.delete(id); res(d); } }); });
  }
  function srvRewardGot(d) {
    if (!d || typeof d.id !== 'string') return;
    const m = srvRewardWait.m ||= new Map(), w = m.get(d.id);
    if (w && w.res) w.res(d); else { m.set(d.id, { d }); if (m.size > 20) m.delete(m.keys().next().value); }
  }
  function vmResultHlBtn(...a) { return S.vmResultHlBtn ? S.vmResultHlBtn(...a) : undefined; }
  function rkAiState(...a) { return S.rkAiState ? S.rkAiState(...a) : undefined; }
  function rkPeerAi(...a) { return S.rkPeerAi ? S.rkPeerAi(...a) : undefined; }
  function pfGate(host, search, phone, saved) {
    const q = /[?&]feel=([01])(?:&|$)/.exec(search || ''), lo = host === 'localhost' || host === '127.0.0.1';
    return phone && ((typeof VBSettings !== 'undefined' && VBSettings.feelLive) || host === 'private-test.volleycourt-static.pages.dev' || (lo && q)) ? (q ? q[1] === '1' : saved !== '0') : null;
  }
  function vbAudioEvent(...a) { return S.vbAudioEvent ? S.vbAudioEvent(...a) : undefined; }
  const VM = { on: false, host: false, c: null, sg: 1, to: 7, sc: [0, 0], phase: 'idle', srvTeam: 0, srvIdx: [0, 0], team: [[], []], ai: new Map(), ball: null, touch: { team: -1, n: 0, last: null }, poss: [null, null], t: 0, next: null, sendT: 0, srvSeq: 0, names: {} };
  const VM_LEVELS = {
    1: { name: '新手', speed: 4.2, react: 0.3, passErr: 0.22, setErr: 0.11, spike: [12, 15], out: 0.03, net: 0.015, tip: 0.15, miss: 0.04, block: 0.85, blockSkill: 0.4, judge: 0.75, aim: 0, serve: { jump: 0, jfloat: 0, float: 0.3 }, sweet: 0.05, flat: 0 },
    2: { name: '球友', speed: 4.5, react: 0.23, passErr: 0.19, setErr: 0.1, spike: [15.5, 20], out: 0.024, net: 0.012, tip: 0.17, miss: 0.035, block: 0.9, blockSkill: 0.6, judge: 0.5, aim: 0.15, serve: { jump: 0.1, jfloat: 0.2, float: 0.4 }, sweet: 0.2, flat: 0.15 },
    3: { name: '高手', speed: 4.8, react: 0.165, passErr: 0.16, setErr: 0.085, spike: [20, 25.5], out: 0.02, net: 0.01, tip: 0.19, miss: 0.03, block: 0.95, blockSkill: 0.8, judge: 0.25, aim: 0.45, serve: { jump: 0.3, jfloat: 0.35, float: 0.25 }, sweet: 0.45, flat: 0.3 },
    4: { name: '校隊', speed: 5.1, react: 0.11, passErr: 0.12, setErr: 0.065, spike: [24, 29], out: 0.013, net: 0.007, tip: 0.2, miss: 0.02, block: 1, blockSkill: 0.92, judge: 0.11, aim: 0.8, serve: { jump: 0.42, jfloat: 0.43, float: 0.13 }, sweet: 0.62, flat: 0.43 },
    5: { name: '企聯', pro: true, speed: 5.6, react: 0.06, passErr: 0.08, setErr: 0.045, spike: [30, 34.5], out: 0.006, net: 0.003, tip: 0.2, miss: 0.01, block: 1, blockSkill: 1, judge: 0.04, aim: 1, serve: { jump: 0.49, jfloat: 0.49, float: 0.02 }, sweet: 0.8, flat: 0.55 },   /* 寫在表裡面：伺服器版比賽核心只抄宣告，以前另外一行 VM_LEVELS[5] = … 沒被抄過去，伺服器裁判的企聯其實是球友強度 */
  };
  function vmLevelAt(lv) {
    if (!Number.isFinite(lv) || lv < 0.5 || lv > 5) return null;
    if (VM_LEVELS[lv]) return VM_LEVELS[lv];
    const lo = Math.max(1, Math.min(4, Math.floor(lv))), A = VM_LEVELS[lo], B = VM_LEVELS[lo + 1], k = lv - lo;
    const mix = (a, b) => (typeof a === 'number' ? Math.max(0, a + (b - a) * k) : Array.isArray(a) ? a.map((x, i) => mix(x, b[i])) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).map((q) => [q, mix(a[q], b[q] ?? a[q])])) : a);
    const L = mix(A, B); L.name = VM_LEVELS[Math.max(1, Math.min(5, Math.round(lv)))].name; delete L.pro;
    return (VM_LEVELS[lv] = L);
  }
  const VM_ROOM_LV = [5, 4, 3, 1];
  function vmApplyRoomRules(rules) {
    VM_OPT.tactics = rules.tactics === 'rotation' ? 'rotation' : 'roles';   // 12-08：伺服器裁判沒有 ROOM，開房選的輪轉模式要從開賽規則帶過去
    mrecReset(vmIsPractice() ? '' : `${NET.room || 'room'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);   // WEB-010：房主開賽＝新的比賽代碼
    VM.langziMatch = MREC.id; /* WEB-022 比賽識別。 */
    VM_OPT.lv = vmLvChoices().includes(rules.lv) ? rules.lv : vmLevelAt(rules.lv) ? rules.lv : 3; VM_OPT.to = VM_OPT.to6 = [15, 20, 25].includes(rules.to) ? rules.to : 25; VM_OPT.sets = VM_OPT.sets2 = [1, 3, 5].includes(rules.bestOf) ? rules.bestOf : 1;
    VM_BOTS = rules.bots && typeof rules.bots === 'object' ? rules.bots : {}; VM_NOVICE = rules.lv === 1 && !vmIsPractice() && !Object.keys(VM_BOTS).length;
    VM_CUPTO = rules.cup === 1; }
  const practiceRoom = new URLSearchParams(location.search).has('practice');
  function vmIsPractice() { return practiceRoom && !VS_AI; }
  const vmLvChoices = () => (vmIsPractice() ? [1, 2, 3, 4, 5] : VM_ROOM_LV);
  const VM_OPT = { to: 7, lv: 2, mate: 3, mode: '2', role: 'OH', sets: 3, to6: 25 };
  let VM_BOTS = {};
  let VM_NOVICE = false;
  function vmNoviceEase() {   // 每次擺發球位置重算一次：真人中途離開、連回來也對
    if (!VM_NOVICE || VM.steer) return;   /* 正在教（VM.steer）：電腦要接得到、打得到，強度由教學管，教完下一次發球再照新手調（12-28「打一球」隊友每次都追不到舉球） */
    const man = VM.team.map((T) => T.some((id) => !VM.ai.has(id)));
    for (const a of VM.ai.values()) { const mine = man[a.team], foe = man[1 - a.team]; a.lv = mine && !foe ? 2 : 1; a.rk = foe && !mine ? 0.3 : 0; }
  }
  const vmLv = (a) => (a && a.lv != null && vmLevelAt(a.lv)) || VM_LEVELS[VM_OPT.lv] || VM_LEVELS[2];
  const vmPro = (a) => !!vmLv(a).pro;
  const vmProLv = () => !!VM_LEVELS[VM_OPT.lv]?.pro;
  const vmMe = () => (NET.on ? NET.me : 'me');
  const vmL = (x, z) => toLocalOf(VM.c, x, z);
  const vmW = (lx, lz) => toWorldOf(VM.c, lx, lz);
  const vmSide = (team) => (team === 0 ? VM.sg : -VM.sg);
  function vmTeamOf(id) { return VM.team[0].includes(id) ? 0 : VM.team[1].includes(id) ? 1 : -1; }
  function vmBallL(b) { const p = b.m.position, v = b.v, [lx, lz] = vmL(p.x, p.z), R = VM.c.rot === FAST_ROT.r ? FAST_ROT : fastRot(VM.c.rot); return { x: lx, y: p.y, z: lz, vx: v.x * R.c - v.z * R.s, vy: v.y, vz: v.x * R.s + v.z * R.c, g: 9.8 - (b.acc ? b.acc.y : 0) }; }
  function vmPredL(B, y) { const a = -(B.g || 9.8) / 2, d = B.vy * B.vy - 4 * a * (B.y - y); if (d < 0) return null; const t = (-B.vy - Math.sqrt(d)) / (2 * a); return t > 0 ? { t: t / VB.ts, x: B.x + B.vx * t, z: B.z + B.vz * t } : null; }
  function vmRoomClamp(lx, lz) {
      const C = VM.c, F = fastRoom(), L = F.list, R = C.rot === FAST_ROT.r ? FAST_ROT : fastRot(C.rot), cc = R.c, cs = R.s;
      let x = C.x + lx * cc + lz * cs, z = C.z - lx * cs + lz * cc;
      for (let i = 0; i < L.length; i++) {
        const o = L[i], dx = x - o.x, dz = z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
        if (Math.abs(u) < o.hx && Math.abs(v) < o.hz) [x, z] = o.hx - Math.abs(u) < o.hz - Math.abs(v) ? toWorldOf(o.it, Math.sign(u || 1) * o.hx, v) : toWorldOf(o.it, u, Math.sign(v || 1) * o.hz);
      }
      if (BALL_OPEN.on) {
        if (BALL_OPEN.wet) { x = clamp(x, -17, 17); z = clamp(z, -12, 12); } else if (BALL_OPEN.sand) { x = clamp(x, -19, 19); z = clamp(z, -15.5, 13.8); } else [x, z] = arenaClamp(x, z, 0.5);
      } else { const B = F.B; x = clamp(x, B.x0 + 0.4, B.x1 - 0.4); z = clamp(z, B.z0 + 0.4, B.z1 - 0.4); }
      const dx = x - C.x, dz = z - C.z; return [dx * cc - dz * cs, dx * cs + dz * cc];
    }
  function vmClaim(id) {
    if (!id || VM.ai.has(id)) return false;
    if (id === vmMe()) return !!(walk.recv && walk.recv.hold) && !walk.air;
    const p2 = NET.peers.get(id); return !!p2 && (p2.pose === 19 || p2.pose === 3) && !((p2.y || 0) > 0.1);
  }
  function vmPos(id) {
    const a = VM.ai.get(id); if (a) { const p = !VM.host && a.av?.g.position, [x, z] = p ? vmL(p.x, p.z) : [a.x, a.z]; return { x, z }; }   // 1/2 連線時電腦由伺服器動，這台的 a.x、a.z 停在開場那一點 → 看畫面上的人站哪（以前旁邊明明沒人也當成兩人同時碰球，球亂噴）
    if (id === vmMe()) { const [x, z] = vmL(walk.x, walk.z); return { x, z }; }
    const p2 = NET.peers.get(id); if (p2) { const [x, z] = vmL(p2.x, p2.z); return { x, z }; }
    return null;
  }
  const vmName = (id) => (id === vmMe() ? '你' : VM.names[id] || (NET.peers.get(id) || {}).n || '隊友');
  function vmStart(c, sg, mateId, opps = [], seats = null) {
    globalThis.VBTutorial?.stop();
    if (VM.npc || VB.npc) vbNpcToggle();
    vmStop(true);
    STA.v = 1; STA.lock = false;
    Object.assign(VM, { on: true, host: true, hostId: vmMe(), srvDone: false, brk: null, six: false, c, sg, to: VM_OPT.to, bestOf: VM_OPT.sets2 || 1, sets: [0, 0], setLog: [], setNo: 1, firstSrv: 0, sc: [0, 0], call: null, phase: 'idle', srvTeam: 0, srvIdx: [0, 0], ball: null, touch: { team: -1, n: 0, last: null }, poss: [null, null], t: 0, next: null, srvSeq: 0, names: {} });
    VM.team = [[vmMe(), mateId || 'aiT'], [opps[0] || 'ai1', opps[1] || 'ai2']];
    const used = new Set([myChar()]); VM.role = {}; VM.chars = {};
    for (const id of ['aiT', 'ai1', 'ai2']) VM.chars[id] = vmPickChar(used);
    if (!mateId) vmMkAi('aiT', 0, 'AI 隊友', '#30A46C', VM.chars.aiT);
    if (!opps[0]) vmMkAi('ai1', 1, 'AI 對手', '#E5484D', VM.chars.ai1); if (!opps[1]) vmMkAi('ai2', 1, 'AI 對手', '#F76B15', VM.chars.ai2);
    for (const id of [mateId, ...opps]) if (id) VM.names[id] = (NET.peers.get(id) || {}).n || '球友';
    if (seats) {
      for (const a of VM.ai.values()) { vmAiDrop(a); } VM.ai.clear(); VM.names = {};
      VM.team = seats.map((row,t) => row.map((id,k) => id || `ai${t}${k}`));
      for (const t of [0,1]) for (const [k,id] of VM.team[t].entries()) {
        if (/^ai/.test(id)) vmMkAi(id,t,'AI',t===0?'#30A46C':'#E5484D',null);
        else VM.names[id] = id === vmMe() ? NET.name : NET.peers.get(id)?.n || '球友';
        const a = VM.ai.get(id); if (a) { const sd = sg*(t===0?1:-1); a.x = sd*6; a.z = sd*(k===0?2.1:-2.1); }   /* 1 號位＝面向網子的左手邊（跟選位畫面、真人開場站位一樣；以前左隊的 AI 左右顛倒，會跑去站真人的位置） */
      }
    }
    VM.cupTo = typeof VM_CUPTO !== 'undefined' && VM_CUPTO; VM.toN = [0, 0]; VM.toQ = null; VM.toSet = VM.setNo; VM.toC = null; VM.toQc = null;   // 12-22 盃賽暫停（13-z-set-break.js）
    VM.startData = { e: 'start', ts: VB.ts, c: c.id, sg, team: VM.team, names: { ...VM.names, [vmMe()]: NET.name }, chars: VM.chars, bids: vmBotBids(), to: VM.to, cw: [c.x, c.z, c.rot], stacfg: STA_CFG, ...(VM.cupTo ? { cupTo: 1 } : {}) };
    if (NET.on && globalThis.VBMatchSync) vmWireInit(true);
    if (NET.on) NET.tx.publish('vm', VM.startData);
    $('rk-menu').hidden = true; $('vm-hud').hidden = false; $('walk-ui').classList.add('vm');
    VM.firstServePending = true;
    vmSetupServe();
    /* 12-07 介面改版：開賽「先到幾分・對手」計分板上已經有，不另外跳字蓋住裁判訊息 */
  }
  function vmBotBids() { const o = {}; for (const id of VM.ai.keys()) if (typeof VM_BOTS[id]?.bid === 'string') o[id] = VM_BOTS[id].bid; return Object.keys(o).length ? o : undefined; }
  function vmPickChar(used) {
    const code = aiLook(used.size); used.add(code); return code;
  }
  function vmBotTag(name) { return /^AI($|[・ ])/.test(name) ? name : `AI・${name}`; }
  function vmMkAi(id, team, name, color, ch, opt) {
    const bot = vmIsPractice() ? null : VM_BOTS[id]; if (bot && typeof bot.name === 'string') name = bot.name.slice(0, 16);
    if (!opt?.keep) ch = aiLook(bot && typeof bot.bid === 'string' ? bot.bid : id); VM.chars[id] = ch;   // 積分賽：外觀照 AI 帳號（跟排隊畫面一樣）；opt.keep＝真人斷線由電腦代打，用他自己的角色（12-11）
    const av = (!opt && vbWarmTake(id, ch, team)) || makeAvatar(color, ch, team, opt?.keep ? tjOk(opt.tj) : undefined, true), el = document.createElement('div'); el.className = 'mp-tag'; el.classList.add('ai'); setTagText(el, vmBotTag(name));
    const tag = new CSS2DObject(el); tag.ai = true; tag.position.set(0, 2.05, 0); av.g.add(tag); scene.add(av.g);
    const side = vmSide(team), a = { id, team, name, color, ch, av, tag, x: side * 6, z: id === 'ai2' ? -2 : 2, vx: 0, vz: 0, y: 0, vy: 0, pose: 0, swingT: 0, reactAt: 0, tx: side * 6, tz: 0 };
    if (bot && Number.isFinite(bot.lv)) a.lv = Math.max(0.6, Math.min(5, bot.lv));
    VM.ai.set(id, a); VM.names[id] = name; return a;
  }
  function vmAiDrop(a) { vmFxDrop(a.av.g); a.tag.element?.remove?.(); a._toss?.removeFromParent(); }
  function vmStop(...a) { return S.vmStop ? S.vmStop(...a) : undefined; }
  function vmServer() { const t = VM.srvTeam; return VM.six ? VM.rot[t][0] : VM.team[t][VM.srvIdx[t] % 2]; }
  function vmSetupServe() {
    VM.phase = 'serve'; VM.ball = null; VM.ext = null; VM.foul = null; VM.touch = { team: -1, n: 0, last: null }; VM.poss = [null, null]; VM.srvSeq++; VM.tossOv = null;
    if (VM.wire) { VM.wire.order.reset(VM.srvSeq); VM.wire.history = []; VM.wire.event = null; VM.wire.dirty = true; }
    const whistleDelay = VM.firstServePending ? 10500 : 2500; VM.firstServePending = false;
    vmNoviceEase(); vmClearBalls(); if (vmServer() !== vmMe()) vmDropHeld(); vbTrailClear(); VM.whT = performance.now() + whistleDelay; VM.srvDl = VM.whT + 8000; VM.whDone = false; VM.cdN = null; VM.srvWait = null; VM.srvResend = performance.now();   // 第一球等 10.5 秒，之後每球照一般發球節奏
    const srv = vmServer(), s = vmSide(VM.srvTeam);
    VM.serveAt = VM.t + whistleDelay / 1000 + 0.5 + gameRandom() * 1.6;   // AI：吹哨後 0.5～2 秒發
    // AI 先站位：發球的人在底線後，其他人在自己半場
    for (const a of VM.ai.values()) {
      const sd = vmSide(a.team); a.blk = null;
      if (VM.six) { const f = vm6Spot(a.team, a.id, 'serve'); a.tx = f.x; a.tz = f.z; if (Math.hypot(a.x - f.x, a.z - f.z) > 5) { a.x = f.x; a.z = f.z; } continue; }   // 6 對 6：發球隊照號位、接發球隊排接發球陣型
      if (a.id === srv) { a.tx = sd * 9.8; a.tz = -sd * 1.0; }
      else if (a.team === VM.srvTeam) { a.tx = sd * 1.5; a.tz = sd * 1.2; }   // 發球員的隊友＝2 號位（左邊）：站網前偏左準備攔網（2 對 2 分工）
      else {   // 接發球照輪轉（2026-12-02 使用者）：1 號位（上次發球的人）站右邊、2 號位（拿回發球權後換他發）站左邊；面向網子右邊＝-sd 的 z
        const k = VM.team[a.team].indexOf(a.id), one = k === VM.srvIdx[a.team] % 2;
        a.tx = sd * 6.2; a.tz = sd * (one ? -2.1 : 2.1);
      }
    }
    vmSay(`輪到 ${vmName(srv)} 發球${VM.ai.has(srv) || !window.VBTutorial?.active ? '' : srv === vmMe() ? '：拿著球按滑鼠左鍵' : ''}`, 'srv', 3200);   /* 12-07 操作說明只在新手教學顯示 */
    if (VM.six) vm6PlaceHumans(srv);
    if (srv === vmMe()) vmPrepServe(s);
    else if (!VM.ai.has(srv) && NET.on) NET.tx.publish('vm', { e: 'serve', id: srv, seq: VM.srvSeq, s });
    vmBroadcast(true);
  }
  function vmDropHeld() { if (walk.hold) { camera.remove(walk.hold); walk.hold = null; VM.dropAt = performance.now(); } for (const s of [walk.jserve, walk.serve]) if (s && s.ball && !s.hit) { ballsGroup.remove(s.ball); hands.visible = false; pose = 'hold'; }   /* 12-09：拋到一半換局，拋起來的球一起收掉（以前會卡在半空中） */ walk.jserve = null; walk.serve = null; walk.tossChg = null;   /* 蓄力條每一格自己會收（vbAimRing）；這裡別呼叫畫面的東西，伺服器版也會跑這段 */ if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; } }
  function vmClearBalls() { for (const b of balls) ballsGroup.remove(b.m); balls.length = 0; VB.setSpot = null; VB.target = null; }
  function vmServeClock() {
    const now = performance.now(), srv = vmServer();
    if (!VM.whDone && now >= VM.whT) { VM.whDone = true; vmWhistle(); if (NET.on) NET.tx.publish('vm', { e: 'whistle', seq: VM.srvSeq }); }
    if (!VM.whDone || VM.ai.has(srv)) return;
    const p2 = NET.peers.get(srv), busy = srv === vmMe() ? !!(walk.serve || walk.jserve || (walk.tossChg && walk.hold)) : !!(p2 && p2.tossing);   // 已經拋球了（自己、或連線的人正在拋）
    /* 12-09 使用者：輪到 CYRUS 發球卻沒拿到球、被判 8 秒 →「沒確定拿到球就不開始讀秒」＋「沒拿到球要補發」
       連線的真人：他回報手上有球（st.b）或剛拋過球，才開始算 8 秒；還沒有就把期限往後推、每 2 秒重送一次「換你發球」；等 30 秒都沒有才判 */
    if (srv !== vmMe()) {   /* 12-10：斷線中（p2 不在）也等：紀錄裡重新連線 61/76 次發生在發球階段，伺服器以前不會補送「換你發球」 */
      const has = !!(busy || p2?.hasBall || now - (p2?.tossAt || -1e9) < 3000);
      if (has) VM.srvWait = null;
      else {
        if (VM.srvWait == null) VM.srvWait = now;
        if (now - VM.srvWait < 30000) {
          VM.srvDl = Math.max(VM.srvDl, now + 8000);
          if (NET.on && now - (VM.srvResend || 0) > 2000) { VM.srvResend = now; NET.tx.publish('vm', { e: 'serve', id: srv, seq: VM.srvSeq, s: vmSide(VM.srvTeam), again: 1 }); }
        }
      }
    }
    if (!busy && now > VM.srvDl + (srv === vmMe() ? 0 : 1500)) { const team = vmTeamOf(srv); VM.phase = 'rally'; VM.touch = { team, n: 3, last: srv, serve: true }; vmDropHeld(); vmPoint(1 - team, `發球超過 8 秒（${vmName(srv)}）`, undefined, srv); }
  }
  function vmWhistle() {
    const now = performance.now(); VM.whT = Math.min(VM.whT ?? now, now); VM.srvDl = now + 8000; VM.cdN = null;
    sfx('whistle1', 1); vbAudioEvent('serve');
  }
  function vmPrepServe(s = VM.sg) {
    emoServeFree();   /* 12-23 使用者「下一個要發球的人不會因為做動作而被拉在原地或閃現過去、不能發球」：動作全部收掉（以前只收浪子踢） */
    if (!VM.host) { VM.phase = 'serve'; VM.srvId = NET.me; VM.whT = Infinity; VM.srvDl = Infinity; }   // 連線：通知先到、狀態後到也沒關係（不會把等一下發出去的球當成上一球清掉）；等主機吹哨
    if (walk.jserve && walk.jserve.ball && !walk.jserve.hit) ballsGroup.remove(walk.jserve.ball);   // 上一個還沒打完的拋球收掉
    walk.jserve = null; walk.serve = null; walk.charge = null; walk.chargeArm = null;
    if (walk.hold) { camera.remove(walk.hold); walk.hold = null; }
    const [x, z] = vmW(s * 11.5, -s * 1.0); walk.x = x; walk.z = z; vbClearAir();
    const [ax, az] = vmW(0, 0); walk.yaw = Math.atan2(-(ax - x), -(az - z)); walk.pitch = -0.21;   /* 12-23 一站好就是看得到落點圈的角度（同 vbServeView），不用再慢慢往下轉 */
    VM.grabOK = true; grabBall(); VM.grabOK = false;
  }
  function vmAiServe(...a) { return aiEngine().vmAiServe(...a); }
  const FAULT_TEXT = {
    backBlock: n => `後排攔網犯規（${n}在後排）`,
    backAttack: n => `後排攻擊犯規（${n}在後排，要在 3 公尺線後起跳）`,
    serveBlock: n => `攔網發球犯規（${n}攔了發球）`,
    serveAttack: n => `攻擊發球犯規（${n}在前區把高過網的發球直接打回去）`,
    double: n => `連擊（${n} 連續碰兩次）`,
    four: () => '四次擊球（一隊最多碰三次）',
    held: n => `持球（${n}舉球時球在手上停太久）`,
    setDouble: n => `連擊（${n}舉球兩手沒同時碰到）`,
    extTouch: n => `妨礙救球（對方從標誌桿外側救球時，${n}碰到球）`,
    netReturn: n => `觸網（${n}把對方攻擊過來的球直接扣回去，只能攔網）`,
  };
  function vmOnTouch(b, id, kind) {
    b.blkT = kind === 'block' ? performance.now() : 0;   /* 12-07：攔網碰過的球，落點提示放寬（vbAssist） */
    if (b.langzi || kind === 'kick') return; /* WEB-022 裝飾球不計比賽事件。 */
    if (!VM.on || !VM.host) return;
    const team = vmTeamOf(id); if (team < 0 || kind === 'throw') return;
    // 只有比賽球算：發球階段只認輪到的人發出去的那一下；開打之後別顆球（有人手上本來拿著的、場外的）碰到、落地都不算
    if (!touchCounts(VM, id, kind, VM.phase === 'serve' ? vmServer() : null)) return;   /* B2：規則判定在 engine/rules.js */
    VM.steer?.(b, id, kind);   // 體驗場教學：電腦這一下的球改送到要教的地方
    VM.freeHit?.(id, kind);   // 體驗場教完或跳過後，自己第一次碰到球（13-z-trial-teach.js）
    if (VM.wire) {
      VM.wire.dirty = true; VM.wire.hitAt = performance.now();   /* 這一下什麼時候碰的（退掉別人的碰球時記差多少，host.mjs debugClaim） */
      // 2026-12-02 使用者：聽不到別人接球——電腦碰球以前只改上一個事件的 actor（序號沒變，大家當成已經播過），改成給一個新事件（n 區分，不動 seq）
      if (VM.ai.has(id)) VM.wire.event = { seq: VM.wire.order.seq, n: (VM.wire.touchN = (VM.wire.touchN || 0) + 1), actor: id, kind, quality: 0.85, p: [b.m.position.x, b.m.position.y, b.m.position.z] };
      else if (VM.wire.event) VM.wire.event.actor = id;
    }
    vmPerfTouch(id, kind, b);   // WEB-010 戰績
    if (VM.pointLog) vmPLogTouch(id, kind, b);   // 12-22 詳細對戰紀錄：每次碰球記一下站位（只有伺服器裁判）
    if (typeof hlTouch === 'function') hlTouch(id, kind, b.v ? b.v.length() : 0);   // 精華剪輯：誰、什麼時候碰球
    if (VM.phase === 'rally' && VM.ball && balls.includes(VM.ball) && b !== VM.ball) return;
    VM.ball = b; b.spike = null; b.floorHit = null; if (kind !== 'block') b.blkDone = false;
    // 引擎要的事實：後排與否、擊球點高過網沒、起跳點、球離中線多遠（位置都在遊戲這邊算）
    const fact = { team, id, kind, setFault: b.setFault || null };
    const simMate = VM.phase === 'rally' && typeof vmSimMate === 'function' ? vmSimMate(id, kind, b.m.position) : null; if (simMate) fact.with = simMate;   // 隊友同時碰到：算一下（12-17 使用者「算一顆」），球照樣噴
    if (VM.ext) fact.ownSide = vmL(b.m.position.x, b.m.position.z)[0] * vmSide(team) > 0;
    if (VM.phase === 'rally') {
      const attack = kind === 'spike' || kind === 'tip' || kind === 'hit';
      fact.aboveNet = attack && b.m.position.y > NETS[state.net].h + BALL_R;   /* 跟以前一樣：只有攻擊才需要看網高、球的位置 */
      if (fact.aboveNet) fact.ballX = vmL(b.m.position.x, b.m.position.z)[0];
      if (VM.six) {
        const k6 = vm6Idx(id); fact.back = vmSmallCount() ? !vm6Front(id) : k6 === 0 || k6 >= 4;
        if (fact.back && attack && fact.aboveNet) {
          const ai = VM.ai.get(id);
          const exact = ai ? ((ai.y > 0 || ai.vy > 0) && ai.jp ? [ai.jp.x, ai.jp.z] : vmW(ai.x, ai.z)) : id === vmMe() ? (walk.air && walk.air.x0 != null ? [walk.air.x0, walk.air.z0] : null) : b.jump0;   // 起跳點（自己的、或連線的人隨擊球訊息送來的）
          const q = exact ? { x: vmL(exact[0], exact[1])[0] } : VM.ai.has(id) ? null : vmPos(id);
          fact.jumpX = q ? q.x : null; fact.exactJump = !!exact;
        }
      }
    }
    const res = judgeTouch(VM, fact);
    if (res.serveStart) {   // 發球那一下：對方要接，自己這隊不能再碰
      VM.poss = [null, null];
      if (VM.six) { const ov = vm6ServeOverlap(); if (ov) vmPoint(1 - ov.team, ov.why, undefined, null); }
      return;
    }
    if (res.ignored) return;
    if (res.setFaultUsed) b.setFault = null;
    if (res.sim && typeof toast === 'function') toast(`${vmName(id)}和${vmName(simMate)}同時碰球`, 1400);
    if (res.sim && typeof emoBubble === 'function') { emoBubble(id, 'both'); emoBubble(simMate, 'both'); }   /* 12-11：兩個人頭上都跳 🤝（不分先後，下一球誰接都可以） */
    if (res.fault) { vmPoint(1 - team, FAULT_TEXT[res.fault](vmName(id))); return; }
    const block = res.block;
    if (block) { VM.poss[team] = null; if (res.sameTeamBlock) return; }
    if (!block && VM.six) {   // 6 對 6：第一球誰接都好，舉球員（他接了就換舉對／前排的人）舉；舉出去的球照落點找攻擊手
      let P = VM.poss[team]; if (!P) P = VM.poss[team] = { stage: 0, passer: id, setter: null, attacker: null };
      if (VM.touch.n === 1) { P.passer = id; P.setter = vm6SetterFor(team, id); P.attacker = null; } else if (VM.touch.n === 2) { P.setter = id; P.attacker = vm6AttackerFor(team, b, id); if (kind === 'set' && !VM.ai.has(id) && !P.qkJ && VM.ai.has(P.attacker) && VM.role?.[P.attacker] === 'MB') { const tp = vmPredL(vmBallL(b), 2.95); if (tp && tp.t > 1 && Math.abs(tp.z) < 1.4) P.td = true; } }   /* 真人把 3 號位舉高給電腦中間手＝打時間差（以前只有輪盤、而且自己是房主才有） */
      P.stage = VM.touch.n;
    } else if (!block) {
      const mate = VM.team[team].find((x) => x !== id); let P = VM.poss[team]; if (!P) P = VM.poss[team] = { stage: 0, passer: id, setter: mate, attacker: id };
      if (VM.touch.n === 1) { P.passer = id; P.setter = mate; P.attacker = id; } else if (VM.touch.n === 2) { P.setter = id; P.attacker = mate; }   // 兩人同時碰只算一下（12-17），照一般順序
      P.stage = VM.touch.n;
    }
    if (!block && VM.touch.team === team && VM.touch.n === 1 && kind !== 'spike' && kind !== 'tip' && kind !== 'hit') vmGrade(team, b, id);
    if (NET.on) NET.forceSt = true;
  }
  function vmGrade(team, b, id) {
    const sd = vmSide(team), B = vmBallL(b), p = vmPredL(B, 2.3) || vmPredL(B, 1.0) || vmPredL(B, BALL_R);
    let g = 'C', why = '';
    if (!p || Math.sign(p.x) !== sd) why = '直接回對面';
    else if (Math.abs(p.x) > 9.2 || Math.abs(p.z) > 4.7) why = '出界';
    else { const zz = VM.six ? -0.9 : clamp(p.z / sd, -2, 2), dd = Math.hypot(Math.abs(p.x) - 1.8, p.z / sd - zz); g = dd < 1.2 ? 'A' : dd < 3 ? 'B' : 'C'; }
    const P = VM.poss[team]; if (P) { P.grade = g; P.fix = g === 'C'; }
    VM.grade = { s: (VM.grade ? VM.grade.s : 0) + 1, team, g, why };
    if (id && g !== 'C' && !VM.noScore && (MREC.id || vmIsPractice())) mrecPf(id)[g === 'A' ? 'ra' : 'rb']++;
    vmGradeShow(VM.grade);
    if (P && g !== 'A' && p && Math.sign(p.x) === sd) vmFixSetter(team, P, p, id);
  }
  function vmGradeShow(...a) { return S.vmGradeShow ? S.vmGradeShow(...a) : undefined; }
  function vmFixSetter(...a) { return aiEngine().vmFixSetter(...a); }
  function tabPack() { const o = {}; for (const [id, P] of Object.entries(MREC.pf || {})) if (P.k || P.as || P.e) o[id] = [P.k | 0, P.as | 0, P.e | 0]; return o; }
  function vmPoint(win, why, how, who) {   // who＝犯規的人（不一定是最後碰球的人）；null＝誰都不算
    // how：'land' 球落地、'cross' 球過網犯規／標誌桿；沒有＝人的犯規（戰績要分開算）
    if (VM.phase !== 'rally') return;
    const L = VM.hlLast; VM.hlLast = null;   // 得分精華：最後碰球的是得分這一隊＝他打出這一分；對手失誤送分＝null（不重播）
    const by = L && L.team === win ? L.id : null, byK = by ? L.kind : undefined;
    if (VM.pointLog) vmPLogPoint(win, why, how, who, L, by);   // 12-22 詳細對戰紀錄（why＝一進來的原始說明，後面加的「拿下第幾局」不算）
    if (!VM.noScore) vmPerfPoint(win, how, who);   // WEB-010 戰績（教的球不記）
    const r = scorePoint(VM, win);   /* B2：比分、發球權、局數、換場判定在 engine/rules.js */
    if (VM.noScore) VM.sc = [0, 0];   /* 第一場教的那幾球不算分（交接/新手教學重做_1227.md 第 2 項）；教完從 0：0 打，見 13-z-trial-teach.js teachEnd */
    vbAudioEvent('point', win, why, by, byK);   // 哨音（一般／局末長哨／結束）＋觀眾＋DJ（11-z-ambience.js）
    if (r.sideOut) { if (VM.six) vm6Rotate(win); else VM.srvIdx[win]++; }   // 拿回發球權：6 對 6 要輪轉
    let fn = vmSetupServe;
    if (r.setWon) { why += `・${vmTeamLabel(win)}拿下第 ${VM.setNo} 局（局數 ${VM.sets[0]}：${VM.sets[1]}）`; (VM.setLog || (VM.setLog = [])).push([...VM.sc]); }   // 每局比分：結算面板列出來
    if (r.next === 'over') fn = () => vmOver();
    else if (r.next === 'nextSet') { const nx = VM.six ? vm6NextSet : vm2NextSet; fn = () => vmBreakStart(nx); }   /* 12-21 局間休息 30 秒（13-z-set-break.js） */
    else if (r.next === 'swap') fn = () => { vm6Swap(); vmSetupServe(); vmSay('決勝局 8 分換場', 'srv', 2200); };
    vmSay(vmPointMsg(win, why), VM.team[win].includes(vmMe()) ? 'gold' : 'warn', 3000);
    VM.next = { at: VM.t + (VM.noScore ? 2 : by ? 9 + HL_GAP : 3.2), fn, ...(r.next === 'nextSet' || r.next === 'over' ? { end: 1 } : {}) };   // 長等待只給第一球；每一分後恢復一般發球節奏（end：整局打完，不用暫停）
    /* 12-16 使用者「落地到下一球的時間可能變成3秒之類的（不含精華影片）」：精華播完回到現場再給 HL_GAP 秒（可以擊掌）才擺發球位置 */
    /* 12-16 使用者：有精華的球多等（播到球落地＋第一人稱，約 9 秒），所有真人都按跳過就直接發（vmHlSkip） */
    /* 12-30 教的球（noScore）不播重播、死球 2 秒：使用者選「少等一點」，教學 163 秒裡約 119 秒在等 */
    VM.hlWait = by && !VM.noScore ? { next: VM.next, s: new Set() } : null;
    const land = VM.land; VM.land = null;
    vmBroadcast(true, null, { win, why, by, k: byK, sb: tabPack(), ...(land ? { fl: land } : {}) });   // by／k／sb（TAB 戰績板）跟著原本的得分訊息走，不多送訊息
    if (typeof hlOnPoint === 'function') hlOnPoint(win, why, by, byK);
  }
  const vmR1 = (v) => Math.round(v * 10) / 10;
  function vmPLogPos() { const o = {}; for (const id of VM.team.flat()) { if (!id) continue; const q = vmPos(id); if (q) o[id] = [vmR1(q.x), vmR1(q.z)]; } return o; }
  function vmPLogTouch(id, kind, b) {
    const [x, z] = vmL(b.m.position.x, b.m.position.z), P = VM.pSnap, team = vmTeamOf(id);
    const atk = kind !== 'block' || !P ? null : P.kind === 'block' ? P.atk : P.team !== team && ['spike', 'tip', 'hit'].includes(P.kind) ? P.id : null;   // 兩個人一起攔：被攔的攻擊手照傳下去
    VM.pSnap = { id, kind, team, hit: [vmR1(x), vmR1(z)], pos: vmPLogPos(), atk };
  }
  function vmPLogPoint(win, why, how, who, L, by) {
    const S = VM.pSnap; VM.pSnap = null; if (VM.pointLog.length >= 400) return;
    const b = VM.ball, fl = VM.land, land = fl ? vmL(fl[0], fl[1]) : b && b.m ? vmL(b.m.position.x, b.m.position.z) : null;
    const e = { set: VM.setNo || 1, w: win, why: String(why || '').slice(0, 60), kind: L && L.team === win ? L.kind : null, by: by || null, who: who || null, hit: S ? S.hit : null, land: land ? [vmR1(land[0]), vmR1(land[1])] : null, pos: S ? S.pos : vmPLogPos() };
    if (how) e.how = how;
    if (S && S.atk && e.kind === 'block') e.atk = S.atk;
    VM.pointLog.push(e);
  }
  const HL_GAP = 1.5;
  function vmHlSkip(id) {
    const W = VM.hlWait; if (!VM.on || !VM.host || !W || VM.next !== W.next || !id) return;
    W.s.add(id); const hum = VM.team.flat().filter((x) => x && !VM.ai.has(x));
    if (hum.length && hum.every((x) => W.s.has(x))) { W.next.at = Math.min(W.next.at, VM.t + 1.2 + HL_GAP); VM.hlWait = null; }
  }
  function vm2NextSet() {
    VM.setNo++; VM.sc = [0, 0];
    const deciding = VM.sets[0] + VM.sets[1] === VM.bestOf - 1;
    VM.srvTeam = deciding ? (gameRandom() < 0.5 ? 0 : 1) : 1 - (VM.firstSrv || 0); VM.firstSrv = VM.srvTeam;
    vmSetupServe();
    vmSay(`第 ${VM.setNo} 局${deciding ? `（決勝局，先到 ${Math.min(15, VM.to)} 分）` : ''}`, 'srv', 2600);
  }
  function vmMulti() { return !!VM.six || (VM.bestOf || 1) > 1; }
  function vmTeamLabel(t) { return t ? '白隊' : '橘隊'; }
  function vmPointMsg(win, why) { if (VM.noScore) return why; return `${why}・${vmTeamLabel(win)}得分　${VM.sc[0]}：${VM.sc[1]}`; }
  function vmOver() {
    if (TRIAL) { markTrialDone(); teachOver(); VM.phase = 'over'; vmSendResult(); return; }   // 體驗場打完：記在這台裝置，下一場起不教
    if (VS_AI) { VM.phase = 'over'; vmSendResult(); return; }   // 結算面板：再打一場／回大廳（13-z-vs-ai.js）
    vmSendResult();   // WEB-010 戰績（開房比賽才送）
    // 練習房也有 ROOM（練習模式），但練習沒有開房的評分面板：照樣結束這場（回到準備），再顯示比分框（2026-11-18 使用者回報結算面板不見了）
    if (ROOM && !vmIsPractice()) { if (ROOM.isHost) { toast(`比賽結束 ${VM.sc[0]}：${VM.sc[1]}，請重新準備`,4000); ROOM.end(); } return; }
    const multi = vmMulti(), sets = VM.sets ? [...VM.sets] : null, sc = [...VM.sc], my = Math.max(0, vmTeamOf(vmMe())), A = multi ? sets : sc, won = A[my] > A[1 - my], winLabel = vmTeamLabel(A[0] > A[1] ? 0 : 1), m = $('rk-menu');
    const inRoom = !!ROOM;   // 先記好比分、隊名：結束這場（ROOM.end）會把比賽收掉
    if (inRoom) { if (ROOM.isHost) ROOM.end(); } else { VM.phase = 'over'; vmBroadcast(true); }
    const btns = inRoom ? '<button type="button" class="primary" data-vm="close">確定</button>' : `${VM.host ? '<button type="button" class="primary" data-vm="again">再一局</button>' : ''}<button type="button" data-vm="quit">離開比賽</button>`;
    m.innerHTML = `<div class="rk-box"><h3>${won ? '你們贏了！' : `${esc(winLabel)}贏了`}</h3><p class="rk-final">${multi ? `局數 ${sets[0]}：${sets[1]}` : `${sc[0]}：${sc[1]}`}</p>${multi ? `<p class="rk-sub" style="text-align:center">最後一局 ${sc[0]}：${sc[1]}</p>` : ''}<div class="rk-btns">${btns}</div></div>`;
    m.hidden = false; unlockMouse();
    if (typeof hlPanelBtn === 'function') hlPanelBtn(m.querySelector('.rk-btns'), m);   // 得分精華下載
  }
  function vmJudge() {
    if (VM.foul) { if (VM.phase !== 'rally') VM.foul = null; else if (performance.now() - VM.foul.at < 200) return; else { const f = VM.foul; VM.foul = null; vmPoint(1 - f.loser, f.why, 'cross'); return; } }   /* 過網犯規待判（06-interact.js vmCrossCheck） */
    const b = VM.ball; if (!b || !balls.includes(b) || !b.floorHit) return;
    // 連線：落點附近有別的真人玩家時，先等 0.6 秒——他可能在自己的畫面上已經接到了，只是「接到球」的訊息還在路上（收到就取消這次落地）
    if (b.room && !NET.ownBall && !b.floorReport && performance.now() - b.floorT < 500) return;
    if (NET.on && !(b.room && !NET.ownBall) && performance.now() - (b.floorT || 0) < 600) {
      const near = [...VM.team[0], ...VM.team[1]].some((id) => { if (id === vmMe() || VM.ai.has(id)) return false; const q = NET.peers.get(id); return q && Math.hypot(q.x - b.floorHit[0], q.z - b.floorHit[1]) < 3.5 && VM.wire?.downs?.get(id) !== vmWireKey({ round: VM.wire.order.round, seq: VM.wire.order.seq, event: VM.wire.event }); });   /* 1/1 他回報「我這邊落地了、沒碰到」就不用再等他；沒回報（網路卡住、舊網頁）照舊等滿 0.6 秒 */
      if (near) return;
    }
    const [fx, fz] = vmL(b.floorHit[0], b.floorHit[1]), B = { x: fx, z: fz }, L = judgeLanding(B.x, B.z, VM.sg, VM.touch.team, BALL_R);   /* B2 */
    vmMark(b.floorHit[0], b.floorHit[1], L.inside);
    VM.land = [+b.floorHit[0].toFixed(3), +b.floorHit[1].toFixed(3), L.inside ? 1 : 0];   // 跟著得分訊息送給大家（伺服器裁判時每個真人都是加入者，以前看不到落點）
    if (VM.ext) vmPoint(1 - VM.ext.team, '標誌桿外側的球沒救回來', 'cross');   // 不管落在對面場內還是場外
    else if (L.inside) vmPoint(L.winner, '落地得分', 'land');
    else vmPoint(L.winner, 'OUT 出界', 'land');
  }
  function vbBlockFx(...a) { return S.vbBlockFx ? S.vbBlockFx(...a) : undefined; }
  function vbWallFx(...a) { return S.vbWallFx ? S.vbWallFx(...a) : undefined; }
  function vmSimMate(id, kind, p) {
    if (VM.magNoSim) return null;   /* 道具模式磁鐵（07-z-fun-items2）：球是被吸到手上打高的，旁邊站著的隊友不算一起碰（以前會被當成搶球、球噴掉） */
    if (!VM.on || VM.phase !== 'rally' || (kind !== 'bump' && kind !== 'set') || p.y > 2.4) return null;
    const team = vmTeamOf(id); if (team < 0) return null;
    const [lx, lz] = vmL(p.x, p.z); let best = null;
    // 12-25 連線時 VM.touch 停在開局的值，要看同步來的（vmTouchNow）：以前剛接完球的隊友站在旁邊，真人舉球會被當成搶球噴掉。同步的沒帶「哪兩個人同時碰」，last 是空的＝剛同時碰過，其中一個是最後那筆碰球的人
    const T = vmTouchNow(), one = !VM.host && T.team === team && T.last == null ? VM.wire?.latest?.event?.actor : null;
    for (const m of VM.team[team]) {
      if (m === id || (T.team === team && (T.last === m || (T.pair && T.pair.includes(m) && T.pair.includes(id)) || (one && (one === m || one === id))))) continue;   // 剛碰過球的人（例如自己接起來、球還在旁邊）是讓隊友來，不算搶；12-11 剛同時碰球的那一對，其中一個再碰也不算又搶一次
      const ai = VM.ai.get(m); if (ai ? ai.y > 0.05 : m === vmMe() ? !!walk.air : false) continue;   // 跳起來的不算
      const q = vmPos(m); if (!q) continue;
      const d = Math.hypot(q.x - lx, q.z - lz); if (d < 0.75 && (!best || d < best.d)) best = { m, d };
    }
    return best ? best.m : null;
  }
  function vbShankVel(v) {
    const a = gameRandom() * Math.PI * 2, h = 1.2 + gameRandom() * 5, up = 2 + gameRandom() * 5;
    return new THREE.Vector3(Math.cos(a) * h + v.x * 0.25, up, Math.sin(a) * h + v.z * 0.25);
  }
  function vmFxDrop(g) { if (typeof fxDrop === 'function') fxDrop(g); else if (g.parent) g.parent.remove(g); }
  function vmMark(...a) { return S.vmMark ? S.vmMark(...a) : undefined; }
  function vmAiStep(a, dt) { return aiEngine().vmAiStep(a, dt); }
  function vbBlockOutcome(off, low, pow, skill) {
    const centered = off < 0.4, edge = off > 0.42;
    if (low < 0.18 && gameRandom() < 0.45 + 0.35 * pow) return 'top';
    const pStuff = skill * 0.6 * (centered ? 1 : 0.35) * (1 - 0.55 * pow) * (0.5 + 1.0 * low), pOut = (edge ? 0.1 + 0.6 * pow : 0.05) * (1.3 - 0.7 * low), pThrough = 0.32 * pow * (1.2 - skill), r = gameRandom();
    return r < pStuff ? 'stuff' : r < pStuff + pOut ? 'out' : r < pStuff + pOut + pThrough ? 'through' : 'soft';
  }
  const STUFF = { gap: 0.17, vn: 2.4 };
  const TOUCH_OUT = { outKeep: 0.09, outKeepPow: 0.08, outPast: [0.15, 0.7], outLatMax: [2.6, 1.2], topKeep: 0.14, topKeepPow: 0.14, topVy: [2.0, 1.4], powVy: 1.6 };
  function vbBlockApply(b, kind, lx, lz, hz, plane, sd, ex, ez, nx, nz, pow, pan) {
    if (typeof touchEvent === 'function') touchEvent(b.m, 'block');   // A1：攔網碰到球，告訴動畫
    if (pan && kind !== 'stuff') return vbPanBounce(b, kind, lx, lz, hz, plane, sd, ex, ez, nx, nz, pow);
    const p = b.m.position, vl = b.v.x * nx + b.v.z * nz;
    if (kind === 'stuff') {   // 12-29 使用者「攔到之後」容易打到網：以前球只放在對面 1.5 公分（半顆還在網子裡）、斜的扣球彈回去又慢，貼著網掉 → 整顆放到對面、往對面有最低速度
      const at = plane * sd > 0.2 /* 平底鍋離網遠：放在鍋子前面 */ ? plane - sd * (BALL_R + 0.03) : -sd * STUFF.gap, back = at - lx;
      const vn = -sd * Math.max(STUFF.vn, Math.abs(vl) * 0.275), ve = (b.v.x * ex + b.v.z * ez) * 0.55;
      b.v.set(nx * vn + ex * ve, -Math.abs(b.v.y * 0.55) * 0.3 - 2, nz * vn + ez * ve); p.x += nx * back; p.z += nz * back; return '被攔死了！';
    }
    if (kind === 'out') {   // 打手出界：球擦到外側那隻手，力道被吃掉大半，往旁邊輕輕彈起、偏出邊線外 0.6～1.8 m
      const side = Math.sign(lz - hz) || (gameRandom() < 0.5 ? 1 : -1);
      b.v.multiplyScalar(TOUCH_OUT.outKeep + TOUCH_OUT.outKeepPow * pow);
      const vy = 1.2 + gameRandom() * 1.6 + TOUCH_OUT.powVy * pow, t = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0.1, p.y - BALL_R))) / 9.8;
      const vlat = clamp((4.5 + BALL_R + TOUCH_OUT.outPast[0] + gameRandom() * (TOUCH_OUT.outPast[1] - TOUCH_OUT.outPast[0]) * (0.5 + pow) - side * lz) / t, 1.0, TOUCH_OUT.outLatMax[0] + TOUCH_OUT.outLatMax[1] * pow);
      b.v.x += ex * side * vlat; b.v.z += ez * side * vlat; b.v.y = vy;
      const lz2 = lz + (b.v.x * ex + b.v.z * ez) * t, lx2 = lx + (b.v.x * nx + b.v.z * nz) * t;
      return Math.abs(lz2) > 4.5 + BALL_R || Math.abs(lx2) > 9 + BALL_R ? '打手出界！' : '碰手了！';
    }
    if (kind === 'top') { b.v.multiplyScalar(TOUCH_OUT.topKeep + TOUCH_OUT.topKeepPow * pow); b.v.y = TOUCH_OUT.topVy[0] + gameRandom() * TOUCH_OUT.topVy[1] + TOUCH_OUT.powVy * pow; return '擦手彈大！'; }   // 擦過指尖：彈高，繼續往攔網這邊的後場飛
    if (kind === 'through') { b.v.multiplyScalar(0.82); b.v.y -= 0.8; return '打穿攔網！'; }
    b.v.multiplyScalar(0.25); b.v.y = 3 + gameRandom() * 1.5; return '撐起來了';
  }
  const PAN_WORD = '鏘！彈回去了';
  function vbPanBounce(b, kind, lx, lz, hz, plane, sd, ex, ez, nx, nz, pow) {
    const p = b.m.position, back = plane - sd * (BALL_R + 0.03) - lx; p.x += nx * back; p.z += nz * back;   // 球放回鍋面前（跟攔死一樣）
    const vl = Math.abs(b.v.x * nx + b.v.z * nz), vt = b.v.x * ex + b.v.z * ez, out = kind === 'out', side = Math.sign(lz - hz) || (gameRandom() < 0.5 ? 1 : -1);
    const vn = -sd * Math.max(2.5, vl * (out ? 0.2 : 0.3 + 0.2 * pow)), ve = out ? side * (2.5 + gameRandom() * 1.5 + 1.5 * pow) : vt * 0.5, vy = (out ? 1.2 : 2.2) + gameRandom() * 1.4 + pow;
    b.v.set(nx * vn + ex * ve, vy, nz * vn + ez * ve);
    if (!out) return PAN_WORD;
    const t = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0.1, p.y - BALL_R))) / 9.8;
    return Math.abs(lz + ve * t) > 4.5 + BALL_R ? '打手出界！' : '碰手了！';
  }
  const BLK_FX = { stuff: 'stuff', soft: 'soft', through: 'through', out: 'out', top: 'touch', pan: 'soft' };
  function vmBlockTest(b, h) {
    if (!VM.on || !VM.host || VM.phase !== 'rally' || b !== VM.ball || b.blkDone || b.floorHit || VM.foul) return;
    for (const a of VM.ai.values()) {
      if (!a.blk || !a.blk.jumped || a.y < 0.05 || VM.touch.last === a.id) continue;
      const sd = vmSide(a.team), p = b.m.position, [lx, lz] = vmL(p.x, p.z), [l0] = vmL(p.x - b.v.x * h, p.z - b.v.z * h), plane = sd * 0.1;
      if (!((l0 - plane) * (lx - plane) <= 0 && (lx - l0) * sd > 0)) continue;
      const off = Math.abs(lz - (a.z + (a.bs || 0))), top = a.y + 2.7 + BLK_UP, netH = NETS[state.net].h;   // 雙手的中心跟著左右移
      const hw = a.panT > VM.t ? 0.45 * 2.2 : BLK_HW;   // 道具模式平底鍋（a.panT）：攔網跟玩家一樣變寬 2.2 倍
      if (off > hw + BALL_R || p.y > top + BALL_R || p.y < netH - 0.05) continue;   /* 從手上面過去＝打過手；從旁邊過去＝繞過攔網。手寬跟玩家一樣 0.45（2026-11-24 使用者：扣球飛到一半沒人碰卻折一下＝以前 AI 手寬 0.75，球離手很遠也算碰到） */
      const L = vmLv(a), pow = clamp((b.v.length() - 8) / 18, 0, 1), low = clamp((top - p.y) / Math.max(0.3, top - netH), 0, 1);
      const rr = (VM.c.rot * Math.PI) / 180, pan = a.panT > VM.t; let kind = vbBlockOutcome(off * 0.75 / hw, low, pow, L.blockSkill);
      const word = vbBlockApply(b, kind, lx, lz, a.z + (a.bs || 0), plane, sd, Math.sin(rr), Math.cos(rr), Math.cos(rr), -Math.sin(rr), pow, pan); if (word === PAN_WORD) kind = 'pan';
      b.blkDone = true;
      vbImpact(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7)); vbBlockFx(p.clone(), word === '碰手了！' ? 'touch' : BLK_FX[kind], false, vmTeamOf(vmMe()) === 1 - a.team);
      vmOnTouch(b, a.id, 'block');
      if (NET.on) netBallHit(b, 'block', (kind === 'stuff' ? 1 : kind === 'through' ? 0.3 : 0.7));
      /* 12-26 使用者「我就已經有判斷的黃字了又再多跳一個這個感覺很雜」：碰球那裡的黃字（vbBlockFx）就夠，畫面上方不再多跳一行 */
      recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind: 'block' });
      return;
    }
  }
  function vmOppPos(team) { return VM.team[1 - team].map((id) => vmPos(id)).filter(Boolean); }
  const V6_ROLES = ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'];
  const V6_NAME = { S: '舉球', OPP: '舉對', OH: '大砲', MB: '中間手' }, V6_TAG = { S: 'S', OPP: 'OP', OH: 'OH', MB: 'M' };
  const V6_COLORS = [['#30A46C', '#12A594', '#46A758', '#29A383', '#3D9A50', '#5BB98B'], ['#E5484D', '#F76B15', '#D6409F', '#E54666', '#C2410C', '#DC3E42']];
  const V6_BASE = [[6.8, -3], [2.2, -3], [2.2, 0], [2.2, 3], [6.8, 3], [7.4, 0]];
  const vm6Idx = (id) => { for (const t of [0, 1]) { const k = VM.rot && VM.rot[t] ? VM.rot[t].indexOf(id) : -1; if (k >= 0) return k; } return -1; };
  const vm6Front = (id) => { const k = vm6Idx(id); return vmSmallCount() ? (vmSmallCount() === 1 || !!CourtFormations.get(vmSmallCount())[k]?.front) : k >= 1 && k <= 3; };
  const vm6P = (team, d, L) => { const sd = vmSide(team); return { x: sd * d, z: sd * L }; };
  function vm6Start(c, sg, asg = {}, seats = null) {
    globalThis.VBTutorial?.stop();
    const count = seats ? seats[0].length : 6;
    if (VM.npc || VB.npc) vbNpcToggle();
    vmStop(true);
    STA.v = 1; STA.lock = false;
    Object.assign(VM, { on: true, host: true, hostId: vmMe(), srvDone: false, brk: null, six: true, c, sg, sg0: sg, asg0: asg, to: VM_OPT.to6, bestOf: VM_OPT.sets, sets: [0, 0], setLog: [], setNo: 1, swap8: false, sc: [0, 0], call: null, phase: 'idle', srvIdx: [0, 0], ball: null, touch: { team: -1, n: 0, last: null }, poss: [null, null], t: 0, next: null, srvSeq: 0, names: {}, formC: {}, rotN: [1, 1] });
    // 每隊 6 個號位的角色固定（輪轉表）；真人坐進自己選的角色，重複的就往後排到空的位置，其他 AI 補
    const humans = seats ? [[],[]] : [[{ id: vmMe(), role: VM_OPT.role }], []], clash = [];
    for (const [id, q] of Object.entries(asg)) if (q && q.team >= 0 && NET.peers.has(id)) humans[q.team].push({ id, role: q.role });
    const used = new Set([myChar()]); VM.chars = {}; VM.role = {}; VM.rot = [[], []];
    for (const t of [0, 1]) {
      const slot = seats ? seats[t].slice() : Array(6).fill(null);
      for (const h of humans[t].slice(0, 6)) {
        let k = V6_ROLES.findIndex((r, i) => r === h.role && !slot[i]);
        if (k < 0) { k = slot.findIndex((x) => !x); clash.push(`${h.id === vmMe() ? '你' : (NET.peers.get(h.id) || {}).n || '球友'}→${V6_NAME[V6_ROLES[k]]}`); }
        slot[k] = h.id;
      }
      for (let k = 0; k < count; k++) {
        if (!slot[k]) { const id = `ai${t}${k}`, ch = vmPickChar(used); VM.chars[id] = ch; slot[k] = id; vmMkAi(id, t, count === 6 ? `AI・${V6_TAG[V6_ROLES[k]]}` : `AI・${k+1}`, V6_COLORS[t][k], ch); }
        if (count === 6) VM.role[slot[k]] = V6_ROLES[k];
      }
      VM.rot[t] = slot;
    }
    for (const t of [0, 1]) for (const id of VM.rot[t]) if (!VM.ai.has(id) && id !== vmMe()) VM.names[id] = (NET.peers.get(id) || {}).n || '球友';
    VM.team = VM.rot.map((r) => r.slice()); VM.rot0 = VM.rot.map((r) => r.slice());
    VM.tactics = count === 6 && (ROOM ? ROOM.snapshot.tactics : VM_OPT.tactics) === 'rotation' ? 'rotation' : 'roles';
    vm6SyncRotationRoles();
    VM.srvTeam = gameRandom() < 0.5 ? 0 : 1; VM.firstSrv = VM.srvTeam;   // 擲硬幣決定誰先發球
    for (const a of VM.ai.values()) { const f = vm6Spot(a.team, a.id, 'defense'); a.x = a.tx = f.x; a.z = a.tz = f.z; }
    VM.cupTo = typeof VM_CUPTO !== 'undefined' && VM_CUPTO; VM.toN = [0, 0]; VM.toQ = null; VM.toSet = VM.setNo; VM.toC = null; VM.toQc = null;   // 12-22 盃賽暫停（13-z-set-break.js）
    VM.startData = { e: 'start', ts: VB.ts, c: c.id, sg, team: VM.team, names: { ...VM.names, [vmMe()]: NET.name }, chars: VM.chars, bids: vmBotBids(), to: VM.to, cw: [c.x, c.z, c.rot], stacfg: STA_CFG, six: { rot: VM.rot, role: VM.role, bestOf: VM.bestOf, colors: Object.fromEntries([...VM.ai.values()].map((a) => [a.id, a.color])) }, ...(VM.cupTo ? { cupTo: 1 } : {}) };
    mrecRoles();
    VM.startData.six.tactics = VM.tactics;
    if (NET.on && globalThis.VBMatchSync) vmWireInit(true);
    if (NET.on) NET.tx.publish('vm', VM.startData);
    $('rk-menu').hidden = true; $('vm-hud').hidden = false; $('walk-ui').classList.add('vm'); peerTagsAll();
    VM.firstServePending = true;
    vmSetupServe();
    if (count !== 6) { toast(`${count} 對 ${count} 開始${roomSpectator() ? ' · 你是觀眾' : ' · '+vmSmallLabel(vmMe())}`,3600); return; }
    toast(roomSpectator() ? '6 對 6 開始 · 你是觀眾' : `6 對 6 開始！${VM.bestOf > 1 ? (VM.bestOf === 3 ? '三戰兩勝・' : '五戰三勝・') : ''}每局 ${VM.to} 分・你是${V6_NAME[VM.role[vmMe()]]}（${vm6Idx(vmMe()) + 1} 號位，${vm6Front(vmMe()) ? '前排' : '後排'}）${clash.length ? '・位置重複，改成：' + clash.join('、') : ''}`, 3600);
  }
  function vm6Rotate(t) {
    if (vmSmallCount()) { VM.rot[t] = CourtFormations.rotate(VM.rot[t]); VM.rotN[t] = VM.rotN[t] % vmSmallCount() + 1; VM.formC = {}; if (VM.rot[t].includes(vmMe())) vm6RotToast(); return; } // WEB003B
  
    const meK = vm6Idx(vmMe()), mine = VM.rot[t].includes(vmMe());
    VM.rot[t] = VM.rot[t].slice(1).concat(VM.rot[t][0]); VM.rotN[t] = (VM.rotN[t] % 6) + 1; VM.formC = {};
    vm6SyncRotationRoles();
    if (mine && meK >= 0) vm6RotToast();
  }
  function vm6RotToast(...a) { return S.vm6RotToast ? S.vm6RotToast(...a) : undefined; }
  function vm6NextSet() {
    VM.setNo++; VM.sc = [0, 0]; VM.swap8 = false;
    VM.rot = VM.rot0.map((r) => r.slice()); VM.rotN = [1, 1]; VM.formC = {};
    vm6SyncRotationRoles();
    const deciding = VM.bestOf > 1 && VM.sets[0] + VM.sets[1] === VM.bestOf - 1;
    VM.srvTeam = deciding ? (gameRandom() < 0.5 ? 0 : 1) : 1 - VM.firstSrv; VM.firstSrv = VM.srvTeam;
    vm6Swap(); vmSetupServe();
    vmSay(`第 ${VM.setNo} 局${deciding ? '（決勝局，先到 15 分）' : ''}・換場`, 'srv', 2600);
  }
  function vm6Swap() { VM.sg = -VM.sg; for (const a of VM.ai.values()) { a.x = -a.x; a.tx = -a.tx; a.vx = -a.vx; } VM.formC = {}; }
  function vm6Spot(...a) { return aiEngine().vm6Spot(...a); }
  function vm6PlaceHumans(srv) {
    const spots = {};
    for (const t of [0, 1]) for (const id of VM.rot[t]) { if (VM.ai.has(id) || id === srv) continue; const f = vm6Spot(t, id, 'serve'); spots[id] = [+f.x.toFixed(2), +f.z.toFixed(2)]; }
    vm6GoHome(spots[vmMe()]);
    if (NET.on) NET.tx.publish('vm', { e: 'form', spots, seq: VM.srvSeq });
  }
  function vm6GoSpot(...a) { return aiEngine().vm6GoSpot(...a); }
  function vm6GoHome(sp) { if (sp && VM.on && emoLater(() => vm6GoSpot(sp))) return; vm6GoSpot(sp); }
  function vm6Overlap() {
    if (vmSmallCount()) return vmSmallOverlap(); // WEB003B
    if (VM.tactics === 'rotation') return null;
  
    for (const t of [1 - VM.srvTeam]) {   // 發球方整隊不判越位，只判接發球那一隊
      const rot = VM.rot[t], sd = vmSide(t), at = (id) => { const a = VM.ai.get(id); if (a) return { d: Math.abs(a.tx), L: a.tz / sd }; const q = vmPos(id); return q ? { d: Math.abs(q.x), L: q.z / sd } : null; };
      const skip = (k) => t === VM.srvTeam && k === 0, both = (i, j) => VM.ai.has(rot[i]) && VM.ai.has(rot[j]);
      for (const [b, f] of [[0, 1], [5, 2], [4, 3]]) {
        if (both(b, f) || skip(b)) continue;
        const B = at(rot[b]), F = at(rot[f]); if (!B || !F) continue;
        if (B.d < F.d - 0.15) return { team: t, why: `位置錯誤（前後越位：${vmName(rot[b])}在 ${b + 1} 號位，要站在 ${f + 1} 號位${vmName(rot[f])}的後面）` };
      }
      for (const [r, l] of [[1, 2], [2, 3], [0, 5], [5, 4]]) {   // [右邊的號位, 左邊的號位]（索引）
        if (both(r, l) || skip(r) || skip(l)) continue;
        const R = at(rot[r]), Lf = at(rot[l]); if (!R || !Lf) continue;
        if (R.L > Lf.L + 0.15) return { team: t, why: `位置錯誤（左右越位：${vmName(rot[r])}在 ${r + 1} 號位，要站在 ${l + 1} 號位${vmName(rot[l])}的右邊）` };
      }
    }
    return null;
  }
  function vmTossOut(srv = vmServer()) {
    const a = VM.ai.get(srv);
    if (a) { const e = a.srvPlan ? VM.t - a.srvPlan.t0 - AI_TOSS_REL : !VM.host && a.tossT0 != null ? (performance.now() - a.tossT0) / 1000 - AI_TOSS_REL : -1; return e >= 0 ? e : null; }   // 主機看電腦的發球計畫；加入的人看送來的拋球時間
    if (srv === vmMe()) { if (walk.serve) return walk.serve.t; const e = walk.jserve ? walk.jserve.t - JS_REL : -1; return e >= 0 ? e : null; }
    const T = NET.peers.get(srv)?.tossP, e = T && !T.end ? (performance.now() - T.t0) / 1000 - JS_REL : -1;   // 連線的人：出手點、拋了幾秒跟著狀態送來（peerTossSync）
    return e >= 0 && e < 4 ? e : null;
  }
  function vm6TossMark() {   // 主機每一格（發球階段）
    if (VM.tossOv && VM.tossOv.seq === VM.srvSeq) return;
    if (vmTossOut() == null) return;
    const ov = vm6Overlap(), free = ov && VM.team[ov.team].some((id) => !VM.ai.has(id) && emoBusy(id));   // 那一隊有人正在做動作被球拋出去打斷：這球不判越位
    VM.tossOv = { seq: VM.srvSeq, ov: free ? null : ov };
  }
  function vm6ServeOverlap() { const m = VM.tossOv; return m && m.seq === VM.srvSeq ? m.ov : vm6Overlap(); }
  function vm6SetterFor(...a) { return aiEngine().vm6SetterFor(...a); }
  function vm6AttackerFor(...a) { return aiEngine().vm6AttackerFor(...a); }
  let TUT_GLOW_TEX = null;
  function tutGlowTex() {
    if (TUT_GLOW_TEX) return TUT_GLOW_TEX;
    const c = document.createElement('canvas'); c.width = 128; c.height = 2; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 0);
    for (const [k, v] of [[0, 0], [0.12, 0.75], [0.5, 1], [0.92, 1], [1, 0.55]]) g.addColorStop(k, `rgba(255,255,255,${v})`);
    x.fillStyle = g; x.fillRect(0, 0, 128, 2); TUT_GLOW_TEX = new THREE.CanvasTexture(c); return TUT_GLOW_TEX;
  }
  function tutGlowPath(pts, color) {
    const g = new THREE.Group(); g.userData.noPick = true; if (pts.length < 2) return g;
    const curve = new THREE.CatmullRomCurve3(pts), n = Math.max(24, pts.length * 2), col = new THREE.Color(color);
    const mat = (o, add) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, alphaMap: tutGlowTex(), depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.075, 10, false), mat(0.22, false)), core = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.022, 8, false), mat(0.95, true));
    core.material.color.lerp(new THREE.Color('#FFFFFF'), 0.35); glow.renderOrder = 12; core.renderOrder = 13;
    const dots = []; for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(0.9, true)); d.material.alphaMap = null; d.renderOrder = 14; dots.push(d); g.add(d); }
    g.add(glow, core); for (const o of g.children) o.userData.noPick = true;
    core.onBeforeRender = () => { const t = performance.now() / 1600; dots.forEach((d, i) => { const u = (t + i / 3) % 1; curve.getPointAt(u, d.position); const s = Math.sin(u * Math.PI); d.scale.setScalar(0.4 + 0.6 * s); d.material.opacity = 0.9 * s; d.updateMatrixWorld(); }); };
    return g;
  }
  function tutGlowDrop(o) { o.removeFromParent(); o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
  function vmNums2(a) { return Array.isArray(a) && a.length === 2 && a.every((x) => Number.isFinite(x)) ? [Math.max(0, a[0] | 0), Math.max(0, a[1] | 0)] : null; }
  function vm6Apply(d) {
    const before = vm6Idx(vmMe());
    VM.rot = d.rot; VM.sets = vmNums2(d.sets) || VM.sets || [0, 0]; VM.setNo = Math.max(1, Math.min(9, d.setNo | 0)); VM.rotN = vmNums2(d.rn) || VM.rotN;
    if (d.tactics) VM.tactics = d.tactics;
    vm6SyncRotationRoles();
    const now = vm6Idx(vmMe()); if (before >= 0 && now !== before) vm6RotToast();
  }
  function vmUpdate(dt) {
    if (!VM.on) return;
    VM.t += dt;
    if (VM.host) {
      if (!state.items.some((i) => i.id === VM.c.id)) { vmStop(); toast('球場被改掉了，比賽結束'); return; }
      if (VM.next && VM.t >= VM.next.at) { const f = VM.next.fn; VM.next = null; f(); }
      if (VM.phase === 'serve') vmServeClock();
      if (VM.phase === 'serve' && VM.six) vm6TossMark();   /* 12-23 球離手那一刻記站位（越位） */
      if (VM.brk) vmBreakTick();   /* 12-21 局間休息：每 5 秒補送倒數 */
      if (VM.toQ != null) vmToTry();   /* 12-22 盃賽暫停：這球打完（死球）才停 */
      if (VM.phase === 'rally') vmJudgePenetration();
      if (VM.phase === 'rally') vmJudge();
      if (VM.ball) for (const q of balls.slice()) if (q !== VM.ball && !q.room) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
      for (const a of VM.ai.values()) vmAiStep(a, dt);
    }
    vmRenderAi(dt);
    vmMissStep(dt);
    vbWallFx();
  }
  function vmAiSnapshot(a, row, now) {
    const [id, x, z, y, pose, sta, bs, jp, stamp] = row;
    const buf = a.netBuf || (a.netBuf = []), last = buf[buf.length - 1];
    if (last && stamp != null && last.stamp != null && stamp <= last.stamp) return;
    if (last) a.netGap = (a.netGap || 150) * 0.85 + Math.min(500, now - last.arrival) * 0.15;
    if (a.netOffset == null && stamp != null) a.netOffset = now - stamp * 1000;
    const t = stamp == null ? now : stamp * 1000 + a.netOffset;
    buf.push({ t, arrival: now, stamp, x, z, y, pose, sta, bs });
    while (buf.length > 2 && buf[1].t < t - 1000) buf.shift();
    a.netY = y; a.wx = x; a.wz = z; a.wfNet = row[9] === 1; if (a.wfNet && VM.ball?.dvHold?.id === id) VM.ball.dvHold = null;   // 撲空：球別停在他手邊
    const toss = pose === 25 || pose === 26;
    if (stamp != null) { const L = a.netLates || (a.netLates = []); L.push(now - stamp * 1000); if (L.length > 12) L.shift(); if (toss) a.srvD = L.slice().sort((p, q) => p - q)[L.length >> 1]; }   // srvD＝這陣子的消息平常什麼時候到（中間值）：發球照這個時間畫，見 vmTossE
    if (toss && (!last || last.pose !== pose)) { a._tossP0 = null; a.tossE = null; }   // 新的一次拋球：不能沿用上一次的起點
    // 電腦開始拋球：伺服器有送「拋了幾秒」（bs，負的＝會轉的高拋）就照它；沒有（舊伺服器，發球時 0.2 秒才送一次）就估在兩筆中間開始 → 拋起來的球才會剛好在真的發出去那一刻掉到手上
    if (pose === 25 || pose === 26) {
      const lat = netLat(VM.hostId) * 1000;
      if (bs) { const t0 = now - lat - Math.abs(bs) * 1000; a.tossT0 = last && last.pose === pose && a.tossT0 != null ? Math.min(a.tossT0, t0) : t0; a.tossSpin = bs < 0; }
      else if (!last || last.pose !== pose) { a.tossT0 = now - lat - (last ? clamp(now - last.arrival, 0, 200) / 2 : 0); a.tossSpin = pose === 26; }
      a.tossD0 = bs && stamp != null ? a.srvD + stamp * 1000 - Math.abs(bs) * 1000 - 10 : null;   /* 10 毫秒：打出去的消息到的那一格，畫面上是上一格的球 */
    } else a.tossT0 = a.tossD0 = null;
    if (jp && jp.s > (a.jpS || 0)) {
      a.jpS = jp.s; a.netLanded = false;
      const srv = a.srvD != null, age = srv ? Math.max(0, (now - a.srvD) / 1000 - jp.t) : Math.max(0, (stamp ?? jp.t) - jp.t) + netLat(VM.hostId);
      a.netJump = { ...jp, age }; if (srv) { a.netJump.srv = true; const v = Math.hypot(jp.vx || 0, jp.vz || 0); if (v > AI_TOSS_RUN.air) { a.netJump.vx *= AI_TOSS_RUN.air / v; a.netJump.vz *= AI_TOSS_RUN.air / v; } }   // 助跑跳發：送來的是起跳前衝的速度，空中其實慢一半多；照送來的畫，人會比球超前 1 公尺
    }
  }
  const vmTouchNow = () => VM.host ? VM.touch || {} : VM.tc ? { team: VM.tc[0], n: VM.tc[1], last: VM.tc[2], blk: !!VM.tc[3] } : VM.srvId ? { team: vmTeamOf(VM.srvId), n: 3, last: VM.srvId, serve: true } : { team: -1, n: 0, last: null };
  const vmPosNow = (id) => vmPos(id);
  const AI_TOSS_T = [0.95, 1.05], AI_TOSS_REL = 0.28;
  const vmRoundNow = () => (VM.wire && VM.wire.order ? VM.wire.order.round : VM.srvSeq);
  function tossDrop(P, p1, v, h) {
    const g = 9.8, hl = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * g * (p1.y - BALL_R)))) / g, r = h - hl;
    P.copy(p1).addScaledVector(v, r > 0 ? hl + 0.4 * (1 - Math.exp(-r / 0.4)) : h);
    if (r <= 0) { P.y -= 4.9 * h * h; return false; }
    P.y = BALL_R; if (typeof BALL_OPEN !== 'undefined' && BALL_OPEN.sand) return true;   // 沙灘、稻田、雪地：不彈
    for (let k = 0, u = (g * hl - v.y) * 0.5, t = r; k < 4; k++, u *= 0.5) { const d = 2 * u / g; if (t < d) { P.y += u * t - 4.9 * t * t; break; } t -= d; }
    return true;
  }
  function vmMissClear() { const M = VM.missB; if (M) { ballsGroup.remove(M.m); VM.missB = null; } }
  function vmMissStep(dt) {
    const M = VM.missB; if (!M) return;
    if (!VM.on || M.rd !== vmRoundNow() || VM.ball && balls.includes(VM.ball)) { vmMissClear(); return; }
    M.h += dt; tossDrop(M.m.position, M.p1, M.v, M.h);
  }
  function peerTossSync(...a) { return S.peerTossSync ? S.peerTossSync(...a) : undefined; }
  function peerTossDraw(...a) { return S.peerTossDraw ? S.peerTossDraw(...a) : undefined; }
  function tossHandoff(...a) { return S.tossHandoff ? S.tossHandoff(...a) : undefined; }
  const AI_TOSS_RUN = { T: 1.7, d: 2.65, x: 10.6, go: 0.59, up: 1.25, v: 4.8, air: 2.2 };
  function vmRenderAi(...a) { return S.vmRenderAi ? S.vmRenderAi(...a) : undefined; }
  function vmStatePayload() {
    const matchBall = VM.ball && balls.includes(VM.ball) ? VM.ball : balls.find(b => b.room);
    const watch = { t: VM.t, ball: matchBall ? matchBall.m.position.toArray() : null, rally: VM.srvSeq };
    const ai = FAST_ST.skip ? [] : [...VM.ai.values()].map((a) => { const [x, z] = vmW(a.x, a.z); return [a.id, +x.toFixed(2), +z.toFixed(2), +a.y.toFixed(2), a.swingT > 0 || a.y > 0 ? a.pose : a.appr ? 13 : 0, +(a.sta ?? 1).toFixed(2), a.bs ? +a.bs.toFixed(2) : 0, a.jp || null, VM.t, ...(a.wf > VM.t ? [1] : [])]; });   /* 最後那個 1＝這次撲空（舊網頁看不到就照舊） */
    return { watch, lz: [VM.langziMatch, VM.srvSeq], sc: VM.sc, ph: VM.phase, srv: vmServer(), ai, sg: VM.sg, six: VM.six ? { rot: VM.rot, sets: VM.sets, setNo: VM.setNo, rn: VM.rotN, tactics: VM.tactics } : undefined, s2: !VM.six && VM.bestOf > 1 ? [VM.sets[0], VM.sets[1], VM.setNo, VM.bestOf] : undefined,   /* 2 對 2 多局：局數、第幾局、幾戰幾勝 */ tc: VM.phase === 'rally' && VM.touch.team >= 0 && !VM.touch.serve ? [VM.touch.team, VM.touch.n, VM.touch.last, VM.touch.blk ? 1 : 0] : undefined, x: VM.ext ? [VM.ext.team, VM.ext.out] : undefined, setter: VM.poss?.map(p=>p?.setter||null), gr: VM.grade ? [VM.grade.s, VM.grade.team, VM.grade.g, VM.grade.why] : undefined };
  }
  function vmWatchSnapshot(frame) {
    if (!VM.watchFrames) {
      vmClearBalls();
      VM.watchFrames = [];
      VM.watchOffset = performance.now() - frame.t * 1000;
    }
    const frames = VM.watchFrames;
    if (frames.length && frame.t <= frames[frames.length - 1].t) return;
    frames.push(frame);
    while (frames.length > 2 && frames[1].t < frame.t - 2) frames.shift();
    if (!VM.watchBall || !balls.includes(VM.watchBall)) {
      const mesh = newBallMesh();
      const ball = { m: mesh, v: new THREE.Vector3(), rest: 0, room: true, watchOnly: true };
      mesh.userData.ball = ball; mesh.visible = false;
      ballsGroup.add(mesh); balls.push(ball); VM.watchBall = ball;
    }
  }
  function vmWatchBallFrame(ball) {
    const frames = VM.watchFrames;
    if (!frames?.length) { ball.m.visible = false; return; }
    const time = (vmWireNow() - VM.watchOffset - 225) / 1000;   /* 跟觀戰的人（vmAiPlayback）同一個時間 */
    let left = frames[0], right = left;
    for (const frame of frames) { if (frame.t <= time) left = frame; right = frame; if (frame.t >= time) break; }
    ball.m.visible = !!left.ball;
    if (!left.ball) return;
    const fraction = right.ball && right.rally === left.rally && right.t > left.t ? clamp((time - left.t) / (right.t - left.t), 0, 1) : 0;
    ball.m.position.set(...left.ball);
    if (fraction) ball.m.position.lerp(new THREE.Vector3(...right.ball), fraction);
  }
  function vmBroadcast(force, msg, pt) {
    if (!NET.on || !VM.host) return;
    if (VM.wire && force) VM.wire.dirty = true;
    if (msg || pt) NET.vmPend = { msg: msg || undefined, pt: pt || undefined };
    if (force) NET.forceSt = true;
  }
  function vmSideAt(id, lx) { const t = vmTeamOf(id); if (t >= 0 && Number.isFinite(lx) && lx) VM.sg = (t === 0 ? 1 : -1) * Math.sign(lx); }
  function vmOnNet(d, from) {
    if (netRanked() && ['start', 'end', 'result'].includes(d.e) && from !== 'srv') return;
    // 結算只收目前這場的裁判；本機接手後，舊伺服器的結果不能結束新比賽。
    if (d.e === 'result' && (VM.host || from !== VM.hostId || (d.session && d.session !== (VM.wire?.session ?? (VM.subMe ? VM.subSes : null))))) return;   /* 12-24 電腦代打中打完：這時沒有 VM.wire，用被代打前那場的代號對，不然看不到結算、卡在空場地 */
    if (d.e === 'result' && VM.subMe) { VM.subMe = false; clearTimeout(VM.backT); vmAwayNote(); d = { ...d, subEnd: true }; }   /* subEnd：打完時還是電腦代打（結算寫為什麼沒加分、沒經驗） */
    if (d.e === 'result' && d.id && VM.resultId === d.id) return;
    if (d.e === 'result' && from === 'srv' && Array.isArray(d.sc) && d.sc.length === 2) { VM.phase = 'over'; if (typeof toBtn === 'function') toBtn(); VM.resultId = d.id; VM.sc = vmNums2(d.sc) || VM.sc; if (vmNums2(d.sets)) VM.sets = vmNums2(d.sets); try { drawScore(); } catch (_) { /* 計分板還沒建好 */ } }   // 結算以伺服器的比分為準，左上角計分板也改成一樣（2026-11-20 使用者：畫面 5:5、結算卻判輸）
    if (d.e === 'result') { if (from === 'srv') VM.srvDone = true; /* 伺服器打完了：不要再當成伺服器斷線而改由房主接手開新的一場 */ if (!ROOM || from === ROOM.host || from === 'srv') vmGotResult(d); return; }   // WEB-010 戰績（B5：伺服器裁判的也收）   // WEB-010 戰績
    if (from === 'srv' && ROOM && ROOM.snapshot?.flow?.phase !== 'playing' && d.e !== 'result' && !netRanked()) return;   /* 積分賽一律收伺服器的（連回比賽時房間可能只剩自己＝等待；伺服器打完才不會再送） */   /* 房間已經結束比賽：伺服器晚到的開賽、狀態都不收 */
    if (ROOM && (d.e === 'start' || d.e === 'end') && from !== ROOM.host && from !== 'srv') return;   /* B5：伺服器（srv）開的比賽也收 */
    if (d.e === 'start') {
      if (VM.on && NET.srvStalled && !VM.host && from === 'srv' && VM.hostId === 'srv' && d.session && VM.wire && d.session !== VM.wire.session) { NET.srvStalled = false; vmStop(true); }   /* 12-24 收不到資料是因為台北已經換了一場（有人重開）：跟上新的那場 */
      if (VM.on && VM.subMe && !d.subs?.[vmMe()]) vmStop(true);   // 換回本人那一則剛好漏掉
      if (VM.on) return;
      const c = state.items.find((i) => i.id === d.c) || (d.cw ? { id: d.c, type: 'vb', x: d.cw[0], z: d.cw[1], rot: d.cw[2] } : null); if (!c) return;
      mrecReset(''); VM.sb = null;   // 真正接受新比賽才清統計，重送開賽資料不清。
      if (Number.isFinite(d.ts) && d.ts >= 0.5 && d.ts <= 1) VB.ts = d.ts;   // 2026-12-07：一場所有人用開賽的球速（天梯由伺服器照分數決定）
      vmStop(true);
      BRK.on = false; brkUi();   /* 12-21 新的一場：收起局間休息 */
      VM.cupTo = !!d.cupTo; VM.toC = null; VM.toQc = null;   /* 12-22 盃賽才有暫停鍵 */
      Object.assign(VM, { on: true, host: false, srvDone: false, hostId: from, c, sg: d.sg, to: d.to, sc: [0, 0], phase: 'serve', team: d.team, names: d.names || {}, t: 0, chars: d.chars || {}, six: !!d.six, rot: d.six ? d.six.rot : null, role: d.six ? d.six.role : {}, bestOf: d.six ? d.six.bestOf : 1, sets: [0, 0], setNo: 1, rotN: [1, 1], stacfg: d.stacfg || null });
      VM.names = { ...VM.names }; for (const id of [...d.team[0], ...d.team[1]]) if (id && !/^ai/.test(id) && NET.peers.get(id)?.n) VM.names[id] = NET.peers.get(id).n;   /* 伺服器開賽時不知道暱稱（名單寫「球友」）：真人一律用自己這邊知道的暱稱 */
      if (d.wire === 2 && globalThis.VBMatchSync) vmWireInit(false, d);
      VM.tactics = d.six?.tactics === 'rotation' ? 'rotation' : 'roles';
      vm6SyncRotationRoles();
      // Ball speed is owned by room-settings, independent of the match simulation host.
      VM_BOTS = d.bids && typeof d.bids === 'object' ? Object.fromEntries(Object.entries(d.bids).map(([id, bid]) => [id, { bid }])) : {};   // 12-14：電腦的外觀照 AI 帳號（vmMkAi），跟大廳、載入畫面同一個人
      const colors = { aiT: '#30A46C', ai1: '#E5484D', ai2: '#F76B15', ...(d.six ? d.six.colors : {}) };
      for (const id of [...d.team[0], ...d.team[1]]) if (/^ai/.test(id)) { const a = vmMkAi(id, d.team[0].includes(id) ? 0 : 1, d.names[id] || id, colors[id] || '#E5484D', d.chars && d.chars[id]); a.wx = null; }
      if (netRanked() && !window.__rankedPlacementReady) { rankedPlacedOnCourt = true; window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }   /* 12-10：連回比賽收到開賽資料＝進場完成（不用等房間選位） */
      VM.placeMe = netRanked() && vmTeamOf(vmMe()) >= 0;   /* 12-11 玩家回報：中離後連回比賽被放在場下、上不了場 → 收到第一筆比賽狀態（換邊、輪轉都更新了）時把自己放回場上（vmPlaceMeBack） */
      VM.subMe = false; clearTimeout(VM.backT);   // 重新開始（被代打後換回來）：自己不再是電腦
      if (d.subs && typeof d.subs === 'object') for (const [id, nm] of Object.entries(d.subs)) vmSubAi(id, nm, false, d.subLooks && d.subLooks[id]);   /* 12-09：途中重新進來，已經由電腦接手的人也換成電腦 */
      $('vm-hud').hidden = false; $('walk-ui').classList.add('vm'); vmClearBalls(); vmDropHeld(); peerTagsAll(); if (typeof toBtn === 'function') toBtn();   /* 12-22 盃賽暫停鍵 */
      const mode = `${d.team[0].length} 對 ${d.team[0].length}`, host = (NET.peers.get(from) || {}).n || '房主';
      toast(d.team[0].includes(NET.me) ? `${host} 開了 ${mode}，你們一隊！${vmSmallCount() ? vmSmallLabel(NET.me) : d.six ? `你是${V6_NAME[VM.role[NET.me]]}` : ''}` : d.team[1].includes(NET.me) ? `${host} 開了 ${mode}，你在對面那一隊！${vmSmallCount() ? vmSmallLabel(NET.me) : d.six ? `你是${V6_NAME[VM.role[NET.me]]}` : ''}` : `旁邊開打 ${mode} 了（你在旁邊看）`, 3000);
      return;
    }
    if (d.e === 'brkR' || d.e === 'brkP' || d.e === 'brkA' || d.e === 'toR') { if (VM.on && VM.host) vmBreakMsg(d, from); return; }   /* 12-21 局間休息：準備好了／換位置（12-22 盃賽暫停 toR；12-26 brkA 回答隊友的交換申請） */
    if (d.e === 'to') { if (!VM.host && VM.on && from === VM.hostId) toRecv(d); return; }   /* 12-22 盃賽暫停：每隊用了幾次 */
    if (d.e === 'brk') { if (!VM.host && VM.on && from === VM.hostId) brkRecv(d); return; }
    if (VM.on && VM.host && d.e === 'noBall') { if (from === d.id && VM.phase === 'serve') console.log('[發球沒球]', from, JSON.stringify({ sc: VM.sc, round: d.round, srv: vmServer(), info: d.info })); return; }   /* 12-10 查「輪到發球沒球」的原因 */
    if (VM.on && VM.host && d.e === 'srvMiss') {   // 加入的人跳發拋了沒打到
      if (VM.phase === 'serve' && from === vmServer()) { const team = vmTeamOf(from); VM.phase = 'rally'; VM.touch = { team, n: 3, last: from, serve: true }; vmPoint(1 - team, `發球失誤（${vmName(from)}拋了沒打到）`, undefined, from); }
      return;
    }
    if (!VM.on || VM.host || from !== VM.hostId) return;
    if (d.e === 'st') VM.lastStT = performance.now();
    if (d.e === 'st') {
      if (Array.isArray(d.lz)) [VM.langziMatch, VM.langziSeq] = d.lz; /* WEB-022 死球訊息所屬的比賽與發球輪次。 */
      // 新的一球：清掉場上的球；但自己剛發出去（或正在發）的球不清——狀態比「輪到你發球」晚到時，會把剛跳發出去的球清掉（球不見）
      const mySrv = d.srv === NET.me && (walk.jserve || walk.serve || balls.some((q) => q.serve && q.room && NET.hitBy === NET.me));
      if (!VM.wire && d.ph === 'serve' && VM.phase !== 'serve' && !mySrv) { vmClearBalls(); if (d.srv !== NET.me) vmDropHeld(); }
      if (!VM.wire) { VM.sc = vmNums2(d.sc) || VM.sc; VM.phase = d.ph; VM.srvId = d.srv; VM.tc = d.tc || null; if (d.x || VM.ext) vmExtSync(d.x); }
      VM.remoteSetters = Array.isArray(d.setter) ? d.setter : null; if (VM.remoteSetters && Array.isArray(d.tc)) VM.remoteSetters.key = d.tc.slice(0, 3).join('|');   /* key＝是哪一下的舉球員（vmAnticRole） */
      if (d.gr && (!VM.grade || VM.grade.s !== d.gr[0])) { const first = !VM.grade; VM.grade = { s: d.gr[0], team: d.gr[1], g: d.gr[2], why: d.gr[3] }; if (!first) vmGradeShow(VM.grade); }   // 到位等級（剛加入時的舊等級不顯示）
      if (d.sg) VM.sg = d.sg;
      if (d.six) vm6Apply(d.six);
      if (VM.placeMe) { VM.placeMe = false; vmPlaceMeBack(); }
      else if (Array.isArray(d.s2) && d.s2.length === 4 && d.s2.every(Number.isFinite)) { VM.sets = [d.s2[0], d.s2[1]]; VM.setNo = d.s2[2]; VM.bestOf = d.s2[3]; }
      if (d.watch && roomSpectator() && !VM.wire) vmWatchSnapshot(d.watch);
      drawScore();
      const nowS = performance.now();
      for (const row of d.ai) { const a = VM.ai.get(row[0]); if (a) vmAiSnapshot(a, row, nowS); }
      if (d.pt && Array.isArray(d.pt.fl) && d.pt.fl.length === 3 && d.pt.fl.slice(0, 2).every(Number.isFinite)) vmMark(d.pt.fl[0], d.pt.fl[1], !!d.pt.fl[2]);   // 落點旗子（房主／伺服器判的）
      if (d.pt && d.pt.sb && typeof d.pt.sb === 'object') VM.sb = d.pt.sb;   // TAB 戰績板：房主／伺服器每分送一次
      if (d.pt) vmSrvLate(d.pt.why);
      if (d.pt) { vmSay(vmPointMsg(d.pt.win, d.pt.why), VM.team[d.pt.win].includes(vmMe()) ? 'gold' : 'warn', 3000); vbAudioEvent('point', d.pt.win, d.pt.why, 'by' in d.pt ? d.pt.by : undefined, d.pt.k); if (typeof hlOnPoint === 'function') hlOnPoint(d.pt.win, d.pt.why, 'by' in d.pt ? d.pt.by : undefined, d.pt.k); }
      else if (d.msg) { vmSay(d.msg, /你們得分/.test(d.msg) ? 'gold' : 'warn', 3000); sfx('whistle', 1); }
      if (d.ph === 'over') vmOver();
    } else if (d.e === 'serve' && d.id === NET.me) {
      if (VM.wire) vmMyServe(VM.wire, d.seq, performance.now());   // 這一球什麼時候輪到我（哨音掉了要自己補，07-net.js vmWhistleLost）
      /* 12-09：裁判補發（again）＝它還沒看到你手上有球。已經拿著、正在蓄力或拋了、或發出去等確認中：不理（不能把人拉回去重來） */
      if (d.again && (walk.hold || walk.jserve || walk.serve || walk.tossChg || VM.wire?.pending || balls.some((q) => q.serve && q.m.parent))) return;
      VM.srvGot = d.seq; VM.srvSide = d.s;   /* 沒球自己拿（vmNoBallWatch）用：有沒有收到過這一球的通知 */
      vmSideAt(NET.me, d.s);
      vmPrepServe(d.s);
      if (d.again) { const now = performance.now(); VM.whT = now; VM.srvDl = now + 8000; VM.cdN = null; }   // 補發一定在吹哨之後：拿到球就從現在開始算 8 秒（不再等哨音）
    }
    else if (d.e === 'whistle') vmWhistle();
    else if (d.e === 'form') { if (VM.subMe) return; const sp = d.spots && d.spots[NET.me]; if (sp) vmSideAt(NET.me, sp[0]); vm6GoHome(sp); }
    else if (d.e === 'ts') { /* Legacy field retained; room-settings is authoritative. */ }
    else if (d.e === 'end') { vmStop(true); toast('比賽結束了'); }
    else if (d.e === 'sub') vmSubAi(d.id, d.name, true, d.look);
    else if (d.e === 'unsub') vmUnsubAi(d.id, d.name, d.p);
  }
  function vmSubAi(id, name, say, look, own) {
    if (typeof id !== 'string' || !VM.on || VM.ai.has(id)) return;
    const t = VM.team[0].includes(id) ? 0 : VM.team[1].includes(id) ? 1 : -1; if (t < 0) return;
    name = typeof name === 'string' && name ? name.slice(0, 24) : `${vmName(id)}（電腦）`;
    if (id === vmMe() && !own) {   // 12-10 使用者：自己被電腦代打（網頁卡住、切到背景太久）→ 不再送回大廳：跟伺服器要比賽資料，伺服器換回自己打再重新開始
      if (VM.subMe) return;
      VM.subSes = VM.wire?.session ?? VM.subSes; VM.subMe = true; if (!vmAwayLeft()) toast('連線中斷：電腦先幫你打，連回來會自動換回你', 5000);   /* 12-24 是切到別的視窗就不寫斷線（vmAwayNote 會說） */
      VM.subLook = look; VM.subT = performance.now(); vmDropHeld(); if (typeof vbClearAir === 'function') vbClearAir();   // 27-01-02 以前先把整場收掉：要等死球才換回來時，場上沒人、沒球 → 照常看得到（vmSubWatch）
      vmAskBack(); vmAwayNote();
      return;
    }
    // 12-11 使用者：「接管應該是要接管我的角色繼續玩」→ 代打的電腦用他自己的角色（外觀、球衣、暱稱），頭上寫「AI・暱稱」表示現在是電腦在打
    //   外觀先用畫面上他本人的、再用斷線前記下的（NET.looks）、最後用伺服器送來的（晚進來的人）
    const p = NET.peers.get(id), was = NET.looks?.get(id), srv = look && typeof look === 'object' ? look : null;
    const ch = p?.ch ?? was?.ch ?? (srv && srv.ch != null ? normalizeLook(srv.ch) : null), tj = p?.tj ?? was?.tj ?? srv?.tj ?? null, c = p?.c || was?.c || '#8B8D98';
    const nick = name.replace(/（電腦）$/, '');
    if (NET.peers.has(id)) netDropPeer(id);
    const a = vmMkAi(id, t, nick, c, ch, { keep: ch != null, tj }); a.wx = null; peerTagsAll();
    if (say) vmSay(`${nick} 暫時離開，電腦先代打`, 'warn', 3000);
  }
  function vmAskBack() {
    if (!VM.subMe || !NET.on || !NET.tx) return;
    if (document.visibilityState !== 'visible') { addEventListener('visibilitychange', vmAskBack, { once: true }); return; }
    const now = performance.now(); if (now - (VM.backAsk || 0) < 3000) { clearTimeout(VM.backT); VM.backT = setTimeout(vmAskBack, 3000); return; }
    VM.backAsk = now; NET.tx.publish('room-match-sync', {});
    clearTimeout(VM.backT); VM.backT = setTimeout(vmAskBack, 4000);   // 伺服器還不肯換回（剛換回又斷，要等久一點）：一直問到換回來（重新開賽會把 subMe 清掉）
  }
  function vmUnsubAi(id, name, p) {
    if (typeof id !== 'string') return;
    if (id === vmMe()) { vmStop(true); VM.subMe = false; clearTimeout(VM.backT); VM.backSpot = Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? { p, at: performance.now() } : null; return; }   // 代打的電腦剛剛站的位置（球場座標）：重新開賽後站回那裡
    const a = VM.ai.get(id); if (!a) return;
    vmAiDrop(a); VM.ai.delete(id);
    if (typeof name === 'string' && name) VM.names[id] = name.slice(0, 24);
    peerTagsAll(); vmSay(`${VM.names[id] || '球友'} 回來了`, '', 2500);
  }
  function vmPlaceMeBack() {
    const me = vmMe(), t = vmTeamOf(me); if (t < 0 || !VM.c) return;
    const back = VM.backSpot && performance.now() - VM.backSpot.at < 15000 ? VM.backSpot.p : null; VM.backSpot = null;
    const s = vmSide(t); let lx, lz;
    if (back) [lx, lz] = back;
    else {
      if (roomSideOf(me) === (s < 0 ? 0 : 1)) return;   // 已經在自己的半場（一般開賽、選位時站好的）：不動
      const n = VM.team[t].length, r6 = n === 6 && Array.isArray(VM.rot?.[t]) ? VM.rot[t].indexOf(me) : -1, k = Math.max(0, r6 >= 0 ? r6 : VM.team[t].indexOf(me));
      const [depth, left] = n === 6 ? V6_BASE[k] : n === 2 ? [6, k === 0 ? 2.1 : -2.1] : CourtFormations.home(n, k);
      lx = s * depth; lz = s * left;
    }
    [walk.x, walk.z] = vmW(lx, lz); walk.vel = [0, 0]; walk.keys.clear(); if (typeof vbClearAir === 'function') vbClearAir();
    const [nx, nz] = vmW(0, lz); walk.yaw = Math.atan2(walk.x - nx, walk.z - nz);
    window.wakeRender?.(1000);
  }
  function vmSay(...a) { return S.vmSay ? S.vmSay(...a) : undefined; }
  function spikedYet(set) { try { if (set) localStorage.setItem('vb.spiked', '1'); spikedYet.on ||= !!set || localStorage.getItem('vb.spiked') === '1'; } catch { if (set) spikedYet.on = true; /* 不能存：這一頁記得 */ } return !!spikedYet.on; }
  function tutEv(...a) { return S.tutEv ? S.tutEv(...a) : undefined; }
  function tutAimArrow(c) {
    let el = document.getElementById('tut-aim');
    const on = c.id === 'set' && c.aim && !c.paused && !c.drill && walk.on && !c.pv?.noArrow();   /* 新視角：按住「舉」才是在瞄準 */
    if (!on) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement('div'); el.id = 'tut-aim'; el.textContent = '➜'; el.style.cssText = 'position:fixed;left:50%;top:50%;z-index:160;pointer-events:none;font:900 15vh/1 sans-serif;color:#ffd34e;text-shadow:0 0 1.5vh #000,0 0 .4vh #000'; document.body.append(el); }
    const v = c.aim.clone().project(camera), behind = v.z > 1;
    let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
    if (!behind && Math.abs(x) < 0.35 && Math.abs(y) < 0.5) { el.hidden = true; return; }
    if (Math.hypot(x, y) < 0.01) x = 1;
    const a = Math.atan2(y, x), r = Math.min(innerWidth, innerHeight) * 0.36;
    el.hidden = false;
    el.style.transform = `translate(-50%,-50%) translate(${(Math.cos(a) * r * 1.4).toFixed(0)}px,${(-Math.sin(a) * r).toFixed(0)}px) rotate(${(-a * 180 / Math.PI).toFixed(0)}deg)`;
  }
  function tossNext(b, target, flight, y) {
    const p = b.m.position, a = Math.max(0, (b.v.y + Math.sqrt(Math.max(0, b.v.y * b.v.y + 19.6 * (p.y - 3.25)))) / 9.8), vy = (target.y - 3.25) / flight + 4.9 * flight, t = (vy + Math.sqrt(Math.max(0, vy * vy + 19.6 * (3.25 - y)))) / 9.8, k = t / flight;
    return { t: (a + t) / VB.ts, x: p.x + (target.x - p.x) * k, z: p.z + (target.z - p.z) * k };
  }
  const TUT_RECV_X = 6.5;
  const TUT_SET_START = 4.4, TUT_SET_T = 1.6;
  const TUT_ATK_START = 4, TUT_ATK_Z = 1.8;
  const TUT_DEMO_OF = { recv: { 1: 'bump', 2: 'bump', 3: 'dive' }, set: { 0: 'set', 1: 'set', 2: 'set', 3: 'set', 4: 'dump' },   // 12-16 補撲救、第二球吊過網的示範
    atk: { 0: 'atk', 3: 'atk' }, serve: { 1: 'serve', 2: 'serve', 3: 'serve' }, block: { 0: 'block', 1: 'block' } };
  const TUT_GHOST_MAT = new THREE.MeshBasicMaterial({ color: 0x7FE8FF, transparent: true, opacity: 0.45, depthWrite: false });
  function tutGhost(av) { av.g.traverse((m) => { if (m.isMesh && m.material !== TUT_GHOST_MAT) { m.material = TUT_GHOST_MAT; m.castShadow = false; } }); }
  function tutPressBtn(act) {
    for (const b of document.querySelectorAll('.vpad button.tut-press')) if (b.dataset.act !== act) b.classList.remove('tut-press');
    if (act) document.querySelector('.vpad button[data-act="' + act + '"]')?.classList.add('tut-press');
  }
  const TUT_COACH = {
    id: null, index: 0, court: null, sg: 1, ball: null, owned: new Set(), objects: [],
    next: 0, lastServe: -Infinity, paused: false, settled: false, failed: false, mate: null, ring: null, held: null,
    coach: null, toss: null, cj: 0,
    // 攔網教練：手上 2.3 m 往上拋（約到 3.7 m），球落回 3.3 m 時扣過來；球到最高點那一刻教練起跳（玩家看這個起跳）
    TOSS: { y0: 2.3, vy: 5.2, hitY: 3.3, speed: 8, jumpH: 0.6, jumpMs: 700 },
    // 12-30 使用者看圖選「改」：以前球掉在身後，黃圈下半部在畫面外 → 起點往後站（TUT_RECV_X），球一律落在前面 1.3 公尺、偏一邊，整個圈都看得到
    recvTarget(index) {   // 接球落點：照玩家「現在」的位置算，都在自己場內
      const [lx, lz] = toLocalOf(this.court, walk.x, walk.z), px = lx * this.sg, x = (lo, hi) => clamp(px - 1.3, lo, hi);
      const side = (r) => { const s = Math.random() < 0.5 ? 1 : -1; return Math.abs(lz + s * r) <= 4 ? lz + s * r : lz - s * r; };
      if (index === 0) return this.world(x(2, 7), side(1.7 + Math.random() * 0.4));   // 走進落點圈：離 2.1～2.5 公尺
      if (index === 3) return this.world(x(3, 6), side(2.8 + Math.random() * 0.4));   // 撲救：離 3.1～3.5 公尺（撲救最遠 5 m）
      if (index === 2) return this.world(clamp(px - 0.9, 4.2, 5.6), [-1.6, -0.9][this.rep || 0] * this.sg);   // 左右都落在藍圈那一側（球照你面對的方向傳出去，落在正中間會擦邊）。重扣：球又低又快，到腰高時還在圈前面 1.6 公尺 → 落近一點才來得及；也不能太靠網（會打到網子）
      return this.rep ? this.world(clamp(px - 1.9, 3.8, 5), -1.2 * this.sg) : this.world(x(4, 5.6), -1.8 * this.sg);   // 兩顆要跑的距離一樣（2.2 公尺）：太近會太早到、手抬太平
    },
    tossStep(now) {
      const t = this.toss, b = t.ball;
      if (!balls.includes(b)) { this.toss = null; return; }
      if(t.receive){
        if(b.tutorialHeavy&&!b.next&&b.v.y<0)b.next=(y)=>tossNext(b,t.target,t.flight,y);   // 12-30 按住「接」：球拋到最高點就開始幫忙跑過去（等扣下來只剩 0.3 秒、到不了；一拋就跑會太早到，手抬太平）
        if(b.v.y<0 && b.m.position.y<=3.25){const cp=b.m.position.clone(),v=t.target.clone().sub(cp).multiplyScalar(1/t.flight);v.y+=4.9*t.flight;b.next=null;vbLaunch(b,cp,v,'spike');this.trajectory(cp,v);this.hitUntil=now+450;this.toss=null;}return;
      }
      if (!t.apex && b.v.y < 0) { t.apex = now; this.cj = now; }
      if (t.apex && b.m.position.y <= this.TOSS.hitY) {
        const v = this.world(-1, 0).sub(this.world(-2, 0)).multiplyScalar(this.TOSS.speed); v.y = -0.5;
        vbLaunch(b, b.m.position.clone(), v, 'spike'); this.trajectory(b.m.position,v); this.toss = null;
      }
    },
    face(av) { av.g.rotation.y = Math.atan2(walk.x - av.g.position.x, walk.z - av.g.position.z); },   // 角色面向玩家（角色朝向＝rotation.y 的 sin、cos 方向）
    coachAnim(now) {
      const av = this.coach, k = this.cj ? (now - this.cj) / this.TOSS.jumpMs : -1, air = k >= 0 && k < 1;
      av.g.position.y = air ? this.TOSS.jumpH * Math.sin(Math.PI * k) : 0;
      avDrive(av, this.toss ? (air ? AVP.airUp : AVP.serveToss) : air ? AVP.spikeHit : AVP.ready, 0.5, 0, air);
      if (k >= 1) this.cj = 0;
    },
    world(x, z, y = 0) {
      const [wx, wz] = toWorldOf(this.court, x * this.sg, z);
      return new THREE.Vector3(wx, y, wz);
    },
    place(x, z) {
      this.home = [x, z];   // 示範完回到這裡
      const p = this.world(x, z), net = this.world(0, z);
      walk.x = p.x; walk.z = p.z; walk.vel = [0, 0]; walk.target = null;
      walk.yaw = Math.atan2(p.x - net.x, p.z - net.z); walk.pitch = 0;
      walk.turn = null; camera.position.set(p.x, EYE, p.z);
      camera.rotation.set(0, walk.yaw, 0, 'YXZ');
    },
    circle(p, color = 0xffb300) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.8, 48), new THREE.MeshBasicMaterial({ color, toneMapped: false /* 照原色：不然洗成米白，木地板上看不清楚 */, transparent: true, side: THREE.DoubleSide, depthWrite: false, ...FLOOR_PO }));   // transparent：地板最後才畫（12-29 降溫），不透明的圈會先畫、被地板整片蓋掉（12-30 使用者「沒有那個圈圈」）
      ring.renderOrder = 4; ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.035, p.z); ring.userData.noPick = true;
      scene.add(ring); this.objects.push(ring); return ring;
    },
    progress(value) {
      const ring=this.ring;if(!ring)return;
      if(!ring.userData.progress){
        const arc=new THREE.Mesh(new THREE.RingGeometry(.67,.8,120),new THREE.MeshBasicMaterial({color:0x42dd88,transparent:true,side:THREE.DoubleSide,depthWrite:false,...FLOOR_PO,polygonOffsetFactor:-9,polygonOffsetUnits:-9}));
        arc.renderOrder=5;arc.rotation.x=-Math.PI/2;arc.userData.noPick=true;scene.add(arc);this.objects.push(arc);ring.userData.progress=arc;
      }
      const arc=ring.userData.progress;arc.position.copy(ring.position);arc.position.y+=.003;arc.visible=value>0;arc.geometry.setDrawRange(0,Math.floor(clamp(value,0,1)*120)*6);
    },
    trajectory(from,velocity) {
      if(this.path){tutGlowDrop(this.path);this.objects=this.objects.filter(o=>o!==this.path);}
      const points=[];
      for(let i=0;i<=100;i++){const t=i*.035,p=from.clone().add(velocity.clone().multiplyScalar(t));p.y-=4.9*t*t;if(p.y<BALL_R){p.y=BALL_R;points.push(p);break;}points.push(p);}
      this.path=tutGlowPath(points,'#6CE8FF');scene.add(this.path);this.objects.push(this.path);
    },
    moveTarget(index,rep=0){
      if(index===1)return this.world([9,6,3][rep],0);
      if(index===3){let p;for(let i=0;i<20;i++){p=this.world(2+Math.random()*6,(Math.random()-.5)*6);if(Math.hypot(p.x-walk.x,p.z-walk.z)>2)break;}return p;}
      if(index===5)return this.world([5,6,4][rep],[-1.8,1.8,0][rep]*this.sg);
      return new THREE.Vector3(walk.x,0,walk.z);
    },
    atkZ() { return ((this.atkN || 0) % 2 ? -1 : 1) * TUT_ATK_Z * this.sg; },
    // 助跑扣球一顆打完（13-z-spike-teach.js）：做到了＝算一次；沒做到＝回起點再來，連兩顆沒打好就再停一次教他
    atkDone(r) {
      const blk = this.id === 'block'; if (this.id !== 'atk' && !blk || this.drill) return; const now = performance.now(), help = r.stage !== this.index;
      this.settled = true; this.next = now + 1700; if (blk) { this.blkN++; this.toss = null; } else this.back = now + 1100;
      stuckLobbyDone(r); if (r.void) return; if (help) { if (r.ok) this.atkHelp = 0; return; }
      this.atkHelp = r.ok ? 0 : (this.atkHelp || 0) + 1; window.VBTutorial.emit((blk ? 'block' : 'spike') + (r.ok ? '' : 'Miss'), { reason: r.why, kind: r.hit?.kind });
    },
    // 舉球教學（2026-12-02 使用者：空中放一個圈圈、先有示範）：攻擊點畫黃色直立圈＋從舉球位置過去的示範虛線
    route(r){
      if(this.guide){for(const o of this.guide)tutGlowDrop(o);this.objects=this.objects.filter(o=>!this.guide.includes(o));}
      this.guide=null;this.aim=null;this.routeR=r;
      if(!r||!this.court)return;
      const me=this.world(1.45,this.setZ||0),[flx,flz]=toLocalOf(this.court,me.x,me.z),sp=vbSpot({c:this.court,lx:this.sg},r[0],flx,flz,r[1]);
      const [tx,tz]=toWorldOf(this.court,sp.lx,sp.lz),fy=2.6,T=sp.T;
      const ring=new THREE.Mesh(new THREE.RingGeometry(.5,.6,40),new THREE.MeshBasicMaterial({color:0xffd34e,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false}));
      ring.position.set(tx,sp.y,tz);ring.rotation.y=Math.atan2(me.x-tx,me.z-tz);ring.userData.noPick=true;scene.add(ring);
      const pts=[];for(let i=0;i<=40;i++){const k=i/40,t=T*k;pts.push(new THREE.Vector3(me.x+(tx-me.x)*k,fy+((sp.y-fy)/T+4.9*T)*t-4.9*t*t,me.z+(tz-me.z)*k));}
      const line=tutGlowPath(pts,'#FFD34E');scene.add(line);
      this.guide=[ring,line];this.objects.push(ring,line);this.aim=new THREE.Vector3(tx,sp.y,tz);
    },
    deferSuccess(done){if(this.ball && !this.ball.floorHit && !this.settled){this.afterLanding=done;return true;}return false;},
    roundComplete(){if(this.id!=='move'){this.settled=true;this.next=performance.now()+1800;}},
    repeat(id,index,rep){
      this.rep=rep;
      if(id==='atk'){this.atkN=(this.atkN||0)+1;this.back=0;this.place(TUT_ATK_START,this.atkZ());}   // 每一顆都從起點助跑，左右輪流
      if(id==='set'&&index<3){this.back=0;this.place(TUT_SET_START,this.setZ);}   // 每一顆都從後面跑上來
      if(id==='recv'){this.back=0;this.place(TUT_RECV_X,0);}   // 接球也是：接完人在前面，不回來的話下一顆的圈又在身後
      if(id==='move'){if(index===4){STA.v=1;STA.lock=false;STA.useT=performance.now();}const p=this.moveTarget(index,rep);if(this.ring)this.ring.position.set(p.x,.035,p.z);return {x:p.x,z:p.z};}
      this.updateZone();this.next=Math.max(this.next===Infinity?0:this.next,performance.now()+900);return null;
    },
    updateZone(){
      const needed=this.id==='recv' && [1,2].includes(this.index) || this.id==='atk' && this.index===3 || this.id==='serve';
      if(!needed)return;
      const recv=this.id==='recv',z=recv?-1.2*this.sg:[-2.4,0,2.4][(this.rep||0)%3]*this.sg;
      this.zone={p:this.world(recv?1.8:this.id==='atk' && this.index===3?-2:-6,z),r:recv?1.8:2};
      // 12-16 發球教學每一步目標不一樣（以前一律離網 6 m＝預設落點，不用調就過）：①瞄準先近後遠 ②站發深角 ③跳發另一邊 ④跳飄網前
      if(this.id==='serve'){const T=this.index===0?((this.rep||0)?[-7.9,-2.4,1.1]:[-3.5,2.4,1.1]):[null,[-7,2.2,2],[-6.8,-2.2,2],[-3.8,0,3]][this.index];this.zone={p:this.world(T[0],T[1]*this.sg),r:T[2]};}   /* 12-16 使用者：跳飄那步藍圈加大（飄球會亂飄，半徑 2 m 時約一半失手） */
      if(!this.zoneMesh)this.zoneMesh=this.circle(this.zone.p,0x65dfff);
      this.zoneMesh.scale.set(this.zone.r/.8, this.zone.r/.8,1);
      this.zoneMesh.position.set(this.zone.p.x,.045,this.zone.p.z);
    },
    avatar(p) {
      const av = makeAvatar('#30A46C', practiceLook(this.objects.filter(o => o.userData.cast).length, myChar()));   // 每個人長得不一樣（2026-11-30 使用者：全部都是自己有點恐怖）
      av.g.userData.cast = true;
      av.g.position.copy(p); this.face(av);
      scene.add(av.g); this.objects.push(av.g); this.casts = (this.casts || []).filter((q) => q.g.parent); this.casts.push(av);   /* casts：揮拳認得練習的電腦（07-z-bonk.js） */ return av;
    },
    // 拋球的人（2026-11-30 使用者：餵球的人沒有拋球動作、球從莫名其妙的地方衝出來）：
    //   平常雙手捧著球 → 要餵球前 TOSS_MS 開始蹲低、再往上拋 → 時間到（this.next）球從手上離開
    TOSS_MS: 600, SET_MS: 800,
    // 12-27 使用者「練習模式專項挑戰的時候為什麼要先拋球再舉 直接舉啊」：攻擊挑戰的舉球員不拋了，球從胸前舉到頭上（SET_MS）就直接推出去
    handSet() { const d = this.drill; return !!(d && d.ch && d.mode === 'atk'); },
    feedMs() { return this.handSet() ? this.SET_MS : this.TOSS_MS; },
    TP_HOLD: { sh: [[-0.62, -0.1], [-0.62, -0.1]], el: [0.95, 0.95], hip: [0.12, 0.12], kn: [0.22, 0.22], hab: [0.1, 0.1], sp: 0.08, tw: 0, arm: 0, gait: 0 },
    TP_DIP: { sh: [[-0.42, -0.1], [-0.42, -0.1]], el: [0.55, 0.55], hip: [0.62, 0.62], kn: [1.0, 1.0], hab: [0.12, 0.12], sp: 0.36, tw: 0, arm: 0, gait: 0 },
    TP_UP: { sh: [[-1.9, -0.06], [-1.9, -0.06]], el: [0.3, 0.3], hip: [0.04, 0.04], kn: [0.08, 0.08], hab: [0.1, 0.1], sp: -0.06, tw: 0, head: [-0.2, 0], arm: 0, gait: 0 },
    throwBy(av) {
      if (!av.rig) return;   // 沒有骨架（測試）：維持時間到直接出球
      const ball = new THREE.Group(); ball.add(newBallMesh()); ball.visible = false; (av.real ? av.real.B.middle_01_r : av.hands[0]).add(ball); this.objects.push(ball);   /* 掛在手上，球才不會比手慢一格 */
      this.thrower = { av, ball, t0: 0, rel: -Infinity };
    },
    // 兩隻手中間（球心）；新角色用看得到的那雙手
    throwPoint(av, out) {
      const B = av.real && av.real.B, a = B ? B.middle_01_l : av.hands[1], b = B ? B.middle_01_r : av.hands[0];
      out.copy(a.getWorldPosition(new THREE.Vector3())).add(b.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
      out.y += BALL_R * 0.6; return out;
    },
    // 可以出球了嗎；有拋球的人就先做拋球動作
    feedReady(now, ok) {
      const T = this.thrower;
      if (!T) return now >= this.next && ok;
      if (!ok) { T.t0 = 0; return false; }
      if (!T.t0 && now >= this.next - this.feedMs()) T.t0 = now;
      return !!T.t0 && now >= T.t0 + this.feedMs();
    },
    throwFrame(now) {
      const T = this.thrower; if (!T) return;
      const s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, k = T.t0 ? (now - T.t0) / this.feedMs() : 0, r = now - T.rel;
      const hold = !(this.srvT && !this.rep) /* 這顆是對面發球：近的教練手上沒球 */ && (!this.demoS && this.next < Infinity && now >= this.next - 1500 || T.t0);   /* 示範時不拿球（示範的球從教練手上出去） */
      const spike = !T.t0 && this.id === 'recv' && (this.toss || now < this.hitUntil);   // 站在箱子上扣球的教練：出手後換成拉弓、扣球（在 frame 裡）
      if (this.handSet()) avDrive(T.av, hold ? avMix(this.TP_HOLD, AVP.setReady, s(k / 0.6)) : r < 350 ? AVP.setPush : AVP.ready, T.t0 || r < 350 ? 0.6 : 0.2);
      else if (!spike) avDrive(T.av, hold ? (k < 0.5 ? avMix(this.TP_HOLD, this.TP_DIP, s(k / 0.5)) : avMix(this.TP_DIP, this.TP_UP, 0.6 * s((k - 0.5) / 0.5)))   /* 手到胸口～臉的高度就放球，手再順勢往上 */
        : r < 350 ? this.TP_UP : AVP.ready, T.t0 ? 0.6 : r < 350 ? 0.4 : 0.2);
      T.ball.visible = !!hold && (!T.av.real || T.av.real.root.visible);
      if (T.ball.visible) { const h = T.ball.parent; h.worldToLocal(this.throwPoint(T.av, T.ball.position)); T.ball.scale.setScalar(1 / (h.getWorldScale(new THREE.Vector3()).x || 1)); }
    },
    // 球離手：傳回出球的位置
    throwRelease(now, fallback) {
      const T = this.thrower; if (!T) return fallback;
      const p = this.throwPoint(T.av, new THREE.Vector3());
      T.t0 = 0; T.rel = now; T.ball.visible = false; return p;
    },
    startDrill(mode, setType, interval, opts = {}) {
      if (mode === 'own') return selfStart(this);
      if (!this.start('drill')) return false;
      const [slot, variant] = setType.split('-');
      this.drill = { mode, slot: Number(slot) === 6 ? 7 : Number(slot), variant,
        delay: Math.max(3, interval) * 1000, hitters: [], handBalls: [], hitter: null, target: null, strike: false, poseUntil: 0,
        zone: Number(slot) || 0, srv: null, n: 0, ok: 0, note: '' };   // zone／srv／n／ok／note：自由練習的接發球、發球、攻擊球路（12-23）
      const d = this.drill;
      this.place(({ atk: 3.5, set: 1.5, fset: 1.45, block: 0.7, defense: 5.5, srecv: 6.5, serve: 11.5 })[mode], mode === 'fset' ? -1.2 * this.sg : 0);   // fset＝12-24 使用者「定點舉球的練習也要加回自由練習」：從舉球員的位置開始
      if (mode === 'srecv' || mode === 'serve') {
        if (mode === 'srecv') this.coach = this.avatar(this.world(-9.7, 0)); else this.drillZone(d.zone);
        this.settled = true; this.paused = false; this.next = performance.now() + 900; return true;
      }
      const setter = this.world(mode === 'block' ? -1.5 : mode === 'set' ? 6 : mode === 'fset' ? 7.5 : 1, (mode === 'atk' ? -2.3 : mode === 'fset' ? 0.6 : 1.2) * this.sg);
      if (mode !== 'defense') this.coach = this.avatar(setter);
      if (mode === 'atk' && !opts.noFeeder) {
        d.feeder = this.avatar(this.world(6, this.pv?.third() ? -2.2 * this.sg : 0));   /* 手機第三人稱：站旁邊，才不會擋在鏡頭前面 */
        d.feeder.g.rotation.y = Math.atan2(setter.x - d.feeder.g.position.x, setter.z - d.feeder.g.position.z);
      }
      if (mode === 'block' || mode === 'defense') {
        for (const z of [-3.25, 0, 3.25]) {
          const base = this.world(-1.25, z);
          const stool = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), new THREE.MeshStandardMaterial({ color: 0x876849 }));
          stool.position.copy(base); stool.position.y = 0.425; scene.add(stool); this.objects.push(stool);
          base.y = 0.85;
          const hitter = this.avatar(base); d.hitters.push(hitter);
          if (mode === 'defense') {
            const mesh = newBallMesh(); hitter.hands[0].add(mesh); mesh.position.y = -(mesh.geometry?.parameters?.radius ?? BALL_R);   /* 球放大後手上的球也跟著往下挪 */
            d.handBalls.push(mesh);
          }
        }
      }
      if (d.feeder || this.coach) this.throwBy(d.feeder || this.coach);
      this.settled = true; this.paused = false; this.next = performance.now() + 900;
      return true;
    },
    drillFeed(now) {
      const d = this.drill;
      if (d.ch) this.chFeed(now);
      const index = Math.floor(Math.random() * d.hitters.length);
      d.hitter = d.hitters[index]; d.strike = false;
      let from = d.mode === 'defense' ? d.handBalls[index].getWorldPosition(new THREE.Vector3()) : (d.feeder || this.coach).g.position.clone();
      if (d.mode !== 'defense') from.y = ['atk', 'set', 'fset'].includes(d.mode) ? 1.1 : 2.1;
      if (d.mode !== 'defense') from = this.throwRelease(now, from);
      const mesh = newBallMesh(); mesh.position.copy(from);
      const ball = { m: mesh, v: new THREE.Vector3(), rest: 0 };
      mesh.userData.ball = ball; ballsGroup.add(mesh); balls.push(ball); this.owned.add(ball);
      this.ball = ball; this.settled = false; this.next = Infinity; d.poseUntil = now + 500;
      if (d.mode === 'atk') {
        d.awaitingSet = true;
        d.poseUntil = 0;
        if (d.ch) { this.drillSet(ball, from, now); return; }   // 挑戰：舉球員手上的球直接舉（12-19「開始就是舉球」、12-27「直接舉啊」）
        const target = this.coach.g.position.clone(); target.y = 2.1;
        const seconds = 1.5;
        const velocity = target.sub(from).multiplyScalar(1 / seconds);
        velocity.y += 4.9 * seconds;
        vbLaunch(ball, from, velocity, 'bump');
        return;
      }
      const send = (target, seconds, kind) => {
        const velocity = target.clone().sub(from).multiplyScalar(1 / seconds);
        velocity.y += 4.9 * seconds; vbLaunch(ball, from, velocity, kind);
      };
      if (d.mode === 'fset') { const s = this.fsetSpot(); d.up = false; d.note = ''; send(s.p, s.T, 'bump'); return; }
      if (d.mode === 'set') {
        const good = Math.random() < 0.7;
        const target = this.world(good ? 1.3 + Math.random() * 0.5 : 3.4 + Math.random() * 3,
          good ? this.sg * (0.5 + Math.random()) : (Math.random() - 0.5) * 7, 2.1);
        if (d.ch) this.chHoopMove(target);   // 12-20 挑戰：框照「這球會餵到哪（你在哪裡舉）」擺、框面朝那裡
        send(target, good ? 1.4 : 1.7, 'bump'); return;
      }
      const lane = [-3.25, 0, 3.25][index];
      const cross = Math.random() < 0.5;
      d.target = this.world(5.7 + Math.random() * 1.7, cross ? (lane === 0 ? (Math.random() < 0.5 ? -3 : 3) : -lane) : lane, BALL_R);
      const contact = this.world(-0.95, lane, 3.25);
      d.hitter.g.rotation.y = Math.atan2(d.target.x - contact.x, d.target.z - contact.z);
      if (d.mode === 'defense') d.handBalls[index].visible = false;
      send(contact, d.mode === 'defense' ? 0.95 : 1.18, 'set');
      d.strike = true;
    },
    // ---- 12-23 使用者「可以做回來，放進自由練習裡面有練習接發、練習發球、不同攻擊球路這些」
    // 接發球：對面底線的電腦拋球、發過來（拋球動作、球速、球路跟比賽裡的電腦一樣，數字同 engine/ai.js vmAiServeStep）
    SRV: { std: [13, 9.8, 0.22], float: [12.5, 9.8, 0.45], jfloat: [16, 9.8, 0.45], jump: [22.5, 14.3, 0.22] },   // [球速, 重力（上旋下墜快）, 過網多留的高度]
    // 新手教學接球第 2 步（12-28）：第一顆是真的發球——對面底線的教練拋球、發過來，落在你旁邊；第二顆照舊輕拋
    srvTeach() {
      const target = this.recvTarget(1); target.y = 0; const g = new THREE.Group(); g.add(newBallMesh()); g.visible = false; scene.add(g); this.objects.push(g);
      this.dropBall(); this.settled = true; this.failed = false; this.next = Infinity; if (this.thrower) this.thrower.t0 = 0; this.srvT.target = target; this.srvT.srv = { kind: 'std', jump: false, t0: performance.now(), ball: g };
    },
    srvStart(now) {
      const d = this.drill, all = Object.keys(this.SRV), kind = this.SRV[d.variant] ? d.variant : all[Math.floor(Math.random() * all.length)];
      this.dropBall(); this.settled = true;
      const [lx, lz] = toLocalOf(this.court, walk.x, walk.z), cl = (v, a, b) => Math.max(a, Math.min(b, v));
      // 落點在你附近 2 m 左右（一個人守不了整個半場）
      d.target = this.world(cl(lx * this.sg + (Math.random() - 0.4) * 2.4, 4, 8.3), cl(lz + (Math.random() - 0.5) * 4, -3.7, 3.7));
      const g = new THREE.Group(); g.add(newBallMesh()); g.visible = false; scene.add(g); this.objects.push(g);
      d.srv = { kind, jump: kind[0] === 'j', t0: now, ball: g }; this.next = Infinity;
    },
    srvFrame(now, av = this.coach, d = this.drill) {
      const S = d.srv; if (!av) return;
      const net = this.world(0, 0), base = this.world(-9.7, 0), f = net.clone().sub(base).multiplyScalar(1 / 9.7);
      av.g.rotation.y = Math.atan2(f.x, f.z);
      if (!S) { const k = (now - (d.srvAt || -1e9)) / 1000; av.g.position.copy(base); if (d.srvJump && k < 0.45) { av.g.position.addScaledVector(f, 0.55); av.g.position.y = 0.75 * Math.max(0, 1 - (k / 0.45) ** 2); } avDrive(av, k < 0.3 ? AVP.spikeHit : AVP.ready, 0.45, 0, av.g.position.y > 0.05); return; }
      const R = AI_TOSS_REL, T = AI_TOSS_T[S.jump ? 1 : 0], e = (now - S.t0) / 1000, F = T - R, spin = S.kind === 'jump' || S.kind === 'std', y0 = S.jump ? 2.05 : 1.85, y1 = S.jump ? 3.25 : 2.4, f1 = S.jump ? 0.6 : 0.3;
      if (e >= T) { this.srvHit(now, base.clone().addScaledVector(f, f1).setY(y1), av, d); return; }
      const p0 = base.clone().addScaledVector(f, 0.36).setY(1.22), p1 = base.clone().addScaledVector(f, 0.33).setY(y0), v = f.clone().multiplyScalar((f1 - 0.33) / F); v.y = (y1 - y0 + 4.9 * F * F) / F;
      if (e < R) tossCarry(S.ball.position, p0, p1, v, e / R, R); else { const h = e - R; S.ball.position.copy(p1).addScaledVector(v, h); S.ball.position.y -= 4.9 * h * h; }
      S.ball.visible = true; av.g.position.copy(base);
      if (S.jump && e > T - 0.45) { const k = (e - T + 0.45) / 0.45; av.g.position.addScaledVector(f, 0.55 * k); av.g.position.y = 0.75 * (1 - (1 - k) ** 2); }
      if (!av.rig) return;   // 沒有骨架（測試）
      const air = av.g.position.y > 0.05; let pz = air ? avAirPose(e - T + 0.45) : avTossPose(e, R, !spin);
      if (e > T - 0.35) pz = avMix(pz, AVP.spikeHit, clamp((e - T + 0.35) / 0.25, 0, 1));
      avTossHand(av, S.ball, e, R, !spin); av._srvBall = e > T - 0.35 ? S.ball : null; avDrive(av, pz, 0.5, 0, air);
    },
    srvHit(now, p, av, d) {
      const S = d.srv, [spd, g, margin] = this.SRV[S.kind], t = d.target;
      S.ball.visible = false; this.objects = this.objects.filter((o) => o !== S.ball); S.ball.removeFromParent(); d.srv = null; d.srvAt = now; d.srvJump = S.jump; av._srvBall = av._toB = null;
      const mesh = newBallMesh(); mesh.position.copy(p); ballsGroup.add(mesh);
      const v = serveVel(p, t.x, t.z, spd, g, this.court, 0, margin), b = { m: mesh, v, rest: 0 }, h = Math.hypot(v.x, v.z) || 1;
      if (S.kind === 'jump' || S.kind === 'std') b.spinW = new THREE.Vector3(v.z / h, 0, -v.x / h).multiplyScalar(S.kind === 'jump' ? 60 : 15);
      if (S.kind === 'jump') b.acc = new THREE.Vector3(0, 9.8 - g, 0);
      if (S.kind === 'float' || S.kind === 'jfloat') b.float = { t: 0, w: 4.5 + Math.random() * 3, ph: Math.random() * 6.3, a: S.kind === 'float' ? 4.5 : 8 };
      mesh.userData.ball = b; balls.push(b); this.owned.add(b); this.ball = b; this.settled = false;
      vbImpact(b, 'serve', 1);
    },
    dropBall() {
      const b = this.ball; if (!b) return;
      b.m.removeFromParent(); this.owned.delete(b); const i = balls.indexOf(b); if (i >= 0) balls.splice(i, 1); this.ball = null;
    },
    // 發球：落在對面幾號位（從對面看：1 右後、6 中後、5 左後、4 左前、3 中前、2 右前）；沒進場回 0
    landZone(hit) {
      if (!hit) return 0;
      const [x, z] = toLocalOf(this.court, hit[0], hit[1]), dist = -x * this.sg, L = -z * this.sg;
      if (dist < 0 || dist > 9 + BALL_R || Math.abs(L) > 4.5 + BALL_R) return 0;
      return (dist < 4.5 ? [2, 3, 4] : [1, 6, 5])[L < -1.5 ? 0 : L > 1.5 ? 2 : 1];
    },
    drillZone(n) {   // 指定要發到幾號位：那一格（3 × 4.5 m）鋪一塊淡藍色
      if (!n) return;
      const back = [1, 5, 6].includes(n), L = { 1: -3, 2: -3, 3: 0, 6: 0, 4: 3, 5: 3 }[n], c = this.world(back ? -6.75 : -2.25, -L * this.sg), u = this.world(1, 0).sub(this.world(0, 0));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.9), new THREE.MeshBasicMaterial({ color: 0x65dfff, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-u.z, u.x); m.position.set(c.x, 0.03, c.z); m.userData.noPick = true; scene.add(m); this.objects.push(m);
    },
    drillServe(now) {
      const d = this.drill, b = this.ball, idle = !walk.hold && !walk.serve && !walk.jserve;
      if (b && !this.settled && (b.floorHit || b.rest > 0.3 || !balls.includes(b))) {
        const z = this.landZone(b.floorHit); this.settled = true; this.next = now + 1300; d.n++; if (z && (!d.zone || z === d.zone)) d.ok++;
        d.note = z ? `落在 ${z} 號位` : b.floorHit && -toLocalOf(this.court, b.floorHit[0], b.floorHit[1])[0] * this.sg > 0 ? '出界' : '沒過網';
      }
      if (this.settled && idle && this.next === Infinity) this.next = now + 1200;   // 拋了沒打到：再給一顆
      if (this.settled && idle && now >= this.next) this.give();
    },
    // 舉球練習（12-24 使用者「就是拋 然後讓玩家去跑動然後舉自己想舉的 球不能餵太固定在同個位置」）：
    //   落點照你現在站的地方算，近（0.8～1.8 m）四成、遠（1.8～3.6 m）六成，跟上一球至少差 1 m，不出網前 1～6 m、左右 3.8 m
    //   飛行時間照距離給（反應 0.45 秒＋平常跑 2.6 m/s 跑得到），再加一點亂數 → 遠的球比較高
    //   12-24 使用者「因為球也沒有拋很貼的」「4球大概1球吧」：每四球有一球貼網（第幾球不固定），練貼網跳起來單手舉。
    //     跳起來的手高（約 2.8 m）離網 0.5 m 上下、站著的手高 0.2 m 左右：拋高一點、掉得比較直，才不會還沒舉就掛網
    fsetSpot() {
      const d = this.drill, cl = (v, a, b) => Math.max(a, Math.min(b, v)), [px, pz] = toLocalOf(this.court, walk.x, walk.z), x0 = cl(px * this.sg, 1, 6), z0 = cl(pz, -3.8, 3.8);
      const i = d.feeds = (d.feeds ?? -1) + 1; if (i % 4 === 0) d.tightAt = Math.floor(Math.random() * 4);
      if (i % 4 === d.tightAt) {
        const x = 0.17 + Math.random() * 0.07; let z = 0;
        for (let k = 0; k < 40; k++) { z = cl(z0 + (Math.random() - 0.5) * 4, -3, 3); if (!d.last || Math.hypot(x - d.last[0], z - d.last[1]) >= 1) break; }
        d.last = [x, z]; return { p: this.world(x, z, 2.1), T: 2 };
      }
      let x = 0, z = 0, r = 0;
      for (let k = 0; k < 40; k++) {
        const a = Math.random() * Math.PI * 2; r = Math.random() < 0.4 ? 0.8 + Math.random() : 1.8 + Math.random() * 1.8; x = x0 + Math.cos(a) * r; z = z0 + Math.sin(a) * r;
        if (x >= 1 && x <= 6 && Math.abs(z) <= 3.8 && (!d.last || Math.hypot(x - d.last[0], z - d.last[1]) >= 1)) break;
      }
      x = cl(x, 1, 6); z = cl(z, -3.8, 3.8); d.last = [x, z];
      return { p: this.world(x, z, 2.1), T: cl(0.45 + Math.max(0, r - 0.5) / 2.6 + Math.random() * 0.3, 1.3, 2) };
    },
    // 舉出去之後：掉到攻擊高度那一刻離哪個號位近（2 m 內）就寫舉到哪，不打分數
    FSET_AT: [[1, 'high', '4 號位'], [2, 'high3', '3 號位'], [3, 'high', '2 號位'], [7, 'line3', '後排 5 號位'], [4, 'line3', '後排 6 號位'], [5, 'line3', '後排 1 號位']],
    fsetFrame(now, ball) {
      const d = this.drill, p = ball.m.position; if (!(ball.floorHit || ball.rest > 0.3 || ball.v.y < 0 && p.y < 2.9)) return;
      const [x, z] = toLocalOf(this.court, p.x, p.z); let best = 2;
      for (const [n, v, name] of this.FSET_AT) { const s = vbSpot({ lx: this.sg }, n, x, z, v), r = Math.hypot(s.lx - x, s.lz - z); if (r < best) { best = r; d.note = '舉到 ' + name; } }
      if (this.pv?.setDid?.()?.qw) d.note = '快攻';   // 手機點一下＝快攻，不看號位
      d.up = false; this.drillFinish(now, true);
    },
    drillSet(ball, from, now) {   // 舉球員把球從 from 舉到選好的攻擊點
      const d = this.drill, same = !d.ch;
      if (same) { from = this.world(1, -2.3 * this.sg, 2.1); ball.m.position.copy(from); }   // 12-29 玩家建議、使用者「應該是要寫固定球路」：自由練習每顆都從同一點舉出來，高度、速度、位置才會一樣（以前照球那一格飛到哪，每顆差一點）；挑戰照舊換位置
      const [lx, lz] = toLocalOf(this.court, from.x, from.z);
      const spot = vbSpot({ lx: this.sg }, d.slot, lx, lz, d.variant);
      if (d.slot === 2 && d.variant !== 'high3') {
        const [playerX, playerZ] = same ? [1.2 * this.sg, 0] : toLocalOf(this.court, walk.x, walk.z);   // 固定球路：快攻也固定在網前中間，不跟著人跑
        spot.lx = this.sg * clamp(playerX * this.sg - 0.1, 0.7, 1.4);
        spot.lz = clamp(playerZ, -4, 4);
        spot.y = 3.05;
        spot.T = clamp(0.1 + Math.hypot(spot.lx - lx, spot.lz - lz) * 0.05, 0.15, 0.3);
      }
      const [x, z] = toWorldOf(this.court, spot.lx, spot.lz);
      vbSendSet(ball, x, z, spot.y, spot.T, d.variant === 'high3' ? 6 : d.slot, '陪練', from);
      d.awaitingSet = false;
      d.poseUntil = now + 500;
    },
    drillInfo() { const d = this.drill; if (d?.own) return selfInfo(this); return d && !d.ch ? { n: d.n, ok: d.ok, note: d.note, paused: !locked() && !coarse() } : null; },
    drillFrame(now) {
      const d = this.drill, ball = this.ball;
      if (d.mode === 'serve') { this.drillServe(now); return; }
      if (d.mode === 'srecv') {
        if (ball && !this.settled && (ball.floorHit || ball.rest > 0.3 || !balls.includes(ball))) this.drillFinish(now);
        if (!d.srv && this.settled && now >= this.next && (locked() || coarse())) this.srvStart(now);
        this.srvFrame(now); return;
      }
      if (d.ch) this.chFrame(now);
      if (d.mode === 'atk' || d.mode === 'fset') this.face(this.coach);
      if (d.mode === 'fset' && ball && !this.settled && d.up) this.fsetFrame(now, ball);
      this.throwFrame(now);
      if (this.coach && this.thrower?.av !== this.coach) avDrive(this.coach, now < d.poseUntil ? AVP.setPush : AVP.ready, 0.45);
      for (const av of d.hitters) {
        const active = av === d.hitter;
        avDrive(av, active && d.strike ? AVP.gndUp : active && now < d.hitUntil ? AVP.spikeHit : AVP.ready, 0.45);
      }
      if (ball && !this.settled) {
        if (ball.floorHit || ball.rest > 0.3 || !balls.includes(ball)) this.drillFinish(now);
        else if (d.awaitingSet && ball.v.y < 0 && ball.m.position.y <= 2.2
          && Math.hypot(ball.m.position.x - this.coach.g.position.x, ball.m.position.z - this.coach.g.position.z) < 0.8) {
          this.drillSet(ball, ball.m.position.clone(), now);
        }
        else if (d.strike && ball.v.y < 0 && ball.m.position.y <= 3.28) {
          const cp = ball.m.position.clone(), t = 0.55;
          const velocity = d.target.clone().sub(cp).multiplyScalar(1 / t);
          velocity.y += 4.9 * t; vbLaunch(ball, cp, velocity, 'spike');
          d.strike = false; d.hitUntil = now + 420;
        }
      }
      if (d.ch && d.ch.state !== 'run') return;
      if (!this.feedReady(now, locked() || coarse())) return;
      if (ball) {
        ball.m.removeFromParent(); this.owned.delete(ball);
        const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1);
      }
      for (const mesh of d.handBalls) mesh.visible = true;
      this.drillFeed(now);
    },
    drillFinish(now, good = false) {
      { const d = this.drill, b = this.ball; d.n++; if (d.mode === 'atk' ? b && (b.lk === 'spike' || b.lk === 'tip') && this.landZone(b.floorHit) : good) d.ok++; }   // 自由練習的次數：攻擊＝打過去落在場內；接發球＝接起來
      this.drill.awaitingSet = false;
      this.drill.strike = false; this.settled = true; this.next = now + this.drill.delay;
      const ch = this.drill.ch;
      if (ch && this.drill.mode === 'atk' && ch.state === 'run') {   // 攻擊挑戰：同一個位置連 3 球沒倒 → 換位置，多給時間跑過去（扣倒的在 chKnock 瓶子一倒就排換位置）
        if (!ch.repickAt && ch.score <= (ch.scoreFeed ?? 0) && ++ch.miss >= this.CH_ATK_MISS) this.chRepick(now, 450);
        if (ch.readyAt) this.next = Math.max(this.next, ch.readyAt);   // 換位置還沒好＋跑過去的時間 → 下一球等一下
      }
    },
    // 12-20 使用者「寶特瓶倒了偶爾不會更新／打倒了一個球舉出來了但是瓶子卻還沒更新」：以前要等這球判完（drillFinish）才看有沒有扣倒，
    //   球還在飛、或落地後滾過去才撞倒的就被當成沒倒 → 不換位置、下一球照常舉 → 改成瓶子一倒就排換位置（wait 毫秒後，讓人看到倒下），下一球等新位置出來再加跑位時間
    chRepick(now, wait) {
      const ch = this.drill.ch; ch.miss = 0; ch.repickAt = now + wait; ch.readyAt = ch.repickAt + this.CH_MOVE_GAP;
      this.next = Math.max(this.next, ch.readyAt); if (this.thrower) this.thrower.t0 = 0;   // 已經開始舉的動作也收回來，等跑位時間過了再舉
    },
    // 12-19 使用者「專項練習改成挑戰模式」：一分鐘內 攻擊＝扣倒寶特瓶（像排球少年）、攔網＝Monster Block、舉球＝舉進籃框、接球＝接起來；分數上排行榜
    //   12-19 使用者「寶特瓶只會一支、一直換位置」：場上只有一支，每一球換位置，扣倒＝1 分
    //   電腦一樣是專項練習那幾個人（舉球員／站箱子的攻擊手／餵球教練），只是節奏變快、有計時；滑鼠沒鎖定（按 Esc）時計時暫停
    CH_MS: 60000, CH_COUNT: 3000,
    // 12-20 使用者「練習模式的攻擊現在太難了 1是有快攻根本來不及」：拿掉快攻
    CH_SETS: [[1, 'high'], [1, 'flat'], [2, 'high3'], [3, 'high'], [3, 'flat'], [4, 'high'], [5, 'high'], [7, 'high']],
    CH_GAP: { atk: 900, block: 600, set: 600, defense: 450 },   // 球結束到下一球（毫秒）：拋球動作另外 0.6 秒
    // 12-20 使用者「2是舉球位置跟瓶子位置一直換 根本還沒打到這個就又換下一個／3是要提早多一點提示才可以準備去那裡助跑」：
    //   瓶子＋舉球位置固定到扣倒瓶子（或同一個位置連 3 球沒扣倒）才換；換位置那一刻地上馬上亮出擊球點＋球路名（一直亮著），再多等 2.2 秒才拋下一球
    CH_ATK_MISS: 3, CH_MOVE_GAP: 2200,
    // 12-22 使用者「如果達標幾顆 就延遲時間 但是難度要設好 不然會無限延長」→ 又說「最多加40秒我覺得不合理 如果有人能力好本來就可以讓他加…只能把後面級距拉大」：
    //   每過一關加 10 秒、沒有上限；CH_GAPS＝每一關比上一關多要幾顆（越後面越多，表用完之後每關再多 1 顆），再強也會自然停下來
    //   照 12-22 排行榜真實分數定（60 秒：攻擊 中位 2／最高 7、攔網 6／13、舉球 7／14、接球 7／21）：一般玩家過 1 關、目前最高的人約 100～130 秒；使用者看過表說「照這張表改」
    //   另外每過一關球餵得快 12%（最快到原本一半的間隔）
    CH_GAPS: { atk: [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8], block: [4, 4, 5, 5, 6, 7, 8, 9, 10, 11, 12, 13], set: [5, 4, 5, 5, 6, 7, 8, 9, 10, 11, 12, 13], defense: [5, 4, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13] }, CH_ADD_MS: 10000,
    chGap(mode, lv) { const g = this.CH_GAPS[mode]; return lv < g.length ? g[lv] : g[g.length - 1] + lv - g.length + 1; },
    CH_RIM: { y: 3.0, half: 0.36, lx: 1.0, lz: 3.3 },           // 籃框：框中心在攻擊手擊球點的高度（vbSpot 舉球點 2.95～3.05 m）；12-19 使用者「網口不會是平的 這樣舉球才可以練習舉到攻擊手可以打的那個球點」
    startChallenge(kind) {
      const mode = { atk: 'atk', block: 'block', set: 'set', recv: 'defense' }[kind];
      if (!mode || !this.startDrill(mode, '1-high', 3, { noFeeder: true })) return false;
      const d = this.drill, now = performance.now();
      d.delay = this.CH_GAP[mode];
      d.ch = { lv: 0, need: this.chGap(mode, 0), bonus: 0, added: null, gap0: d.delay, kind, score: 0, km: 0, hh: 0, miss: 0, repickAt: 0, readyAt: 0, scoreFeed: 0, state: 'count', t0: now + this.CH_COUNT, end: now + this.CH_COUNT + this.CH_MS, last: now, paused: false, touched: false, pop: 0, popAt: 0, popP: null };
      this.next = Infinity;
      if (mode === 'atk') { d.clusters = [this.chCluster()]; this.chPickAtk(); }   // 倒數那 3 秒就看得到第一個位置
      if (mode === 'set') this.chHoop();
      return true;
    },
    // 寶特瓶：一支（腳下一圈淡色圈，遠遠也看得到）
    chBottleKit() {
      if (TUT_COACH.kit) return TUT_COACH.kit;
      const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.35, ...o });
      return (TUT_COACH.kit = {
        body: new THREE.CylinderGeometry(0.062, 0.062, 0.25, 16), neck: new THREE.CylinderGeometry(0.024, 0.062, 0.08, 16),
        cap: new THREE.CylinderGeometry(0.027, 0.027, 0.035, 12), band: new THREE.CylinderGeometry(0.0635, 0.0635, 0.008, 16, 1, true),
        // 12-19 使用者「白色透明那種」：整支透明白，沒有標籤；瓶蓋白色、瓶身幾圈凹紋比較亮
        clear: M({ color: 0xf4fbff, transparent: true, opacity: 0.55, roughness: 0.08, emissive: 0x9fb8c4, emissiveIntensity: 0.18, depthWrite: false }),
        capM: M({ color: 0xffffff, roughness: 0.5 }), bandM: M({ color: 0xffffff, transparent: true, opacity: 0.8, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false })
      });
    },
    chBottle() {
      const k = this.chBottleKit(), g = new THREE.Group(), add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
      add(k.body, k.clear, 0.125); add(k.neck, k.clear, 0.29); add(k.cap, k.capM, 0.3475); for (const y of [0.04, 0.09, 0.15, 0.21]) add(k.band, k.bandM, y);
      g.userData.noPick = true; return g;
    },
    chCluster() {
      const g = new THREE.Group(), b = this.chBottle(), bottles = [{ m: b, home: b.position.clone(), fall: null }];
      b.scale.setScalar(1.4); g.add(b);   // 比真的大一點（球也有放大），從三米線看得到
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 48), new THREE.MeshBasicMaterial({ color: 0xFFB81C, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, ...FLOOR_PO }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.userData.noPick = true; g.add(ring);
      scene.add(g); this.objects.push(g);
      return { g, bottles };
    },
    // 倒掉的那組換位置重新擺（all＝全部重擺）；三組彼此離 2.5 m 以上、離網 1.8 m 以上
    chSpread(all = false) {
      const d = this.drill;
      for (const c of d.clusters) {
        if (!all && !c.bottles.some((b) => b.fall)) continue;
        let p;
        for (let i = 0; i < 30; i++) {
          p = this.world(-(1.8 + Math.random() * 6.6), (Math.random() * 2 - 1) * 3.7);
          if (d.clusters.every((o) => o === c || !o.placed || Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) > 2.5)) break;
        }
        c.g.position.set(p.x, 0, p.z); c.g.rotation.y = Math.random() * Math.PI * 2; c.placed = true;
        for (const b of c.bottles) { b.fall = null; b.m.position.copy(b.home); b.m.quaternion.identity(); }
      }
    },
    // 瓶子倒下：繞著底部邊緣往 dir 方向倒、再滑一點；旁邊 20 cm 內的瓶子隔一下也可能被撞倒
    chKnock(c, b, dir, now) {
      if (b.fall) return;
      const local = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -c.g.rotation.y);
      b.fall = { t0: now, dir: local, spin: (Math.random() - 0.5) * 0.8 };
      const d = this.drill, ch = d.ch; ch.score++; ch.pop++; ch.popAt = now + 380; ch.popP = c.g.position.clone();
      if (d.mode === 'atk' && ch.state === 'run' && !ch.repickAt) this.chRepick(now, 700);   // 12-20 一倒就排換位置（不等這球判完）
      for (const o of c.bottles) if (!o.fall && o.m.position.distanceTo(b.m.position) < 0.2 && Math.random() < 0.4) {
        const nd = o.m.position.clone().sub(b.m.position).setY(0).normalize().lerp(local, 0.5).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), c.g.rotation.y);
        setTimeout(() => { if (this.drill === d) this.chKnock(c, o, nd, performance.now()); }, 70 + Math.random() * 90);
      }
    },
    chBottleFrame(now) {
      const up = new THREE.Vector3(0, 1, 0);
      for (const c of this.drill.clusters) for (const b of c.bottles) {
        if (!b.fall) continue;
        const k = clamp((now - b.fall.t0) / 280, 0, 1), a = Math.PI / 2 * k * k, dir = b.fall.dir;
        const axis = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
        b.m.quaternion.setFromAxisAngle(axis, a).premultiply(new THREE.Quaternion().setFromAxisAngle(up, b.fall.spin * k));
        const r = 0.062 * b.m.scale.x, pivot = b.home.clone().addScaledVector(dir, r), off = dir.clone().multiplyScalar(-r).applyAxisAngle(axis, a);
        b.m.position.copy(pivot).add(off).addScaledVector(dir, 0.35 * Math.sin(k * Math.PI / 2));
      }
    },
    // 扣出去的球（這一格走過的線段）掃到瓶子：水平 35 cm 內、球低於 60 cm
    chSweep(ball, now) {
      const ch = this.drill.ch, cur = ball.m.position, prev = ch.prev || cur.clone();
      const dx = cur.x - prev.x, dz = cur.z - prev.z, L = dx * dx + dz * dz;
      for (const c of this.drill.clusters) for (const b of c.bottles) {
        if (b.fall) continue;
        const w = b.m.getWorldPosition(new THREE.Vector3());
        const t = L > 1e-6 ? clamp(((w.x - prev.x) * dx + (w.z - prev.z) * dz) / L, 0, 1) : 1;
        const x = prev.x + dx * t, z = prev.z + dz * t, y = prev.y + (cur.y - prev.y) * t;
        if (Math.hypot(w.x - x, w.z - z) < 0.35 && y < 0.6) {
          const v = new THREE.Vector3(ball.v.x, 0, ball.v.z); if (v.lengthSq() < 0.01) v.set(w.x - x || 1, 0, w.z - z); v.normalize();
          this.chKnock(c, b, v, now);
        }
      }
      ch.prev = cur.clone();
    },
    // 舉球籃框：12-19 使用者「舉球的網子做錯了要像我貼給你的圖片做成那樣」（球車＋框的照片）
    //   藍色布球車架高在細腳上、外面一副黑色ㄇ字推架（底下兩根橫桿＋輪子、前面一根把手）；黑桿從球車後面升上去，
    //   頂端夾著黃色方框，框立起來 60 度、框面朝向舉球的人（不是平的：球要送到攻擊手打的那一點才進得去）；白色菱形網從框長長地垂進球車
    //   群組座標：+z＝離舉球的人遠的那邊（桿子在這邊）；框中心在原點正上方 R.y
    CH_TILT: 1.05,
    chHoop() {
      const R = this.CH_RIM, h = R.half, g = new THREE.Group(), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
      const blue = M(0x2D55D0, { roughness: 0.85 }), black = M(0x1a1d24, { metalness: 0.4, roughness: 0.4 }), yellow = M(0xFFC21C, { roughness: 0.45 }), alu = M(0xc9ccd2, { metalness: 0.6, roughness: 0.35 });
      const box = (w, hh, dd, mat, x, y, z, to = g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, dd), mat); m.position.set(x, y, z); m.castShadow = true; to.add(m); return m; };
      const rod = (r, a, b, mat, to = g) => { const v = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 10), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); m.castShadow = true; to.add(m); return m; };
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      // 球車：布箱 0.6×0.5（高 0.45～0.95 m），開口朝上
      const BW = 0.3, BD = 0.25, BZ = 0.06, B0 = 0.45, B1 = 0.95;
      box(BW * 2, 0.012, BD * 2, blue, 0, B0, BZ);
      box(BW * 2, B1 - B0, 0.012, blue, 0, (B0 + B1) / 2, BZ - BD); box(BW * 2, B1 - B0, 0.012, blue, 0, (B0 + B1) / 2, BZ + BD);
      box(0.012, B1 - B0, BD * 2, blue, -BW, (B0 + B1) / 2, BZ); box(0.012, B1 - B0, BD * 2, blue, BW, (B0 + B1) / 2, BZ);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(0.012, V(sx * (BW - 0.03), 0.05, BZ + sz * (BD - 0.03)), V(sx * (BW - 0.03), B0, BZ + sz * (BD - 0.03)), alu);
      // 黑色推架：兩邊底下各一根橫桿（前後各一顆輪子）、前面兩根立柱接一根把手
      const FX = BW + 0.06;
      for (const sx of [-1, 1]) {
        rod(0.016, V(sx * FX, 0.05, BZ - BD - 0.12), V(sx * FX, 0.05, BZ + BD + 0.1), black);
        rod(0.016, V(sx * FX, 0.05, BZ - BD - 0.06), V(sx * FX, 1.02, BZ - BD - 0.06), black);
        for (const z of [BZ - BD - 0.1, BZ + BD + 0.08]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), black); w.rotation.z = Math.PI / 2; w.position.set(sx * FX, 0.035, z); g.add(w); }
      }
      rod(0.016, V(-FX, 1.02, BZ - BD - 0.06), V(FX, 1.02, BZ - BD - 0.06), black);
      rod(0.014, V(-FX, 0.05, BZ + BD + 0.1), V(FX, 0.05, BZ + BD + 0.1), black);
      // 框：中心在 R.y，立起來 60 度（離舉球的人遠的那邊高），框面朝向舉球的人
      const rim = new THREE.Group(); rim.position.set(0, R.y, 0); rim.rotation.x = -this.CH_TILT; g.add(rim);
      const cs = [V(-h, 0, -h), V(h, 0, -h), V(h, 0, h), V(-h, 0, h)];
      for (let k = 0; k < 4; k++) rod(0.018, cs[k], cs[(k + 1) % 4], yellow, rim);
      for (let k = 0; k < 4; k++) for (let f = 0.2; f < 0.9; f += 0.3) { const kn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M(0xffffff)); kn.position.copy(cs[k]).lerp(cs[(k + 1) % 4], f); rim.add(kn); }   // 網子綁在框上的白色結
      rim.updateMatrix();
      // 桿子：球車後面升到框後緣的夾具
      const clamp0 = V(0, 0, h).applyMatrix4(rim.matrix), poleZ = BZ + BD + 0.02;
      rod(0.02, V(0, B1 - 0.1, poleZ), V(0, clamp0.y + 0.05, poleZ), black);
      box(0.07, 0.07, Math.max(0.04, poleZ - clamp0.z + 0.04), black, 0, clamp0.y, (poleZ + clamp0.z) / 2);
      rod(0.012, V(0, B1, poleZ), V(0, B1 + 0.18, poleZ - 0.08), black); rod(0.012, V(0, B1, poleZ - 0.12), V(0, B1 + 0.18, poleZ - 0.08), black);   // 桿子底部的三角撐
      // 網子：框邊 16 點 → 球車開口上方一圈小口（高 1.0 m），菱形格子、中間稍微鼓
      const N = 16, L = 9, top = [], bot = [];
      for (let i = 0; i < N; i++) {
        const u = i / N * 4, sd = Math.floor(u), f = u - sd;
        top.push(cs[sd].clone().lerp(cs[(sd + 1) % 4], f).applyMatrix4(rim.matrix));
        const a = (i + 0.5) / N * Math.PI * 2; bot.push(V(Math.cos(a) * 0.13, B1 + 0.05, BZ + Math.sin(a) * 0.11));
      }
      const at = (i, k) => { const t = k / L, q = top[i % N].clone().lerp(bot[i % N], t), c = V(0, q.y, BZ * t); return q.add(q.clone().sub(c).setY(0).multiplyScalar(0.18 * Math.sin(Math.PI * t))); };
      const pts = [];
      for (let k = 0; k < L; k++) for (let i = 0; i < N; i++) { const p = at(i, k); pts.push(p, at(i + 1, k + 1)); pts.push(p, at(i + N - 1, k + 1)); }
      const net = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
      g.add(net);
      const p = this.world(R.lx, R.lz * this.sg);
      g.position.set(p.x, 0, p.z);
      const away = this.world(R.lx, (R.lz + 1) * this.sg);
      g.rotation.y = Math.atan2(away.x - p.x, away.z - p.z);
      g.userData.noPick = true; g.traverse((o) => { o.userData.noPick = true; });
      this.drill.bag = { A: V(0, R.y, 0), B: V(0, B1 + 0.05, BZ), bot: B1, r0: h, r1: 0.13 };   // 網袋（群組座標）：框中心→球車開口上方，半徑 0.36→0.13、中間鼓 18%（跟畫的網子一樣）
      scene.add(g); this.objects.push(g); this.drill.hoop = g; this.drill.rim = rim;
    },
    // 計分的球：縮小淡出、從場上拿掉（接起來、進框之後馬上換下一顆）
    chFade(ball, now, wait = 0) { this.drill.ch.fade = { ball, t0: now + wait }; },   // wait：先讓球照飛多久（毫秒）再淡掉
    chFeed(now) {
      const d = this.drill, ch = d.ch;
      ch.touched = false; ch.touchAt = 0; ch.prev = null; ch.fade = null; ch.rimY = null;
      if (d.mode === 'atk' && ch.repickAt) { ch.repickAt = 0; d.atkPick = null; }   // 12-20 保險：該換位置還沒換就要舉了 → 現在就換，不會舉到舊位置
      if (d.mode === 'atk') { ch.scoreFeed = ch.score; if (!d.atkPick) this.chPickAtk(); else this.chAtkPop(); }
    },
    // 12-19 使用者「攻擊應該要先提示會舉什麼球（瓶子在對面很前面就不要舉後排）你要先驗證打得到的可行性才能舉那種球」
    //   瓶子先擺好 → 只從「從那個舉球點扣得到瓶子」的球路裡挑 → 一球都扣不到就重擺瓶子 → 拋球前在擊球點跳出球路（例「4 號位」「高球」）
    chPickAtk() {
      const d = this.drill;
      for (let i = 0; i < 40; i++) {
        this.chSpread(true);
        const B = d.clusters[0].g.position, ok = this.CH_SETS.filter(([s, v]) => this.chCanHit(s, v, B));
        if (ok.length) { [d.slot, d.variant] = ok[Math.floor(Math.random() * ok.length)]; break; }
        if (i === 39) [d.slot, d.variant] = this.CH_SETS[0];
      }
      const sp = vbSpot({ lx: this.sg }, d.slot, this.sg * 0.8, 0, d.variant), [hx, hz] = toWorldOf(this.court, sp.lx, sp.lz);
      const name = ['', '4 號位', '快攻', '2 號位', '後排中間', '後排 1 號位', '3 號位', '後排 5 號位'][d.variant === 'high3' ? 6 : d.slot], kind = d.variant === 'flat' ? '平球' : d.variant === 'quick' ? '' : '高球';
      d.atkPick = { name, kind, at: new THREE.Vector3(hx, 3, hz) };
      this.chAtkMark(hx, hz, name + (kind ? ' ' + kind : ''));
      this.chAtkPop();
    },
    chAtkPop() { const k = this.drill.atkPick; if (k && typeof vbPop === 'function') vbPop(k.name, k.kind, k.at.clone()); },
    // 12-20 擊球點標記：地上一個青綠圈（球會舉到這一點的正上方）＋圈上方一塊球路名，換位置前一直亮著，可以提早跑過去助跑
    chAtkMark(x, z, text) {
      const d = this.drill;
      if (!d.atkMark) {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 48), new THREE.MeshBasicMaterial({ color: 0x1E9489, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, ...FLOOR_PO }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true, toneMapped: false }));
        sp.scale.set(2.2, 0.55, 1); sp.position.y = 2.3; sp.renderOrder = 20; g.add(sp);
        g.traverse((o) => { o.userData.noPick = true; }); scene.add(g); this.objects.push(g);
        d.atkMark = { g, cv, sp };
      }
      const { g, cv, sp } = d.atkMark, c = cv.getContext('2d');
      text = uiT(text); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 512, 128); c.setTransform(1, 0, -0.21, 1, 13, 0);   // 斜體（跟其他跳字同一種）
      let f = 76; c.font = `900 ${f}px "Noto Sans TC", sans-serif`; const w = c.measureText(text).width; if (w > 470) { f = Math.floor(f * 470 / w); c.font = `900 ${f}px "Noto Sans TC", sans-serif`; }
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = 'rgba(16,23,35,.85)'; c.shadowOffsetX = 4; c.shadowOffsetY = 4; c.shadowBlur = 0;
      c.fillStyle = '#FFB81C'; c.fillText(text, 256, 66); sp.material.map.needsUpdate = true;
      sp.visible = !coarse();   // 12-29 手機只留球旁邊跳出來的那一行（每顆都會跳），這塊剛好在「扣球」鍵底下、同樣的字出現兩次；地上的圈照舊
      g.position.set(x, 0, z); g.updateMatrixWorld(true);
    },
    // 從這個舉球點扣得到瓶子嗎：照玩家扣球同一套規則模擬（11-volley-control.js vbHitAttack）——
    //   對著瓶子扣、落點離網 2～6.6 m（低頭多少）；沒往下壓時球太低會自動往深處推過網（最多多推 3 m），往下壓只多推 1 m；
    //   打點 3.25 m（一般起跳）、球速 72 km/h（普通的扣）；球飛到 60 cm 以下時離瓶子 35 cm 內＝撞倒（chSweep 同一個數）
    //   座標：自己這邊 X 是正的、對面負的
    chCanHit(slot, v, B) {
      const sg = this.sg, sp = vbSpot({ lx: sg }, slot, sg * 0.8, 0, v), [bx, bz] = toLocalOf(this.court, B.x, B.z);
      const P = new THREE.Vector3(sp.lx * sg, 3.25, sp.lz), Bx = bx * sg, H = NETS[state.net].h + BALL_R + 0.06;
      const dx = Bx - P.x, dz = bz - P.z, L = Math.hypot(dx, dz), fx = dx / L, fz = dz / L;
      if (fx > -0.12) return false;                                   // 要面向對面才扣得下去
      const netY = (u) => { const t = -P.x / u.x; return t > 0 && Math.abs(P.z + u.z * t) < 4.5 - BALL_R ? P.y + u.y * t - 4.9 * t * t : -9; };
      for (let depth = 2; depth <= 6.61; depth += 0.2) {
        const steep = depth < 5.45; let dist = (P.x + depth) / -fx, u = vbShotVel(P, P.x + fx * dist, P.z + fz * dist, 20);
        for (let i = 0; i < (steep ? 2 : 6) && netY(u) < H; i++) { dist += 0.5; u = vbShotVel(P, P.x + fx * dist, P.z + fz * dist, 20); }
        if (netY(u) < H) continue;                                      // 掛網或從標誌桿外面過
        for (let t = 0.02; t < 2.5; t += 0.01) {
          const y = P.y + u.y * t - 4.9 * t * t; if (y < 0) break;
          if (y < 0.6 && Math.hypot(P.x + u.x * t - Bx, P.z + u.z * t - bz) < 0.35) return true;
        }
      }
      return false;
    },
    // 12-19 使用者「網子要一直不斷地換位置」＋「舉到攻擊手可以打的那個球點」：每一球換到一個攻擊手的擊球點——
    //   大多是前排（離網 0.8～1.6 m、沿著網子 4 號位到 2 號位都有），四分之一是後排攻擊點（離網 3.3～3.9 m）
    // 12-20 使用者「籃框要面向球會舉過去的位置啊 背對我然後我要怎麼舉進去」「要驗證一下舉球的位置真的可以舉到籃框 剛剛拋了一顆球跟籃框位置完全重疊」：
    //   at＝這一球餵到哪（你在那裡舉）→ 框離那裡 2.8 m 以上（連球車都不擋路）、框面朝那裡；
    //   而且先驗證舉得進去：照手動舉球同一套（出手 2.1 m、力道 4.5～10.5 m/s、出手 35～75 度，見 vbManualSetShot），有一種舉法是「球往下掉時經過框中心」才放
    chHoopMove(at) {
      const d = this.drill, g = d.hoop; if (!g || !at) return;
      const [px, pz] = toLocalOf(this.court, at.x, at.z); let lx = 0, lz = 0;
      for (let i = 0; i < 60; i++) {
        lx = this.sg * (Math.random() < 0.25 ? 3.3 + Math.random() * 0.6 : 0.8 + Math.random() * 0.8); lz = (Math.random() * 2 - 1) * 3.8;
        if (Math.hypot(lx - px, lz - pz) > 2.8 && this.chCanSet(Math.hypot(lx - px, lz - pz), this.CH_RIM.y - 2.1)) break;
      }
      const [x, z] = toWorldOf(this.court, lx, lz), [ax, az] = toWorldOf(this.court, lx + (lx - px), lz + (lz - pz));
      g.position.set(x, 0, z); g.rotation.y = Math.atan2(ax - x, az - z); g.updateMatrixWorld(true);
      d.hoopSpot = { name: '籃框', x, z, y: this.CH_RIM.y, kind: 'set' };
    },
    // 水平 dist、高 dh 的框中心：有沒有一個出手角度（35～75 度）用 4.6～10.4 m/s 的力道、球往下掉時剛好經過
    chCanSet(dist, dh) {
      for (let a = 35; a <= 75; a += 2.5) { const n = vbManualSetNeed(dist, dh, a * Math.PI / 180); if (n && !n.rising && n.speed >= 4.6 && n.speed <= 10.4) return true; }
      return false;
    },
    // 舉球的瞄準輔助（11-volley-control.js vbManualSetSpots）：挑戰舉球時只瞄籃框，不會被拉去固定的攻擊點
    chSetSpot() { const d = this.drill; return d?.ch && d.mode === 'set' && d.hoopSpot && d.ch.state !== 'count' ? d.hoopSpot : null; },
    // 12-20 使用者「如果舉歪要有打到框的效果不會直接穿透網子」：
    //   黃框（四根管子）：碰到就彈開（彈性 0.55）；網袋：從外面打到彈回來、吸掉大半力道；從框口進去的球留在網袋裡往下掉
    //   一格切 4 段檢查（球快的時候不會整個穿過去）
    chHoopHit(ball) {
      const d = this.drill, ch = d.ch, rim = d.rim, g = d.hoop, bag = d.bag, p = ball.m.position, R = this.CH_RIM, rr = BALL_R + 0.018;
      const prev = ch.cprev && ch.cprevB === ball ? ch.cprev : p.clone(); ch.cprevB = ball;
      const C = d.rimW || (d.rimW = [0, 1, 2, 3].map(() => new THREE.Vector3()));
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) C[k].set(cs[k][0] * R.half, 0, cs[k][1] * R.half).applyMatrix4(rim.matrixWorld);
      const bounce = (n, e, keep) => { const vn = ball.v.dot(n); if (vn < 0) ball.v.addScaledVector(n, -(1 + e) * vn); ball.v.multiplyScalar(keep); };
      const q = new THREE.Vector3(), seg = new THREE.Vector3(), cl = new THREE.Vector3();
      let qy0 = rim.worldToLocal(prev.clone()).y;
      for (let s4 = 1; s4 <= 4; s4++) {
        q.copy(prev).lerp(p, s4 / 4);
        let hit = false;
        const rq = rim.worldToLocal(q.clone());
        if (!ball.inBag && qy0 > 0 && rq.y <= 0 && Math.abs(rq.x) < R.half && Math.abs(rq.z) < R.half) ball.inBag = true;   // 從框口穿進去＝進網袋（先判斷，網子才不會把它彈出去）
        qy0 = rq.y;
        for (let k = 0; k < 4 && !hit; k++) {   // 框的管子
          const a = C[k], b = C[(k + 1) % 4]; seg.subVectors(b, a); const t = clamp(q.clone().sub(a).dot(seg) / seg.lengthSq(), 0, 1); cl.copy(a).addScaledVector(seg, t);
          const dv = q.clone().sub(cl), L = dv.length(); if (L < rr && L > 1e-4) { const n = dv.multiplyScalar(1 / L); p.copy(cl).addScaledVector(n, rr + 0.002); bounce(n, 0.55, 0.9); hit = true; }
        }
        if (!hit) {   // 網袋
          const l = g.worldToLocal(q.clone()), ax = bag.B.clone().sub(bag.A), t = (l.clone().sub(bag.A)).dot(ax) / ax.lengthSq();
          const behind = rq.y < 0;
          if (t > 0 && t < 1 && behind) {
            const c = bag.A.clone().addScaledVector(ax, t), rv = l.clone().sub(c), ru = rv.clone().sub(ax.clone().multiplyScalar(rv.dot(ax) / ax.lengthSq())), L = ru.length();
            const r = (bag.r0 + (bag.r1 - bag.r0) * t) * (1 + 0.18 * Math.sin(Math.PI * t));
            const nW = ru.clone().normalize().applyQuaternion(g.quaternion);
            if (ball.inBag) {   // 在網袋裡：撞到網子就留在裡面
              if (L > r - BALL_R && L > 1e-4) { p.copy(g.localToWorld(c.clone().add(ru.multiplyScalar((r - BALL_R) / L)))); bounce(nW.negate(), 0.1, 0.5); hit = true; }
            } else if (L < r + BALL_R) {   // 從外面打到網子：彈回來
              p.copy(g.localToWorld(c.clone().add(L > 1e-4 ? ru.multiplyScalar((r + BALL_R + 0.002) / L) : new THREE.Vector3(r + BALL_R, 0, 0)))); bounce(nW, 0.2, 0.6); hit = true;
            }
          }
          if (ball.inBag && l.y < bag.bot + BALL_R) { p.y = g.position.y + bag.bot + BALL_R; if (ball.v.y < 0) ball.v.y = 0; ball.v.multiplyScalar(0.5); hit = true; }   // 掉到球車底
        }
        if (hit) break;
      }
      ch.cprev = p.clone();
    },
    chEvent(name, data, ball) {
      const d = this.drill, ch = d.ch;
      if (!ball || ball !== this.ball || ch.state === 'count' || ch.state === 'done' || ch.fade) return;
      if (d.mode === 'atk' && name === 'atk') {
        ch.touched = true; ch.prev = ball.m.position.clone();
        if (data?.air && !data.tip) { ch.km = Math.max(ch.km, data.km | 0); ch.hh = Math.max(ch.hh, +data.hh || 0); }   // 12-19 使用者「攻擊也要記錄最高打點跟最快球速」
      }
      if (d.mode === 'block' && name === 'block' && !ch.touched) {
        ch.touched = true; if (data?.kind === 'stuff') ch.score++;
        if (!this.settled) this.drillFinish(performance.now());
      }
      if (d.mode === 'set' && name === 'set') ch.touched = true;
      if (d.mode === 'defense' && (name === 'recv' || name === 'set') && !ch.touchAt) ch.touchAt = performance.now();
    },
    chFrame(now) {
      const d = this.drill, ch = d.ch, ball = this.ball, dt = now - ch.last; ch.last = now;
      const ok = locked() || coarse();
      ch.paused = !ok && ch.state !== 'done';
      if (ch.paused) { ch.t0 += dt; ch.end += dt; }
      if (ch.state === 'count' && now >= ch.t0) { ch.state = 'run'; this.next = now + 200; }
      if (ch.state === 'run') this.chLevel(now);
      if (ch.state === 'run' && now >= ch.end) { ch.state = 'over'; ch.overAt = now; this.next = Infinity; if (this.thrower) this.thrower.t0 = 0; }
      if (ch.state === 'over' && (this.settled || !ball || now - ch.overAt > 2500)) ch.state = 'done';
      if (d.clusters) this.chBottleFrame(now);
      if (ch.repickAt && now >= ch.repickAt) { ch.repickAt = 0; d.atkPick = null; if (ch.state === 'run') this.chPickAtk(); }
      if (ch.readyAt && now >= ch.readyAt) ch.readyAt = 0;
      if (ch.pop && now >= ch.popAt) { if (typeof vbPop === 'function') vbPop('+' + ch.pop, '', ch.popP.clone().setY(0.6)); ch.pop = 0; }
      if (!ball || ch.state === 'count' || ch.state === 'done') return;
      if (d.mode === 'set' && d.rim && !(ch.fade && now >= ch.fade.t0)) this.chHoopHit(ball);   // 12-20 打到框彈開、不穿網
      if (ch.fade) {
        if (now < ch.fade.t0) return;   // 還在照飛
        const k = clamp((now - ch.fade.t0) / 260, 0, 1); ball.m.scale.setScalar(Math.max(0.001, 1 - k));
        if (k >= 1) { const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1); ball.m.visible = false; }
        return;
      }
      const p = ball.m.position;
      if (d.mode === 'atk' && ch.touched) this.chSweep(ball, now);
      if (d.mode === 'set' && ch.touched && !ball.floorHit) {
        /* 框會換位置、而且是立起來的：從舉球的人那一面穿過框口＝chHoopHit 標成進網袋（ball.inBag） */
        if (ball.inBag && !ball.chScored) {
          ball.chScored = true; ch.score++; if (typeof vbPop === 'function') vbPop('+1', '', p.clone()); ball.inBag = true; this.chFade(ball, now, 700);   // 12-20 進框：掉進網袋 0.7 秒再淡掉
        }
      }
      if (d.mode === 'defense' && ch.touchAt && !ball.floorHit && now - ch.touchAt < 1500) {
        const [lx] = toLocalOf(this.court, p.x, p.z);
        /* 12-19 使用者「接球只算接好球（然後球消失的太快了）」：光帶綠／黃（Nice、Chance !，跟跳字同一個品質 trQ）才算；算分後球照飛 0.9 秒再淡掉 */
        if (ball.v.y > 0.8 && p.y > 1.3 && lx * this.sg > 0.3 && (ball.trQ ?? 0) >= 0.6) { ch.score++; if (typeof vbPop === 'function') vbPop('+1', '', p.clone()); this.chFade(ball, now, 900); }
      }
    },
    // 過關加時間（CH_GAPS 上面的說明）：分數到了就加，一次可能連過兩關
    chLevel(now) {
      const d = this.drill, ch = d.ch;
      while (ch.score >= ch.need) {
        const add = this.CH_ADD_MS;
        ch.end += add; ch.bonus += add; ch.lv++; ch.need += this.chGap(d.mode, ch.lv);
        ch.added = { s: Math.round(add / 1000) + (ch.added && now - ch.added.at < 1500 ? ch.added.s : 0), at: now };
        d.delay = Math.max(ch.gap0 * 0.5, Math.round(d.delay * 0.88));
      }
    },
    chInfo() {
      const ch = this.drill?.ch; if (!ch) return null;
      const now = performance.now();
      return { kind: ch.kind, score: ch.score, km: ch.km, hh: ch.hh, state: ch.state, paused: ch.paused,
        left: ch.state === 'count' ? this.CH_MS : Math.max(0, ch.end - now), count: ch.state === 'count' ? Math.ceil((ch.t0 - now) / 1000) : 0,
        since: now - ch.t0, need: ch.need - ch.score, nextAdd: this.CH_ADD_MS / 1000,
        added: ch.added && now - ch.added.at < 1500 ? ch.added.s : 0 };
    },
    // 排行榜（supabase/062_challenge.sql）：送分數、拿本週／歷史前幾名；還沒貼 SQL 或沒登入就回 null
    async chSubmit(kind, score, km = 0, hh = 0) { try { return await gameAccount.rpc('challenge_submit', { p_kind: kind, p_score: score, p_km: km | 0, p_hh: Math.round(hh * 100) }); } catch (_) { return null; } },
    async chBoard(kind, period = 'week', scope = 'all') { try { return await gameAccount.rpc('challenge_board', { p_kind: kind, p_period: period, p_scope: scope }); } catch (_) { return null; } },
    // 示範的劇本（時間都是真實秒數）：at＝示範員腳下、face＝面向、path＝[[秒, 位置]] 移動、jump＝[起跳, 落地, 高度]、
    //   poses＝[[秒, AVP 姿勢]]、segs＝球（拋物線，跟遊戲同一個重力、沒有空氣阻力）、press＝手機要按的鍵
    demoPlan(key, index) {
      const sg = this.sg, W = (x, z, y = 0) => this.world(x, z, y), ts = VB.ts || 1, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
      const P = { segs: [], poses: [], press: [], path: null, jump: null, at: null, face: 0, dur: 3 };
      const arcTo = (t0, p0, v, T) => { P.segs.push({ t0, t1: t0 + T / ts, p0: p0.clone(), v: v && v.clone() }); return t0 + T / ts; };   // v＝null：球拿在手上不動
      const at = (p0, v, T) => p0.clone().addScaledVector(v, T).add(V3(0, -4.9 * T * T, 0));
      const aim = (p0, p1, T) => V3((p1.x - p0.x) / T, (p1.y - p0.y) / T + 4.9 * T, (p1.z - p0.z) / T);
      const down = (p0, v, y) => (v.y + Math.sqrt(Math.max(0, v.y * v.y + 19.6 * (p0.y - y)))) / 9.8;   // 往下掉到高度 y 要幾秒（遊戲時間）
      const faceTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z), dirOf = (a) => V3(Math.sin(a), 0, Math.cos(a));
      const flat = (v) => { v.y = 0; return v; };
      const toNet = faceTo(W(3, 0), W(0, 0)), fwdNet = dirOf(toNet);
      let t = 0.5;
      if (key === 'bump') {   // 接球：教練的球（第 2 步站箱子上自己拋、扣）→ 平台在 0.78 m 高碰到 → 送進藍色舉球區
        const tgt = this.recvTarget(index); tgt.y = BALL_R;
        let p0, v;
        if (index >= 2) { const b = W(-1.25, 0, 2.35), up = V3(0, Math.sqrt(19.6 * (3.55 - 2.35)), 0), Tt = down(b, up, 3.25); t = arcTo(t, b, up, Tt); p0 = at(b, up, Tt); v = aim(p0, tgt, 0.32); }
        else { p0 = W(-4, 0, 1.6); v = solveShot(p0, tgt.x, tgt.z, this.court, -sg, 1.65); }
        const Tc = down(p0, v, 0.78), C = at(p0, v, Tc), tc = arcTo(t, p0, v, Tc), Z = W(1.8, -1.2 * sg, 1.7);
        P.face = faceTo(C, Z); P.at = flat(C.clone().addScaledVector(dirOf(P.face), -0.42));
        arcTo(tc, C, aim(C, Z, 1.35), 1.35);
        P.poses = [[0, index >= 2 ? 'crouch' : 'ready'], [tc - 0.4, 'bump'], [tc, 'bumpHit'], [tc + 0.55, 'ready']];
        P.press = [[tc - 0.4, tc, 'bump']]; P.dur = tc + 1.35 / ts + 0.3;
      } else if (key === 'dive') {   // 12-16 撲救：教練打到身旁約 3 m 的低球 → 示範員蹲低起步、衝過去魚躍，手在地板上把球托起來送到舉球區
        const st = W(TUT_RECV_X, 0), C = W(TUT_RECV_X - 1.3, 2.9 * sg, 0.3), p0 = W(-4, 0, 1.6), tc = arcTo(t, p0, aim(p0, C, 1.25), 1.25), Z = W(1.8, -1.2 * sg, 1.7);
        arcTo(tc, C, aim(C, Z, 1.5), 1.5);
        P.face = faceTo(st, C); P.at = st; const dir = dirOf(P.face), end = flat(C.clone()).addScaledVector(dir, -0.75), mid = st.clone().lerp(end, 0.45);
        P.path = [[0, st], [tc - 0.7, st], [tc - 0.3, mid], [tc, end], [tc + 1.1, end]];
        P.poses = [[0, 'ready'], [tc - 0.7, 'crouch'], [tc - 0.3, 'dive'], [tc + 0.45, 'down'], [tc + 1.1, 'ready']];
        P.press = [[tc - 0.35, tc, 'bump']]; P.dur = tc + 1.5 / ts + 0.4;
      } else if (key === 'dump') {   // 12-16 舉球員第二球吊：教練傳到舉球位置 2.6 m → 示範員輕跳、雙手一推，球擦網過去落在對面三米線附近
        const me = W(1.45, this.setZ || 0, 2.6), c0 = W(5.2, 0.6 * sg, 1.55), tc = arcTo(t, c0, aim(c0, me, 1.25), 1.25), D = W(-3, (this.setZ || 0) - 1.5 * sg, BALL_R);
        arcTo(tc, me, aim(me, D, 0.9), 0.9);
        P.face = toNet; P.at = flat(me.clone().addScaledVector(fwdNet, -0.25));
        P.jump = [tc - 0.3, tc + 0.35, 0.45];
        P.poses = [[0, 'ready'], [tc - 0.6, 'setReady'], [tc - 0.3, 'airUp'], [tc - 0.05, 'setPush'], [tc + 0.5, 'idle']];
        P.press = [[tc - 0.3, tc, 'spike']]; P.dur = tc + 0.9 / ts + 0.4;
      } else if (key === 'set') {   // 舉球：教練傳到舉球位置 2.6 m 高 → 照黃色虛線舉到黃圈（背舉＝背對目標）
        const r = this.routeR || [1, 'high'], me = W(1.45, this.setZ || 0, 2.6), [flx, flz] = toLocalOf(this.court, me.x, me.z);
        const sp = vbSpot({ c: this.court, lx: sg }, r[0], flx, flz, r[1]), [tx, tz] = toWorldOf(this.court, sp.lx, sp.lz), Q = V3(tx, sp.y, tz), back = r[0] === 3;
        P.face = faceTo(me, Q) + (back ? Math.PI : 0); const S1 = flat(me.clone().addScaledVector(dirOf(P.face), -0.25)), S0 = W(TUT_SET_START, this.setZ || 0);
        const c0 = W(5.2, 0.6 * sg, 1.55), tc = arcTo(t, c0, aim(c0, me, TUT_SET_T), TUT_SET_T);
        P.at = S0; P.path = [[0, S0], [t + 0.15, S0], [tc - 0.75, S1], [tc + 5, S1]];   // 球一傳就跑到圈裡
        arcTo(tc, me, aim(me, Q, sp.T), sp.T);
        P.jump = [tc - 0.3, tc + 0.3, 0.35];   // 球在 2.6 m（跟黃線起點一樣）：站著手搆不到，輕跳舉
        P.poses = [[0, 'ready'], [tc - 0.65, 'setReady'], [tc - 0.1, back ? 'setBack' : 'setPush'], [tc + 0.5, 'idle']];
        P.press = [[tc - 0.65, tc, 'set']]; P.dur = tc + sp.T / ts + 0.4;
      } else if (key === 'atk') {   // 攻擊：跟實際餵的同一種高球；等球上去 → 跑 0.8 秒 → 起跳 → 最高點扣（第 4 步輕吊）。時間是在遊戲裡量的（13-z-spike-teach.js）
        const lz = this.atkZ(), f0 = W(0.9, 0, 1.6), S = W(1.05, lz, 3.4), tc = arcTo(t + 0.3, f0, aim(f0, S, 1.43), 1.43);
        P.face = toNet; const hit = flat(S.clone().addScaledVector(fwdNet, -0.35)), take = W(SPK_C.take, lz), st0 = W(TUT_ATK_START, lz), tTake = tc - SPK_C.jump + 0.1, tRun = tTake - 0.1 - SPK_C.run, land = tTake + 1.04; P.at = st0;
        P.path = [[0, st0], [tRun, st0], [tTake, take], [tc, hit], [land, hit.clone().addScaledVector(fwdNet, 0.15)]]; P.jump = [tTake, land, 1.2];
        const tip = index === 3, zone = tip ? W(-2, -2.4 * sg, BALL_R) : W(-6.6, lz, BALL_R), T = tip ? 0.9 : 0.5;
        arcTo(tc, S, aim(S, zone, T), T);
        P.poses = [[0, 'ready'], [tRun, 'approach'], [tTake - 0.06, 'swUp'], [tTake + 0.05, 'bowOpen'], [tTake + 0.14, 'airUp'], [tc - 0.2, 'spikeHit'], [tc + 0.3, 'spikeFollow'], [tc + 0.6, 'ready']];   /* 提早揮：手要先舉到最高 */
        P.press = tip ? [[tTake - 0.1, tTake - 0.02, 'spike'], [tc - 0.12, tc, 'spike']] : [[tTake - 0.1, tc - 0.05, 'spike']]; P.dur = tc + T / ts + 0.5;   /* 手機：到要跳的時候才按「扣」，一路按到金色放開 */
      } else if (key === 'serve') {   // 發球：端線後；站發拋到 3.3 m 落到頭上前方擊球，跳發往前高拋、助跑起跳在空中打；球過網落進藍區
        const zone = this.zone ? V3(this.zone.p.x, BALL_R, this.zone.p.z) : W(-6, -2.4 * sg, BALL_R), jump = index >= 2,   /* 12-16：打進這一步的藍圈；跳飄也示範跳起來打 */ st0 = W(jump ? 11.3 : 10, 0); P.face = toNet; P.at = st0;
        const h0 = st0.clone().addScaledVector(fwdNet, 0.42); h0.y = jump ? 1.3 : 1.55;
        arcTo(0, h0, null, t + 0.3);
        let C, tc;
        if (!jump) { const up = V3(0, Math.sqrt(19.6 * (3.0 - h0.y)), 0), Tt = down(h0, up, 2.35);   /* 拋到 3 m、落到手舉直的高度打 */ C = at(h0, up, Tt); tc = arcTo(t + 0.3, h0, up, Tt); }
        else {
          C = W(9.35, 0, 3.1); tc = arcTo(t + 0.3, h0, aim(h0, C, 1.25), 1.25);
          const hit = flat(C.clone().addScaledVector(fwdNet, -0.35)), take = hit.clone().addScaledVector(fwdNet, -0.3), tTake = tc - 0.42, tRun = tTake - 0.7;
          P.path = [[0, st0], [tRun, st0], [tTake, take], [tc, hit], [tc + 0.42, hit.clone().addScaledVector(fwdNet, 0.25)]]; P.jump = [tTake, tc + 0.42, 1.15];
          P.poses = [[0, 'jsPrep'], [t + 0.3, 'jsToss'], [t + 0.6, 'jsWatch'], [tRun, 'approach'], [tTake - 0.06, 'swUp'], [tTake + 0.05, 'bowOpen'], [tTake + 0.14, 'airUp'], [tc - 0.2, 'spikeHit'], [tc + 0.3, 'spikeFollow'], [tc + 0.6, 'ready']];
        }
        if (!jump) P.poses = [[0, 'hold'], [t + 0.15, 'serveToss'], [tc - 0.07, 'spikeHit'], [tc + 0.4, 'idle']];
        const v = solveShot(C, zone.x, zone.z, this.court, -sg, jump ? 0.85 : 1.05), T = down(C, v, BALL_R);
        arcTo(tc, C, v, T);
        P.press = [[0, t + 0.3, 'spike'], [tc - 0.4, tc, 'spike']]; P.dur = tc + T / ts + 0.4;
      } else if (key === 'block') {   // 攔網：教練拋給箱子上的攻擊手、在 3.25 m 扣；示範員在網前起跳，雙手擋在扣球路線上、球彈回對面（第 2 步扣斜線：先往那邊移）
        const c0 = W(-3, 1.4 * sg, 1.55), cp = W(-1.25, 0, 3.25), tc = arcTo(t, c0, aim(c0, cp, 1.18), 1.18);
        const tg = W(6, index === 1 ? -0.7 : 0, BALL_R), vs = aim(cp, tg, 0.55);
        const [clx] = toLocalOf(this.court, cp.x, cp.z), [tlx] = toLocalOf(this.court, tg.x, tg.z), th = 0.55 * (clx - 0.1 * sg) / (clx - tlx), H = at(cp, vs, th), [, hlz] = toLocalOf(this.court, H.x, H.z);
        const tHit = arcTo(tc, cp, vs, th);
        arcTo(tHit, H, aim(H, W(-2.4, hlz * 1.4, BALL_R), 0.5), 0.5);
        P.face = faceTo(W(0.7, 0), W(-1, 0)); const G0 = W(0.6, 0), G1 = W(0.6, hlz);
        P.path = [[0, G0], [tc - 0.5, G0], [tHit - 0.4, G1]]; P.jump = [tHit - 0.36, tHit + 0.36, 0.7];
        P.poses = [[0, 'blockReady'], [tHit - 0.34, 'block'], [tHit + 0.45, 'blockReady']];
        P.press = [[tHit - 0.5, tHit - 0.36, 'block']]; P.dur = tHit + 0.5 / ts + 0.4;
      } else return null;
      if (!P.at) P.at = P.path[0][1];
      return P;
    },
    // 示範：照 demoPlan 做一次；示範時玩家先退到示範員的後方旁邊看（第一人稱才看得到），示範完回練習位置
    demo(id, index) {
      this.demoEnd();
      const key = TUT_DEMO_OF[id]?.[index], P = key && this.court && walk.on ? this.demoPlan(key, index) : null; if (!P) return 0;
      const av = makeAvatar('#5FD8FF', practiceLook(7, myChar()));
      tutGhost(av);
      av.g.position.copy(P.at); av.g.rotation.y = P.face; scene.add(av.g);
      const seen = this.demoSeen || (this.demoSeen = new Set()), slow = !seen.has(id + index) ? 0.5 : 1; seen.add(id + index);   // 12-16 第一次看用半速（再按 💡 是正常速度）
      const tag = document.createElement('div'); tag.textContent = slow < 1 ? '示範・慢動作' : '示範'; tag.style.cssText = 'font:900 20px/1 sans-serif;color:#0B1B3A;background:#7FE8FF;padding:4px 10px;border-radius:6px;border:2px solid #fff;box-shadow:0 0 12px #7FE8FF;pointer-events:none';
      const lab = new CSS2DObject(tag); lab.position.set(0, 2.15, 0); av.g.add(lab);
      const ball = newBallMesh(); scene.add(ball); ball.visible = false;
      if (this.held) { this.held.removeFromParent(); if (walk.hold === this.held) walk.hold = null; this.held = null; hands.visible = false; }   // 發球：示範時手上先不拿球（會擋住畫面），示範完才給（frame 的 give）
      // 看示範的位置：示範員起點往後 2.6 m、往場中間 1.4 m，看向示範員前方 2 m
      let [alx, alz] = toLocalOf(this.court, P.at.x, P.at.z); alx *= this.sg;
      let wx = alx + 2.6, wz = alz + (alz > 0 ? -1.4 : 1.4); if (wx > 12.6) { wx = 12.6; wz = alz + (alz > 0 ? -2.4 : 2.4); }
      const w = this.world(wx, wz), look = P.at.clone().addScaledVector(new THREE.Vector3(Math.sin(P.face), 0, Math.cos(P.face)), 2);
      walk.x = w.x; walk.z = w.z; walk.vel = [0, 0]; walk.target = null; walk.turn = null; walk.yaw = Math.atan2(w.x - look.x, w.z - look.z); walk.pitch = -0.08;
      camera.position.set(w.x, EYE, w.z); camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
      this.demoS = { P, av, ball, t0: performance.now(), k: slow };
      this.next = Math.max(this.next === Infinity ? 0 : this.next, performance.now() + (P.dur / slow) * 1000 + 900);
      return P.dur / slow;
    },
    demoFrame() {
      const S = this.demoS; if (!S) return;
      const t = ((performance.now() - S.t0) / 1000) * (S.k || 1), P = S.P, ts = VB.ts || 1;
      if (t > P.dur || !walk.on) { this.demoEnd(true); return; }
      tutGhost(S.av);   // 外觀貼圖晚到會換掉材質：每格補回發光殘影
      let sp = 0;
      if (P.path) {   // 照關鍵點直線移動；跑的速度給腳步動畫
        const k = P.path.findIndex(([pt]) => pt > t), [ta, a] = P.path[k < 0 ? P.path.length - 1 : Math.max(0, k - 1)], [tb, b] = P.path[k < 0 ? P.path.length - 1 : k];
        const u = tb > ta ? clamp((t - ta) / (tb - ta), 0, 1) : 1; S.av.g.position.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u);
        sp = tb > ta ? Math.hypot(b.x - a.x, b.z - a.z) / (tb - ta) : 0;
      }
      S.av.g.rotation.y = P.face;
      let air = false;
      if (P.jump) { const [a, b, h] = P.jump; if (t > a && t < b) { S.av.g.position.y = h * Math.sin(Math.PI * (t - a) / (b - a)); air = true; sp = 0; } else S.av.g.position.y = 0; }
      let pn = P.poses[0][1]; for (const [pt, p] of P.poses) if (t >= pt) pn = p;
      avDrive(S.av, AVP[pn] || AVP.idle, 0.35, sp, air);
      const seg = P.segs.find((g) => t >= g.t0 && t <= g.t1);
      S.ball.visible = !!seg;
      if (seg) { const T = (t - seg.t0) * ts; S.ball.position.copy(seg.p0); if (seg.v) { S.ball.position.addScaledVector(seg.v, T); S.ball.position.y -= 4.9 * T * T; S.ball.rotation.x += 0.15; } }
      const pr = document.body.classList.contains('touch-ui') ? P.press.find(([a, b]) => t >= a && t <= b) : null;
      tutPressBtn(pr ? pr[2] : '');
    },
    demoEnd(back) {
      const S = this.demoS; if (!S) return; this.demoS = null;
      S.av.g.traverse((o) => { if (o.isCSS2DObject) o.element.remove(); }); S.av.g.removeFromParent(); S.ball.removeFromParent(); tutPressBtn('');
      if (back && this.home && this.court) this.place(...this.home);   // 示範完回練習位置
    },
    clearStep() {
      this.demoEnd(); spkStop(); blktStop(); srvtStop(); this.back = 0; this.atkHelp = 0; document.documentElement.classList.remove('tc-spk');
      if (this.held?.userData.ball) this.owned.add(this.held.userData.ball);
      for (const ball of this.owned) {
        const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1);
        ball.m.removeFromParent();
      }
      if (VB.setSpot && this.owned.has(VB.setSpot.b)) VB.setSpot = null;
      if (VB.target && this.owned.has(VB.target.b)) VB.target = null;
      this.owned.clear();
      for (const object of this.objects) {
        object.removeFromParent();
        if (object.isMesh || object.isLine) { object.geometry.dispose(); object.material.dispose(); }
        else if (object.isGroup) tutGlowDrop(object);   /* 示範光帶 */
      }
      this.objects = []; this.ring = null; this.ball = null; this.next = 0;
      this.coach = null; this.thrower = null; this.toss = null; this.cj = 0; this.pending=null;this.guide=null;this.afterLanding=null;this.zone=null;this.zoneMesh=null;this.srvT=null;this.hitters=[];this.path=null;this.hitUntil=0;
      if (this.held) {
        this.held.removeFromParent(); if (walk.hold === this.held) walk.hold = null;
        this.held = null;
      }
      walk.serve = null; walk.jserve = null; walk.recv = null; walk.jumpPrep = null; walk.ohQ = null; walk.setQ = null; if (walk.setAim) vbManualSetCancel();
      walk.swing = null; walk.charge = null; walk.chargeArm = null; walk.chargeArmGround = false;
      vbClearAir(); walk.dive = null; walk.down = 0; walk.slideV = null; walk.blkAim = 0; walk.blkShift = 0;
      setMenuClose(false); pose = 'hold'; hands.visible = !!walk.hold;
    },
    start(id) {
      if (!walk.on || VM.on || window.__rkOn || NET.on) { toast('請先進入單人練習房，再開始教學'); return false; }
      const current = vbCourt();
      this.court = current?.c || state.items.find(c => CAT[c.type].court === 'vb' && c.mode !== 'lines' && !c.use);
      if (!this.court) { toast('場館裡需要一座已架網的排球場'); return false; }
      this.sg = current ? Math.sign(current.lx) || 1 : 1; this.id = id;
      if (VB.npc) vbNpcToggle();
      if (walk.hold) { walk.hold.removeFromParent(); walk.hold = null; }
      skill.mode = null; walk.sit = null; walk.spike = null; walk.keys.clear();
      this.place(id === 'move' ? 12 : id === 'recv' ? TUT_RECV_X : id === 'serve' ? 10 : id === 'block' ? 0.7 : id === 'atk' ? TUT_ATK_START : id === 'set' ? TUT_SET_START : 1.8, id === 'atk' ? this.atkZ() : 0);   // 12-09 使用者：攻擊教學站三米線，教助跑
      return true;
    },
    step(id, index) {
      this.clearStep(); this.id = id; this.index = index; this.rep=0; this.paused = false; globalThis.document?.documentElement?.classList?.toggle('tc-recv', id === 'recv');   /* 手機：接球課收起「0 / 2」，不蓋到黃圈（style.css） */
      this.settled = false; this.failed = false; this.next = performance.now() + 1200;
      if (id === 'move') {
        if(index===4){STA.v=1;STA.lock=false;STA.useT=performance.now();}
        const p=this.moveTarget(index);if(index!==4)this.ring=this.circle(p);this.progress(0);return {x:p.x,z:p.z};
      }
      const setZ = this.setZ = id === 'set' && index < 4 ? -1.6 * this.sg : 0;   // 舉球：靠近比賽舉球員站的位置（12-28 1.2 → 1.6：離 3 號位 1.3 公尺太近，球還在往上就到了、照著拖也舉不過去），教練在後面傳過來
      this.place(id === 'recv' ? TUT_RECV_X : id === 'serve' ? 10 : id === 'block' ? 0.7 : id === 'atk' ? TUT_ATK_START : id === 'set' && index < 3 ? TUT_SET_START : 1.8, id === 'atk' ? this.atkZ() : setZ);
      this.updateZone(); if (id === 'atk' && index < 3) document.documentElement.classList.add('tc-spk');
      if (id === 'serve') {
        this.next = Math.max(performance.now(), this.lastServe + 1500);
        if (performance.now() >= this.next) this.give();
        return null;
      }
      this.coach = this.avatar(setZ ? this.world(5.2, 0.6 * this.sg) : this.world(id === 'recv' ? -4 : id === 'block' ? -2 : 0.9, id === 'set' ? -1.5*this.sg : 0));
      if(id==='recv' && index>=2){
        const base=this.world(-1.25,0);const stool=new THREE.Mesh(new THREE.BoxGeometry(.85,.85,.85),new THREE.MeshStandardMaterial({color:0x876849}));
        stool.position.copy(base);stool.position.y=.425;scene.add(stool);this.objects.push(stool);base.y=.85;this.coach.g.position.copy(base);
      }
      if (id === 'block') {
        this.coach.g.position.copy(this.world(-1.6, 3.4 * this.sg)); this.ring = this.circle(this.world(BLKT_C.x, 0)); this.ring.visible = false;   // 舉球的教練、助跑扣球的教練（13-z-block-teach.js）
        this.blkN = index * 2; this.blkT = 0; this.hop = { y: 0, vy: 0, t: 0 }; this.hitters.push(this.avatar(this.world(-BLKC.back, blkcLane(this))));
      } else if (id !== 'atk') this.ring = this.circle(this.world(id === 'recv' ? 5 : 1.45, setZ));   // 攻擊段不畫圈：以前圈在球掉下來的地方，會學成先走過去站著等
      if (id === 'recv' && index === 1) { this.srvT = {}; this.hitters.push(this.avatar(this.world(-9.7, 0))); }
      this.throwBy(this.coach);
      return null;
    },
    give() {
      if (walk.hold || walk.serve || walk.jserve) return;
      if (this.held?.userData.ball) this.owned.add(this.held.userData.ball);
      for (const ball of this.owned) {
        ball.m.removeFromParent(); const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1);
      }
      this.owned.clear();
      this.place(this.drill ? 11.5 : 10, 0);   // 自由練習發球：跟比賽一樣站底線後 2.5 m，有空間助跑
      grabBall(); this.held = walk.hold; this.next = Infinity;
    },
    feed() {
      const id = this.id;
      const hard=id==='recv' && this.index>=2;
      let from = id === 'set' && this.setZ ? this.world(5.2, 0.6 * this.sg, 2.2) : this.world(hard?-1.25:id === 'recv' ? -4 : id === 'block' ? -1.6 : 0.9, id === 'set' ? -1.5*this.sg : id === 'block' ? 3.4*this.sg : 0, hard?3.15:2.2);
      from = this.throwRelease(performance.now(), from);
      const mesh = newBallMesh(); mesh.position.copy(from);
      const ball = { m: mesh, v: new THREE.Vector3(), rest: 0 };
      mesh.userData.ball = ball; ballsGroup.add(mesh); balls.push(ball); this.owned.add(ball);
      this.ball = ball; this.settled = false; this.failed = false; this.next = Infinity;
      if(hard){
        ball.tutorialHeavy=this.index===2;
        const target=this.recvTarget(this.index);target.y=BALL_R;
        const flight=this.index===3?.65:.32;
        vbLaunch(ball,from,new THREE.Vector3(0,Math.sqrt(19.6*Math.max(.1,3.55-from.y)),0),'set');   // 拋到 3.55 m 高，落回 3.25 m 時扣
        this.toss={ball,receive:true,target,flight};
        const contact=from.clone();contact.y=3.25;const v=target.clone().sub(contact).multiplyScalar(1/flight);v.y+=4.9*flight;this.trajectory(contact,v);
      } else if (id === 'block') blkcFeed(this, ball, from);
      else if (id === 'atk') {
        const lz = this.atkZ(), v = spkBall(ball, this.court, this.sg, lz, SPK_C.T).clone(); ball.setT = performance.now(); vbLaunch(ball, from, v, 'set', 0.9, true); vbMarkSet(ball);
        if (this.index < 3) spkStart(ball, { stage: this.atkHelp >= 2 ? (SPK_RUN && this.index === 2 ? 1 : 0) /* 上一顆用衝刺：看信號（會晚一點亮）比停住走一次有用 */ : this.index, c: this.court, sg: this.sg, lz, el: spkEl(), tut: true, done: (r) => this.atkDone(r) });
        else this.trajectory(ball.m.position, ball.v);
      } else {
        const run = id === 'set' && this.index < 3, T = run ? TUT_SET_T : 1.15, target = id === 'recv' ? this.recvTarget(this.index) : run ? this.world(1.45, this.setZ) : new THREE.Vector3(walk.x - Math.sin(walk.yaw) * 0.3, 0, walk.z - Math.cos(walk.yaw) * 0.3);
        const velocity = id === 'recv' ? solveShot(from, target.x, target.z, this.court, -this.sg, this.index === 2 ? 1.25 : 1.65)
          : new THREE.Vector3((target.x - from.x) / T, (2.05 - from.y) / T + 4.9 * T, (target.z - from.z) / T);
        vbLaunch(ball, from, velocity, 'bump');this.trajectory(ball.m.position,ball.v);
      }
    },
    incoming() {
      if (this.id !== 'recv' || !this.ball || this.settled || this.ball.floorHit) return null;
      if(this.toss?.receive)return {x:this.toss.target.x,z:this.toss.target.z,t:this.toss.flight};
      return vbPredict(this.ball.m.position, this.ball.v, BALL_R, this.ball);
    },
    event(name, data, ball) {
      if ((this.id === 'atk' && this.index < 3 || this.id === 'block') && !this.drill) return false;   // 助跑扣球、攔網自己判（atkDone）
      if (this.drill?.ch) { this.chEvent(name, data, ball); return false; }
      if (this.drill?.own) { selfEvent(this, name, data, ball); return false; }   // 自己發自己接（13-z-self-rally.js）
      if (this.drill) {
        if (this.drill.mode === 'serve') { if (name === 'serve' && ball) { this.owned.add(ball); this.ball = ball; this.settled = false; this.next = Infinity; this.held = null; } return false; }
        if (this.drill.mode === 'srecv') { if (!this.settled && ball === this.ball && (name === 'recv' || name === 'set')) this.drillFinish(performance.now(), true); return false; }   // 上手接（Q）也算
        if (this.drill.mode === 'fset') { if (name === 'set' && !this.settled && ball === this.ball) this.drill.up = true; return false; }   // 舉出去了：等球掉下來看舉到哪
        const expected = { set: 'set', block: 'block', defense: 'recv' }[this.drill.mode];
        if (!this.settled && expected === name && ball === this.ball) this.drillFinish(performance.now());
        return false;
      }
      if(['recv','set','atk','block'].includes(name) && ball && ball!==this.ball)return false;
      if (name === 'recvMiss') {
        if (!this.ball || this.settled || this.failed) return false;
        this.failed = true;
      }
      if (['recv','set','atk','block','serve'].includes(name) && ball) {
        if(this.pending || ball.floorHit || ball===this.ball && this.settled)return false;
        this.owned.add(ball);this.ball=ball;this.settled=false;
        if(name==='serve')this.lastServe=performance.now();
        this.pending={name,data,zoneReached:false};this.next=Infinity;this.toss=null;
        if(this.path)this.path.visible=false;
        return false;
      }
      return true;
    },
    frame() {
      tutAimArrow(this); this.demoFrame();
      if (this.paused || !this.id) return;
      const now = performance.now();
      if (this.drill?.own) { selfFrame(this, now); return; }
      if (this.drill) { this.drillFrame(now); return; }
      if (this.coach) this.face(this.coach);   // 拋球／餵球的教練一直面向玩家
      if (this.toss && !this.toss.block) this.tossStep(now);
      if (this.srvT) { const had = this.ball; this.srvFrame(now, this.hitters[0], this.srvT); if (this.ball !== had && this.ball) this.trajectory(this.ball.m.position, this.ball.v); }
      this.throwFrame(now);
      if (this.id === 'block' && this.hitters[0]) blkcFrame(this, now);
      if(this.coach && this.id==='recv' && this.index>=2 && !this.thrower?.t0 && (this.toss || now<this.hitUntil))avDrive(this.coach,this.toss?AVP.gndUp:now<this.hitUntil?AVP.spikeHit:AVP.ready,.5,0,false);
      const incoming = this.incoming();
      if (this.id === 'recv' && this.ring) {
        this.ring.visible = !!incoming || this.settled;
        if (incoming) this.ring.position.set(incoming.x, 0.035, incoming.z);
        const arc=this.ring.userData.progress;if(arc){arc.position.copy(this.ring.position);arc.position.y+=.003;}
      }
      if(this.pending && this.zone && this.id==='recv'){
        const p=this.ball.m.position;
        if(p.y>=1.5 && p.y<=3.2 && this.ball.v.y<0 && Math.hypot(p.x-this.zone.p.x,p.z-this.zone.p.z)<=this.zone.r)this.pending.zoneReached=true;
      }
      if (this.back && now >= this.back && this.id === 'recv') { this.back = 0; this.place(TUT_RECV_X, 0); }
      if (this.back && now >= this.back && this.id === 'set') { this.back = 0; this.place(TUT_SET_START, this.setZ); }
      if (this.back && now >= this.back) { this.back = 0; this.atkN = (this.atkN || 0) + 1; this.place(TUT_ATK_START, this.atkZ()); }   // 攻擊段：回起點，換另一邊
      if (this.ball && !this.settled && !SPK && !(this.id === 'atk' && this.index < 3 || this.id === 'block') && (this.ball.floorHit || this.ball.rest > 0.3 || !balls.includes(this.ball))) {
        this.settled=true;this.next=now+2000;if((this.id==='set'&&this.index<3||this.id==='recv')&&!this.drill)this.back=now+1100;
        const pending=this.pending;this.pending=null;
        const floor=this.ball.floorHit;
        const inside=!this.zone || (this.id==='recv'?pending?.zoneReached:floor && Math.hypot(floor[0]-this.zone.p.x,floor[1]-this.zone.p.z)<=this.zone.r);
        if(this.afterLanding){const finish=this.afterLanding;this.afterLanding=null;finish();}
        else if(pending && inside)window.VBTutorial.emit(pending.name,pending.data);
        else if(!this.failed){this.failed=true;window.VBTutorial.emit('feedMiss',pending && this.zone?{reason:this.id==='recv'?'球沒有進入藍色舉球區。面向目標、站穩再接；重扣要蹲低卸力。':this.id==='serve'?'落點沒進藍圈：發之前先把落點圈對準藍圈（轉頭＝方向，'+(coarse()?'右半邊上下拖':'滾輪')+'＝遠近）。':'落點未進入藍色區域，調整方向再試一次。'}:{});}
      }
      if (this.id === 'serve' && this.zoneMesh && this.zone) vbTiltToCam(this.zoneMesh, this.zone.p.x, this.zone.p.z, this.zone.r, 0.045, -Math.PI / 2);   // 12-16 藍圈跟落點圈一樣微微立起，從底線才看得到
      if (this.id === 'serve' && this.index === 0 && this.zone) {   // 12-16 瞄準：拿著球，把落點圈移進藍圈停 0.5 秒（不用發）
        const a = walk.hold ? vbServeAim() : null, ok = !!a && Math.hypot(a.tx - this.zone.p.x, a.tz - this.zone.p.z) <= this.zone.r * 0.8;
        this.aimT = ok ? (this.aimT || 0) + Math.min(0.1, (now - (this.aimF || now)) / 1000) : 0; this.aimF = now;
        if (this.aimT >= 0.5) { this.aimT = 0; window.VBTutorial.emit('aim'); }
      }
      if (this.id === 'serve') {
        srvtLobby(this);
        if (!this.pending && !walk.hold && !walk.serve && !walk.jserve && this.next === Infinity) this.next = now + 1500;
        if (now >= this.next) this.give();
        return;
      }
      if (this.id === 'move') return;
      if (!this.feedReady(now, locked() || coarse())) return;
      if (this.ball) { this.ball.m.removeFromParent(); const i = balls.indexOf(this.ball); if (i >= 0) balls.splice(i, 1); this.owned.delete(this.ball); }
      this.back = 0; if (this.srvT && !this.rep) this.srvTeach(); else this.feed();
    },
    pause() { this.paused = true; this.next = Infinity; srvtStop(); if (BLKT || SPK) { spkStop(); blktStop(); } },   // 停住的時候按「略過這步」：不放開的話時間一直停著，永遠換不到下一步（12-30）
    stop() { if (!this.id) return; globalThis.document?.documentElement?.classList?.remove('tc-recv'); this.pv?.end(this);   /* 走位課最後一步要按「視角」：教完換回第三人稱，下一課才不會停在第一人稱 */ this.clearStep(); selfStop(); this.drill = null; this.id = null; this.court = null; this.paused = false; this.lastServe = -Infinity; },
    release() { unlockMouse(); walk.keys.clear(); }
  };
  var BLKT = null;
  const BLKT_C = { x: 0.65, side: 1.7, off: [0.85, 0.75], look: 0.3, near: 0.45, aim: 0.34, go: 0.12, slow: 0.12 };
  function blktStop(...a) { return S.blktStop ? S.blktStop(...a) : undefined; }
  const blktKind = (b, kind) => (BLKT && BLKT.b === b ? 'stuff' : kind);
  function blktKnob(f, dx) { if (dx != null || f.drag) { f.drag = dx != null; for (const k of ['on', 'drag']) f.key?.classList?.toggle(k, f.drag); }   // 跟平常滑按鍵同一個樣子
    if (f.els) for (const el of f.els) { el.style.transition = dx == null ? '' : 'none'; el.style.transform = dx == null ? '' : `translateX(${clamp(dx, -26, 26).toFixed(1)}px)`; } }
  const BLKC = { T: 1.7, up: 0.45, vy: 3.6, x: 0.95, back: 3.2, v: 3.3, lanes: [1.7, 0, -1.7, 0] };
  const blkcLane = (C) => BLKC.lanes[(C.blkN || 0) % 4] * C.sg;
  function blkcFeed(...a) { return S.blkcFeed ? S.blkcFeed(...a) : undefined; }
  function blkcFrame(...a) { return S.blkcFrame ? S.blkcFrame(...a) : undefined; }
  const GUEST_SEAT = S.GUEST_SEAT || null;
  function guestJudgeFailed(...a) { return S.guestJudgeFailed ? S.guestJudgeFailed(...a) : undefined; }
  function selfStart(...a) { return S.selfStart ? S.selfStart(...a) : undefined; }
  function selfEvent(...a) { return S.selfEvent ? S.selfEvent(...a) : undefined; }
  function selfFrame(...a) { return S.selfFrame ? S.selfFrame(...a) : undefined; }
  function selfInfo(...a) { return S.selfInfo ? S.selfInfo(...a) : undefined; }
  function selfStop(...a) { return S.selfStop ? S.selfStop(...a) : undefined; }
  var SRVT = null;
  const SRVT_C = { far: 0.9, goal: 0.6, step: 2.4, help: 12, cap: 15 };
  const srvtCell = (a) => clamp(Math.floor((a.tlz + 4.5) / 3), 0, 2);
  function srvtStart(s, o) {
    srvtStop(); SRVT = { s, ...o, clock: teachClock(), ph: 'up', cell: s.aim?.court ? srvtCell(s.aim) : 0, fing: null, w: 0, yaw: 0, pitch: 0, ui: '', dir: () => { const T = s.tn; return !T || T.hi >= -T.lo ? 1 : -1; } };   // dir＝往哪邊還有得滑（球場的左右）
    s.wait = !o.stage;   // 還沒轉過以前打不出去（06-interact.js jumpServeHit）
  }
  function srvtStop() { const S = SRVT; if (!S) return; srvtUi(''); srvtDrop(); SRVT = null; S.s.wait = false; S.clock.go(); }
  function srvtText(ph, mouse, lob = false) {   // lob＝大廳課：那顆鍵上寫的是「扣球」
    return ph ? { turn: lob ? '球在空中　按住「扣球」左右滑，換線' : '球在空中　按住「發球」左右滑，換線', rel: '球亮了　放開打出去，線就鎖住', hit: '球亮了　再點一下打出去，線就鎖住' }
      : { turn: '球在空中　左右移滑鼠，換線', rel: '球亮了　放開' + mouse + '打出去', hit: '球亮了　再點一下' + mouse + '　線就鎖住' };
  }
  function srvtUi(k, hold = false) {
    const S = SRVT, id = k + (hold ? '!' : ''); if (!S || S.ui === id) return; S.ui = id; if (window.__gym) window.__gym.srvtUi = id;
    const root = document.documentElement; if (k) root.dataset.sett = 'turn'; else delete root.dataset.sett;   // 字卡、變暗的樣子（style.css）
    if (S.say) { S.say(k, hold); return; }
    const card = S.el.querySelector('.tc-card'); root.classList.toggle('tc-hold', hold); if (k) root.dataset.tc = 'spike'; else delete root.dataset.tc;
    card.hidden = !k; card.style.left = k ? '66%' : '';   // 電腦：左上是課的說明，字卡讓到右邊（手機照 style.css）
    if (k) card.innerHTML = `<b>${srvtText(document.body.classList.contains('touch-ui'), teachMouse(), true)[k]}</b>`;
  }
  const teachMouse = () => { const k = VBSettings.values.keys.atk; return k ? `<kbd>${esc(VBSettings.keyName(k))}</kbd>` : '<kbd class="long">滑鼠左鍵</kbd>'; };
  function srvtKnob(f, dx) { if (f?.key) blktKnob(f, dx); }
  function srvtDrop() { const f = SRVT?.fing; if (f) { srvtKnob(f); SRVT.fing = null; } }
  function srvtLobby(C) {   // 每格（13-match-6v6.js frame）
    const s = walk.jserve; if (!s || s.hit || s.tch || C.index !== 1 || !s.aim?.court) return; s.tch = true;
    const a = s.aim, z = clamp(a.tlz, -4.2, 4.2), to = z - (Math.sign(z) || 1) * SRVT_C.step, [x, w] = toWorldOf(a.court, -a.sg * a.depth, to); C.zone = { p: new THREE.Vector3(x, 0, w), r: 2 };
    if (C.zoneMesh) { C.zoneMesh.scale.set(C.zone.r / 0.8, C.zone.r / 0.8, 1); C.zoneMesh.position.set(x, 0.045, w); }
    srvtStart(s, { stage: 0, tut: true, zone: [to - C.zone.r * SRVT_C.goal, to + C.zone.r * SRVT_C.goal] /* 鏡頭看著球、地上的藍圈看不到：空中的線上也畫藍色那段 */, el: spkEl(), goal: (q) => Math.hypot(q.tx - x, q.tz - w) <= C.zone.r * SRVT_C.goal }); SRVT.dir = () => Math.sign(to - s.aim.tlz) || 1;
  }
  const BRK_SEC = 30;
  const TO_SEC = 15, TO_MAX = 2;
  let VM_CUPTO = false;
  const brkHumans = () => VM.team.flat().filter((x) => x && !VM.ai.has(x));
  const brkAiId = (id) => typeof id === 'string' && /^ai[01]\d$/.test(id) && VM.ai.has(id);
  function vmBreakStart(fn) {
    if (!VM.on || !VM.host || !brkHumans().length) { fn(); return; }
    VM.brk = { until: VM.t + BRK_SEC, r: new Set(), n: VM.setNo + 1, sent: 0, ask: new Map(), no: new Set() };
    VM.next = { at: VM.brk.until, fn: () => { VM.brk = null; vmBreakSend(true); fn(); } };
    vmBreakSend();
  }
  function vmBreakPayload(end) {
    const B = VM.brk;
    if (end || !B) return { e: 'brk', end: 1 };
    const six = B.to == null && VM.six && VM.rot0 && VM.team[0]?.length === 6 && VM.team[1]?.length === 6;
    const role = {}; if (six) for (const id of VM.rot0.flat()) role[id] = VM.role[id];
    return { e: 'brk', n: B.n, left: Math.max(0, +(B.until - VM.t).toFixed(1)), r: [...B.r], ...(B.to != null ? { to: B.to, k: B.k } : {}), ...(six ? { rot: VM.rot0, role, tac: VM.tactics, ask: [...B.ask].filter((x) => !x.some((id) => VM.ai.has(id))), no: [...B.no].map((x) => x.split('>')) } : {}) };
  }
  function vmBreakSend(end) {
    const d = vmBreakPayload(end);
    if (VM.brk) VM.brk.sent = VM.t;
    if (NET.on && NET.tx) NET.tx.publish('vm', d);
    brkRecv(d, true);   // 主機自己（開房的人）也看得到；伺服器上 brkUi 是空殼
  }
  function vmBreakTick() { const B = VM.brk; if (B && VM.t - B.sent > 5) vmBreakSend(); }
  function toCount() { if (VM.toSet !== VM.setNo) { VM.toSet = VM.setNo; VM.toN = [0, 0]; VM.toQ = null; } return VM.toN; }
  function vmToSend() { toCount(); const d = { e: 'to', n: VM.toN.slice(), q: VM.toQ ?? -1, set: VM.setNo }; if (NET.on && NET.tx) NET.tx.publish('vm', d); toRecv(d); }
  function vmToAsk(t) {
    if (!VM.cupTo || VM.phase === 'over' || (t !== 0 && t !== 1)) return;
    const B = VM.brk;
    if (B) { if (B.to === t && VM.next) { B.until = Math.min(B.until, VM.t + 1); VM.next.at = B.until; vmBreakSend(); } return; }   // 暫停中喊的那隊再按：1 秒後提早結束（局間休息時不能喊）
    const n = toCount(); if (VM.toQ != null || n[t] >= TO_MAX) return;
    VM.toQ = t; vmToSend(); vmToTry();
  }
  function vmToTry() {
    if (VM.toQ == null || !VM.next || VM.brk || VM.phase === 'over') return;
    if (VM.next.end) { VM.toQ = null; vmToSend(); return; }   // 這一分打完整局（或整場）：不用暫停（局間會休息），排隊的取消、不算次數
    const t = VM.toQ, n = toCount(); VM.toQ = null; n[t]++;
    const nx = VM.next;
    VM.brk = { until: Math.max(nx.at, VM.t + TO_SEC), r: new Set(), n: VM.setNo, sent: 0, to: t, k: n[t] };
    VM.next = { at: VM.brk.until, fn: () => { VM.brk = null; vmBreakSend(true); nx.fn(); } };
    vmToSend(); vmBreakSend();
  }
  function vmBreakMsg(d, from) {
    if (!VM.on || !VM.host || typeof from !== 'string' || VM.ai.has(from)) return;
    const t = vmTeamOf(from); if (t < 0) return;
    if (d.e === 'toR') { vmToAsk(t); return; }
    const B = VM.brk; if (!B) return;
    if (d.e === 'brkR') {
      if (B.to != null) return;   // 暫停中沒有「準備好了」（喊的那隊按結束暫停）
      if (B.r.has(from)) B.r.delete(from); else B.r.add(from);   // 再按一次＝取消
      const hum = brkHumans();
      if (hum.length && hum.every((x) => B.r.has(x))) { B.until = Math.min(B.until, VM.t + 2); VM.next.at = B.until; }   // 大家都好了：2 秒後開始
      vmBreakSend(); return;
    }
    const rot = VM.rot0?.[t], k = d.k;   // 換的是下一局的開局位置
    if (B.to != null || !VM.six || !rot || rot.length !== 6 || !Number.isInteger(k) || k < 0 || k >= 6) return;   // 暫停中不能換位置
    const other = rot[k]; if (!rot.includes(from) || other === from) return;
    if (d.e === 'brkP') {
      if (brkAiId(other)) brkSwap(t, from, other);   // 電腦：馬上換
      else if (VM.ai.has(other)) return;   // 斷線被代打的隊友：沒辦法回答
      else if (B.ask.get(other) === from) brkSwap(t, from, other);   // 他也想跟我換：直接換
      else if (B.ask.get(from) === other) B.ask.delete(from);   // 再點一次＝取消申請
      else if (B.no.has(`${from}>${other}`)) return;
      else { B.ask.set(from, other); B.r.delete(other); }   // 他已經按準備好了：先取消，等他回答
      vmBreakSend();
    } else if (d.e === 'brkA' && B.ask.get(other) === from) {
      if (d.ok === 1 && !VM.ai.has(other)) brkSwap(t, from, other);
      else { B.ask.delete(other); B.no.add(`${other}>${from}`); }
      vmBreakSend();
    }
  }
  function brkSwap(t, a, b) {
    const rot = VM.rot0[t], i = rot.indexOf(a), j = rot.indexOf(b); rot[i] = b; rot[j] = a;
    if (VM.tactics !== 'rotation') { const r = VM.role[a]; VM.role[a] = VM.role[b]; VM.role[b] = r; }
    for (const [x, y] of [...VM.brk.ask]) if (x === a || x === b || y === a || y === b) VM.brk.ask.delete(x);
    brkRename(a); brkRename(b);
    if (typeof mrecRoles === 'function') mrecRoles();
  }
  function brkRename(id) {
    const a = VM.ai.get(id); if (!a || !/^AI・/.test(a.name || '') || VM.tactics === 'rotation') return;
    a.name = VM.names[id] = `AI・${V6_TAG[VM.role[id]] || ''}`;
    if (a.tag?.element) setTagText(a.tag.element, a.name);
  }
  const BRK = { on: false, until: 0, d: null, el: null, iv: 0 };
  function brkRecv(d, local) {
    if (!d || typeof d !== 'object') return;
    if (d.end) { BRK.on = false; BRK.d = null; brkUi(); return; }
    if (!local && d.role && typeof d.role === 'object' && Array.isArray(d.rot) && d.rot.length === 2) {   // 加入的人：角色、名條跟著主機
      for (const [id, r] of Object.entries(d.role)) if (typeof id === 'string' && Object.hasOwn(V6_NAME, r) && VM.role[id] !== r) { VM.role[id] = r; brkRename(id); }
    }
    BRK.on = true; BRK.d = d; BRK.until = performance.now() + Math.max(0, Math.min(60, Number(d.left) || 0)) * 1000;
    brkUi();
  }
  function brkUi(...a) { return S.brkUi ? S.brkUi(...a) : undefined; }
  function toRecv(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.n) || d.n.length !== 2) return;
    const q = d.q === 0 || d.q === 1 ? d.q : null, was = VM.toQc;
    VM.toC = { n: d.n.map((x) => Math.max(0, Math.min(TO_MAX, x | 0))), set: d.set | 0 }; VM.toQc = q;
    if (q != null && q !== was) { const me = vmTeamOf(vmMe()); vmSay(`${me >= 0 && !(typeof CUP_WATCH !== 'undefined' && CUP_WATCH) ? (q === me ? '我方' : '對方') : vmTeamLabel(q)}喊暫停：這球打完暫停`, 'srv', 2600); }
    toBtn();
  }
  function toBtn(...a) { return S.toBtn ? S.toBtn(...a) : undefined; }
  var SPK = null, SPK_RUN = false;
  var GCLK = null;
  const SPK_C = { x0: 4, take: 1.8, tx: 1, ty: 2.95, y: 3.4, T: 1.5, jump: 0.58, run: 0.8, dash: 0.42, gold: 0.312 /* 剛變金色；再晚一點主攻、接應會變紫色，字就對不上 */, react: 0.27, minRun: 1.5, minV: 1.8, minH: 3.4 };
  function teachClock() {
    if (GCLK) return GCLK;
    const P = performance, real = P.now.bind(P); let b = real(), a = b, r = 1; const virt = (t) => (NET.on ? t : a + (t - b) * r);   // 連線時一定是真的時間，教學停過多久都不留
    P.now = () => virt(real());
    try {   // 按鍵事件自己的時間也跟著退，免得按鍵紀錄（17-touch.js）以為每一下都晚到
      const d = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
      if (d && d.get && d.configurable) Object.defineProperty(Event.prototype, 'timeStamp', { ...d, get() { const t = d.get.call(this); return t > 0 ? Math.min(virt(Math.max(t, b)), P.now()) : t; } });
    } catch (e) { /* 改不了就算了，只影響紀錄 */ }
    const rate = (k) => { if (NET.on) k = 1; if (k === r) return; const n = real(); a = virt(n); b = n; r = k; };
    return (GCLK = { real, get held() { return r === 0; }, rate, hold() { rate(0); }, go() { rate(1); } });
  }
  function spkBall(...a) { return S.spkBall ? S.spkBall(...a) : undefined; }
  function spkStart(...a) { return S.spkStart ? S.spkStart(...a) : undefined; }
  function spkStop(...a) { return S.spkStop ? S.spkStop(...a) : undefined; }
  function spkEl(...a) { return S.spkEl ? S.spkEl(...a) : undefined; }
  let spkWordT = 0;
  function spkWord(t, more = '') {   // 沒打好只說一個詞；more＝下面一行小字（不再重教時，說等一下會再提醒）
    const p = $('teach') || spkEl(); let el = p.querySelector('.tc-why'); if (!el) { el = document.createElement('div'); el.className = 'tc-why'; p.append(el); }
    el.textContent = t; if (more) { const s = document.createElement('small'); s.textContent = more; el.append(s); }
    el.hidden = false; clearTimeout(spkWordT); spkWordT = setTimeout(() => { el.hidden = true; }, more ? 2400 : 1600);
  }
  const LOB = { el: null, clock: null };
  function stuckLobbyDone(r) { if (!LOB.helped) return; LOB.helped = ''; if (r.void) return; spkWord(r.ok ? '就是這樣' : '沒關係', '換你自己試一次'); r.ok = true; }
  var TEACH = null;
  function teachOver() { const T = TEACH; if (T?.learned) trialStep('doneT'); else if (T?.quit) trialStep('doneS'); }
  function trialHome() { window.__leavingOk = true; VBExit(window.VBLobby?.home() || 'index.html#lobby'); }
  function trialAgain() {
    const leave = (url) => { window.__leavingOk = true; VBExit(url); };
    import('./js/guest-wait.js').then((m) => m.guestQuick({ leave })).catch(() => leave(TRIAL_URL));
  }
  function vsAiAgain(...a) { return S.vsAiAgain ? S.vsAiAgain(...a) : undefined; }
  const AI_GAME = {
    get gameRandom() { return gameRandom; },
    get BALL_R() { return BALL_R; },
    get JUMP_G() { return JUMP_G; },
    get NET() { return NET; },
    get NETS() { return NETS; },
    get ROLE_SUPER() { return ROLE_SUPER; },
    get THREE() { return THREE; },
    get V6_BASE() { return V6_BASE; },
    get V6_NAME() { return V6_NAME; },
    get VM() { return VM; },
    get VM_LEVELS() { return VM_LEVELS; },
    get balls() { return balls; },
    get ballsGroup() { return ballsGroup; },
    get clamp() { return clamp; },
    get netBallHit() { return netBallHit; },
    get newBallMesh() { return newBallMesh; },
    get rkGauss() { return rkGauss; },
    get serveVel() { return serveVel; },
    get sfx() { return sfx; },
    get staCfg() { return staCfg; },
    get staCost() { return staCost; },
    get state() { return state; },
    get toast() { return toast; },
    get vbClearAir() { return vbClearAir; },
    get vbHardDefl() { return vbHardDefl; },
    get vbImpact() { return vbImpact; },
    get vbLaunch() { return vbLaunch; },
    get vbMarkSet() { return vbMarkSet; },
    get vbNetArc() { return vbNetArc; },
    get vbShotVel() { return vbShotVel; },
    get vm6Front() { return vm6Front; },
    get vm6Idx() { return vm6Idx; },
    get vm6P() { return vm6P; },
    get vmBallL() { return vmBallL; },
    get vmClaim() { return vmClaim; },
    get vmL() { return vmL; },
    get vmLv() { return vmLv; },
    get vmMe() { return vmMe; },
    get vmOnTouch() { return vmOnTouch; },
    get vmOppPos() { return vmOppPos; },
    get vmPos() { return vmPos; },
    get vmPositionSetters() { return vmPositionSetters; },
    get vmPredL() { return vmPredL; },
    get vmPro() { return vmPro; },
    get vmProLv() { return vmProLv; },
    get vmRoomClamp() { return vmRoomClamp; },
    get vmServer() { return vmServer; },
    get vmSide() { return vmSide; },
    get vmSmallCount() { return vmSmallCount; },
    get vmSmallLabel() { return vmSmallLabel; },
    get vmTeamOf() { return vmTeamOf; },
    get vmW() { return vmW; },
    get walk() { return walk; },
  };
  let AI_ENGINE = null;
  function aiEngine() { return AI_ENGINE || (AI_ENGINE = createAi({ gameRandom, BALL_R, JUMP_G, NET, NETS, ROLE_SUPER, THREE, V6_BASE, V6_NAME, VM, VM_LEVELS, balls, ballsGroup, clamp, netBallHit, newBallMesh, rkGauss, serveVel, sfx, staCfg, staCost, get state() { return state; }, toast, vbClearAir, vbHardDefl, vbImpact, vbLaunch, vbMarkSet, vbNetArc, vbShotVel, vm6Front, vm6Idx, vm6P, vmBallL, vmClaim, vmL, vmLv, vmMe, vmOnTouch, vmOppPos, vmPos, vmPositionSetters, vmPredL, vmPro, vmProLv, vmRoomClamp, vmServer, vmSide, vmSmallCount, vmSmallLabel, vmTeamOf, vmW, walk })); }
  let frameNo = 0, lastT = performance.now(), frameT = 0, stepT = lastT;
  function vmSmallCount() { const n = VM.six && VM.team?.[0]?.length; return n === 1 || n === 3 || n === 4 || n === 5 ? n : 0; }
  function vmPositionSetters(team) {
    const rot = VM.rot[team], n = vmSmallCount();
    if (!n) return [rot[2],rot[1],rot[3],rot[5],rot[0],rot[4]].filter(Boolean);
    const zones = CourtFormations.get(n);
    return rot.map((id,k)=>({id,k,z:zones[k]})).sort((a,b)=>Number(b.z.front)-Number(a.z.front) || a.z.L-b.z.L || a.k-b.k).map(q=>q.id);
  }
  function vm6SyncRotationRoles() {
    if (!VM.six || VM.tactics !== 'rotation' || VM.team?.[0]?.length !== 6) return;
    const roles=['MB','OPP','S','OH','MB','OH'];
    for (const rot of VM.rot) rot.forEach((id,k)=>{
      VM.role[id]=roles[k];const a=VM.ai.get(id);
      if(a){a.name=VM.names[id]=`AI・${k+1}號位`;if(a.tag?.element)setTagText(a.tag.element,a.name);}
    });
    mrecRoles();
  }
  function vmSmallLabel(id) { const k = vm6Idx(id); return k < 0 ? '觀眾' : `${k+1} 號位 · ${CourtFormations.get(vmSmallCount())[k].name}`; }
  function vmSmallOverlap() {
    const t = 1-VM.srvTeam, sd = vmSide(t);
    const positions = VM.rot[t].map(id=>{const q=vmPos(id);return q?{d:q.x*sd,L:q.z/sd}:null;});
    const fault = CourtFormations.overlap(vmSmallCount(),positions);
    return fault ? {team:t,why:`位置錯誤（${fault.axis==='d'?'前後':'左右'}越位：${fault.low+1} 與 ${fault.high+1} 號位）`} : null;
  }
  // 一格比賽：跟網頁 drawFrame 裡比賽相關的順序一樣（體力 → 比賽 → 球）
  function step(dt) { staTick(dt); vmUpdate(dt); updateBalls(dt); }
  // 伺服器當房主時的一格：跟網頁 drawFrame 的順序一樣（連線送狀態 → 比賽 → 球 → 送比賽畫格）
  // 12-26 soft(哪一步, 錯誤)：只有 host.mjs 主持比賽時才給。體力、別人的畫面、表情出錯只略過那一步，比賽照打；判定、球、送畫格不包，出錯照樣丟出去停場。
  //   沒給 soft（檢查直接叫 hostStep）：什麼錯都丟出來，檢查才看得到
  function hostSoft(k, f, dt, now, soft) { if (!soft) { f(dt, now); return; } try { f(dt, now); } catch (e) { soft(k, e); } }
  function hostNet(dt, now, soft) { NET.softErr = soft || null; try { hostSoft('net', netTick, dt, now, soft); } finally { NET.softErr = null; } }
  function hostStep(dt, soft) { const now = performance.now(); hostSoft('sta', staTick, dt, now, soft); hostNet(dt, now, soft); hostSoft('emo', emoStep, dt, now, soft); vmUpdate(dt); updateBalls(dt); vmWireTick(); }
  return { GAME_RNG, BALL_OPEN, EMO, VM, MREC, balls, walk, NET, VB, vmStart, vm6Start, vmUpdate, updateBalls, vmSetupServe, vmMe, step, hostStep, hostNet, netTick, vmWireTick, netOnMessage, vmApplyRoomRules, vbLaunch, vmOnTouch, vmL, vmW, vmSide, get state() { return state; }, setState(v) { state = v; } };
}
