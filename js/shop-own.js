// 金幣商店買過哪些（supabase/087）。登入時 my_looks 一起帶回來（js/account-flow.js），存一份在這台；真的有沒有由資料庫決定，這裡只管畫面要不要給戴
//   商品代號＝格子名＋編號（band6）；噴漆是 spray＋代號，買了就在 js/spray.js 的擁有清單裡，不用問這裡
export const SHOP_OWN_KEY = 'vb.shop.own', SHOP_TEST_KEY = 'vb.shop.test';
// 商店賣的（使用者 12-25 選的 4 件＋三種染髮）：要跟 supabase/087 的 shop_items 一樣（tests/verify-shop-db.cjs 會比對）。正式站的價格以資料庫為準
export const SHOP = {
  band6: { slot: 'band', n: 6, name: '閃電頭帶', price: 200 },
  glasses4: { slot: 'glasses', n: 4, name: '藍鏡面墨鏡', price: 200 },
  shoe11: { slot: 'shoe', n: 11, name: '櫻花粉球鞋', price: 200 },
  shoe12: { slot: 'shoe', n: 12, name: '夜光球鞋', price: 400 },
  // 第 2 批（使用者 12-25「全部都要」）：跟第一批一樣一直賣，不輪流
  band7: { slot: 'band', n: 7, name: '火焰頭帶', price: 200 },
  band8: { slot: 'band', n: 8, name: '櫻花頭帶', price: 200 },
  glasses5: { slot: 'glasses', n: 5, name: '粉鏡墨鏡', price: 200 },
  glasses6: { slot: 'glasses', n: 6, name: '極光墨鏡', price: 200 },
  glasses7: { slot: 'glasses', n: 7, name: '白框墨鏡', price: 200 },
  shoe13: { slot: 'shoe', n: 13, name: '冰晶藍球鞋', price: 200 },
  shoe14: { slot: 'shoe', n: 14, name: '熔岩球鞋', price: 200 },
  shoe15: { slot: 'shoe', n: 15, name: '香檳金球鞋', price: 200 },
  shoe16: { slot: 'shoe', n: 16, name: '薄荷球鞋', price: 200 },
  deco1: { slot: 'deco', n: 1, name: '蝴蝶結', price: 200 },
  deco2: { slot: 'deco', n: 2, name: '星星髮夾', price: 200 },
  deco3: { slot: 'deco', n: 3, name: '小皇冠', price: 400 },
  // 第 3 批（使用者 12-28「4不要其它要」）：一樣一直賣
  glasses8: { slot: 'glasses', n: 8, name: '愛心墨鏡', price: 200 },
  glasses9: { slot: 'glasses', n: 9, name: '星星墨鏡', price: 200 },
  glasses10: { slot: 'glasses', n: 10, name: '像素墨鏡', price: 200 },
  glasses11: { slot: 'glasses', n: 11, name: '夕陽風鏡', price: 200 },
  shoe17: { slot: 'shoe', n: 17, name: '潑漆球鞋', price: 200 },
  shoe18: { slot: 'shoe', n: 18, name: '豹紋球鞋', price: 200 },
  shoe19: { slot: 'shoe', n: 19, name: '鯊魚球鞋', price: 200 },
  deco4: { slot: 'deco', n: 4, name: '惡魔角', price: 200 },
  deco5: { slot: 'deco', n: 5, name: '天使光環', price: 200 },
  deco6: { slot: 'deco', n: 6, name: '兔耳', price: 200 },
  deco7: { slot: 'deco', n: 7, name: '扶桑花', price: 200 },
  deco8: { slot: 'deco', n: 8, name: '黃色小鴨', price: 200 },
  // 染髮（使用者 12-25：髮尾免費，其他三種各 200）：買一種＝所有顏色都能用；n＝js/real-look.js 的染法編號
  dye2: { slot: 'dye', n: 2, name: '臉旁挑染', price: 200 },
  dye3: { slot: 'dye', n: 3, name: '瀏海換色', price: 200 },
  dye4: { slot: 'dye', n: 4, name: '內層染', price: 200 },
};
export const SHOP_EQ = {};
for (const x of Object.values(SHOP)) (SHOP_EQ[x.slot] ||= []).push(x.n);
const HOLD = { band: [5] };   // 條紋頭帶：編號留著、還沒賣，誰都不能戴
export const isShopItem = (slot, n) => !!(SHOP_EQ[slot]?.includes(n | 0) || HOLD[slot]?.includes(n | 0));
const owner = () => { try { return localStorage.getItem('vb.account.owner') || ''; } catch { return ''; } };
const read = (key) => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && owner() && v.owner === owner() && Array.isArray(v.list) ? v : null; } catch { return null; } };   // 別的帳號買的不算
export const signedIn = () => !!owner();
export const shopOwned = () => read(SHOP_OWN_KEY)?.list || [];
export const shopOpen = () => !!read(SHOP_OWN_KEY);   // 帳號帶得回「買過哪些」＝087 貼好了，商店才開
export function saveShopOwned(list) {
  if (!Array.isArray(list) || (shopOpen() && JSON.stringify(list) === JSON.stringify(shopOwned()))) return;
  try { localStorage.setItem(SHOP_OWN_KEY, JSON.stringify({ owner: owner(), list })); dispatchEvent(new Event('vb-shop-own')); } catch { /* 存不了就當沒買，資料庫裡還在 */ }
}
// 測試站假裝買的（js/shop.js 只在測試站寫）：只記在這台，不扣金幣、不進帳號
export const readTestShop = () => read(SHOP_TEST_KEY) || { list: [], spent: 0 };
export function saveTestShop(list, spent) { try { localStorage.setItem(SHOP_TEST_KEY, JSON.stringify({ owner: owner(), list, spent })); dispatchEvent(new Event('vb-shop-own')); } catch { /* 存不了就當沒買 */ } }
export const ownsShop = (id) => shopOwned().includes(id) || readTestShop().list.includes(id);
const TRY = typeof location !== 'undefined' && /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // 跟 js/ball-look.js 的 TEST_SITE 同一條
export const CUP_TEE = 'tee2027', ownsCupTee = () => TRY || shopOwned().includes(CUP_TEE);   // 盃賽獎品「2027」球衣（supabase/099，前 4 名才有）；測試站都能看
export const canWear = (slot, n) => !isShopItem(slot, n) || ownsShop(slot + (n | 0));   // 不是商店賣的＝本來就能戴
export const paidOnly = (eq) => { const o = { ...eq }, own = shopOwned(); for (const k in o) if (isShopItem(k, o[k]) && !own.includes(k + (o[k] | 0))) o[k] = 0; return o; };   // 存進帳號的只能有真的買過的
