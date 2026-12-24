// 金幣商店買過哪些（supabase/087）。登入時 my_looks 一起帶回來（js/account-flow.js），存一份在這台；真的有沒有由資料庫決定，這裡只管畫面要不要給戴
//   商品代號＝格子名＋編號（band6）；噴漆是 spray＋代號，買了就在 js/spray.js 的擁有清單裡，不用問這裡
export const SHOP_OWN_KEY = 'vb.shop.own';
// 哪些配件編號是商店賣的：要跟 supabase/087 的 shop_items 一樣（tests/verify-shop-db.cjs 會比對）
export const SHOP_EQ = { glasses: [4], wrist: [3], band: [5, 6], sleeve: [5, 6], shoe: [11, 12] };
export const isShopItem = (slot, n) => !!SHOP_EQ[slot]?.includes(n | 0);
const owner = () => { try { return localStorage.getItem('vb.account.owner') || ''; } catch { return ''; } };
export function shopOwned() {
  try { const v = JSON.parse(localStorage.getItem(SHOP_OWN_KEY) || 'null'); return v && owner() && v.owner === owner() && Array.isArray(v.list) ? v.list : []; } catch { return []; }   // 別的帳號買的不算
}
export function saveShopOwned(list) {
  if (!Array.isArray(list) || JSON.stringify(list) === JSON.stringify(shopOwned())) return;
  try { localStorage.setItem(SHOP_OWN_KEY, JSON.stringify({ owner: owner(), list })); dispatchEvent(new Event('vb-shop-own')); } catch { /* 存不了就當沒買，資料庫裡還在 */ }
}
export const ownsShop = (id) => shopOwned().includes(id);
export const canWear = (slot, n) => !isShopItem(slot, n) || ownsShop(slot + (n | 0));   // 不是商店賣的＝本來就能戴
