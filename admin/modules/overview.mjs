// 總覽：程式版本（git）、伺服器狀態、各系統進度（讀 Claude 的進度記錄）、平台改過什麼、網站部署版本
import fs from 'node:fs';
import path from 'node:path';
import { REPO, DATA, MEMORY, SITE, run, fetchJson, readLines, secrets } from '../lib.mjs';

export async function git() {
  const g = (...a) => run('git', a, { timeout: 15000 });
  const [branch, head, status, logs, up] = await Promise.all([
    g('branch', '--show-current'), g('log', '-1', '--format=%h|%s|%ci'), g('status', '--porcelain'),
    g('log', '-12', '--format=%h|%s|%ci'), g('rev-list', '--left-right', '--count', 'HEAD...@{upstream}'),
  ]);
  const [h, msg, at] = head.out.trim().split('|');
  const changed = status.out.split('\n').filter(Boolean).map((l) => ({ st: l.slice(0, 2).trim(), file: l.slice(3).replace(/^"|"$/g, '') }));
  const [ahead, behind] = up.ok ? up.out.trim().split(/\s+/).map(Number) : [null, null];
  return {
    branch: branch.out.trim(), head: h, message: msg, at, ahead, behind,
    changed: changed.slice(0, 200), changedCount: changed.length,
    recent: logs.out.trim().split('\n').filter(Boolean).map((l) => { const [h2, m, t] = l.split('|'); return { h: h2, m, t }; }),
  };
}

// 線上伺服器：先問正式站有哪些伺服器，再問每一台的 /status
export async function servers() {
  const cfg = await fetchJson(SITE + '/api/rt-config', { timeout: 8000 });
  let list = [];
  if (cfg.ok && cfg.json) list = Array.isArray(cfg.json.servers) && cfg.json.servers.length ? cfg.json.servers : cfg.json.cf ? [{ id: 'tw1', name: '台北', url: cfg.json.cf }] : [];
  if (!list.length) list = [{ id: 'tw1', name: '台北', url: 'wss://130-94-37-34.sslip.io' }];
  const out = await Promise.all(list.map(async (s) => {
    const http = String(s.url).replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/+$/, '');
    const t = Date.now(), r = await fetchJson(http + '/status', { timeout: 6000 });
    return { id: s.id, name: s.name || s.id, url: http, online: r.ok, ms: r.ok ? Date.now() - t : null, players: r.json?.players ?? null, rooms: r.json?.rooms ?? null, error: r.ok ? null : r.error };
  }));
  return { site: cfg.ok, siteError: cfg.ok ? null : cfg.error, servers: out };
}

// 各系統進度：Claude 每次工作完會更新記憶檔（MEMORY.md 一行一項），這裡把它變成看板
const STATUS = [
  [/等[^，；、]*(回報|試玩|實測|真機|使用者|決定|執行)|待決定|等手機|等真人/, 'wait', '等回報'],
  [/未提交|沒提交|還沒推|還沒部署|只上測試站|測試站.*(沒上|還沒)|正式站(沒|還沒)/, 'test', '還沒上正式'],
  [/已上線|上正式|正式站.*已|已在正式站|已部署|已推/, 'live', '已上線'],
  [/計畫|企劃|討論/, 'plan', '計畫中'],
];
export function progress() {
  const idx = path.join(MEMORY, 'MEMORY.md');
  if (!fs.existsSync(idx)) return { items: [], error: '找不到 Claude 的進度記錄（' + idx + '）' };
  const items = [];
  for (const line of fs.readFileSync(idx, 'utf8').split('\n')) {
    const m = line.match(/^- \[(.+?)\]\((.+?\.md)\)\s*[—-]+\s*(.*)$/); if (!m) continue;
    const [, title, file, hook] = m, f = path.join(MEMORY, file);
    let mtime = null; try { mtime = fs.statSync(f).mtimeMs; } catch { /* 沒有檔 */ }
    const st = STATUS.find(([re]) => re.test(hook));
    items.push({ title, file, hook, mtime, status: st ? st[1] : 'note', statusName: st ? st[2] : '記錄' });
  }
  return { items };
}
export function progressFile(file) {
  if (!/^[\w.-]+\.md$/.test(file)) throw new Error('檔名不對');
  const text = fs.readFileSync(path.join(MEMORY, file), 'utf8');
  return { text: text.replace(/^---[\s\S]*?---\n/, '') };
}

// 網站部署版本（要 Cloudflare 金鑰）
export async function deployments() {
  const s = secrets(); if (!s.cfToken || !s.cfAccount) return { need: true };
  const r = await fetchJson(`https://api.cloudflare.com/client/v4/accounts/${s.cfAccount}/pages/projects/volleycourt-static/deployments?per_page=15`, { headers: { Authorization: 'Bearer ' + s.cfToken } });
  if (!r.ok) return { error: r.error };
  const list = (r.json.result || []).map((d) => ({
    id: d.short_id || String(d.id).slice(0, 8), env: d.environment, branch: d.deployment_trigger?.metadata?.branch || '',
    commit: (d.deployment_trigger?.metadata?.commit_hash || '').slice(0, 7), msg: d.deployment_trigger?.metadata?.commit_message || '',
    at: d.created_on, url: d.url, ok: d.latest_stage?.status !== 'failure',
  }));
  return { prod: list.find((d) => d.env === 'production') || null, test: list.find((d) => d.branch === 'private-test') || null, list };
}

export const changes = () => readLines(path.join(DATA, '紀錄.jsonl'), 50).reverse();
