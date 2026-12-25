// 金幣商店買過哪些（supabase/087）。登入時 my_looks 一起帶回來（js/account-flow.js），存一份在這台；真的有沒有由資料庫決定，這裡只管畫面要不要給戴
//   商品代號＝格子名＋編號（band6）；噴漆是 spray＋代號，買了就在 js/spray.js 的擁有清單裡，不用問這裡
export const SHOP_OWN_KEY = 'vb.shop.own', SHOP_TEST_KEY = 'vb.shop.test';
// 商店賣的（使用者 12-25 選的 4 件＋三種染髮）：要跟 supabase/087 的 shop_items 一樣（tests/verify-shop-db.cjs 會比對）。正式站的價格以資料庫為準
export const SHOP = {
  band6: { slot: 'band', n: 6, name: '閃電頭帶', price: 200 },
  glasses4: { slot: 'glasses', n: 4, name: '藍鏡面墨鏡', price: 200 },
  shoe11: { slot: 'shoe', n: 11, name: '櫻花粉球鞋', price: 200 },
  shoe12: { slot: 'shoe', n: 12, name: '夜光球鞋', price: 400 },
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
export const canWear = (slot, n) => !isShopItem(slot, n) || ownsShop(slot + (n | 0));   // 不是商店賣的＝本來就能戴
export const paidOnly = (eq) => { const o = { ...eq }, own = shopOwned(); for (const k in o) if (isShopItem(k, o[k]) && !own.includes(k + (o[k] | 0))) o[k] = 0; return o; };   // 存進帳號的只能有真的買過的
