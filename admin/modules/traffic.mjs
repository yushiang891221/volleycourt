// 流量監控：Cloudflare（網站）、Supabase（資料庫）、台北伺服器（連線對打）、Ably（備援）
import path from 'node:path';
import fs from 'node:fs';
import { DATA, SUPABASE_REF, TAIPEI, run, fetchJson, secrets, limits, appendLine, readLines } from '../lib.mjs';

const day = (t) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);   // 台灣日期

// ---------- 台北伺服器（ssh 讀系統數字，不改任何東西） ----------
const TW_HIST = path.join(DATA, '台北流量.jsonl');
const SCRIPT = [
  'echo "@@NET"; cat /proc/net/dev',
  'echo "@@UP"; cat /proc/uptime; cat /proc/sys/kernel/random/boot_id',
  'echo "@@LOAD"; cat /proc/loadavg; nproc',
  'echo "@@MEM"; free -b | sed -n 2p',
  'echo "@@DISK"; df -B1 / | tail -1',
  'echo "@@SVC"; systemctl is-active volleycourt-rt',
  'echo "@@VN"; (command -v vnstat >/dev/null && vnstat --json d 31) || echo none',
  'echo "@@LOG"; journalctl -u volleycourt-rt -p warning --since "-24h" -n 15 --no-pager -o short-iso 2>/dev/null | tail -15',
].join('; ');
export async function taipei() {
  if (!fs.existsSync(TAIPEI.key)) return { error: '找不到 ssh 金鑰 ' + TAIPEI.key };
  const r = await run('ssh', ['-i', TAIPEI.key, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'StrictHostKeyChecking=accept-new', 'root@' + TAIPEI.host, SCRIPT], { timeout: 25000 });
  if (!r.out.includes('@@NET')) return { error: '連不上台北伺服器：' + (r.err || '沒有回應').slice(0, 200) };
  const sec = {}; let cur = null;
  for (const l of r.out.split('\n')) { const m = l.match(/^@@(\w+)/); if (m) { cur = m[1]; sec[cur] = []; } else if (cur) sec[cur].push(l); }
  // 網卡：取流量最大的那張（不算 lo）
  let nic = null;
  for (const l of sec.NET || []) { const m = l.match(/^\s*([\w.-]+):\s*(\d+)(?:\s+\d+){7}\s+(\d+)/); if (m && m[1] !== 'lo' && (!nic || +m[2] + +m[3] > nic.rx + nic.tx)) nic = { name: m[1], rx: +m[2], tx: +m[3] }; }
  const up = +(sec.UP?.[0] || '0').split(' ')[0], boot = (sec.UP?.[1] || '').trim();
  const [l1, l5, l15] = (sec.LOAD?.[0] || '').split(' ').map(Number), cpus = +(sec.LOAD?.[1] || 1);
  const mem = (sec.MEM?.[0] || '').trim().split(/\s+/).slice(1).map(Number);
  const disk = (sec.DISK?.[0] || '').trim().split(/\s+/);
  let vn = null; const vt = (sec.VN || []).join('\n').trim();
  if (vt && vt !== 'none') { try { const j = JSON.parse(vt), it = j.interfaces?.find((i) => i.name === nic?.name) || j.interfaces?.[0]; vn = (it?.traffic?.day || it?.traffic?.days || []).map((d) => ({ d: `${d.date.year}-${String(d.date.month).padStart(2, '0')}-${String(d.date.day).padStart(2, '0')}`, rx: d.rx, tx: d.tx })); } catch { /* 讀不懂就不顯示 */ } }
  const now = Date.now();
  if (nic) { const h = readLines(TW_HIST, 1), last = h[h.length - 1]; if (!last || now - last.t > 10 * 60e3) appendLine(TW_HIST, { t: now, boot, rx: nic.rx, tx: nic.tx }); }
  return {
    nic, uptime: up, load: [l1, l5, l15], cpus, mem: mem.length ? { total: mem[0], used: mem[1], avail: mem[5] } : null,
    disk: disk.length > 4 ? { total: +disk[1], used: +disk[2] } : null, service: (sec.SVC?.[0] || '').trim(),
    vnstat: vn, logs: (sec.LOG || []).filter((l) => l.trim() && !/^-- No entries --/.test(l.trim())), daily: taipeiDaily(),
  };
}
// 沒裝 vnstat 時：用平台每次讀到的累計數字算每天大約用多少（同一次開機內相減）
function taipeiDaily() {
  const h = readLines(TW_HIST, 20000), out = {};
  for (let i = 1; i < h.length; i++) {
    const a = h[i - 1], b = h[i]; if (a.boot !== b.boot || b.rx < a.rx) continue;
    const d = day(b.t); (out[d] ||= { rx: 0, tx: 0 }); out[d].rx += b.rx - a.rx; out[d].tx += b.tx - a.tx;
  }
  return Object.entries(out).sort().map(([d, v]) => ({ d, ...v }));
}

