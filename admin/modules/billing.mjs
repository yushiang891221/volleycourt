// LightNode（台北伺服器）餘額估算：LightNode 沒有查餘額的 API（12-08 查過官方 OpenAPI，只有主機管理）。
// 12-08 使用者：這台是「按流量計費」——每小時扣主機費＋出站流量費（流量用越多扣越多，單價看主控台），
//   所以不能照固定月費算。改成：你偶爾填一次主控台上的餘額，平台用「前後兩次餘額的差（加回中間儲值的錢）」
//   算出實際每小時花多少，再往後估還能撐幾天。填得越多次越準（只看最近 30 天，反映最近的流量）。
//   出處：https://doc.lightnode.com/Financial/resourcebilling.html
import path from 'node:path';
import { DATA, readJson, writeJson, log } from '../lib.mjs';

const FILE = path.join(DATA, 'LightNode餘額.json');
const HOUR = 3600e3, WINDOW = 30 * 864e5;
// 11-15 開台時儲值 10 美元＋送 5（記憶裡的紀錄），當第一筆，才不用等第二次填就能算
const SEED = { t: Date.parse('2026-11-15T12:00:00+08:00'), balance: 15, seed: true };

function load() {
  const s = readJson(FILE, {});
  // 舊格式（照固定月費算）：只留餘額當一筆紀錄
  if (!s.readings && Number.isFinite(s.balance) && s.at) s.readings = [{ t: s.at, balance: s.balance }];
  s.readings ||= []; s.deposits ||= [];
  return s;
}
const depBetween = (s, a, b) => s.deposits.filter((d) => d.t > a && d.t <= b).reduce((x, d) => x + d.amount, 0);

// 實際每小時花多少：最近 30 天內最早一筆 → 最新一筆
function rateOf(s) {
  const all = [SEED, ...s.readings].sort((a, b) => a.t - b.t), last = all[all.length - 1];
  const first = all.find((r) => r.t >= last.t - WINDOW && r !== last) || all[0];
  const hours = (last.t - first.t) / HOUR;
  if (first === last || hours < 6) return null;
  const spent = first.balance + depBetween(s, first.t, last.t) - last.balance;
  return spent > 0 ? { perHour: spent / hours, from: first, to: last } : null;
}

export function billingGet() {
  const s = load(), now = Date.now();
  const last = s.readings[s.readings.length - 1];
  if (!last) return { need: true };
  const r = rateOf(s), dep = depBetween(s, last.t, now);
  const balance = last.balance + dep - (r ? r.perHour * (now - last.t) / HOUR : 0);
  const hoursLeft = r ? Math.max(0, balance) / r.perHour : null;
  const end = hoursLeft == null ? null : now + hoursLeft * HOUR, days = hoursLeft == null ? null : hoursLeft / 24;
  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    mode: 'traffic', balance: r2(balance), perDay: r ? r2(r.perHour * 24) : null, monthCost: r ? r2(r.perHour * 24 * 30) : null,
    rateFrom: r ? { t: r.from.t, balance: r.from.balance, seed: !!r.from.seed } : null, rateTo: r ? { t: r.to.t, balance: r.to.balance } : null,
    since: last.t, base: last.balance, end, days: days == null ? null : Math.round(days * 10) / 10,
    level: days == null ? 'ok' : days < 7 ? 'bad' : days < 14 ? 'warn' : 'ok',
    readings: s.readings.slice(-10), deposits: s.deposits.slice(-10), console: 'https://console.lightnode.com/',
  };
}
// 填主控台看到的實際餘額（每填一次就多一個點，算花費速度更準）
export function billingSet({ balance }) {
  const s = load(), b = +balance;
  if (!Number.isFinite(b) || b < 0 || b > 100000) throw new Error('餘額不對');
  s.readings = [...s.readings, { t: Date.now(), balance: b }].slice(-60);
  writeJson(FILE, { readings: s.readings, deposits: s.deposits });
  log('billing', `LightNode 餘額填 $${b}`);
  return billingGet();
}
// 儲值：記下來（算花費速度時會加回去）
export function billingDeposit({ amount }) {
  const a = +amount; if (!(a > 0) || a > 10000) throw new Error('金額不對');
  const s = load(); if (!s.readings.length) throw new Error('先填一次目前餘額');
  s.deposits = [...s.deposits, { t: Date.now(), amount: a }].slice(-50);
  writeJson(FILE, { readings: s.readings, deposits: s.deposits });
  log('billing', `LightNode 儲值 $${a}`);
  return billingGet();
}
