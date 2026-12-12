// 監控頁 → 台北 /ops 的登入憑證驗證：對的放行；過期、別家簽的、改過內容、沒簽章的都擋
const assert = require('assert'), crypto = require('crypto');
(async () => {
  const { accessJwtOk } = await import('../server/shared/ops-auth.mjs');
  const A = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), B = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const iss = 'https://volleycourt-static-pages.cloudflareaccess.com', soon = Math.floor(Date.now() / 1000) + 600;
  const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const make = (body, { key = A, kid = 'k1', alg = 'RS256' } = {}) => { const t = e({ alg, kid }) + '.' + e(body); return t + '.' + crypto.sign('RSA-SHA256', Buffer.from(t), key.privateKey).toString('base64url'); };
  let fetched = 0;
  const f = async () => { fetched++; return { ok: true, json: async () => ({ keys: [{ ...A.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }) }; };
  const good = make({ iss, exp: soon });
  for (const bad of [undefined, '', 'a.b', 'a.b.c', 'x'.repeat(5000), make({ iss, exp: soon - 1200 }), make({ iss: 'https://evil.example', exp: soon }), make({ iss }), make({ iss, exp: soon }, { alg: 'none' })]) assert.equal(await accessJwtOk(bad, f), false);
  assert.equal(fetched, 0, '格式不對的不應該去抓憑證');
  assert.equal(await accessJwtOk(good, f), true);
  assert.equal(await accessJwtOk(make({ iss, exp: soon }, { key: B }), f), false);
  const [h, , s] = good.split('.');
  assert.equal(await accessJwtOk(`${h}.${e({ iss, exp: soon + 9999 })}.${s}`, f), false);
  assert.equal(await accessJwtOk(`${h}.${good.split('.')[1]}.`, f), false);
  for (let i = 0; i < 5; i++) assert.equal(await accessJwtOk(make({ iss, exp: soon }, { kid: 'zz' }), f), false);
  assert.ok(fetched <= 2, '陌生憑證不能一直觸發重抓');
  console.log('PASS 監控頁登入憑證驗證');
})().catch((x) => { console.error(x); process.exit(1); });
