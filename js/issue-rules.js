// 公開議題的字數和狀態：網頁（js/issues.js）和網站接口（functions/api/issues.js）共用；資料庫 supabase/092 也照這個擋
export const LIMIT = { title: [5, 20], body: [10, 300], say: [2, 100], maker: [2, 300] };
export const STATUS = { talk: '討論中', todo: '要做', done: '做好了', no: '先不做' };
// 整理玩家打的字：拿掉看不見的字和會把版面弄反的控制碼、多的空白；lines＝可以換行（最多連兩行）
export function clean(v, lines = false) {
  if (typeof v !== 'string') return '';
  const s = v.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g, '');
  return (lines ? s.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')).trim();
}