// ---------- Cloudflare ----------
const GQL = 'https://api.cloudflare.com/client/v4/graphql';
async function cfZoneId(s) {
  if (/^[0-9a-f]{32}$/.test(s.cfZone || '')) return s.cfZone;
  const r = await fetchJson('https://api.cloudflare.com/client/v4/zones?name=' + encodeURIComponent(s.cfZone || 'playone.fyi'), { headers: { Authorization: 'Bearer ' + s.cfToken } });
  return r.ok ? r.json.result?.[0]?.id || null : null;
}
const gql = (s, query, variables) => fetchJson(GQL, { method: 'POST', headers: { Authorization: 'Bearer ' + s.cfToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
export async function cloudflare() {
  const s = secrets(); if (!s.cfToken) return { need: true };
  const zone = await cfZoneId(s); if (!zone) return { error: '找不到網域 playone.fyi（金鑰沒有 Zone 讀取權限，或網域名稱不對）' };
  const now = new Date(), d30 = new Date(now - 30 * 864e5).toISOString().slice(0, 10), d1 = new Date(now - 864e5).toISOString();
  const [days, top, fn] = await Promise.all([
    gql(s, `query($z:String!,$d:Date!){viewer{zones(filter:{zoneTag:$z}){httpRequests1dGroups(limit:31,filter:{date_geq:$d},orderBy:[date_ASC]){dimensions{date} sum{requests bytes cachedBytes cachedRequests threats pageViews} uniq{uniques}}}}}`, { z: zone, d: d30 }),
    gql(s, `query($z:String!,$t:Time!){viewer{zones(filter:{zoneTag:$z}){httpRequestsAdaptiveGroups(limit:25,filter:{datetime_geq:$t},orderBy:[sum_edgeResponseBytes_DESC]){count sum{edgeResponseBytes} dimensions{clientRequestPath}}}}}`, { z: zone, t: d1 }),
    s.cfAccount ? gql(s, `query($a:String!,$d:Date!){viewer{accounts(filter:{accountTag:$a}){pagesFunctionsInvocationsAdaptiveGroups(limit:31,filter:{date_geq:$d},orderBy:[date_ASC]){dimensions{date} sum{requests errors}}}}}`, { a: s.cfAccount, d: d30 }) : null,
  ]);
  const err = (r) => (!r ? null : !r.ok ? r.error : r.json?.errors?.length ? r.json.errors.map((e) => e.message).join('；') : null);
  return {
    days: days.ok ? (days.json?.data?.viewer?.zones?.[0]?.httpRequests1dGroups || []).map((g) => ({ d: g.dimensions.date, req: g.sum.requests, bytes: g.sum.bytes, cached: g.sum.cachedBytes, threats: g.sum.threats, views: g.sum.pageViews, uniq: g.uniq.uniques })) : [],
    daysError: err(days),
    top: top.ok ? (top.json?.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups || []).map((g) => ({ path: g.dimensions.clientRequestPath, n: g.count, bytes: g.sum.edgeResponseBytes })) : [],
    topError: err(top),
    fn: fn?.ok ? (fn.json?.data?.viewer?.accounts?.[0]?.pagesFunctionsInvocationsAdaptiveGroups || []).map((g) => ({ d: g.dimensions.date, req: g.sum.requests, err: g.sum.errors })) : [],
    fnError: fn ? err(fn) : '要填 Cloudflare 帳號 ID 才看得到',
  };
}

// ---------- Supabase（管理用金鑰：看 API 請求數） ----------
export async function supabase() {
  const s = secrets(); if (!s.sbPat) return { need: true };
  const r = await fetchJson(`https://api.supabase.com/v1/projects/${SUPABASE_REF}/analytics/endpoints/usage.api-counts?interval=7day`, { headers: { Authorization: 'Bearer ' + s.sbPat } });
  if (!r.ok) return { error: r.error };
  const rows = r.json?.result || [];
  return { rows: rows.map((x) => ({ t: x.timestamp, rest: x.total_rest_requests || 0, auth: x.total_auth_requests || 0, storage: x.total_storage_requests || 0, realtime: x.total_realtime_requests || 0 })), usageUrl: `https://supabase.com/dashboard/project/${SUPABASE_REF}/usage` };
}

// ---------- Ably ----------
export async function ably() {
  const s = secrets(); if (!s.ablyKey) return { need: true };
  const r = await fetchJson('https://rest.ably.io/stats?unit=day&limit=31&direction=backwards', { headers: { Authorization: 'Basic ' + Buffer.from(s.ablyKey).toString('base64') } });
  if (!r.ok) return { error: r.error };
  return { days: (r.json || []).map((d) => ({ d: String(d.intervalId).slice(0, 10), msgs: d.all?.messages?.count || 0, bytes: d.all?.messages?.data || 0, peak: d.connections?.all?.peak || 0 })).reverse() };
}

export async function trafficAll() {
  const [tw, cf, sbx, ab] = await Promise.all([taipei().catch((e) => ({ error: String(e.message) })), cloudflare().catch((e) => ({ error: String(e.message) })), supabase().catch((e) => ({ error: String(e.message) })), ably().catch((e) => ({ error: String(e.message) }))]);
  return { taipei: tw, cloudflare: cf, supabase: sbx, ably: ab, limits: limits() };
}
